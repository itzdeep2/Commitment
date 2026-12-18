const $ = (s) => document.querySelector(s),
  page = location.pathname.slice(1),
  esc = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
const map = (a, f) => a.map(f).join("") || "<p>Nothing here yet.</p>",
  panel = (s) => `<article class=panel>${s}</article>`;
const field = (k, title = k, type = "text", v = "", extra = "required") =>
  `<label>${title}<input name="${k}" type="${type}" value="${esc(v)}" ${extra}></label>`;
const form = (act, body, label, id = "") =>
  `<form data-action="${act}" data-id="${esc(id)}">${body}<button>${label}</button></form>`;
const choice = (k, a) =>
  `<label>${k}<select name="${k}">${a.map((v) => `<option>${v}</option>`).join("")}</select></label>`;
const when = (n) => new Date(n).toLocaleString();
let d, m, timer;
function notice(msg) {
  $("#toast").textContent = msg;
  $("#toast").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").hidden = true), 5000);
}
async function load() {
  const r = await fetch("/api/state");
  d = await r.json();
  if (!r.ok) throw Error(d.error);
  m = d.me;
  if (m) {
    $("#login").href = "/dashboard";
    $("#login").textContent = "Dashboard";
  }
  if (!page) return;
  if (
    (page === "admin" && m?.role !== "admin") ||
    (page === "reviewer" && !m?.role) ||
    (!m && page !== "shop")
  )
    return location.replace("/");
  $("#home").hidden = true;
  $("#app").hidden = false;
  $("#app").innerHTML =
    `<div class=row><a href="/">← Home</a>${m ? `<a href="/dashboard">${esc(m.email)}</a> · ${m.balance} stakes ${m.role ? '<a href="/reviewer">Reviews</a>' : ""}${m.role === "admin" ? '<a href="/admin">Admin</a>' : ""}${form("logout", "", "Sign out")}` : ""}</div>` +
    ({ dashboard, shop, admin, reviewer: reviews }[page] || shop)();
}
function ship(s) {
  return `<span class=pill>Week ${s.week} · ${s.status}</span><h3>${esc(s.title)}</h3><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">Open project ↗</a><p class=note>${esc(s.notes)}</p><p>${s.cap}h tracked across all projects · ${s.hours}h approved</p><p>${esc(s.feedback)}</p>`;
}
const history = (rows) =>
  map(
    rows,
    (x) =>
      `<p>${when(x.at)} · ${x.delta > 0 ? "+" : ""}${x.delta} · ${esc(x.reason)}</p>`,
  );
function dashboard() {
  const active = d.week > 0 && d.week <= 12,
    submitted = d.ships.some(
      (x) => x.week === d.week && x.status !== "rejected",
    );
  return `<h1>My commitment</h1><h3>${m.weeks}/12 qualifying weeks · ${m.hours} approved hours</h3>
 <p>${m.hours >= 45 ? "Certificate of Dedication eligible" : 45 - m.hours + " hours until certificate eligibility"} · <a href="/shop">Spend stakes →</a></p>
 ${panel(`<h2>${active ? "Week " + d.week : d.week > 12 ? "Event ended" : d.cfg.start ? "Starts " + d.cfg.start + " UTC" : "Waiting for kickoff"}</h2>
 <p>${m.linked ? "Hackatime connected." : "Hackatime is optional until you ship."} <a href="/auth/hackatime/start">${m.linked ? "Reconnect" : "Connect Hackatime"} ↗</a></p>
 ${submitted ? "Weekly update received." : active && m.linked ? form("ship", field("title", "Project") + field("url", "Public project link", "url") + "<label>What changed? Include Hackatime project names and hours.<textarea name=notes required maxlength=3000></textarea></label>", "Ship update") : ""}`)}
 <h2>My ships</h2>${map(d.ships, (s) => panel(ship(s)))}<h2>Stake history</h2>${history(d.ledger)}<h2>Orders</h2>${map(d.orders, (o) => `<p>${esc(o.name)} · ${o.price} stakes · ${o.status}</p>`)}`;
}
function shop() {
  return `<h1>Prize shop</h1><p>Choose one grand prize after 12 qualifying weeks. Stock opens when funding is confirmed.</p>
<div class=grid>${map(d.items, (i) =>
    panel(`${i.image ? `<img class=product src="${esc(i.image)}" alt="">` : `<img class="product icon" alt="" src="/${i.name === "iPad" ? "tablet" : i.name === "Nintendo Switch" ? "gamepad-2" : i.grand ? "laptop" : "gift"}.svg">`}
<h3>${esc(i.name)}</h3>${i.grand ? "<span class=pill>Grand prize</span> " : ""}${i.price} stakes · ${i.stock ? i.stock + " left" : "Unavailable"}
${i.stock && m ? form("buy", "", "Redeem", i.id) : ""}`),
  )}</div>
${panel(`<h2>What should we add?</h2>${m ? form("idea", field("idea", "Prize suggestion"), "Send idea") : '<a href="/auth/hackclub/start">Sign in to suggest a prize or redeem →</a>'}`)}`;
}
function review(s) {
  const can = s.uid !== m.uid;
  return panel(
    ship(s) +
      `<small>Maker · ${esc(s.uid)}</small>` +
      (can && ["pending", "fraud"].includes(s.status)
        ? form(
            "review",
            choice("status", ["approved", "rejected", "fraud"]) +
              field(
                "hours",
                "Hours to credit",
                "number",
                Math.min(10, s.cap),
                "min=0 max=" + s.cap,
              ) +
              field("feedback", "Feedback visible to maker"),
            "Record decision",
            s.id,
          )
        : "") +
      (can && m.role === "admin" && s.status !== "pending"
        ? form("rollback", field("reason", "Reason"), "Roll back", s.id)
        : ""),
  );
}
function reviews() {
  return `<h1>Review desk</h1>${d.cfg.finish ? panel(`<h3>Review-a-thon · ${Date.now() > d.cfg.finish ? "Ended" : "Ends"} ${when(d.cfg.finish)}</h3>${map(d.scores, (x) => `<p>${esc(x.actor.split("@")[0])} · ${x.n} ships</p>`)}`) : ""}<p>Check the linked work before awarding hours. Tracked time includes unrelated projects. Send suspicious submissions to fraud review.</p>${map(
    d.queue.filter((s) => s.status === "pending" || s.status === "fraud"),
    review,
  )}`;
}
function item(i = {}) {
  return `<details><summary>${esc(i.name || "+ Add a reward")}</summary>${form("item", field("name", "Name", "text", i.name) + field("price", "Stakes", "number", i.price ?? 0) + field("stock", "Stock", "number", i.stock ?? 0) + field("image", "Image URL or saved data", "text", i.image, "") + field("photo", "Or upload a picture", "file", "", 'accept="image/png,image/jpeg,image/webp"') + `<label>Grand prize<input type=checkbox name=grand ${i.grand ? "checked" : ""}></label>`, "Save item", i.id)}</details>`;
}
function admin() {
  return `<h1>Event office</h1>
<div class=row>${["People", "Staff", "Shop", "Orders", "Decisions"].map((x) => `<a href="#${x}">${x}</a>`).join("")}</div>
${panel(`<h2>Schedule</h2>Kickoff · ${d.cfg.start || "Not set"} UTC${m.owner ? form("start", field("start", "First day (UTC)", "date", d.cfg.start), "Set kickoff") : ""}${form("race", field("days", "Review-a-thon days", "number", 7), "Start new review-a-thon")}<a href="/reviewer">Queue and standings →</a>`)}
<h2 id=People>People & projects</h2><input id=search placeholder="Search email, Slack ID or account ID" aria-label="Search people">
${map(
  d.users,
  (u) =>
    `<details data-person="${esc([u.email, u.slack, u.uid].join(" ").toLowerCase())}"><summary>${esc(u.email)} · ${esc(u.slack)} · ${d.entries.filter((x) => x.uid === u.uid).reduce((a, x) => a + x.delta, 0)} stakes</summary>${form("adjust", field("amount", "Signed stake change", "number") + field("reason", "Reason"), "Adjust", u.uid)}${history(d.entries.filter((x) => x.uid === u.uid))}${map(
      d.queue.filter((s) => s.uid === u.uid),
      review,
    )}</details>`,
)}
<h2 id=Staff>Staff</h2>${m.owner ? form("role", field("handle", "Email or Slack ID") + choice("role", ["reviewer", "admin", "remove"]), "Update role") : ""}${map(d.roles, (x) => `<p>${esc(x.handle)} · ${x.role}</p>`)}
<h2 id=Shop>Inventory</h2>${item()}${map(d.items, item)}<h3>Suggestions</h3>${map(d.ideas, (x) => `<p>${esc(x.idea)}</p>`)}
<h2 id=Orders>Orders</h2>${map(d.sales, (x) => panel(`${esc(x.email)} · ${esc(x.name)} · ${x.price} stakes · ${when(x.at)} · ${x.status}${x.status === "pending" ? form("fulfill", "", "Mark fulfilled", x.id) : ""}`))}
<h2 id=Decisions>Staff activity</h2>${map(d.audit, (x) => `<p>${when(x.at)} · ${esc(x.actor)} · ${x.action} · ${esc(x.target)} · ${esc(x.detail)}</p>`)}`;
}
document.addEventListener("input", (e) => {
  if (e.target.id === "search")
    document
      .querySelectorAll("[data-person]")
      .forEach(
        (el) =>
          (el.hidden = !el.dataset.person.includes(
            e.target.value.toLowerCase(),
          )),
      );
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target,
    a = f.dataset.action,
    b = Object.fromEntries(new FormData(f));
  if (
    ["buy", "rollback", "fulfill", "race", "review", "adjust", "role"].includes(
      a,
    ) &&
    !confirm(f.querySelector("button").textContent + "?")
  )
    return;
  f.querySelector("button").disabled = true;
  try {
    if (b.photo?.size) {
      const img = await createImageBitmap(b.photo),
        c = document.createElement("canvas"),
        scale = Math.min(1, 540 / Math.max(img.width, img.height));
      c.width = img.width * scale;
      c.height = img.height * scale;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      b.image = c.toDataURL("image/webp", 0.8);
    }
    delete b.photo;
    const r = await fetch("/api/" + a, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...b, id: f.dataset.id }),
    });
    if (!r.ok) throw Error((await r.json()).error);
    if (a === "logout") return location.assign("/");
    await load();
    notice("Saved ✓");
  } catch (err) {
    notice(err.message);
  } finally {
    f.querySelector("button").disabled = false;
  }
});
load().catch((e) => notice(e.message));
