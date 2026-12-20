import { media, details, manage, record } from "./desk.js";
import { checkShips } from "./ships.js";
import { sync, verify, certificate, change, makerState } from "./maker.js";
import { context, operation, extraState, slack } from "./ops.js";
import { authorize } from "./oauth.js";
const hc = "https://auth.hackclub.com",
  ht = "https://hackatime.hackclub.com",
  day = 86400000;
const id = () => crypto.randomUUID(),
  date = (n) => new Date(n).toISOString().slice(0, 10);
const check = (b, msg = "Access denied") => {
  if (!b) throw new Error(msg);
};
const cookie = (k, v, t) =>
  "__Host-" +
  k +
  "=" +
  v +
  "; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=" +
  t;
function go(path, c) {
  let h = new Headers({
    Location: path,
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  });
  if (c) h.append("Set-Cookie", c);
  return new Response(null, { status: 303, headers: h });
}
async function remote(url, init) {
  const r = await fetch(url, { ...init, redirect: "manual" });
  check(r.ok, "Provider returned " + r.status + ". Check scopes or reconnect.");
  return r.json();
}
export class App {
  constructor(q, tx, env) {
    this.q = q;
    this.tx = tx;
    this.env = env;
    for (const s of [
      "parts(id text,n integer,bytes blob,primary key(id,n))",
      "users(uid text primary key,email text,slack text,ht text unique)",
      "extra(kind text,k text,data text,primary key(kind,k))",
      "roles(handle text primary key,role text)",
      "sessions(sid text primary key,uid text,expires integer,token text)",
      "states(nonce text primary key,kind text,sid text,expires integer)",
      "ships(id text primary key,uid text,week integer,title text,url text,notes text,cap integer,status text,hours integer,feedback text,unique(uid,week))",
      "ledger(uid text,delta integer,reason text,at integer)",
      "items(id text primary key,name text,image text,price integer,stock integer,grand integer)",
      "orders(id text primary key,uid text,name text,price integer,grand integer,status text,at integer)",
      "ideas(uid text,idea text,at integer)",
      "audit(actor text,action text,target text,detail text,at integer)",
      "config(start text,race integer,finish integer)",
    ])
      q("create table if not exists " + s);
    if (!q("select * from config").length) {
      q("insert into config values('',0,0)");
      for (const name of [
        "iPad",
        "Nintendo Switch",
        "$500 laptop grant · Framework or another laptop",
      ])
        q("insert into items values(?,?,'',1200,0,1)", id(), name);
    }
  }
  async handle(req) {
    try {
      return await this.run(req);
    } catch (e) {
      const message =
        e.name === "Error" && !/SQL|constraint|database/i.test(e.message)
          ? e.message
          : "Request failed. Check configuration and try again.";
      return Response.json(
        { error: message },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
  }
  async run(req) {
    const { q, env, tx } = this,
      u = new URL(req.url),
      p = u.pathname,
      now = Date.now();
    const one = (...a) => q(...a)[0],
      get = (k) =>
        (req.headers.get("cookie") || "")
          .split("; ")
          .find((x) => x.startsWith("__Host-" + k + "="))
          ?.split("=")[1] || "";
    const sid = get("session"),
      session = one(
        "select * from sessions where sid=? and expires>?",
        sid,
        now,
      );
    const user = session && one("select * from users where uid=?", session.uid);
    const uid = user?.uid,
      owner =
        !!uid &&
        !!env.OWNER_EMAIL &&
        user.email === env.OWNER_EMAIL.trim().toLowerCase();
    const role = owner
      ? "admin"
      : user &&
        one(
          "select role from roles where handle in (?,?) order by role limit 1",
          user.email,
          user.slack,
        )?.role;
    const admin = role === "admin",
      staff = admin || role === "reviewer" || role === "organiser";
    const c = context(this, user, role, owner);
    if (uid && c.get("ban", uid))
      return new Response("Account suspended", { status: 403 });
    if (p.startsWith("/api/media/")) return media(c, req, u);
    if (p.startsWith("/verify/")) return verify(c, u);
    if (
      p === "/admin" ||
      p.startsWith("/admin/") ||
      p === "/reviewer" ||
      p === "/organiser"
    ) {
      const allowed =
        admin ||
        (p === "/reviewer" || p === "/admin/batches" || p === "/admin/journals"
          ? staff
          : role === "organiser" &&
            ["/organiser", "/admin/slack", "/admin/projects"].includes(p));
      if (!allowed || (p === "/admin/budget" && !owner))
        return go(uid ? "/dashboard" : "/");
      return new Response(null, { status: 204 });
    }
    if (
      p.startsWith("/api/oauth/") ||
      p === "/api/mcp" ||
      p.startsWith("/.well-known/")
    )
      return await authorize(c, req);
    if (p === "/api/slack") return await slack(c, req);
    if (p.startsWith("/auth/")) {
      const [, , kind, action] = p.split("/"),
        time = kind === "hackatime";
      check(time || kind === "hackclub");
      if (time && !uid) return go("/");
      const base = time ? ht : hc,
        key = time ? "HT" : "HC",
        client_id = env[key + "_ID"],
        client_secret = env[key + "_SECRET"],
        redirect_uri = u.origin + "/auth/" + kind + "/callback";
      check(
        client_id && client_secret && env.OWNER_EMAIL,
        "Sign-in needs Worker secrets. See README.",
      );
      if (action === "start") {
        q("delete from states where expires<=?", now);
        q("delete from sessions where expires<=?", now);
        const state = id();
        q(
          "insert into states values(?,?,?,?)",
          state,
          kind,
          time ? sid : "",
          now + 600000,
        );
        return go(
          base +
            "/oauth/authorize?" +
            new URLSearchParams({
              client_id,
              redirect_uri,
              response_type: "code",
              state,
              scope: time ? "profile read" : "email slack_id",
            }),
          cookie("state", state, 600),
        );
      }
      const state = get("state"),
        code = u.searchParams.get("code");
      check(
        action === "callback" &&
          code &&
          state &&
          state === u.searchParams.get("state") &&
          one(
            "delete from states where nonce=? and kind=? and sid=? and expires>? returning nonce",
            state,
            kind,
            time ? sid : "",
            now,
          ),
        "Authorization expired or declined. Start again.",
      );
      const { access_token } = await remote(base + "/oauth/token", {
        method: "POST",
        body: new URLSearchParams({
          client_id,
          client_secret,
          code,
          redirect_uri,
          grant_type: "authorization_code",
        }),
      });
      check(access_token, "No access token returned");
      const data = await remote(
        base + "/api/v1/" + (time ? "authenticated/" : "") + "me",
        { headers: { Authorization: "Bearer " + access_token } },
      );
      if (time) {
        check(
          data.id &&
            (user.slack && data.slack_id
              ? user.slack === data.slack_id
              : data.emails?.some((e) => e.toLowerCase() === user.email)),
          "Hackatime must match your Hack Club account.",
        );
        check(
          !one(
            "select uid from users where ht=? and uid<>?",
            String(data.id),
            uid,
          ),
          "Hackatime already linked",
        );
        tx(() => {
          q("update users set ht=? where uid=?", String(data.id), uid);
          q("update sessions set token=? where sid=?", access_token, sid);
        });
        try {
          await sync(c, access_token);
          c.del("syncError", uid);
        } catch {
          c.put("syncError", { id: uid });
        }
        return go("/dashboard");
      }
      const a = data.identity;
      check(a?.id && a.primary_email, "Allow email access to sign in");
      if (c.get("ban", String(a.id)))
        return new Response("Account suspended. Contact #commitment.", {
          status: 403,
        });
      const fresh = id(),
        first = !one("select uid from users where uid=?", String(a.id));
      tx(() => {
        q(
          "insert into users(uid,email,slack) values(?,?,?) on conflict(uid) do update set email=excluded.email,slack=excluded.slack",
          String(a.id),
          a.primary_email.toLowerCase(),
          a.slack_id || "",
        );
        c.del("invite", a.primary_email.toLowerCase());
        q("delete from sessions where sid=?", sid);
        q(
          "insert into sessions values(?,?,?,'')",
          fresh,
          String(a.id),
          now + 7 * day,
        );
      });
      if (first)
        c.enqueue(
          one("select * from users where uid=?", String(a.id)),
          env.WELCOME_DM ||
            "Welcome to Commitment! Connect Hackatime in your dashboard before shipping.",
          "welcome",
        );
      return go("/dashboard", cookie("session", fresh, 604800));
    }
    const cfg = one("select * from config"),
      start = Date.parse(cfg.start),
      week = Math.floor((now - start) / (7 * day)) + 1;
    const balance = (x) =>
      one("select coalesce(sum(delta),0) n from ledger where uid=?", x).n;
    const totals = (x) =>
      one(
        "select round(coalesce(sum(hours),0),2) hours,count(case when hours>=10 then 1 end) weeks from ships where uid=? and status='approved'",
        x,
      );
    const json = (x) =>
      Response.json(x, { headers: { "Cache-Control": "private,no-store" } });
    if (p === "/api/state") {
      const result = { cfg, week, items: c.catalogue() };
      if (uid)
        Object.assign(result, {
          me: {
            uid,
            email: user.email,
            role,
            owner,
            linked: !!session.token,
            balance: balance(uid),
            ...totals(uid),
          },
          ships: q("select * from ships where uid=? order by week desc", uid),
          orders: q("select * from orders where uid=?", uid),
          ledger: q("select * from ledger where uid=? order by at desc", uid),
        });
      if (staff)
        Object.assign(result, {
          queue: q(
            "select * from ships " +
              (admin ? "" : "where status='pending'") +
              " order by week",
          ),
          scores: q(
            "select actor,count(distinct target) n from audit where action='review' and at between ? and ? group by actor order by n desc",
            cfg.race,
            Math.min(now, cfg.finish),
          ),
        });
      if (c.org) result.directory = q("select uid,email,slack from users");
      if (admin)
        Object.assign(result, {
          users: q("select uid,email,slack from users"),
          invites: c.all("invite"),
          roles: q("select * from roles"),
          sales: q(
            "select orders.*,email from orders join users using(uid) order by at desc",
          ),
          ideas: q("select * from ideas"),
          audit: q("select * from audit order by rowid desc"),
          entries: q("select * from ledger order by at desc"),
        });
      if (uid) {
        result.extra = extraState(c);
        result.maker = {
          ...makerState(c),
          syncFailed: !!c.get("syncError", uid),
        };
        for (const row of [...result.ships, ...(result.queue || [])])
          row.evidence = c.get("evidence", row.id);
        for (const o of result.orders)
          o.shipments = c.get("purchase", o.id)?.shipments || [];
      }
      for (const ship of result.ships || [])
        if (["admin", "fraud"].includes(ship.status)) ship.status = "pending";
      if (admin)
        for (const o of result.sales)
          o.shipments = c.get("purchase", o.id)?.shipments || [];
      if (role === "reviewer")
        result.queue = result.queue.filter(
          (s) =>
            !c
              .all("batch")
              .some(
                (v) =>
                  !v.closed &&
                  v.assignee !== user.email &&
                  v.ids.includes(s.id),
              ),
        );
      for (const row of result.queue || []) {
        row.shipsCheck = c.get("shipsCheck", row.id);
        row.manualCheck = c.get("project", row.id)?.check;
      }
      if (uid) details(c, result);
      return json(result);
    }
    check(
      uid &&
        req.method === "POST" &&
        req.headers.get("origin") === u.origin &&
        req.headers.get("content-type") === "application/json",
    );
    check(
      Number(req.headers.get("content-length")) <= 300000,
      "Form too large",
    );
    const raw = await req.text();
    check(raw.length < 300000, "Form too large");
    const b = JSON.parse(raw),
      act = p.slice(5),
      target = String(b.id || "");
    const str = (k, n = 200) => {
      let v = String(b[k] ?? "").trim();
      check(v && v.length <= n, "Check " + k);
      return v;
    };
    const num = (k, min = 0, max = 100000) => {
      let v = Number(str(k));
      check(Number.isInteger(v) && v >= min && v <= max, "Check " + k);
      return v;
    };
    const link = (k) => {
      const v = str(k, 1500);
      check(new URL(v).protocol === "https:", "Use an HTTPS link");
      return v;
    };
    const log = (detail = "", ref = target) =>
      q(
        "insert into audit values(?,?,?,?,?)",
        user.email,
        act,
        ref,
        detail,
        now,
      );
    const credit = (x, n, r) =>
      q("insert into ledger values(?,?,?,?)", x, n, r, now);
    if (act.startsWith("ops/"))
      return json(
        await operation(c, { act: act.slice(4), b, target, str, log, num }),
      );
    if (act === "logout") {
      q("delete from sessions where sid=?", sid);
      return go("/", cookie("session", "", 0));
    }
    if (["ban", "delivery", "spot"].includes(act)) {
      tx(() => manage(c, act, b, target, str, log));
      return json({ ok: true });
    }
    if (act === "tracking") {
      check(
        admin &&
          one("select id from orders where id=? and status='pending'", target),
      );
      const v = c.get("purchase", target) || { id: target };
      const shipment = {
        at: now,
        tracking: link("tracking"),
        carrier: str("carrier"),
      };
      c.put("purchase", {
        ...v,
        shipments: [...(v.shipments || []), shipment],
      });
      log("Shipment added");
      return json({ ok: true });
    }
    if (act === "maker" && b.mode !== "order") {
      const ref = tx(() => change(c, b, str, log));
      return json({ ok: true, ref });
    }
    if (act === "refresh") {
      check(session.token, "Connect Hackatime first");
      await sync(c, session.token);
      c.del("syncError", uid);
      return json({ ok: true });
    }
    if (act === "recheck") {
      const s = one("select * from ships where id=?", target);
      check(staff && s && (admin || s.status === "pending"));
      if (role === "reviewer")
        check(
          !c
            .all("batch")
            .some(
              (v) =>
                !v.closed &&
                v.assignee !== user.email &&
                v.ids.includes(target),
            ),
        );
      const ev = c.get("evidence", target);
      const prior = c.get("shipsCheck", target);
      const result = await checkShips(s.url, ev?.repo, ev?.description);
      tx(() => {
        check(
          c.get("shipsCheck", target)?.version === prior?.version,
          "Submission changed. Reload.",
        );
        c.put("shipsCheck", {
          id: target,
          version: id(),
          ...result,
          previous:
            result.status === "unavailable"
              ? prior?.status === "possible"
                ? prior.matches
                : prior?.previous
              : undefined,
        });
        log("Ships · " + result.status);
      });
      return json({ ok: true });
    }
    if (act === "ship") {
      check(b.ready === "on", "Confirm that this work is eligible.");
      const slot = () => one("select * from ships where uid=? and week=?", uid, week);
      function validateSlot(existing) {
        const prev = existing && c.get("evidence", existing.id);
        check(!existing || ["changes", "rejected"].includes(existing.status),
          "Already submitted this week. Refresh to see your status.");
        check(!prev?.project || prev.project === b.project, "Revise the original project for this week.");
        const count = existing ? prev?.attempt || 1 : 0;
        check(count < 3, "All three attempts used this week.");
        check(Number(b.attempt ?? 0) === count && (!b.week || Number(b.week) === week),
          "Your submission changed. Refresh before sending again.");
        return count;
      }
      validateSlot(slot());
      check(c.get("settings", "ships")?.open, "Submissions are closed");
      check(
        session.token && week >= 1 && week <= 12,
        "Connect Hackatime during an active week",
      );
      const from = start + (week - 1) * 7 * day;
      const stats = await remote(
        ht +
          "/api/v1/authenticated/hours?start_date=" +
          date(from) +
          "&end_date=" +
          date(now),
        { headers: { Authorization: "Bearer " + session.token } },
      );
      const cap = Math.floor(stats.total_seconds / 36) / 100;
      check(cap >= 0.01 && cap <= 168, "Tracked time required");
      check(c.get("settings", "ships")?.open, "Submissions are closed");
      const project = c.get("build", String(b.project || ""));
      check(
        project && project.uid === uid && project.sources.length,
        "Select a linked project",
      );
      const evidence = project.sources.map((name) =>
        c.get("htList", uid)?.projects.find((x) => x.name === name),
      );
      check(
        evidence.every(Boolean),
        "Refresh Hackatime and update your project",
      );
      const platform = str("platform");
      check(
        ["Windows", "macOS", "Web", "Other"].includes(platform),
        "Choose a platform",
      );
      const url = link("url"),
        repo = b.repo ? link("repo") : "";
      const version = id();
      let shipId;
      tx(() => {
        check(c.get("settings", "ships")?.open, "Submissions are closed");
        const existing = slot();
        const attempt = validateSlot(existing) + 1;
        const prev = existing && c.get("evidence", existing.id);
        const history = prev?.history || [];
        if (existing) history.push({
          attempt: attempt - 1, status: existing.status, feedback: existing.feedback,
          notes: existing.notes, at: prev?.decidedAt || null,
        });
        const saved = one(
          "insert into ships values(?,?,?,?,?,?,?,'pending',0,'') on conflict(uid,week) do update set title=excluded.title,url=excluded.url,notes=excluded.notes,cap=excluded.cap,status='pending',feedback='' where ships.status in ('rejected','changes') returning id",
          id(),
          uid,
          week,
          project.title,
          url,
          str("notes", 3000),
          cap,
        );
        check(saved, "Already shipped this week");
        shipId = saved.id;
        c.put("shipsCheck", {
          id: shipId,
          version,
          status: "checking",
          at: Date.now(),
          matches: [],
        });
        if (existing) {
          c.del("last", saved.id);
          const team = c.get("project", saved.id);
          if (team)
            c.put("project", { ...team, check: "unchecked", notes: "" });
        }
        c.put("evidence", {
          attempt, history, submittedAt: Date.now(), attested: true,
          repo,
          platform,
          gallery: project.gallery || [],
          cover: project.image,
          id: saved.id,
          project: project.id,
          description: project.description,
          sources: evidence,
        });
      });
      // Save first. A slow or unavailable feed must not lose the weekly submission.
      const scan = checkShips(url, repo, project.description).then((result) => {
        if (c.get("shipsCheck", shipId)?.version === version)
          c.put("shipsCheck", { id: shipId, version: id(), ...result });
      });
      if (this.waitUntil) this.waitUntil(scan);
      else await scan;
      return json({ ok: true });
    }
    tx(() => {
      if (act === "idea") {
        q("insert into ideas values(?,?,?)", uid, str("idea", 500), now);
        return;
      }
      if (act === "buy" || (act === "maker" && b.mode === "order")) {
        const assisted = act === "maker";
        check(!assisted || admin);
        const person = assisted ? str("person") : uid;
        const ref = assisted ? str("item") : target;
        const buyer = one("select * from users where uid=?", person);
        check(buyer);
        const cc = context(this, buyer);
        const item = cc.catalogue().find((x) => x.id === ref);
        check(
          item?.stock > 0 && balance(person) >= item.price,
          "Unavailable or insufficient stakes",
        );
        if (item.grand)
          check(
            totals(person).weeks === 12 &&
              !one(
                "select id from orders where uid=? and grand=1 and status<>'refunded'",
                person,
              ),
            "One grand prize after 12 qualifying weeks",
          );
        const orderId = id(),
          v = c.get("meta", ref),
          region = c.get("region", person)?.value || "other";
        c.put("purchase", {
          id: orderId,
          item: ref,
          region,
          cost: v?.regions?.[region]?.cost ?? v?.cost,
          passport: !!v?.passport,
        });
        q("update items set stock=stock-1 where id=?", ref);
        q(
          "insert into orders values(?,?,?,?,?,'pending',?)",
          orderId,
          person,
          item.name,
          item.price,
          item.grand,
          now,
        );
        credit(person, -item.price, "Shop · " + item.name);
        if (assisted) log(str("reason"), orderId);
        return;
      }
      check(staff);
      if (act === "review" || act === "rollback") {
        const s = one("select * from ships where id=?", target);
        if (role === "reviewer")
          check(
            !c
              .all("batch")
              .some(
                (v) =>
                  !v.closed &&
                  v.assignee !== user.email &&
                  v.ids.includes(target),
              ),
            "Assigned to another reviewer",
          );
        check(
          !c.get("project", target)?.members.includes(uid) &&
            s &&
            s.uid !== uid,
          "Cannot review your own ship",
        );
        const snapshot = c.get("evidence", target);
        if (snapshot?.attempt && act === "review")
          check(Number(b.attempt) === snapshot.attempt, "A newer attempt is waiting. Refresh the queue.");
        if (snapshot) c.put("evidence", { ...snapshot, decidedAt: act === "rollback" ? null : Date.now() });
        const claim = c.get("claim", target);
        check(admin || !claim || claim.uid === uid, "Already claimed");
        c.del("claim", target);
        if (act === "rollback") {
          check(admin && s.status !== "pending");
          if (s.hours)
            credit(
              s.uid,
              -(c.get("award", target)?.amount ?? s.hours),
              "Rollback · " + s.title,
            );
          q(
            "update ships set status='pending',hours=0,feedback='' where id=?",
            target,
          );
          c.del("last", target);
          log(str("reason"));
          return;
        }
        check(
          s.status === "pending" ||
            (admin && ["admin", "fraud"].includes(s.status)),
        );
        const status = str("status"),
          hours = status === "approved" ? Number(str("hours")) : 0;
        check(
          ["approved", "changes", "rejected", "fraud", "admin"].includes(
            status,
          ),
        );
        if (status === "approved")
          check(
            hours > 0 && hours <= s.cap && Number(hours.toFixed(2)) === hours,
            "Check hours",
          );
        if (["fraud", "admin"].includes(status))
          b.feedback = "Sent for additional review.";
        if (status === "approved" && !String(b.feedback || "").trim())
          b.feedback = "Approved";
        const dip = c.get("shipsCheck", target);
        if (hours)
          check(
            dip?.status !== "checking",
            "Ships check in progress. Refresh or run Recheck Ships.",
          );
        const needsCheck =
          dip?.status === "possible" ||
          dip?.previous?.length ||
          c.get("project", target)?.check === "flagged";
        if (hours && needsCheck) {
          check(
            (dip?.version || "manual") === b.version && b.verified === "yes",
            "Confirm the credited hours are new work. Reload if the check changed.",
          );
          log("Double-dip evidence reviewed · " + (dip?.version || "manual"));
        }
        q(
          "update ships set status=?,hours=?,feedback=? where id=?",
          status,
          hours,
          str("feedback", 1000),
          target,
        );
        const amount = record(c, b, s, str, hours);
        if (hours) c.put("award", { id: target, amount });
        if (hours) credit(s.uid, amount, "Week " + s.week + " · " + s.title);
        c.enqueue(
          one("select * from users where uid=?", s.uid),
          "Week " +
            s.week +
            " review: " +
            status +
            ". See your dashboard for feedback.",
        );
        certificate(c, s.uid);
        log(status + " " + hours + "h · " + b.feedback);
        return;
      }
      check(admin);
      switch (act) {
        case "role": {
          check(owner);
          const h = str("handle"),
            key = h.includes("@") ? h.toLowerCase() : h.toUpperCase();
          check(
            /^[^\s@]+@[^\s@]+$|^U[A-Z0-9]{6,}$/.test(key) &&
              ["admin", "organiser", "reviewer", "remove"].includes(b.role),
            "Check email or Slack ID",
          );
          q("delete from roles where handle=?", key);
          if (b.role !== "remove")
            q("insert into roles values(?,?)", key, b.role);
          log(b.role, key);
          break;
        }
        case "adjust": {
          check(one("select uid from users where uid=?", target));
          const n = num("amount", -100000);
          credit(target, n, str("reason"));
          log(n + " · " + b.reason);
          break;
        }
        case "fulfill":
          throw Error("Use the fulfillment stages");
        case "item": {
          const image = String(b.image || "");
          if (
            image &&
            !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image)
          )
            link("image");
          const ref = target || id();
          q(
            "insert or replace into items values(?,?,?,?,?,?)",
            ref,
            str("name"),
            image,
            b.grand ? 1200 : num("price"),
            num("stock"),
            b.grand ? 1 : 0,
          );
          log(b.name, ref);
          break;
        }
        case "race":
          c.put("settings", {
            id: "race",
            name: String(b.name || "Review-a-thon").slice(0, 80),
          });
          q(
            "update config set race=?,finish=?",
            now,
            now + num("days", 1, 90) * day,
          );
          log(b.days + " days");
          break;
        case "start":
          check(
            owner &&
              !one("select id from ships limit 1") &&
              /^\d{4}-\d\d-\d\d$/.test(b.start) &&
              Number.isFinite(Date.parse(b.start)),
            "Start locks after first ship",
          );
          q("update config set start=?", b.start);
          log(b.start);
          break;
        default:
          check(false);
      }
    });
    return json({ ok: true });
  }
}
