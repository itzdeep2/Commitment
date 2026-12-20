function ok(value, message = "Permission denied") {
  if (!value) throw Error(message);
  return value;
}
const uuid = () => crypto.randomUUID();
const chunk = 512 * 1024;
const types = {
  "image/png": "png",
  "image/webp": "webp",
  "image/jpeg": "jpeg",
  "video/webm": "webm",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
};
export async function media(c, r, u) {
  const { uid, staff, q, one, get, put, tx } = c;
  ok(uid);
  const id = u.pathname.split("/").pop(),
    method = r.method;
  if (method === "POST") {
    ok(r.headers.get("origin") === u.origin);
    const purpose = u.searchParams.get("kind"),
      type = r.headers.get("content-type")?.split(";")[0];
    ok(
      ["gallery", "journal", "proof"].includes(purpose) &&
        Object.hasOwn(types, type),
      "Use JPG, PNG, WebP, MP4, MOV or WebM",
    );
    const video = type.startsWith("video/");
    ok(purpose === "proof" ? staff && video : purpose !== "gallery" || !video);
    const length = Number(r.headers.get("content-length"));
    ok(
      length > 0 && length <= (video ? 48 : 6) * 1024 * 1024,
      "Maximum 48 MB per video or 6 MB per image",
    );
    const raw = await r.arrayBuffer(),
      bytes = new Uint8Array(raw);
    ok(bytes.length === length);
    const signature = Array.from(bytes.slice(0, 12), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    ok(
      {
        png: /^89504e470d0a1a0a/,
        jpeg: /^ffd8ff/,
        webp: /^52494646.{8}57454250/,
        mp4: /^.{8}66747970/,
        mov: /^.{8}66747970/,
        webm: /^1a45dfa3/,
      }[types[type]].test(signature),
      "Invalid media format",
    );
    const key = uuid();
    tx(() => {
      const used = one(
        "select coalesce(sum(json_extract(data,'$.length')),0) n from extra where kind='asset' and json_extract(data,'$.uid')=?",
        uid,
      ).n;
      ok(
        used + length <= (staff ? 2048 : 256) * 1024 * 1024,
        "Storage quota reached",
      );
      for (let i = 0; i < length; i += chunk)
        q(
          "insert into parts values(?,?,?)",
          key,
          i / chunk,
          raw.slice(i, i + chunk),
        );
      put("asset", { id: key, uid, purpose, type, length, at: Date.now() });
    });
    return Response.json({ id: key });
  }
  ok(method === "GET" || method === "HEAD");
  const file = get("asset", id);
  if (!file || !(file.purpose === "proof" ? staff : staff || file.uid === uid))
    return new Response(null, { status: 404 });
  const { length, type } = file;
  const headers = {
    "Content-Type": type,
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  let start = 0,
    end = length - 1;
  const range = r.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2]))
      return new Response(null, { status: 416 });
    start = match[1]
      ? Number(match[1])
      : Math.max(0, length - Number(match[2]));
    if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
    if (start > end)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + length },
      });
    headers["Content-Range"] = "bytes " + start + "-" + end + "/" + length;
  }
  headers["Content-Length"] = String(end - start + 1);
  let offset = start;
  const body = new ReadableStream({
    pull(out) {
      const n = Math.floor(offset / chunk),
        data = one("select bytes from parts where id=? and n=?", id, n).bytes;
      const bytes = new Uint8Array(data).subarray(
        offset % chunk,
        end + 1 - n * chunk,
      );
      out.enqueue(bytes);
      offset += bytes.length;
      if (offset > end) out.close();
    },
  });
  return new Response(method === "HEAD" ? null : body, {
    headers,
    status: range ? 206 : 200,
  });
}
export function files(c, ids, purpose) {
  ok(Array.isArray(ids) && ids.length <= 8, "Choose up to eight files");
  return ids.map((id) => {
    const f = c.get("asset", String(id));
    ok(
      f && f.uid === c.uid && f.purpose === purpose,
      "Check the uploaded file",
    );
    return { id: f.id, type: f.type };
  });
}
export function details(c, result) {
  if (c.admin) {
    result.bans = c.all("ban");
    for (const o of result.sales) o.delivery = c.get("delivery", o.id);
  }
  for (const o of result.orders) o.stage = c.get("delivery", o.id)?.stage;
  if (!c.staff) return;
  result.reports = c.all("report").filter((x) => c.admin || x.actor === c.uid);
  for (const row of result.queue) {
    row.onTeam = !!c.get("project", row.id)?.members.includes(c.uid);
    row.logs = result.extra.journals.filter(
      (j) => j.project === row.id || j.project === row.evidence?.project,
    );
    row.last = c.get("last", row.id)?.report;
    if (c.admin) row.referral = c.get("report", row.last || "")?.internal;
  }
}
export function manage(c, act, b, id, str, log) {
  const { one, get, put, del, q, admin, owner, uid } = c;
  ok(admin);
  if (act === "ban") {
    const u = ok(one("select * from users where uid=?", id));
    ok(
      id !== uid && u.email !== c.env.OWNER_EMAIL?.trim().toLowerCase(),
      "Cannot suspend this account",
    );
    ok(
      owner ||
        !one("select * from roles where handle in (?,?)", u.email, u.slack),
      "Only the owner can suspend staff",
    );
    const reason = str("reason");
    if (b.remove === "yes") del("ban", id);
    else {
      put("ban", { id, reason, at: Date.now() });
      q("delete from sessions where uid=?", id);
      for (const claim of c.all("claim"))
        if (claim.uid === id) del("claim", claim.id);
    }
    log((b.remove === "yes" ? "Restored · " : "Suspended · ") + reason);
  } else if (act === "spot") {
    const report = ok(get("report", id));
    const score = Number(str("score"));
    ok(
      report.actor !== uid &&
        Number.isInteger(score) &&
        score >= 0 &&
        score <= 10,
      "Score another reviewer from 0 to 10",
    );
    put("report", {
      ...report,
      spot: {
        score,
        feedback: str("feedback", 1500),
        at: Date.now(),
        by: c.user.email,
      },
    });
    log("Spot check " + score + "/10");
  } else if (act === "delivery") {
    const order = ok(
      one("select * from orders where id=? and status='pending'", id),
    );
    const v = get("delivery", id) || { id, stage: "pending", events: [] };
    const stages = {
      pending: ["confirmed"],
      confirmed: ["processing"],
      processing: ["shipped", "fulfilled"],
      shipped: ["delivered"],
      delivered: ["fulfilled"],
    };
    const stage = str("stage");
    ok(stages[v.stage]?.includes(stage), "Refresh the order before moving it");
    if (stage === "shipped")
      ok(get("purchase", id)?.shipments?.length, "Add tracking first");
    if (stage === "fulfilled") {
      if (v.stage === "processing")
        ok(
          b.digital === "yes" && !get("purchase", id)?.shipments?.length,
          "Confirm digital delivery",
        );
      q("update orders set status='fulfilled' where id=?", order.id);
    }
    put("delivery", {
      id,
      stage,
      events: [
        ...v.events,
        {
          stage,
          by: c.user.email,
          at: Date.now(),
          note: String(b.note || "").slice(0, 500),
        },
      ],
    });
    log(stage);
  }
}
export function record(c, b, s, str, hours) {
  const status = b.status,
    approved = status === "approved";
  const video = b.video ? files(c, [b.video], "proof")[0] : null;
  const internal = String(b.internal || "")
    .trim()
    .slice(0, 2000);
  const technical = approved ? str("technical", 3000) : "";
  const justification = approved ? str("justification", 3000) : "";
  if (approved) {
    ok(video, "Upload a test recording");
    ok(
      technical.length >= 30 && justification.length >= 80,
      "Add technical details (30+) and justification (80+)",
    );
  }
  if (["admin", "fraud"].includes(status)) ok(internal, "Explain the referral");
  const factor = approved ? Number(b.factor ?? 1) : 1;
  ok([1, 1.1, 1.2, 1.25, 1.5].includes(factor), "Invalid multiplier");
  const deduction = approved ? Number(b.deduction || 0) : 0;
  ok(
    Number.isFinite(deduction) && deduction >= 0 && deduction <= hours,
    "Check the reward deduction",
  );
  const amount = Math.floor((hours - deduction) * 10 * factor + 1e-7);
  const report = {
    id: uuid(),
    ship: s.id,
    attempt: c.get("evidence", s.id)?.attempt || 1,
    title: s.title,
    week: s.week,
    cap: s.cap,
    url: s.url,
    actor: c.uid,
    email: c.user.email,
    status,
    video,
    technical,
    justification,
    internal,
    feedback: String(b.feedback || "").slice(0, 1000),
    update: String(b.update || "").slice(0, 1000),
    hours,
    amount,
    factor,
    deduction,
    pasted: b.pasted === "yes",
    macro: String(b.macro || "").slice(0, 50),
    at: Date.now(),
  };
  c.put("report", report);
  c.put("last", { id: s.id, report: report.id });
  return amount;
}
