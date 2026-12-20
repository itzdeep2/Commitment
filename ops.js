import { files } from "./desk.js";
import { authorize, mint } from "./oauth.js";
import { tools } from "./tools.js";
export const uuid = () => crypto.randomUUID(),
  ok = (v, m = "Permission denied") => {
    if (!v) throw Error(m);
    return v;
  };
export const regions = ["us", "ca", "gb", "eu", "in", "au", "other"];
export function context(app, user, role, owner) {
  const { q, env, tx } = app,
    uid = user?.uid,
    admin = role === "admin",
    org = admin || role === "organiser",
    staff = org || role === "reviewer";
  const one = (...a) => q(...a)[0];
  const all = (t) =>
    q("select data from extra where kind=? order by rowid desc", t).map((x) =>
      JSON.parse(x.data),
    );
  const get = (t, id) =>
    JSON.parse(
      one("select data from extra where kind=? and k=?", t, id)?.data || "null",
    );
  function put(t, x) {
    q("insert or replace into extra values(?,?,?)", t, x.id, JSON.stringify(x));
    return x;
  }
  const del = (t, id) => q("delete from extra where kind=? and k=?", t, id);
  const enabled = !!(
    env.FEATURE_SLACK_OUTREACH === "true" &&
    env.SLACK_BOT_TOKEN &&
    env.SLACK_SIGNING_SECRET &&
    env.SLACK_UPDATES_CHANNEL_ID
  );
  function enqueue(u, body, campaign = "review") {
    if (
      !enabled ||
      !u?.slack ||
      (campaign !== "review" && get("stop", u.slack))
    )
      return;
    put("message", {
      id: uuid(),
      slack: u.slack,
      campaign,
      body: body
        .replaceAll("{name}", () => u.slack)
        .replaceAll(
          "{stakes}",
          String(
            one(
              "select coalesce(sum(delta),0) n from ledger where uid=?",
              u.uid,
            ).n,
          ),
        ),
      status: "queued",
    });
  }
  function catalogue(full = false) {
    const region = get("region", uid || "-")?.value || "other";
    return q("select * from items")
      .flatMap((i) => {
        if (i.grand) i.price = 1200;
        const v = get("meta", i.id) || {},
          r = v.regions?.[region];
        if (full) return [{ ...i, ...v }];
        if (v.active === false || r?.hidden) return [];
        return [
          {
            ...i,
            price: i.grand ? 1200 : (r?.price ?? i.price),
            pinned: v.pinned,
            category: v.category,
          },
        ];
      })
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  }
  const ctx = {
    app,
    q,
    tx,
    env,
    one,
    uid,
    user,
    owner,
    role,
    admin,
    org,
    staff,
    get,
    all,
    put,
    del,
    enabled,
    enqueue,
    catalogue,
  };
  return ctx;
}
export function extraState(c) {
  const { get, all, uid, user, org, staff, admin, owner, enabled, catalogue } =
    c;
  const own = (x) => staff || x.uid === uid;
  return {
    region: get("region", uid)?.value || "other",
    stopped: !!get("stop", user.slack),
    enabled,
    journals: all("journal").filter(own),
    batches: staff
      ? all("batch").filter((x) => org || x.assignee === user.email)
      : [],
    projects: org ? all("project") : [],
    campaigns: org
      ? all("campaign").map((x) => ({
          ...x,
          counts: all("message")
            .filter((m) => m.campaign === x.id)
            .reduce((a, m) => {
              a[m.status] = (a[m.status] || 0) + 1;
              return a;
            }, {}),
        }))
      : [],
    tokens: admin
      ? all("grant")
          .filter((x) => owner || x.uid === uid)
          .map(({ id, name, uid, write, expires }) => ({
            id,
            name,
            uid,
            write,
            expires,
          }))
      : [],
    budget: owner ? tools(c, true, "get_budget_overview", {}) : null,
    inventory: admin ? catalogue(true) : [],
  };
}
export async function operation(c, a) {
  const {
    uid,
    admin,
    owner,
    staff,
    org,
    user,
    get,
    put,
    all,
    tx,
    one,
    q,
    del,
    enabled,
    enqueue,
  } = c;
  const { act, b, target: id, str, log, num } = a;
  if (act === "mint") {
    ok(admin);
    const token = await mint(c, str("name"), !!b.write, num("days", 1, 90));
    log("Manual token created");
    return { token };
  }
  if (act === "tool") {
    ok(admin);
    return tools(c, true, str("tool"), JSON.parse(str("args", 100000)));
  }
  return tx(() => {
    switch (act) {
      case "region":
        ok(regions.includes(b.region));
        put("region", { id: uid, value: b.region });
        return {};
      case "stop":
        ok(user.slack);
        put("stop", { id: user.slack });
        return {};
      case "journal": {
        const build = get("build", id);
        const ship =
          build?.uid === uid
            ? build
            : one("select * from ships where id=? and uid=?", id, uid);
        ok(ship);
        const images = String(b.images || "")
          .split(/\s+/)
          .filter(Boolean);
        ok(
          images.length <= 8 &&
            images.every((x) => new URL(x).protocol === "https:"),
          "Use up to eight HTTPS URLs",
        );
        put("journal", {
          id: uuid(),
          uid,
          project: id,
          title: ship.title,
          body: str("body", 6000),
          media: files(c, b.assets || [], "journal"),
          images,
          status: "pending",
          at: Date.now(),
        });
        return {};
      }
      case "journalReview": {
        const j = get("journal", id);
        ok(
          staff &&
            j &&
            j.uid !== uid &&
            !get("project", j.project)?.members.includes(uid) &&
            j.status === "pending" &&
            ["approved", "rejected", "fraud"].includes(b.status),
        );
        put("journal", {
          ...j,
          status: b.status,
          feedback: str("feedback", 1000),
          reviewer: user.email,
        });
        enqueue(
          one("select * from users where uid=?", j.uid),
          "Journal review: " + b.status + ". Open your dashboard for feedback.",
        );
        log(b.status);
        return {};
      }
      case "revoke":
        ok(admin && (owner || get("grant", id)?.uid === uid));
        del("grant", id);
        log();
        return {};
    }
    ok(org);
    switch (act) {
      case "batch": {
        const ids = [...new Set(str("ships", 20000).split(/[\s,]+/))];
        const assignee = str("assignee").toLowerCase();
        const u = one("select * from users where email=?", assignee);
        ok(
          u &&
            (one(
              "select * from roles where handle in (?,?)",
              u.email,
              u.slack,
            ) ||
              c.env.OWNER_EMAIL.toLowerCase() === assignee),
          "Choose a signed-in staff member",
        );
        ok(
          ids.every(
            (x) =>
              one(
                "select * from ships where id=? and status='pending' and uid<>?",
                x,
                u.uid,
              ) && !all("batch").some((v) => !v.closed && v.ids.includes(x)),
          ),
          "Check pending IDs, duplicate assignments or own work",
        );
        put("batch", { id: uuid(), name: str("name"), ids, assignee });
        break;
      }
      case "closeBatch":
        put("batch", { ...ok(get("batch", id)), closed: true });
        break;
      case "team": {
        const s = ok(one("select * from ships where id=?", id));
        const members = [
          ...new Set([
            s.uid,
            ...String(b.members || "")
              .split(/[\s,]+/)
              .filter(Boolean),
          ]),
        ];
        ok(
          members.every((x) => one("select uid from users where uid=?", x)),
          "Unknown maker ID",
        );
        put("project", {
          id,
          members,
          check: str("check"),
          notes: String(b.notes || "").slice(0, 1000),
        });
        break;
      }
      case "campaign": {
        ok(enabled, "Outreach disabled");
        const name = str("name"),
          body = str("body", 2000),
          audience = str("audience"),
          ref = uuid();
        ok(
          ["all", "never started", "shipped", "individual"].includes(audience),
        );
        const people = q(
          "select *,exists(select 1 from ships where ships.uid=users.uid) shipped from users where slack<>''",
        ).filter(
          (u) =>
            audience === "all" ||
            (audience === "individual"
              ? u.slack === b.slack
              : !!u.shipped === (audience === "shipped")),
        );
        put("campaign", { id: ref, name, audience, body, at: Date.now() });
        for (const u of people) enqueue(u, body, ref);
        break;
      }
      case "halt":
        put("campaign", { ...ok(get("campaign", id)), stopped: true });
        for (const m of all("message"))
          if (m.campaign === id && m.status === "queued")
            put("message", { ...m, status: "stopped" });
        break;
      default:
        throw Error("Unknown operation");
    }
    log(b.name || b.check || "");
    return {};
  });
}
export async function tick(c) {
  const { enabled, env, get, put, all } = c;
  if (!enabled) return;
  for (const row of all("message")
    .filter((x) => x.status === "queued")
    .reverse()
    .slice(0, 35)) {
    const m = get("message", row.id);
    if (m.status !== "queued") continue;
    const review = m.campaign === "review";
    if (
      !review &&
      (get("stop", m.slack) || get("campaign", m.campaign)?.stopped)
    ) {
      put("message", { ...m, status: "skipped" });
      continue;
    }
    put("message", { ...m, status: "sending" });
    try {
      const text =
        m.body +
        (review
          ? ""
          : "\n\nYou can permanently stop outreach in your Commitment dashboard.");
      const payload = {
        channel: m.slack,
        text,
        mrkdwn: false,
        unfurl_links: false,
        unfurl_media: false,
        blocks: [{ type: "section", text: { type: "plain_text", text } }],
      };
      if (!review)
        payload.blocks.push({
          type: "actions",
          elements: [
            {
              type: "button",
              action_id: "optout",
              text: { type: "plain_text", text: "Stop outreach" },
              value: "stop",
            },
          ],
        });
      const r = await fetch("https://slack.com/api/chat.postMessage", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.SLACK_BOT_TOKEN,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (r.status === 429) {
        put("message", m);
        break;
      }
      const data = await r.json();
      put("message", {
        ...m,
        status: data.ok ? "sent" : "failed",
        error: data.error,
      });
    } catch {
      put("message", { ...m, status: "unknown" });
    }
  }
}
export async function slack(c, req) {
  const t = req.headers.get("x-slack-request-timestamp"),
    sig = req.headers.get("x-slack-signature");
  ok(
    c.enabled &&
      t &&
      Math.abs(Date.now() / 1000 - Number(t)) < 300 &&
      /^v0=[a-f0-9]{64}$/.test(sig),
  );
  const body = await req.text(),
    enc = new TextEncoder(),
    key = await crypto.subtle.importKey(
      "raw",
      enc.encode(c.env.SLACK_SIGNING_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
  ok(
    await crypto.subtle.verify(
      "HMAC",
      key,
      Uint8Array.from(sig.slice(3).match(/../g), (x) => parseInt(x, 16)),
      enc.encode("v0:" + t + ":" + body),
    ),
  );
  const x = JSON.parse(new URLSearchParams(body).get("payload"));
  ok(x.actions[0].action_id === "optout" && x.user.id);
  c.put("stop", { id: x.user.id });
  return Response.json({
    replace_original: false,
    text: "Outreach stopped. Review results will still arrive.",
  });
}
