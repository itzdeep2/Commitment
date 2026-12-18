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
      "users(uid text primary key,email text,slack text,ht text unique)",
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
        q("insert into items values(?,?,'',0,0,1)", id(), name);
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
      staff = admin || role === "reviewer";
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
        return go("/dashboard");
      }
      const a = data.identity;
      check(a?.id && a.primary_email, "Allow email access to sign in");
      const fresh = id();
      tx(() => {
        q(
          "insert into users(uid,email,slack) values(?,?,?) on conflict(uid) do update set email=excluded.email,slack=excluded.slack",
          String(a.id),
          a.primary_email.toLowerCase(),
          a.slack_id || "",
        );
        q("delete from sessions where sid=?", sid);
        q(
          "insert into sessions values(?,?,?,'')",
          fresh,
          String(a.id),
          now + 7 * day,
        );
      });
      return go("/dashboard", cookie("session", fresh, 604800));
    }
    const cfg = one("select * from config"),
      start = Date.parse(cfg.start),
      week = Math.floor((now - start) / (7 * day)) + 1;
    const balance = (x) =>
      one("select coalesce(sum(delta),0) n from ledger where uid=?", x).n;
    const totals = (x) =>
      one(
        "select coalesce(sum(hours),0) hours,count(case when hours>=10 then 1 end) weeks from ships where uid=? and status='approved'",
        x,
      );
    const json = (x) =>
      Response.json(x, { headers: { "Cache-Control": "private,no-store" } });
    if (p === "/api/state") {
      const result = { cfg, week, items: q("select * from items") };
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
      if (admin)
        Object.assign(result, {
          users: q("select uid,email,slack from users"),
          roles: q("select * from roles"),
          sales: q(
            "select orders.*,email from orders join users using(uid) order by at desc",
          ),
          ideas: q("select * from ideas"),
          audit: q("select * from audit order by rowid desc"),
          entries: q("select * from ledger order by at desc"),
        });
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
    if (act === "logout") {
      q("delete from sessions where sid=?", sid);
      return go("/", cookie("session", "", 0));
    }
    if (act === "ship") {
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
      const cap = Math.floor(stats.total_seconds / 3600);
      check(cap >= 1 && cap <= 168, "At least one tracked hour required");
      check(
        one(
          "insert into ships values(?,?,?,?,?,?,?,'pending',0,'') on conflict(uid,week) do update set title=excluded.title,url=excluded.url,notes=excluded.notes,cap=excluded.cap,status='pending' where ships.status='rejected' returning id",
          id(),
          uid,
          week,
          str("title"),
          link("url"),
          str("notes", 3000),
          cap,
        ),
        "Already shipped this week",
      );
      return json({ ok: true });
    }
    tx(() => {
      if (act === "idea") {
        q("insert into ideas values(?,?,?)", uid, str("idea", 500), now);
        return;
      }
      if (act === "buy") {
        const item = one("select * from items where id=?", target);
        check(
          item?.stock > 0 && balance(uid) >= item.price,
          "Unavailable or insufficient stakes",
        );
        if (item.grand)
          check(
            totals(uid).weeks === 12 &&
              !one("select id from orders where uid=? and grand=1", uid),
            "One grand prize after 12 qualifying weeks",
          );
        q("update items set stock=stock-1 where id=?", target);
        q(
          "insert into orders values(?,?,?,?,?,'pending',?)",
          id(),
          uid,
          item.name,
          item.price,
          item.grand,
          now,
        );
        credit(uid, -item.price, "Shop · " + item.name);
        return;
      }
      check(staff);
      if (act === "review" || act === "rollback") {
        const s = one("select * from ships where id=?", target);
        check(s && s.uid !== uid, "Cannot review your own ship");
        if (act === "rollback") {
          check(admin && s.status !== "pending");
          if (s.hours) credit(s.uid, -s.hours, "Rollback · " + s.title);
          q(
            "update ships set status='pending',hours=0,feedback='' where id=?",
            target,
          );
          log(str("reason"));
          return;
        }
        check(s.status === "pending" || (admin && s.status === "fraud"));
        const status = str("status"),
          hours = status === "approved" ? num("hours", 1, s.cap) : 0;
        check(["approved", "rejected", "fraud"].includes(status));
        q(
          "update ships set status=?,hours=?,feedback=? where id=?",
          status,
          hours,
          str("feedback", 1000),
          target,
        );
        if (hours) credit(s.uid, hours, "Week " + s.week + " · " + s.title);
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
              ["admin", "reviewer", "remove"].includes(b.role),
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
          check(
            one(
              "update orders set status='fulfilled' where id=? and status='pending' returning id",
              target,
            ),
          );
          log();
          break;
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
            num("price"),
            num("stock"),
            b.grand ? 1 : 0,
          );
          log(b.name, ref);
          break;
        }
        case "race":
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
