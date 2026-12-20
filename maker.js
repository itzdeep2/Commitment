import { files } from "./desk.js";
import qr from "./qrcode.mjs";
import { ok, uuid } from "./ops.js";
export async function sync(c, token) {
  const r = await fetch(
    "https://hackatime.hackclub.com/api/v1/authenticated/projects",
    { headers: { Authorization: "Bearer " + token }, redirect: "manual" },
  );
  ok(r.ok, "Hackatime sync failed. Try reconnecting.");
  const data = await r.json();
  ok(Array.isArray(data.projects), "Unexpected project response");
  const projects = data.projects
    .filter(
      (x) =>
        typeof x.name === "string" && x.name && Number(x.total_seconds) >= 0,
    )
    .map((x) => ({ name: x.name, seconds: Number(x.total_seconds) }));
  c.put("htList", { id: c.uid, at: Date.now(), projects });
}
export function certificate(c, uid) {
  const hours = c.one(
    "select round(coalesce(sum(hours),0),2) n from ships where uid=? and status='approved'",
    uid,
  ).n;
  const profile = c.get("dedication", uid);
  if (!profile) return null;
  if (hours >= 40 && !profile.code) {
    profile.code = "CM-" + uuid().replaceAll("-", "").toUpperCase();
    profile.issued = Date.now();
    c.put("dedication", profile);
    c.put("verification", { id: profile.code, uid });
  }
  return { ...profile, valid: hours >= 40 };
}
export function verify(c, u) {
  const key = u.pathname.slice(8),
    ref = c.get("verification", key);
  if (!ref) return new Response("Unknown certificate code", { status: 404 });
  const record = certificate(c, ref.uid);
  if (!record?.valid || record.code !== key)
    return new Response("This certificate is no longer valid.", {
      status: 410,
      headers: { "Cache-Control": "no-store" },
    });
  const name = record.name
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const url = u.origin + "/verify/" + key;
  const q = qr(0, "M");
  q.addData(url);
  q.make();
  return new Response(
    `<!doctype html><html lang="en"><meta charset=utf-8><title>Commitment · Certificate of Dedication</title><meta name=viewport content="width=device-width,initial-scale=1">
 <link rel="stylesheet" href="/certificate.css"><main><header><div><strong>Commitment</strong><small>COMMUNITY YSWS &nbsp; / &nbsp; VERIFIED</small></div><div class="code">${q.createSvgTag(3, 12)}<a href="${url}">${url}</a></div></header>
 <section><em>Certificate of Dedication</em><h1>${name}</h1><p>Recognised for completing at least <b>40 reviewer-approved hours</b> of project work in Commitment, a community-led programme for teen makers.</p></section>
 <footer><div>Issued on <b>${new Date(record.issued).toISOString().slice(0, 10)}</b><br>${key}</div><div>Issued by <b>Commitment</b><br>Recipient name supplied by the maker</div></footer></main>
 <nav><a href="/">Commitment</a> · To save a PDF, choose Print → Save as PDF. Verify the current name and status at the address above.</nav></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'self'; font-src 'self'; frame-ancestors 'none'",
      },
    },
  );
}
export function makerState(c) {
  const { uid, all, get, staff, admin, one, q } = c;
  return {
    open: !!get("settings", "ships")?.open,
    builds: q(
      "select data from extra where kind='build' and json_extract(data,'$.uid')=?",
      uid,
    ).map((x) => JSON.parse(x.data)),
    ht: get("htList", uid),
    cert: certificate(c, uid),
    claims: staff ? all("claim") : [],
    raceName: get("settings", "race")?.name,
    decisions: staff
      ? q(
          "select rowid as seq,* from audit where action in ('review','rollback','ops/journalReview') " +
            (admin ? "" : "and actor=?") +
            " order by rowid desc",
          ...(admin ? [] : [c.user.email]),
        )
      : [],
  };
}
export function change(c, b, str, log) {
  const { uid, user, get, put, one, staff, admin, del } = c;
  const key = String(b.id || "");
  switch (b.mode) {
    case "invite": {
      ok(admin);
      const email = str("email").toLowerCase();
      ok(
        !one("select uid from users where email=?", email),
        "Already registered",
      );
      put("invite", { id: email });
      log("Pre-registered", email);
      return;
    }
    case "assist": {
      ok(admin && one("select uid from users where uid=?", str("person")));
      const id = uuid();
      put("build", {
        id,
        uid: b.person,
        title: str("title", 100),
        description: str("description", 2000),
        sources: [],
        image: "",
      });
      log("Created draft for " + b.person, id);
      return;
    }
    case "name": {
      const name = str("name", 64).replace(/\s+/g, " ");
      ok(
        /^[\p{L}\p{M} .’'-]+$/u.test(name) && /\p{L}/u.test(name),
        "Enter a name using letters",
      );
      const old = get("dedication", uid);
      if (old?.name === name) return;
      ok(!old || old.changes < 3, "Name change limit reached");
      put("dedication", {
        ...old,
        id: uid,
        name,
        changes: old ? old.changes + 1 : 0,
      });
      certificate(c, uid);
      return;
    }
    case "build": {
      const claims = b.sources || [],
        prev = get("build", key);
      ok(!key || prev?.uid === uid);
      ok(
        Array.isArray(claims) &&
          claims.every((v) =>
            get("htList", uid)?.projects.some((p) => p.name === v),
          ),
        "Refresh your project list",
      );
      const image = b.remove ? "" : String(b.image || prev?.image || "");
      ok(
        !image ||
          /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(image),
        "Choose a PNG, JPG or WebP file",
      );
      const ref = key || uuid();
      put("build", {
        id: ref,
        uid,
        title: str("title", 100),
        description: str("description", 2000),
        image,
        gallery: files(c, b.assets || [], "gallery"),
        sources: [...new Set(claims)],
      });
      return ref;
    }
    case "claim":
    case "release": {
      const s = one("select * from ships where id=? and status='pending'", key);
      ok(
        staff &&
          s &&
          s.uid !== uid &&
          !get("project", key)?.members.includes(uid),
      );
      const v = get("claim", key);
      if (b.mode === "release") {
        ok(admin || v?.uid === uid);
        del("claim", key);
      } else {
        ok(
          !v &&
            !c
              .all("batch")
              .some(
                (x) =>
                  !x.closed && x.ids.includes(key) && x.assignee !== user.email,
              ),
          "Already assigned",
        );
        put("claim", { id: key, uid, at: Date.now() });
      }
      log(b.mode);
      return;
    }
    case "gate":
      ok(admin);
      put("settings", { id: "ships", open: b.open === "yes" });
      log("Submissions " + b.open);
      return;
    case "stopRace":
      ok(admin);
      c.q("update config set finish=?", Date.now());
      log("Competition ended");
      return;
    default:
      throw Error("Unknown action");
  }
}
