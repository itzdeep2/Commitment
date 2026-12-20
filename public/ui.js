const hidden = (name, value) =>
  `<input type=hidden name="${name}" value="${esc(value)}">`;
const action = (mode, body, label, id) =>
  form("maker", hidden("mode", mode) + body, label, id);
const hours = (n) => (n / 3600).toFixed(2) + " h";
const upload = () =>
  field(
    "photo",
    "Upload image",
    "file",
    "",
    'accept="image/png,image/jpeg,image/webp"',
  ) + '<img class=thumb hidden alt="Selected image preview">';
function buildEditor(p = {}) {
  const sources = d.maker.ht?.projects || [];
  return action(
    "build",
    field("title", "Project name", "text", p.title) +
      `<label>Description<textarea name=description maxlength=2000 required>${esc(p.description)}</textarea></label>` +
      "<b>Project cover</b>" +
      upload() +
      (p.image
        ? "<label class=pick><input type=checkbox name=remove>Remove cover</label>"
        : "") +
      (p.gallery || [])
        .map(
          (x) =>
            `<label class=pick><input type=checkbox checked name=keep value="${x.id}">Keep ${previews([x])}</label>`,
        )
        .join("") +
      picker("gallery") +
      `<a href="/auth/hackatime/start">${m.linked ? "Reconnect" : "Connect"} Hackatime ↗</a><fieldset><legend>Hackatime projects · select all that apply</legend>${sources.length ? sources.map((v) => `<label class=pick><input type=checkbox name=source value="${esc(v.name)}" ${p.sources?.includes(v.name) ? "checked" : ""}>${esc(v.name)} <strong>${hours(v.seconds)}</strong></label>`).join("") : "Connect Hackatime to link activity. You can save a project now."}</fieldset>`,
    "Save project",
    p.id,
  );
}
function certificatePanel() {
  const cert = d.maker.cert,
    remaining = 40 - m.hours;
  return panel(`<div class=scribble>Certificate of Dedication</div>
 <p>${remaining > 0 ? remaining + " more approved hours needed." : "You reached 40 approved hours."} Tracked time and shop spending don’t change this total.</p>
 ${cert?.valid ? `<h3>${esc(cert.name)}</h3><a class=btn target="_blank" href="/verify/${cert.code}">View certificate & print ↗</a>` : ""}
 <details><summary>${cert ? "Edit certificate name · " + (3 - cert.changes) + " changes left" : "Set your certificate name"}</summary><p>Your chosen name becomes public to anyone with the verification link once you qualify. You can change it three times after saving.</p>
 ${cert?.changes === 3 ? "No name changes left." : action("name", field("name", "Name for certificate", "text", cert?.name), "Save public name")}</details>`);
}
function studio() {
  const { ht, builds, syncFailed } = d.maker;
  const source = ht?.projects || [];
  return `<div class="row split"><h2>My projects</h2><a class=btn href="/projects/new">＋ New project</a></div>
 ${panel(`<div class="row split"><b>Hackatime</b><a href="/auth/hackatime/start">${m.linked ? "Reconnect" : "Connect Hackatime"} ↗</a></div>
 ${syncFailed ? "<p>Sync failed. Showing the last saved list. Try refresh or reconnect.</p>" : ""}
 ${m.linked ? form("refresh", "", "Refresh hours") : "<p>Optional until you submit a project.</p>"}
 ${ht ? `<details open><summary>${source.length} projects · lifetime totals · updated ${when(ht.at)}</summary>${map(source, (x) => `<div class="row split"><span>${esc(x.name)}</span><strong>${hours(x.seconds)}</strong></div>`)}</details>` : ""}`)}
 <div class=builds>${builds
   .map((v) =>
     panel(`${v.image ? `<img class=product src="${esc(v.image)}" alt="">` : ""}<h3><a href="/projects/${v.id}">${esc(v.title)}</a></h3><p class=note>${esc(v.description)}</p>
 <p>${esc(v.sources.join(", ") || "No linked activity")} · ${hours(source.filter((x) => v.sources.includes(x.name)).reduce((sum, x) => sum + x.seconds, 0))} lifetime</p>
 ${submission(v.id).summary}<div class=row><a href="/projects/${v.id}">Edit</a><a href="/projects/${v.id}#journal">Devlogs</a><a class=btn href="/projects/${v.id}#submit">${submission(v.id).cta}</a></div>`),
   )
   .join("")}</div>
 ${certificatePanel()}`;
}
function activity(rows) {
  return map(rows, (x) => {
    const s = d.queue.find((v) => v.id === x.target);
    return `<details data-match="${esc([x.actor, x.target, x.detail, s?.title, x.action].join(" "))}"><summary>${esc(s?.title || x.target)} · ${esc(x.action)} · ${esc(x.actor)} · ${when(x.at)}</summary><p class=note>${esc(x.detail)}</p>${s && m.role === "admin" && s.status !== "pending" && x.action === "review" && d.maker.decisions.find((y) => y.target === s.id)?.seq === x.seq ? form("rollback", field("reason", "Reason"), "Roll back decision", s.id) : ""}</details>`;
  });
}
function metrics() {
  return `<div class=meters>${[
    ["Makers", d.users.length],
    ["In review", d.queue.filter((x) => x.status === "pending").length],
    ["Escalations", d.queue.filter((x) => ["admin","fraud"].includes(x.status)).length],
    ["To fulfill", d.sales.filter((x) => x.status === "pending").length],
  ]
    .map(([label, n]) => `<div><b>${n}</b><br>${label}</div>`)
    .join("")}</div>
 <div class=row><button data-popup=item>＋ Add item</button><button data-popup=person>＋ Add maker</button><button data-popup=project>＋ Add project</button><button data-popup=order>＋ Record order</button></div>
 ${m.role === "admin" ? action("gate", hidden("open", d.maker.open ? "no" : "yes"), d.maker.open ? "Close submissions" : "Open submissions") : ""}`;
}
function popup(kind, id) {
  const users = () =>
    selectId(
      "person",
      "Maker",
      d.users.map((x) => [x.uid, x.email]),
    );
  const body =
    kind === "build"
      ? buildEditor(d.maker.builds.find((v) => v.id === id))
      : kind === "item"
        ? item(d.extra.inventory.find((i) => i.id === id))
        : kind === "person"
          ? action(
              "invite",
              field("email", "Maker email", "email"),
              "Pre-register maker",
            )
          : kind === "project"
            ? action(
                "assist",
                users() +
                  field("title", "Project name") +
                  area("description", "Description"),
                "Create draft",
              )
            : action(
                "order",
                users() +
                  selectId(
                    "item",
                    "Available item",
                    d.extra.inventory
                      .filter((i) => i.stock)
                      .map((x) => [x.id, x.name]),
                  ) +
                  field("reason", "Maker request reference"),
                "Charge stakes and order",
              );
  const el = document.createElement("dialog");
  el.className = "editor";
  el.innerHTML = `<button class=close aria-label=Close>×</button><h2>${{ build: "Project", item: "Shop item", person: "Pre-register for first sign-in", order: "Order for a maker", project: "Project for a maker" }[kind]}</h2>${body}`;
  document.body.append(el);
  el.querySelector(".close").onclick = () => el.close();
  el.onclose = () => el.remove();
  el.showModal();
}
document.addEventListener("click", (e) => {
  const { popup: kind, ref, log } = e.target.dataset;
  if (kind) popup(kind, ref);
  if (log) $("#journal select").value = log;
});
document.addEventListener("change", (e) => {
  if (e.target.name === "photo" && e.target.files.length) {
    const thumb = e.target.form.querySelector(".thumb");
    thumb.src = URL.createObjectURL(e.target.files[0]);
    thumb.hidden = false;
  }
});

function opsNav() {
  if (
    !m?.role ||
    page.startsWith("projects/") ||
    page === "dashboard" ||
    page === "shop"
  )
    return "";
  const links = {
    reviewer: "Queue",
    journals: "Journals",
    batches: "Batches",
  };
  if (m.role !== "reviewer")
    Object.assign(links, { projects: "Project tools", slack: "Slack DMs" });
  if (m.role === "admin")
    Object.assign(links, {
      people: "People & roles",
      decisions: "Decisions & checks",
      inventory: "Inventory",
      orders: "Fulfillment",
      audit: "Ledger & audit",
      mcp: "MCP",
      operations: "Shop tools",
      ...(m.owner ? { budget: "Budget" } : {}),
    });
  return `<div class=ops>${Object.entries(links)
    .map(
      ([k, label]) =>
        `<a href="/${k === "reviewer" ? k : "admin/" + k}" class="${page.endsWith(k) ? "here" : ""}">${label}</a>`,
    )
    .join("")}</div>`;
}
const selectId = (k, label, rows) =>
  `<label>${label}<select name="${k}" required>${rows.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join("")}</select></label>`;
const area = (k, label) =>
  `<label>${label}<textarea name="${k}" required></textarea></label>`;
function journal(j) {
  return panel(
    `${previews(j.media)}<b>${esc(j.title)}</b> · ${when(j.at)} · ${j.status}<p class=note>${esc(j.body)}</p>${j.images.map((v, i) => `<a href="${esc(v)}" target="_blank" rel="noreferrer">Image ${i + 1} ↗</a> `).join("")}<p>${esc(j.feedback)}</p>${m.role && j.uid !== m.uid && j.status === "pending" ? form("ops/journalReview", choice("status", ["approved", "rejected", "fraud"]) + field("feedback", "Feedback"), "Review journal", j.id) : ""}`,
  );
}
function diary() {
  const x = d.extra;
  return `<h3>Slack preferences</h3>${x.stopped ? "Outreach permanently disabled." : form("ops/stop", "", "Permanently stop welcome and campaign DMs")}<small>Review results are still sent when Slack is enabled.</small>`;
}
function batches() {
  const x = d.extra;
  return `<h1>Batches</h1>${
    m.role === "reviewer"
      ? ""
      : panel(
          `<h3>Assign pending work</h3>${form(
            "ops/batch",
            field("name", "Batch name") +
              field("assignee", "Reviewer email", "email") +
              `<div class=list>${map(
                d.queue.filter((s) => s.status === "pending"),
                (s) =>
                  `<label><input type=checkbox name=pick value="${s.id}"> ${esc(s.title)} · week ${s.week}</label>`,
              )}</div>`,
            "Assign batch",
          )}`,
        )
  }
 ${map(x.batches, (v) =>
   panel(
     `<h3>${esc(v.name)} · ${v.closed ? "Closed" : "Active"}</h3>${esc(v.assignee)} · ${v.ids.length} submissions${!v.closed && m.role !== "reviewer" ? form("ops/closeBatch", "", "Close batch", v.id) : ""}${
       !v.closed
         ? map(
             d.queue.filter(
               (s) => s.status === "pending" && v.ids.includes(s.id),
             ),
             review,
           )
         : ""
     }`,
   ),
 )}`;
}
function projects() {
  const x = d.extra;
  return `<h1>Project tools</h1><input id=lookup placeholder="Search project ID, title, user ID, email or Slack ID">
 <h2>Projects</h2>${map(d.queue, (s) => {
   const p = x.projects.find((v) => v.id === s.id);
   return `<details data-match="${esc(s.id + " " + s.title + " " + s.uid)}"><summary>${esc(s.title)} · ${esc(p?.check || "unchecked")}</summary>Project ${s.id} · owner ${esc(s.uid)}
 ${ship(s)}${checkPanel(s)}${form("ops/team", field("members", "Member IDs, comma separated", "text", p?.members.join(", ") || s.uid, "") + choice("check", [...new Set([p?.check || "unchecked", "unchecked", "clear", "flagged"])]) + field("notes", "Double-dip evidence", "text", p?.notes, ""), "Save project", s.id)}</details>`;
 })}
 <h2>People</h2>${map(d.directory, (u) => `<details data-match="${esc([u.email, u.uid, u.slack].join(" "))}"><summary>${esc(u.email)}</summary>${esc(u.uid)} · ${esc(u.slack)} ${m.role === "admin" ? `<button data-export="${esc(u.uid)}">Export stake ledger</button>` : ""}</details>`)}`;
}
function outreach() {
  const x = d.extra;
  return `<h1>Slack DMs</h1>${x.enabled ? "Delivery runs every 15 minutes." : panel("Outreach is off. Configure the four Slack settings in the setup guide.")}
 <p>Use {name} for the Slack ID and {stakes} for the current balance. Opt-outs are permanent except for review results.</p>
 ${x.enabled ? form("ops/campaign", field("name", "Campaign name") + choice("audience", ["never started", "shipped", "all", "individual"]) + field("slack", "Individual Slack ID", "text", "", "") + area("body", "Message"), "Queue DMs") : ""}
 ${map(x.campaigns, (v) => panel(`<b>${esc(v.name)}</b> · ${esc(v.audience)} · ${when(v.at)}<p>${esc(v.body)}</p>${esc(JSON.stringify(v.counts))}${v.stopped ? " Stopped" : form("ops/halt", "", "Stop campaign", v.id)}`))}`;
}
function agents() {
  const base = location.origin;
  return `<h1>Connect an agent</h1><p>Use Streamable HTTP. Register the client callback in MCP_REDIRECTS first. Start with whoami and read before changing anything.</p>
 <pre>${esc("claude mcp add commitment --transport http " + base + "/api/mcp")}\n${esc(JSON.stringify({ mcpServers: { commitment: { type: "http", url: base + "/api/mcp" } } }, null, 2))}</pre>
 ${["/api/mcp", "/.well-known/oauth-protected-resource/api/mcp", "/.well-known/oauth-authorization-server", "/oauth/authorize", "/api/oauth/token"].map((path) => `<p><code>${esc(base + path)}</code></p>`).join("")}
 <h2>Manual access</h2>${form("ops/mint", field("name", "Token name") + field("days", "Days (1–90)", "number", 30) + "<label>Allow admin:write<input type=checkbox name=write></label>", "Mint token")}
 ${map(d.extra.tokens, (t) => panel(`${esc(t.name)} · ${esc(t.uid)} · ${t.write ? "read + write" : "read"} · expires ${when(t.expires)}${form("ops/revoke", "", "Revoke", t.id)}`))}`;
}
function consent() {
  const b = new URLSearchParams(location.search);
  if (!m)
    return panel(
      '<h2>Connect Commitment</h2><a href="/auth/hackclub/start" id=resume>Sign in with Hack Club →</a>',
    );
  if (m.role !== "admin") return "Administrator access required.";
  return panel(`<h2>Allow this agent?</h2><p>Callback: <code>${esc(b.get("redirect_uri"))}</code></p><p>Client: ${esc(b.get("client_id"))}</p>Approving grants access to maker contact details, projects and orders${m.owner ? " and budget information" : ""}. Only approve a client you trust.
 ${form("oauth/approve", b.get("scope")?.split(" ").includes("admin:write") ? "<label>Allow shop changes and permitted owner actions<input type=checkbox name=write></label>" : "", "Approve access")}<a href="/">Cancel</a>`);
}
function consoleTools(budget) {
  const list = budget
    ? "get_budget_overview list_budget_entries add_budget_entry set_budget_entry_category set_budget_entry_excluded delete_manual_budget_entry set_budget_order_excluded sync_budget"
    : "list_shop_items list_shop_orders list_shop_pricing list_shop_categories get_shop_order list_passport_orders get_passport_order update_shop_item set_shop_item_active set_shop_item_pinned set_shop_item_region_price set_shop_item_region_prices set_shop_item_region_cost set_shop_item_cost bulk_update_shop_prices rename_shop_category adjust_shop_item_stock" +
      (m.owner ? " delete_shop_item refund_shop_order" : "");
  return `<h1>${budget ? "Budget" : "Shop tools"}</h1>${budget ? panel(`Manual and imported entries · $${(d.extra.budget.manualAndSyncedCents / 100).toFixed(2)}<br>Orders · $${(d.extra.budget.orderCents / 100).toFixed(2)}<br>Missing costs · ${d.extra.budget.flagged.length}`) : map(d.extra.inventory, (i) => `<p>${esc(i.name)} · ${i.id} · ${i.active === false ? "Hidden" : "Visible"} · ${i.stock} left</p>`)}
 ${panel(`<h3>Run operation</h3><p>${budget ? 'Example: {"dollars":25,"category":"shipping"}' : 'Example: {"id":"item-id","region":"in","price":20}'}</p>${form("ops/tool", choice("tool", list.split(" ")) + "<label>JSON arguments<textarea name=args>{}</textarea></label>", "Run")}`)}`;
}
document.addEventListener("input", (e) => {
  if (e.target.id === "lookup")
    document
      .querySelectorAll("[data-match]")
      .forEach(
        (v) =>
          (v.hidden = !v.dataset.match
            .toLowerCase()
            .includes(e.target.value.toLowerCase())),
      );
});
document.addEventListener("click", (e) => {
  if (e.target.id === "resume")
    sessionStorage.setItem("resume", location.search);
  const uid = e.target.dataset.export;
  if (!uid) return;
  const csv = [
    "at,amount,reason",
    ...d.entries
      .filter((x) => x.uid === uid)
      .map((x) =>
        [
          new Date(x.at).toISOString(),
          x.delta,
          "\"'" + x.reason.replaceAll('"', '""') + '"',
        ].join(","),
      ),
  ].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "stakes.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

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
  if (page === "dashboard" && m && sessionStorage.getItem("resume")) {
    const search = sessionStorage.getItem("resume");
    sessionStorage.removeItem("resume");
    return location.replace("/oauth/authorize" + search);
  }
  if (page === "oauth/authorize") {
    $("#home").hidden = true;
    $("#app").hidden = false;
    $("#app").innerHTML = consent();
    return;
  }
  if (page === "organiser") return location.replace("/admin/batches");
  if (page.startsWith("admin/")) {
    const part = page.split("/")[1];
    if (
      !m?.role ||
      (m.role === "reviewer" && !["batches", "journals"].includes(part)) ||
      (["operations", "mcp", "budget"].includes(part) && m.role !== "admin") ||
      (part === "budget" && !m.owner)
    )
      return location.replace(m ? "/dashboard" : "/");
  }
  if (
    (page === "admin" && m?.role !== "admin") ||
    (page === "reviewer" && !m?.role) ||
    (!m && page !== "shop")
  )
    return location.replace(m ? "/dashboard" : "/");
  $("#home").hidden = true;
  $("#app").hidden = false;
  $("#app").innerHTML =
    `<div class=row><a href="/">← Home</a>${m ? `<a href="/dashboard">Maker dashboard · ${esc(m.email)}</a> · ${m.balance} stakes ${m.role ? '<a href="/reviewer">Reviews</a>' : ""}${m.role === "admin" ? '<a href="/admin">Admin</a>' : ""}${form("logout", "", "Sign out")}` : ""}</div>` +
    opsNav() +
    (
      {
        dashboard,
        "admin/people": people,
        "admin/decisions": () =>
          "<h1>Review quality</h1>" +
          reports(true) +
          "<h2>Decision log</h2>" +
          activity(d.maker.decisions),
        "admin/inventory": inventory,
        "admin/orders": orders,
        "admin/audit": auditPage,
        shop,
        admin,
        reviewer: reviews,
        "admin/batches": batches,
        "admin/projects": projects,
        "admin/slack": outreach,
        "admin/journals": () =>
          "<h1>Journal reviews</h1>" + map(d.extra.journals, journal),
        "admin/mcp": agents,
        "admin/operations": () => consoleTools(false),
        "admin/budget": () => consoleTools(true),
      }[page] || (page.startsWith("projects/") ? projectPage : shop)
    )() +
    (page === "dashboard" ? diary() : "");
  if (
    page.startsWith("projects/") &&
    ["#journal", "#submit"].includes(location.hash)
  )
    $(location.hash)?.scrollIntoView();
}
function ship(s) {
  return `<span class=pill>${s.evidence?.platform || "Other"}</span> <span class=pill>Week ${s.week} · ${s.status === "pending" ? "In review" : s.status} · Attempt ${s.evidence?.attempt || 1}/3</span><h3>${esc(s.title)}</h3><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">Open project ↗</a><p class=note>${esc(s.notes)}</p>${s.evidence ? `<p>${esc(s.evidence.description)}</p><p>Linked lifetime totals · ${s.evidence.sources.map((x) => esc(x.name) + " " + hours(x.seconds)).join(", ")}</p>` : ""}<p>${s.cap}h tracked across all projects · ${s.hours}h approved</p><p>${esc(s.feedback)}</p>`;
}
const history = (rows) =>
  map(
    rows,
    (x) =>
      `<p>${when(x.at)} · ${x.delta > 0 ? "+" : ""}${x.delta} · ${esc(x.reason)}</p>`,
  );
function dashboard() {
  return `<h1>My commitment</h1><h3>${m.weeks}/12 qualifying weeks · ${m.hours} approved hours</h3>
 <p>10 stakes per approved hour · <a href="/shop">Open shop →</a></p>
 ${studio()}
 <h2>My ships</h2>${map(d.ships, (s) => panel(ship(s)))}<h2>Stake history</h2>${history(d.ledger)}<h2>Orders</h2>${map(d.orders, (o) => `<p>${esc(o.name)} · ${o.price} stakes · ${o.status === "pending" ? o.stage || o.status : o.status} ${o.shipments?.map((v) => `<a target="_blank" rel="noreferrer" href="${esc(v.tracking)}">${esc(v.carrier)}</a>`).join(" ")}</p>`)}`;
}
function shop() {
  return `<h1>Prize shop</h1>${m ? form("ops/region", choice("region", [...new Set([d.extra.region, "us", "ca", "gb", "eu", "in", "au", "other"])]), "Apply region") : ""}<p>After 12 qualifying weeks, redeem one grand prize for 1,200 unspent stakes. Stock opens when funding is confirmed.</p>
<div class=grid>${map(d.items, (i) =>
    panel(`${i.image ? `<img class=product src="${esc(i.image)}" alt="">` : `<img class="product icon" alt="" src="/${i.name === "iPad" ? "tablet" : i.name === "Nintendo Switch" ? "gamepad-2" : i.grand ? "laptop" : "gift"}.svg">`}
<h3>${esc(i.name)}</h3>${i.grand ? "<span class=pill>Grand prize</span> " : ""}${i.price} stakes · ${i.stock ? i.stock + " left" : "Unavailable"}
${i.stock && m ? form("buy", "", "Redeem", i.id) : ""}`),
  )}</div>
${panel(`<h2>What should we add?</h2>${m ? form("idea", field("idea", "Prize suggestion"), "Send idea") : '<a href="/auth/hackclub/start">Sign in to suggest a prize or redeem →</a>'}`)}`;
}
function checkPanel(s) {
  const report = s.shipsCheck;
  const matches = report?.previous || report?.matches || [];
  const status = !report
    ? "Not checked yet"
    : report.status === "checking"
      ? "Checking Ships… Refresh for results or recheck if interrupted."
      : report.status === "unavailable"
        ? "Ships unavailable · check manually"
        : report.status === "none"
          ? "No match found"
          : report.count + " possible match" + (report.count === 1 ? "" : "es");
  return `<section class="dip ${matches.length ? "possible" : ""}">
    <strong>Double-dip check · ${status}</strong>
    <p>Ships ${report ? "· " + when(report.at) : ""} · Staff verdict · ${esc(s.manualCheck || "unchecked")}</p>
    ${s.evidence?.repo ? `<a href="${esc(s.evidence.repo)}" target="_blank" rel="noreferrer">Submitted repository ↗</a>` : ""}
    ${
      matches.length
        ? `<p>${report.previous ? "Previous matches. Latest check failed. " : ""}Compare the work and dates before crediting hours. A match alone doesn't establish overlap.</p>
    ${matches
      .map(
        (
          x,
        ) => `<details><summary>${esc(x.program)} · ${esc(x.reasons.join(" + "))} · ${x.hours === null ? "Hours unknown" : x.hours + "h"}</summary>
    <p>${x.approved ? "Approved " + when(x.approved * 1000) : "Approval date unknown"}</p>
    <p>${esc(x.description)}</p>
    ${["repo", "demo"].map((k) => (x[k] ? `<a href="${esc(x[k])}" target="_blank" rel="noreferrer">${k === "repo" ? "Code" : "Demo"} ↗</a>` : "")).join(" · ")}</details>`,
      )
      .join("")}
    ${report.count > 8 ? "Showing eight matches." : ""}`
        : ""
    }
    ${form("recheck", "", report ? "Recheck Ships" : "Check Ships", s.id)}
  </section>`;
}
function review(s) {
  const claim = d.maker.claims.find((x) => x.id === s.id);
  const can =
    !s.onTeam &&
    s.uid !== m.uid &&
    (!claim || claim.uid === m.uid || m.role === "admin");
  return panel(
    ship(s) + attempts(s) +
      (s.onTeam || s.uid === m.uid ? "<p>Read only · You’re on this project.</p>" : "") +
      (s.evidence?.cover
        ? `<img class=shot src="${esc(s.evidence.cover)}" alt=Cover>`
        : "") +
      previews(s.evidence?.gallery) +
      (s.referral ? `<p class=note>Staff note · ${esc(s.referral)}</p>` : "") +
      `<details><summary>Project devlogs · ${s.logs?.length || 0}</summary>${map(s.logs || [], journal)}</details>` +
      checkPanel(s) +
      (s.status === "pending" && !s.onTeam && s.uid !== m.uid
        ? claim
          ? can
            ? action("release", "", "Release claim", s.id)
            : "Claimed by another reviewer"
          : action("claim", "", "Claim project", s.id)
        : "") +
      `<small>Maker · ${esc(s.uid)}</small>` +
      (can && ["pending", "fraud", "admin"].includes(s.status)
        ? verdict(s)
        : "") +
      (can && m.role === "admin" && s.status !== "pending"
        ? form("rollback", field("reason", "Reason"), "Roll back", s.id)
        : ""),
  );
}
function reviews() {
  const tab = query().get("tab");
  const rows = d.queue.filter(
    (s) =>
      ["pending", "fraud", "admin"].includes(s.status) &&
      (tab !== "escalated" || ["admin","fraud"].includes(s.status)) &&
      (!query().has("mine") ||
        d.maker.claims.some((x) => x.uid === m.uid && x.id === s.id)),
  );
  return `<h1>Review desk</h1><div class=ops><a href="/reviewer">All open</a><a href="/reviewer?mine=1">My claims</a>${m.role==="admin" ? '<a href="/reviewer?tab=escalated">Escalations</a>' : ""}<a href="/reviewer?tab=checks">My decisions & spot checks</a><a href="/reviewer?tab=race">Review-a-thon</a></div>
  ${
    tab === "checks"
      ? reports() +
        "<h2>History</h2>" +
        activity(d.maker.decisions.filter((x) => x.actor === m.email))
      : tab === "race"
        ? panel(
            `<h2>${esc(d.maker.raceName || "Review-a-thon")}</h2>${d.cfg.finish ? "Ends " + when(d.cfg.finish) : "No competition yet"}${map(d.scores, (x) => `<p>${esc(x.actor.split("@")[0])} · ${x.n} ships</p>`)}`,
          )
        : `${!rows.length ? "<p>No submissions waiting in this view.</p>" : ""}<label>Filter by platform<select id=platformFilter><option value="">All platforms · ${rows.length}</option>${platforms.map((k) => `<option value="${k}">${k} · ${rows.filter((s) => (s.evidence?.platform || "Other") === k).length}</option>`).join("")}</select></label><p id=emptyFilter hidden>No submissions for this platform.</p>
  ${map(rows, (s) => `<details class=queueCard data-platform="${s.evidence?.platform || "Other"}" ${s.id === rows[0]?.id ? "open" : ""}><summary><b>${esc(s.title)}</b> · ${s.evidence?.platform || "Other"} · Week ${s.week} · ${s.cap}h · Attempt ${s.evidence?.attempt || 1}/3 · ${s.status} ${s.shipsCheck?.status === "possible" ? "· Check overlap" : ""}</summary>${review(s)}</details>`)}`
  }`;
}
function item(i = {}) {
  return form(
    "item",
    field("name", "Reward name", "text", i.name) +
      field("price", "Stakes", "number", i.price ?? 0) +
      field("stock", "Stock", "number", i.stock ?? 0) +
      field(
        "image",
        "Image URL",
        "url",
        i.image?.startsWith("https:") ? i.image : "",
        "",
      ) +
      upload() +
      (i.image
        ? `<img class=thumb alt="Existing image" src="${esc(i.image)}"><label><input type=checkbox name=remove>Remove image</label>`
        : "") +
      `<label><input type=checkbox name=grand ${i.grand ? "checked" : ""}>Grand prize · fixed at 1,200</label>`,
    "Save item",
    i.id,
  );
}
function admin() {
  return `<h1>Event office</h1><div class="row split quick"><strong>Submissions ${d.maker.open ? "open" : "closed"} · ${d.week >= 1 && d.week <= 12 ? "Week " + d.week : "No active week"}</strong><a href="/reviewer">Review queue →</a><a href="/reviewer?tab=escalated">Admin & fraud referrals →</a></div>${metrics()}
<div class=builds>${[
    ["people", "People & roles", "Manage accounts, permissions and stakes"],
    ["decisions", "Staff decisions", "Score reviews and leave feedback"],
    ["orders", "Fulfillment", "Process and track rewards"],
    ["projects", "Project tools", "Inspect teams and double-dip reports"],
  ]
    .map(([k, t, v]) => panel(`<h3><a href="/admin/${k}">${t} →</a></h3>${v}`))
    .join("")}</div>
${panel(`<h2>Schedule</h2>Kickoff · ${d.cfg.start || "Not set"} UTC${m.owner ? form("start", field("start", "First day (UTC)", "date", d.cfg.start), "Set kickoff") : ""}${form("race", field("name", "Competition name") + field("days", "Review-a-thon days", "number", 7), "Start new review-a-thon")}${d.cfg.finish > Date.now() ? action("stopRace", "", "Stop competition") : ""}<a href="/reviewer">Queue and standings →</a>`)}
<h2>Team stats</h2>${map(
    [...new Set(d.reports.map((v) => v.email))],
    (email) => {
      const rows = d.reports.filter((x) => x.email === email),
        scored = rows.filter((x) => x.spot);
      return `<p>${esc(email)} · ${rows.length} decisions · ${rows.filter((x) => x.status === "approved").length} approvals · ${scored.length} scored ${scored.length ? "· " + (scored.reduce((a, x) => a + x.spot.score, 0) / scored.length).toFixed(1) + "/10" : ""}</p>`;
    },
  )}`;
}
function people() {
  return `<h1>People & roles</h1><button data-popup=person>＋ Add maker</button>${d.invites.map((x) => "<p>Awaiting sign-in · " + esc(x.id) + "</p>").join("")}<input id=search placeholder="Search email, Slack ID or account ID" aria-label="Search people">
${map(
  d.users,
  (u) =>
    `<details data-person="${esc([u.email, u.slack, u.uid].join(" ").toLowerCase())}"><summary>${esc(u.email)} · ${esc(u.slack)} · ${d.entries.filter((x) => x.uid === u.uid).reduce((a, x) => a + x.delta, 0)} stakes</summary><p>Account · ${esc(u.uid)} · ${d.bans.some((x) => x.id === u.uid) ? "Banned · " + esc(d.bans.find((x) => x.id === u.uid).reason) : "Active"} · ${esc(
      d.roles
        .filter((x) => [u.slack, u.email].includes(x.handle))
        .map((x) => x.role)
        .join(", ") || "Maker",
    )}</p>
${m.owner && u.uid !== m.uid ? form("role", hidden("handle", u.email) + choice("role", ["reviewer", "organiser", "admin", "remove"]), "Update email role", u.email) : ""}
<h3>Orders</h3>${map(
      d.sales.filter((o) => o.uid === u.uid),
      (o) =>
        `<p>${esc(o.name)} · ${o.price} stakes · ${o.status === "pending" ? o.delivery?.stage || o.status : o.status}</p>`,
    )}
${u.uid !== m.uid ? form("ban", hidden("remove", d.bans.some((x) => x.id === u.uid) ? "yes" : "no") + field("reason", "Reason"), d.bans.some((x) => x.id === u.uid) ? "Restore access" : "Ban user", u.uid) : ""}
${form("adjust", field("amount", "Signed stake change", "number") + field("reason", "Reason"), "Adjust", u.uid)}${history(d.entries.filter((x) => x.uid === u.uid))}${map(
      d.queue.filter((s) => s.uid === u.uid),
      ship,
    )}</details>`,
)}
<h2 id=Staff>Staff</h2>${m.owner ? form("role", field("handle", "Email or Slack ID") + choice("role", ["reviewer", "organiser", "admin", "remove"]), "Update role") : ""}${map(d.roles, (x) => `<p>${esc(x.handle)} · ${x.role}</p>`)}
`;
}
function inventory() {
  return `<h1>Inventory</h1><button data-popup=item>＋ Add item</button>${map(d.extra.inventory, (i) => `<div class="row stock">${i.image ? `<img class=thumb src="${esc(i.image)}" alt="">` : ""}<strong>${esc(i.name)}</strong><span>${i.price} stakes · ${i.stock} left</span><button data-popup=item data-ref="${i.id}">Edit</button></div>`)}<h3>Suggestions</h3>${map(d.ideas, (x) => `<p>${esc(x.idea)}</p>`)}
`;
}
function auditPage() {
  return `<h1 id=Ledger>Stake ledger</h1>${map(d.entries, (x) => `<p>${esc(d.users.find((u) => u.uid === x.uid)?.email)} · ${when(x.at)} · ${x.delta} · ${esc(x.reason)}</p>`)}<h2 id=Audit>Activity log</h2>${map(d.audit, (x) => `<p>${when(x.at)} · ${esc(x.actor)} · ${x.action} · ${esc(x.target)} · ${esc(x.detail)}</p>`)}`;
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
document.addEventListener("input", e => {
  if (page.startsWith("projects/") && e.target.form) e.target.form.dataset.dirty = "yes";
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target,
    a = f.dataset.action,
    b = Object.fromEntries(new FormData(f));
  if (
    [
      "ops/tool",
      "ops/stop",
      "maker",
      "ops/campaign",
      "ops/revoke",
      "ops/mint",
      "ops/team",
      "buy",
      "rollback",
      "ban",
      "delivery",
      "spot",
      "race",
      "review",
      "adjust",
      "role",
    ].includes(a) &&
    !(a === "maker" && b.mode === "build") &&
    !confirm(f.querySelector("button:not([type])").textContent + "?")
  )
    return;
  if (f.dataset.busy) return;
  if (page === "reviewer" && [...document.querySelectorAll("form[data-action=review]")].some(x => x !== f) &&
      !confirm("This action reloads the queue and discards other open review drafts. Continue?")) return;
  if (a === "ship" && document.querySelector('form[data-dirty]:not([data-action=ship])'))
    return notice("Save your project edits and publish any unfinished devlog first.");
  f.dataset.busy = "yes";
  const submitButton = f.querySelector("button:not([type])");
  const original = submitButton.textContent;
  submitButton.disabled = true;
  if (a === "ship") submitButton.textContent = "Submitting…";
  try {
    if (a === "review" && f.dataset.used) b.macro = f.dataset.used;
    if (a === "review" && b.status === "approved")
      b.hours = +(
        d.queue.find((x) => x.id === f.dataset.id).cap - Number(b.cut)
      ).toFixed(2);
    await sendAttachments(f, b);
    if (b.photo?.size) {
      const img = await createImageBitmap(b.photo),
        c = document.createElement("canvas"),
        scale = Math.min(1, 540 / Math.max(img.width, img.height));
      c.width = img.width * scale;
      c.height = img.height * scale;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      b.image = c.toDataURL("image/webp", 0.8);
    }
    if (a === "item") {
      if (b.remove) b.image = "";
      else if (!b.image)
        b.image =
          d.extra.inventory.find((i) => i.id === f.dataset.id)?.image || "";
    }
    if (a === "maker" && b.mode === "build")
      b.sources = new FormData(f).getAll("source");
    if ((b.image || "").length > 270000) throw Error("Choose a smaller image");
    delete b.photo;
    if (a === "ops/batch") b.ships = new FormData(f).getAll("pick").join(",");
    if (a === "ops/journal") f.dataset.id = b.project;
    if (a === "oauth/approve") {
      const write = !!b.write;
      Object.assign(
        b,
        Object.fromEntries(new URLSearchParams(location.search)),
        { write },
      );
    }

    const r = await fetch("/api/" + a, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...b, id: f.dataset.id }),
    });
    if (!r.ok) throw Error((await r.json()).error);
    if (a === "logout") return location.assign("/");
    const result = await r.json();
    if (a === "maker" && b.mode === "build" && result.ref && page === "projects/new")
      return location.assign("/projects/" + result.ref);
    if (a === "oauth/approve") return location.assign(result.url);
    f.closest("dialog")?.close();
    const platformFilter = $("#platformFilter")?.value;
    const drafts = page.startsWith("projects/") ? [...document.querySelectorAll("form[data-dirty]")].filter(x => x !== f) : [];
    await load();
    if (platformFilter && $("#platformFilter")) {
      $("#platformFilter").value = platformFilter;
      $("#platformFilter").dispatchEvent(new Event("change", { bubbles:true }));
    }
    for (const draft of drafts) {
      const fresh = document.querySelector('form[data-action="' + draft.dataset.action + '"]');
      if (!fresh) continue;
      if (draft.dataset.action === "ship") {
        if (draft.elements.attempt.value !== fresh.elements.attempt.value ||
            draft.elements.week.value !== fresh.elements.week.value) continue;
        draft.elements.ready.checked = false;
      }
      fresh.replaceWith(draft);
    }
    if (a === "maker" && b.mode === "build" && $("form[data-action=ship][data-dirty]")) $("#submit")?.scrollIntoView();
    if (a === "ship" || a === "ops/journal") $("#submit")?.scrollIntoView();
    if (a === "ops/tool" || a === "ops/mint") {
      const dialog = document.createElement("dialog");
      dialog.innerHTML = "<button>Close</button><pre></pre>";
      dialog.querySelector("pre").textContent = result.token
        ? "Copy once and store securely. Never post in chat.\n" + result.token
        : JSON.stringify(result, null, 2);
      dialog.querySelector("button").onclick = () => dialog.close();
      dialog.onclose = () => dialog.remove();
      document.body.append(dialog);
      dialog.showModal();
    }
    notice(a === "ship" ? "Submitted ✓ · In review" : a === "ops/journal" ? "Devlog published ✓" : a === "review" ? "Decision saved · " + b.status : "Saved ✓");
  } catch (err) {
    notice(err.message);
  } finally {
    delete f.dataset.busy;
    submitButton.disabled = false;
    submitButton.textContent = original;
  }
});
const platforms = ["Windows", "macOS", "Web", "Other"];
const query = () => new URLSearchParams(location.search);
function previews(items = []) {
  return items
    .map((x) =>
      x.type.startsWith("video/")
        ? `<video controls preload=none src="/api/media/${x.id}"></video>`
        : `<a href="/api/media/${x.id}" target="_blank" rel="noopener"><img loading=lazy class=shot src="/api/media/${x.id}" alt="Attachment"></a>`,
    )
    .join("");
}
function picker(kind) {
  const accept =
    kind === "proof"
      ? "video/mp4,video/webm,video/quicktime"
      : kind === "gallery"
        ? "image/jpeg,image/png,image/webp"
        : "image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime";
  return `<div class=drop tabindex=0 data-drop="${kind}"><label>${kind === "proof" ? "Video showcase · staff only" : kind === "gallery" ? "Screenshots" : "Devlog images & videos"}
 <input type=file name=attachments data-upload="${kind}" accept="${accept}" ${kind === "proof" ? "" : "multiple"}></label><small>Choose, drop or paste here · 6 MB/image · 48 MB/video</small>
 ${kind === "proof" ? '<button type=button data-paste="yes">Paste video</button>' : ""}<div class=preview></div></div>`;
}
function shipChecklist(p, logs) {
  const items = [
    [!!p, "Project saved"],
    [!!p?.description?.trim(), "Description written"],
    [!!p?.image, "Cover image (recommended)"],
    [!!(m.linked && p?.sources?.length), "Hackatime connected and a project linked"],
    [logs.length > 0, "At least one devlog (optional, but reviewers use it to check your hours)"],
  ];
  return `<ul class=checks>${items
    .map(([ok, t]) => `<li class="${ok ? "good" : "todo"}"><b>${ok ? "✓" : "○"}</b> ${t}</li>`)
    .join("")}</ul>`;
}
function submission(id) {
  const slot = d.ships.find(x => x.week === d.week);
  const current = slot?.evidence?.project === id ? slot : null;
  const count = current ? current.evidence.attempt || 1 : 0;
  const retry = current && ["changes","rejected"].includes(current.status);
  const active = d.week >= 1 && d.week <= 12;
  const other = slot && !current;
  const label = other ? "Week already used" : !current ? "Draft" :
    ({approved:"Approved", changes:"Changes requested", rejected:"Rejected"})[current.status] || "In review";
  const message = other ? `You submitted “${esc(slot.title)}” this week. Only one project can use this week’s slot.` :
    label === "In review" ? "Your submission is in the queue. A reviewer will look at it soon. No need to submit again." :
    label === "Approved" ? `${current.hours} hours approved. You’re done for this week.` :
    retry && count >= 3 ? "All three attempts used this week. Contact the team on Slack if you need help." :
    !active ? "There’s no active week. You can still save projects and publish devlogs." :
    !d.maker.open ? "Submissions are closed. Saved projects and devlogs are safe." :
    retry ? "Read the feedback below, save your fixes and submit an updated version." :
    "One project per week. You can make up to two corrections after feedback.";
  const allowed = active && !other && (!current || retry && count < 3);
  const cta = allowed && d.maker.open ? retry ? "Submit revision" : "Submit project" : "View status";
  const summary = `<div class="receipt" role=status><strong>${label}</strong> ${active ? "· Week " + d.week : ""}${count ? " · Attempt " + count + " of 3" : ""}
    <p>${message}</p>${current?.feedback ? "<p><b>Reviewer feedback</b><br>" + esc(current.feedback) + "</p>" : ""}
    ${current?.evidence.submittedAt ? "<small>Submitted " + when(current.evidence.submittedAt) + "</small>" : ""}</div>`;
  return {current, count, allowed, label, summary, cta};
}
function attempts(s) {
  return s?.evidence?.history?.length ? `<details><summary>Earlier attempts (${s.evidence.history.length})</summary>${s.evidence.history.map(a => `<p>Attempt ${a.attempt} · ${esc(a.status)} · ${a.at ? when(a.at) : ""}<br>${esc(a.notes)}<br><b>Feedback</b> ${esc(a.feedback)}</p>`).join("")}</details>` : "";
}
function projectPage() {
  const id = page.split("/")[1],
    p = d.maker.builds.find((v) => v.id === id);
  if (id !== "new" && !p) return '<a href="/dashboard">Back to projects</a>';
  const {current, count, allowed, label, summary, cta} = submission(id);
  const old = d.ships.filter(s => s.evidence?.project === id && s.week !== d.week);
  const logs = d.extra.journals.filter(
    (x) => x.uid === m.uid && x.project === id,
  );
  const locked = `<div class=row><span class=locked tabindex=0><button disabled>Submit project</button><span role=tooltip>Submissions aren’t open yet. Your project and devlogs are saved. Join #commitment on Slack for updates.</span></span><a class=slack href="https://hackclub.enterprise.slack.com/archives/C0CPFSMESA2"><img width=20 src="/slack.svg" alt=""> Join #commitment ↗</a></div>`;
  const submitBody = !p
    ? "<p>Save your project first.</p><button disabled>Submit project</button>"
    : !allowed ? ""
    : !m.linked || !p.sources.length
      ? '<p>Connect Hackatime and select a linked project above.</p><button disabled>Submit project</button>'
      : form(
              "ship",
              hidden("week", d.week) + hidden("attempt", count) +
              hidden("project", id) +
                field("url", "Project or demo URL", "url", current?.url) +
                field("repo", "Repository URL (optional)", "url", current?.evidence?.repo, "") +
                `<fieldset><legend>Platform</legend>${platforms.map((k) => `<label class=pick><input required type=radio name=platform value="${k}" ${current?.evidence?.platform === k ? "checked" : ""}>${k}</label>`).join("")}</fieldset>` +
                area("notes", "Note to reviewer: what changed this week?") +
                `<label class=pick><input required type=checkbox name=ready>I saved my edits and this is not a school assignment or paid Hack Club work.</label>`,
              cta,
            );
  const submit = panel(
    `<h2 id=submit>${allowed ? count ? "Send a revision" : "Ready to submit?" : label}</h2>` +
    (p ? summary + attempts(current) : "") +
    (allowed ? shipChecklist(p, logs) : "") +
    (!d.maker.open && allowed ? locked : submitBody) +
    (current ? `<p><a href="/projects/${id}?refresh=1#submit">Refresh status ↻</a> · <a href="https://hackclub.enterprise.slack.com/archives/C0CPFSMESA2">Help in #commitment ↗</a></p>` : "") +
    (old.length ? `<details><summary>Past weeks</summary>${old.map(x => ship(x) + attempts(x)).join("")}</details>` : ""),
  );
  const devlogs = p
    ? `<section id=journal>${panel("<h2>Write a devlog</h2>" + form("ops/journal", hidden("project", id) + area("body", "What did you build or learn?") + picker("journal") + field("images", "Additional HTTPS links", "text", "", ""), "Publish devlog") + `<p class=note>Done writing? <a class=btn href="#submit">${cta} ↓</a></p>`)}<h2>Devlogs · ${logs.length}</h2>${map(logs, journal)}</section>`
    : "<p>Save to start your devlog.</p>";
  return `<a href="/dashboard">← All projects</a><h1>${esc(p?.title || "New project")}</h1>
 ${p ? `<div class="row split quick"><strong>${label}${count ? " · Attempt " + count + "/3" : ""}</strong><a class=btn href="#submit">${cta} ↓</a></div>` : ""}
 <div class=workspace><div>${panel(`<h2>Project details</h2>${p?.image ? `<img class=product src="${esc(p.image)}" alt="Cover">` : ""}${buildEditor(p)}`)}</div>
 <div>${devlogs}${submit}</div></div>`;
}
const macros = {
  "Bare README":
    "Please add setup steps, an example of how to use the project and a short explanation of what you built.",
  "AI usage":
    "Please explain which parts you wrote, what AI helped with and how you tested those changes.",
  "Broken demo":
    "I couldn't run the demo. Please check its permissions and share a working link with testing steps.",
  "Not an MVP":
    "The main workflow is incomplete. Please finish the core feature and show it working from start to finish.",
};
function verdict(s) {
  const modes = {
    approved: "Approve",
    changes: "Request changes",
    rejected: "Reject",
    admin: "Send to admin",
    fraud: "Fraud",
  };
  return `<div class=verdict><div class=row>${Object.entries(modes)
    .map(
      ([k, label]) => `<button type=button data-mode="${k}">${label}</button>`,
    )
    .join("")}</div>
 <p><small>A approve · C changes · R reject · Ctrl/⌘ + Enter to submit. Reviewers and admins can see macro use and text paste indicators. No keystrokes or clipboard contents are logged.</small></p><div data-choice="${s.id}"></div></div>`;
}
function decisionForm(s, status) {
  const approve = status === "approved",
    move = ["fraud", "admin"].includes(status);
  const proof = picker("proof");
  const flag =
    s.shipsCheck?.matches.length ||
    s.shipsCheck?.previous?.length ||
    s.manualCheck === "flagged";
  return form(
    "review",
    hidden("attempt", s.evidence?.attempt || 1) + hidden("status", status) +
      hidden("pasted", "no") +
      (move
        ? area("internal", "Explanation · staff only")
        : approve
          ? proof +
            `<label>Specific technical features<textarea name=technical minlength=30 maxlength=3000 required></textarea><small>0 / 30 minimum</small></label>
 <div class=row>${field("cut", "Hour deflation", "number", 0, `min=0 max="${s.cap}" step=.01 required`)}${field("deduction", "Reward-only deflation (h)", "number", 0, "min=0 step=.01 required")}${choice("factor", [1, 1.1, 1.2, 1.25, 1.5]).replace(">factor<", ">Stake multiplier<")}</div>
 <output></output><label>Approval justification · staff only<textarea name=justification minlength=80 maxlength=3000 required></textarea><small>0 / 80 minimum</small></label>
 <label>Update justification (optional)<textarea name=update></textarea></label>
 <label>Note to maker (optional)<textarea name=feedback maxlength=1000></textarea></label>
 ${flag ? hidden("version", s.shipsCheck?.version || "manual") + "<label class=pick><input type=checkbox name=verified value=yes required>I verified that credited hours cover new work.</label>" : ""}`
          : `<details><summary>Optional staff recording</summary>${proof}</details><label>Fill from a macro<select name=macro><option value="">Write your own</option>${Object.keys(
              macros,
            )
              .map((x) => `<option>${x}</option>`)
              .join(
                "",
              )}</select></label>${area("feedback", status === "changes" ? "What to change" : "Why it’s rejected")}<label>Internal note (optional)<textarea name=internal></textarea></label>`),
    {
      approved: "Approve",
      changes: "Request changes",
      rejected: "Reject",
      admin: "Send to admin",
      fraud: "Send to fraud review",
    }[status],
    s.id,
  );
}
function recalc(f) {
  if (!f?.elements?.cut) return;
  const cap = d.queue.find((x) => x.id === f.dataset.id).cap;
  const approved = +(cap - Number(f.elements.cut.value)).toFixed(2);
  f.elements.deduction.max = approved;
  f.querySelector("output").textContent =
    `Approved ${approved} / ${cap} h · ${Math.max(0, Math.floor((approved - f.elements.deduction.value) * 10 * f.elements.factor.value + 1e-7))} stakes`;
  f.querySelector("button:last-child:not([type])").textContent =
    "Approve " + approved + "h";
}
function selectMode(button) {
  const host = button.closest(".verdict"),
    box = host.querySelector("[data-choice]");
  const s = d.queue.find((v) => v.id === box.dataset.choice);
  if (box.querySelector("form") && !confirm("Discard this draft decision?"))
    return;
  box.innerHTML = decisionForm(s, button.dataset.mode);
  host
    .querySelectorAll("[data-mode]")
    .forEach((b) => b.classList.toggle("selected", button === b));
  recalc(box.querySelector("form"));
}
function reports(admin = false) {
  const rows = d.reports.filter((x) => admin || x.actor === m.uid);
  const scored = rows.filter((x) => x.spot);
  return `<h2>${admin ? "Staff decisions" : "My decisions & spot checks"}</h2>
 <p>${rows.length} review${rows.length === 1 ? "" : "s"} · ${scored.length} spot check${scored.length === 1 ? "" : "s"} ${scored.length ? "· Average " + (scored.reduce((a, x) => a + x.spot.score, 0) / scored.length).toFixed(1) + "/10" : ""}</p>
 <input id=lookup placeholder="Search reviewer, project, status or feedback">
 ${map(
   rows,
   (
     x,
   ) => `<details data-match="${esc([x.title, x.email, x.status, x.feedback].join(" "))}"><summary>${esc(x.title)} · ${x.status} · ${esc(x.email)} · ${x.spot ? x.spot.score + "/10" : "Unscored"}</summary>
 <p>Week ${x.week} · Attempt ${x.attempt || 1} · ${when(x.at)} · ${x.hours}/${x.cap} h · ${x.amount} stakes · ×${x.factor} · Reward deduction ${x.deduction} h</p>
 <a href="${esc(x.url)}" target="_blank" rel=noreferrer>Open submission</a>
 <p>Text paste observed · ${x.pasted ? "Yes" : "No"} · Macro · ${esc(x.macro || "None")}</p>
 ${x.video ? previews([x.video]) : ""}
 ${Object.entries({
   Features: x.technical,
   Justification: x.justification,
   Update: x.update,
   Maker: x.feedback,
   Internal: x.internal,
 })
   .map(([k, v]) => (v ? `<p class=note><b>${k}</b> · ${esc(v)}</p>` : ""))
   .join("")}
 ${x.spot ? `<p>Spot check · ${x.spot.score}/10 · ${esc(x.spot.feedback)}</p>` : ""}
 ${admin && x.actor !== m.uid ? form("spot", field("score", "Score out of 10", "number", x.spot?.score, "min=0 max=10 required") + area("feedback", "Feedback for reviewer"), "Save spot check", x.id) : ""}
 ${admin && d.queue.some((s) => s.id === x.ship && s.last === x.id && s.status !== "pending") ? form("rollback", field("reason", "Reason"), "Roll back decision", x.ship) : ""}</details>`,
 )}`;
}
function orders() {
  return `<h1>Fulfillment</h1><button data-popup=order>＋ Record order</button><input id=lookup placeholder="Search maker, order, item or stage">${map(
    d.sales,
    (x) => {
      const stage =
        x.status !== "pending" ? x.status : x.delivery?.stage || "pending";
      const next = {
        pending: "confirmed",
        confirmed: "processing",
        processing: "shipped",
        shipped: "delivered",
        delivered: "fulfilled",
      }[stage];
      const advance = (to, digital = false) =>
        form(
          "delivery",
          hidden("stage", to) +
            (digital ? hidden("digital", "yes") : "") +
            field("note", "Staff note", "text", "", ""),
          digital ? "Confirm digital delivery" : "Mark " + to,
          x.id,
        );
      return `<details data-match="${esc([x.email, x.name, x.id, stage].join(" "))}"><summary>${esc(x.name)} · ${stage} · ${esc(x.email)}</summary>
 <p>${x.id} · ${x.price} stakes · ${when(x.at)}</p>
 ${(x.delivery?.events || []).map((v) => `<p>${when(v.at)} · ${esc(v.by)} · ${v.stage} · ${esc(v.note)}</p>`).join("")}
 ${x.shipments.map((t) => `<a href="${esc(t.tracking)}" target=_blank rel=noreferrer>${esc(t.carrier)} ↗</a>`).join(" ")}
 ${stage === "processing" ? form("tracking", field("carrier", "Carrier") + field("tracking", "Tracking link", "url"), "Add tracking", x.id) : ""}
 ${next ? advance(next) : ""}${stage === "processing" && !x.shipments.length ? advance("fulfilled", true) : ""}</details>`;
    },
  )}`;
}
async function sendAttachments(f, b) {
  const input = f.querySelector("[data-upload]");
  if (!input) return;
  const kind = input.dataset.upload;
  delete b.attachments;
  const ids = new FormData(f).getAll("keep");
  if (kind === "proof" && b.status === "approved" && !input.files.length)
    throw Error("Choose a video showcase first");
  if (input.files.length + ids.length > (kind === "proof" ? 1 : 8))
    throw Error("Too many attachments");
  for (const file of input.files) {
    notice("Uploading " + file.name);
    const res = await fetch("/api/media/upload?kind=" + kind, {
      method: "POST",
      body: file,
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error);
    ids.push(data.id);
  }
  if (kind === "proof") b.video = ids[0];
  else b.assets = ids;
}
function setFiles(zone, files) {
  const input = zone.querySelector("input");
  const dt = new DataTransfer();
  for (const file of files) dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}
document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.upload) {
    if (page.startsWith("projects/")) el.form.dataset.dirty = "yes";
    const preview = el.closest(".drop").querySelector(".preview");
    preview.replaceChildren();
    for (const file of el.files) {
      const node = document.createElement(
        file.type.startsWith("video/") ? "video" : "img",
      );
      node.src = URL.createObjectURL(file);
      node.controls = true;
      node.className = "shot";
      preview.append(node);
    }
  }
  if (el.name === "macro" && el.value) {
    el.form.elements.feedback.value = macros[el.value];
    el.form.dataset.used = el.value;
  }
  if (el.id === "platformFilter") {
    const cards = [...document.querySelectorAll("[data-platform]")];
    for (const x of cards) x.hidden = !!el.value && el.value !== x.dataset.platform;
    const first = cards.find(x => !x.hidden);
    if (first && !cards.some(x => x.open && !x.hidden)) first.open = true;
    $("#emptyFilter").hidden = !!first || !cards.length;
  }
});
document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.form?.dataset.action === "review") {
    if (["technical", "justification"].includes(el.name))
      el.nextElementSibling.textContent =
        el.value.trim().length + " / " + el.minLength + " minimum";
    recalc(el.form);
  }
});
document.addEventListener("paste", (e) => {
  const zone = e.target.closest(".drop");
  if (zone && e.clipboardData.files.length) {
    e.preventDefault();
    setFiles(zone, e.clipboardData.files);
  } else if (
    e.target.tagName === "TEXTAREA" &&
    e.target.form?.dataset.action === "review"
  )
    e.target.form.elements.pasted.value = "yes";
});
document.addEventListener("dragover", (e) => {
  if (e.target.closest(".drop")) e.preventDefault();
});
document.addEventListener("drop", (e) => {
  const zone = e.target.closest(".drop");
  if (zone) {
    e.preventDefault();
    setFiles(zone, e.dataTransfer.files);
  }
});
document.addEventListener("click", async (e) => {
  if (e.target.dataset.mode) selectMode(e.target);
  if (e.target.dataset.paste) {
    const zone = e.target.closest(".drop");
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((x) => x.startsWith("video/"));
        if (type)
          return setFiles(zone, [
            new File([await item.getType(type)], "recording", { type }),
          ]);
      }
    } catch {}
    zone.focus();
    notice("Paste a copied file here, or use Choose file.");
  }
});
document.addEventListener("keydown", (e) => {
  const host =
    e.target.closest(".verdict") ||
    document.querySelector(".verdict:focus-within") ||
    document.querySelector(".verdict:hover") ||
    document.querySelector(".queueCard[open]:not([hidden]) .verdict");
  if (!host || (e.target.closest("form") && !e.target.closest(".verdict")))
    return;
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    host.querySelector("form")?.requestSubmit();
    return;
  }
  if (
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target.matches("textarea,input,select")
  )
    return;
  const mode = { a: "approved", c: "changes", r: "rejected" }[
    e.key.toLowerCase()
  ];
  if (mode) selectMode(host.querySelector('[data-mode="' + mode + '"]'));
});

load().catch((e) => notice(e.message));
