import { ok, regions, uuid } from "./ops.js";
const reads =
  "whoami list_users get_user list_projects get_project list_journals get_journal list_submissions get_submission list_credit_transactions list_passport_orders get_passport_order get_shop_item list_shop_items list_shop_orders get_shop_order list_shop_pricing list_shop_categories".split(
    " ",
  );
const writes =
  "create_shop_item update_shop_item set_shop_item_active set_shop_item_pinned adjust_shop_item_stock set_shop_item_price set_shop_item_region_price set_shop_item_region_prices set_shop_item_cost set_shop_item_region_cost bulk_update_shop_prices rename_shop_category".split(
    " ",
  );
const priv =
  "delete_shop_item refund_shop_order add_budget_entry set_budget_entry_category set_budget_entry_excluded delete_manual_budget_entry set_budget_order_excluded sync_budget".split(
    " ",
  );
const props = {};
for (const [type, keys] of Object.entries({
  string:
    "id name image category region source url notes query role userId status from to phase",
  number: "price stock delta percent cost dollars limit offset",
  boolean:
    "flagged excluded active pinned grand hidden clear confirm dryRun passport",
  array: "ids",
  object: "regions",
}))
  for (const k of keys.split(" "))
    props[k] =
      type === "array" ? { type, items: { type: "string" } } : { type };
export function definitions(c, write) {
  return [
    ...reads,
    ...(c.owner ? ["get_budget_overview", "list_budget_entries"] : []),
    ...(write ? writes : []),
    ...(write && c.owner ? priv : []),
  ].map((name) => ({
    name,
    description:
      name.replaceAll("_", " ") +
      ". Use id for a single record, query/userId/status for searches. Stock uses delta. Costs in cents. Bulk: ids, percent or price, dryRun first. Regions keyed by us/ca/gb/eu/in/au/other. Confirm refunds, deletes and bulk with confirm=true.",
    inputSchema: { type: "object", properties: props },
  }));
}
function integer(n) {
  ok(
    Number.isSafeInteger(n) && n >= 0 && n <= 1000000000,
    "Expected nonnegative integer",
  );
  return n;
}
export function tools(c, write, t, b, g) {
  const { admin, owner, user, one, q, all, put, get, del, tx, catalogue } = c;
  ok(admin && definitions(c, write).some((x) => x.name === t));
  const id = b.id,
    orders = q("select * from orders").map((o) => ({
      ...o,
      ...get("purchase", o.id),
      refundable:
        o.status === "pending" &&
        !!get("purchase", o.id)?.item &&
        !get("purchase", o.id)?.shipments?.length,
    }));
  const items = catalogue(true).map((x) => ({
    ...x,
    orderCount: orders.filter((y) => y.item === x.id).length,
  }));
  const budget = all("budget"),
    costs = orders.filter(
      (o) => o.status !== "refunded" && !get("excluded", o.id),
    );
  const audit = (before, after, ref = id || "") => {
    q(
      "insert into audit values(?,?,?,?,?)",
      user.email,
      t,
      ref,
      JSON.stringify({ before, after }, (k, v) =>
        k === "image" ? undefined : v,
      ).slice(0, 50000),
      Date.now(),
    );
    return { before, after };
  };
  if (t === "whoami")
    return {
      uid: user.uid,
      role: owner ? "owner" : "admin",
      name: g?.name,
      expires: g?.until,
      scopes: write ? ["admin:read", "admin:write"] : ["admin:read"],
    };
  if (t === "get_budget_overview")
    return {
      manualAndSyncedCents: budget
        .filter((x) => !x.excluded)
        .reduce((a, x) => a + x.cents, 0),
      orderCents: costs.reduce((a, x) => a + (x.cost || 0), 0),
      flagged: costs.filter((x) => x.cost == null).map((x) => x.id),
      lastSync: get("sync", "last"),
    };
  if (t === "sync_budget") return sync(c, audit);
  if (t.startsWith("get_") || t.startsWith("list_")) {
    let rows = [],
      balance;
    if (t.includes("budget"))
      rows = budget.filter(
        (x) =>
          (!b.category || b.category === x.category) &&
          (!b.source || b.source === x.source) &&
          (!b.from || x.at >= Date.parse(b.from)) &&
          (!b.to || x.at <= Date.parse(b.to)),
      );
    else if (t.includes("user"))
      rows = q("select * from users")
        .map((u) => ({
          ...u,
          id: u.uid,
          role:
            u.email === c.env.OWNER_EMAIL?.toLowerCase()
              ? "owner"
              : one(
                  "select role from roles where handle in (?,?) order by role limit 1",
                  u.email,
                  u.slack,
                )?.role || "maker",
          ships: one("select count(*) n from ships where uid=?", u.uid).n,
          journals: all("journal").filter((j) => j.uid === u.uid).length,
        }))
        .filter((x) => !b.role || x.role === b.role);
    else if (t.includes("journal"))
      rows = all("journal").map((x) => ({
        ...x,
        imageCount: x.images.length,
        body: t.startsWith("list") ? x.body.slice(0, 180) : x.body,
      }));
    else if (t.includes("project") || t.includes("submission"))
      rows = q("select * from ships")
        .map((s) => {
          const p = get("project", s.id),
            flagged = s.status === "fraud" || p?.check === "flagged";
          return {
            ...s,
            members: [s.uid],
            ...p,
            flagged,
            phase: s.status,
            journals:
              t === "get_project"
                ? all("journal").filter((j) => j.project === s.id)
                : undefined,
            reviews: t.startsWith("get")
              ? q(
                  "select * from audit where target=? and action in ('review','rollback')",
                  s.id,
                )
              : undefined,
          };
        })
        .filter(
          (x) =>
            (b.flagged === undefined || b.flagged === x.flagged) &&
            (!b.phase || x.phase === b.phase),
        );
    else if (t.includes("credit")) {
      rows = q("select rowid as id,* from ledger order by at desc");
      if (b.userId)
        balance = rows
          .filter((x) => x.uid === b.userId)
          .reduce((a, x) => a + x.delta, 0);
    } else if (t.includes("order"))
      rows = orders
        .filter((x) => !t.includes("passport") || x.passport)
        .map((x) => ({
          ...x,
          events: q("select * from audit where target=?", x.id),
          ledger: q(
            "select * from ledger where uid=? and (at=? or reason=?)",
            x.uid,
            x.at,
            "Refund " + x.id,
          ),
          excluded: !!get("excluded", x.id),
        }));
    else if (t.includes("categories"))
      rows = [...new Set(items.map((i) => i.category || ""))].map(
        (category) => {
          const a = items.filter((i) => (i.category || "") === category);
          return {
            category,
            total: a.length,
            active: a.filter((x) => x.active !== false).length,
          };
        },
      );
    else if (t.includes("pricing"))
      rows = items.map((i) => ({
        id: i.id,
        name: i.name,
        price: i.price,
        regions: Object.fromEntries(
          regions.map((r) => [
            r,
            { ...i.regions?.[r], effective: i.regions?.[r]?.price ?? i.price },
          ]),
        ),
      }));
    else
      rows = items.map((i) => ({
        ...i,
        image: i.image?.startsWith("data:") ? "[uploaded]" : i.image,
      }));
    if (t.startsWith("get"))
      return ok(
        rows.find((x) => x.id === id),
        "Not found",
      );
    rows = rows.filter(
      (x) =>
        (!b.userId || x.uid === b.userId || x.members?.includes(b.userId)) &&
        (!b.status || x.status === b.status) &&
        (!b.query ||
          JSON.stringify(x)
            .toLowerCase()
            .includes(String(b.query).toLowerCase())),
    );
    const limit = Math.min(integer(b.limit ?? 50), 200),
      offset = integer(b.offset ?? 0);
    return {
      items: rows.slice(offset, offset + limit),
      total: rows.length,
      hasMore: offset + limit < rows.length,
      limit,
      offset,
      balance,
    };
  }
  return tx(() => {
    if (t.includes("budget")) {
      if (t === "set_budget_order_excluded") {
        ok(orders.some((x) => x.id === id));
        const before = !!get("excluded", id);
        if (b.excluded) put("excluded", { id });
        else del("excluded", id);
        return audit(before, !!b.excluded);
      }
      if (t === "add_budget_entry") {
        ok(Number.isFinite(b.dollars) && Math.abs(b.dollars) < 1e7);
        const entry = put("budget", {
          id: uuid(),
          at: Date.now(),
          source: "manual",
          category: String(b.category || "other"),
          notes: String(b.notes || ""),
          cents: Math.round(b.dollars * 100),
        });
        return audit(null, entry, entry.id);
      }
      const x = ok(get("budget", id));
      if (t === "delete_manual_budget_entry") {
        ok(x.source === "manual" && b.confirm === true);
        del("budget", id);
        return audit(x, null);
      }
      return audit(
        x,
        put(
          "budget",
          t.endsWith("category")
            ? { ...x, category: String(ok(b.category)), locked: true }
            : { ...x, excluded: !!b.excluded },
        ),
      );
    }
    if (t === "refund_shop_order") {
      const o = ok(orders.find((x) => x.id === id && x.refundable));
      ok(b.confirm === true);
      q("update orders set status='refunded' where id=?", id);
      q("update items set stock=stock+1 where id=?", o.item);
      q(
        "insert into ledger values(?,?,?,?)",
        o.uid,
        o.price,
        "Refund " + id,
        Date.now(),
      );
      return audit(o, { ...o, status: "refunded", refundable: false });
    }
    if (t === "bulk_update_shop_prices" || t === "rename_shop_category") {
      const rename = t.startsWith("rename");
      const selected = items.filter((i) =>
        rename ? (i.category || "") === b.category : b.ids?.includes(i.id),
      );
      ok(selected.length, "No matching items");
      return selected.map((i) => {
        const v = rename
          ? { category: String(b.name || "") }
          : {
              price: integer(
                b.percent === undefined
                  ? b.price
                  : Math.round(i.price * (1 + b.percent / 100)),
              ),
            };
        ok(
          rename || !i.grand || v.price === 1200,
          "Grand prizes cost 1200 stakes",
        );
        const before = { id: i.id, price: i.price, category: i.category },
          after = { ...before, ...v };
        if (b.dryRun === true || (!rename && b.dryRun !== false))
          return { before, after, dryRun: true };
        ok(b.confirm === true, "Confirm change");
        if (rename) put("meta", { ...get("meta", i.id), id: i.id, ...v });
        else q("update items set price=? where id=?", v.price, i.id);
        return audit(before, after, i.id);
      });
    }
    const create = t === "create_shop_item",
      ref = create ? uuid() : id;
    const before = create
      ? null
      : ok(
          items.find((i) => i.id === id),
          "Unknown item",
        );
    if (t === "delete_shop_item") {
      ok(
        b.confirm === true &&
          !before.orderCount &&
          !one("select id from orders where name=?", before.name),
        "Check order history",
      );
      del("meta", id);
      q("delete from items where id=?", id);
      return audit(before, null);
    }
    const x = {
        id: ref,
        name: "",
        price: 0,
        stock: 0,
        image: "",
        grand: 0,
        ...before,
      },
      meta = { id: ref, ...get("meta", ref) };
    if (create || t === "update_shop_item") {
      for (const k of ["name", "price", "stock", "image", "grand"])
        if (b[k] !== undefined) x[k] = b[k];
      if (b.image) ok(new URL(b.image).protocol === "https:");
      if (b.category !== undefined) meta.category = String(b.category);
    }
    if (t === "set_shop_item_price") x.price = integer(b.price);
    if (t === "adjust_shop_item_stock") {
      ok(Number.isInteger(b.delta));
      x.stock += b.delta;
    }
    for (const k of ["active", "pinned"])
      if (t.endsWith("_" + k)) {
        ok(typeof b[k] === "boolean");
        meta[k] = b[k];
      }
    if (t === "set_shop_item_cost")
      Object.assign(meta, {
        cost: integer(b.cost),
        url: String(b.url || ""),
        notes: String(b.notes || ""),
        passport: !!b.passport,
      });
    if (
      t.includes("_region_") ||
      ((create || t === "update_shop_item") && b.regions)
    ) {
      const replace = t.endsWith("_prices") || !!b.regions;
      const values = replace ? ok(b.regions) : { [b.region]: b };
      const r = replace ? {} : structuredClone(meta.regions || {});
      for (const [key, v] of Object.entries(values)) {
        ok(regions.includes(key));
        const old = r[key] || {};
        if (v.clear) {
          if (t.endsWith("cost")) delete old.cost;
          else {
            delete old.price;
            delete old.hidden;
          }
        } else {
          if (v.price != null) old.price = integer(v.price);
          if (v.cost != null) old.cost = integer(v.cost);
          if (v.hidden !== undefined) old.hidden = !!v.hidden;
        }
        r[key] = old;
      }
      meta.regions = r;
    }
    ok(
      typeof x.name === "string" &&
        x.name.trim() &&
        x.name.length <= 200 &&
        typeof x.image === "string",
      "Name required",
    );
    q(
      "insert or replace into items values(?,?,?,?,?,?)",
      ref,
      x.name,
      x.image,
      x.grand ? 1200 : integer(x.price),
      integer(x.stock),
      Number(!!x.grand),
    );
    put("meta", meta);
    return audit(before, { ...x, ...meta }, ref);
  });
}
async function sync(c, audit) {
  const { env } = c;
  ok(
    env.BUDGET_FEED?.startsWith("https://") && env.BUDGET_KEY,
    "Set up the HCB/Airtable adapter first",
  );
  const response = await fetch(env.BUDGET_FEED, {
    headers: { Authorization: "Bearer " + env.BUDGET_KEY },
    redirect: "manual",
  });
  ok(response.ok, "Sync failed");
  const rows = await response.json();
  ok(Array.isArray(rows));
  return c.tx(() =>
    rows.map((x) => {
      ok(
        ["hcb", "airtable"].includes(x.source) &&
          x.id &&
          Number.isSafeInteger(x.cents),
      );
      const id = x.source + ":" + x.id,
        prev = c.get("budget", id);
      const next = c.put("budget", {
        id,
        source: x.source,
        cents: x.cents,
        at: Number(x.at) || Date.now(),
        hours: Number(x.hours) || 0,
        category: prev?.locked ? prev.category : String(x.category || "other"),
        locked: !!prev?.locked,
        excluded: !!prev?.excluded,
      });
      c.put("sync", { id: "last", at: Date.now() });
      return audit(prev, next, id);
    }),
  );
}
