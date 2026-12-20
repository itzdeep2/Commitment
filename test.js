import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { App } from "./app.js";
const db = new DatabaseSync(":memory:");
const q = (sql, ...args) => db.prepare(sql).all(...args);
const app = new App(
  q,
  (fn) => {
    db.exec("BEGIN");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  },
  {
    OWNER_EMAIL: "owner@test.org",
    HC_ID: "mock",
    HC_SECRET: "mock",
    HT_ID: "mock",
    HT_SECRET: "mock",
  },
);
const origin = "https://local.test";
const req = (name, path, body) =>
  app.handle(
    new Request(origin + path, {
      headers: {
        origin,
        cookie: "__Host-session=" + name,
        "Content-Type": "application/json",
      },
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
    }),
  );
async function run(name, path, body, code = 200) {
  const r = await req(name, "/api/" + path, body),
    data = await r.json();
  assert.equal(r.status, code, JSON.stringify(data));
  return data;
}
for (const name of ["owner", "reader", "maker"]) {
  q("insert into users values(?,?,'',null)", name, name + "@test.org");
  q("insert into sessions values(?,?,?,'')", name, name, Date.now() + 100000);
}
const root = (a, b) => run("owner", a, b),
  maker = (a, b, c) => run("maker", a, b, c);
await maker("role", { handle: "maker@test.org", role: "admin" }, 400);
await root("role", { handle: "reader@test.org", role: "reviewer" });
await root("start", { start: new Date().toISOString().slice(0, 10) });
await root("race", { days: 7 });
assert.equal((await run("reader", "state")).users, undefined);
const ship = { url: "https://example.org", title: "Game", notes: "Week one" };
await maker("ship", ship, 400);
const start = await req("maker", "/auth/hackatime/start");
const state = new URL(start.headers.get("location")).searchParams.get("state");
let shipsRequests = 0;
ship.repo = "https://github.com/Hacker/My-App.git";
globalThis.fetch = async (url,opts) =>
  url === "https://ships.hackclub.com/api/v1/ysws_entries" ?
  (shipsRequests++, assert.deepEqual(opts.headers,{Accept:"application/json"}),Response.json([
    {id:"1",ysws:"Terra",code_url:"https://github.com/hacker/my-app/tree/main",hours:12.5},
    {id:"2",ysws:"Other",demo_url:"http://www.example.org/?utm_source=demo"},
    {id:"3",ysws:"Commitment",demo_url:ship.url}
  ])) :
  Response.json(
    url.endsWith("token")
      ? { access_token: "test" }
      : url.endsWith("me")
        ? { id: 12, emails: ["maker@test.org"] }
        : {
            total_seconds: 36000,
            projects: [{ name: "Game", total_seconds: 288000 }],
          },
  );
const cb = () =>
  req(
    "maker; __Host-state=" + state,
    "/auth/hackatime/callback?code=mock&state=" + state,
  );
assert.equal((await cb()).status, 303);
assert.equal((await cb()).status, 400);
await maker("maker", {
  mode: "build",
  title: "Game",
  description: "Game project",
  sources: ["Game"],
});
ship.project = (await maker("state")).maker.builds[0].id;
await maker("ops/journal", { id: ship.project, body: "Early progress" });
await maker("ship", ship, 400);
await maker("maker", { mode: "gate", open: "yes" }, 400);
await root("maker", { mode: "gate", open: "yes" });
await maker("ship", ship);
await maker("ship", ship, 400);
const id = (await maker("state")).ships[0].id;
await run("reader", "maker", { mode: "claim", id });
await run("reader", "maker", { mode: "release", id });
const decision = { id, status: "approved", hours: 10, feedback: "Checked" };
const report = async () => (await run("reader","state")).queue.find(s=>s.id===id).shipsCheck;
assert.equal((await report()).count,2);
assert.equal((await maker("state")).ships[0].shipsCheck,undefined);
await maker("recheck",{id},400);
await run("reader","review",decision,400);
assert.equal((await maker("state")).me.balance,0);
const stale = (await report()).version;
await run("reader","recheck",{id});
assert.equal(shipsRequests,1);
await run("reader","review",{...decision,verified:"yes",version:stale},400);
Object.assign(decision,{verified:"yes",version:(await report()).version});
await run("reader", "review", { ...decision, hours: 11 }, 400);
await run("reader", "review", decision);
await run("reader", "review", decision, 400);
assert.equal((await maker("state")).me.balance, 100);
await root("rollback", { id, reason: "Recheck" });
assert.equal((await maker("state")).me.balance, 0);
await run("reader", "review", { ...decision, status: "fraud" });
await root("review", decision);
await root("item", { name: "Badge", price: 5, stock: 1 });
const badge = (await maker("state")).items.find((i) => i.name === "Badge");
await maker("buy", badge);
await maker("buy", badge, 400);
await root("fulfill", (await root("state")).sales[0]);
const grand = (await root("state")).items[0];
await root("item", { ...grand, stock: 2 });
await maker("buy", grand, 400);
for (let w = 2; w <= 12; w++)
  q(
    "insert into ships values(?, 'maker',?,'','','',10,'approved',10,'')",
    String(w),
    w,
  );
await maker("buy", grand, 400);
await root("adjust", { id: "maker", amount: 1110, reason: "test balance" });
await maker("buy", grand);
await maker("buy", grand, 400);
assert.equal((await maker("state")).me.balance, 5);
console.log(
  "Passed: permissions, OAuth state, shipments, review limits, rollback, fraud, orders, grand prize",
);
import { context, tick } from "./ops.js";
Object.assign(app.env, {
  FEATURE_SLACK_OUTREACH: "true",
  SLACK_SIGNING_SECRET: "fake",
  SLACK_BOT_TOKEN: "fake",
  SLACK_UPDATES_CHANNEL_ID: "fake",
  MCP_REDIRECTS: "http://localhost:3333/callback",
});
const ops = context(
  app,
  q("select * from users where uid='owner'")[0],
  "admin",
  true,
);
q("update users set slack='UMAKER123' where uid='maker'");
await root("ops/campaign", {
  name: "Test",
  body: "Hello {name}",
  audience: "shipped",
});
await maker("ops/stop", {});
let calls = 0;
globalThis.fetch = async () => {
  calls++;
  return Response.json({ ok: true });
};
await tick(ops);
assert.equal(calls, 0);
ops.enqueue(q("select * from users where uid='maker'")[0], "review");
await tick(ops);
assert.equal(calls, 1);
await maker("ops/journal", { id, body: "Made a game" });
const journal = ops.all("journal")[0];
await maker(
  "ops/journalReview",
  { id: journal.id, status: "approved", feedback: "yes" },
  400,
);
await run("reader", "ops/journalReview", {
  id: journal.id,
  status: "approved",
  feedback: "yes",
});
q("update ships set status='pending' where id=?", id);
await root("ops/batch", {
  name: "First",
  assignee: "reader@test.org",
  ships: id,
});
assert.equal((await run("reader", "state")).extra.batches.length, 1);
await root("ops/team", { id, members: "reader", check: "flagged" });
await run("reader", "review", decision, 400);
await maker("ops/mint", { name: "test", days: 1 }, 400);
const { token } = await root("ops/mint", { name: "test", days: 1 });
async function mcp(token, name, args = {}) {
  const r = await app.handle(
    new Request(origin + "/api/mcp", {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    }),
  );
  const data = await r.json();
  return data.result?.isError
    ? "denied"
    : data.result
      ? JSON.parse(data.result.content[0].text)
      : r.status;
}
assert.equal((await mcp(token, "whoami")).role, "owner");
assert.equal(await mcp(token, "create_shop_item", { name: "X" }), "denied");
await root("ops/revoke", { id: ops.all("grant")[0].id });
assert.equal(await mcp(token, "whoami"), 401);
const redirect_uri = app.env.MCP_REDIRECTS,
  resource = origin + "/api/mcp";
const { client_id } = await run(
  "owner",
  "oauth/register",
  { redirect_uris: [redirect_uri], client_name: "Test" },
  201,
);
const code_verifier = "a".repeat(64),
  code_challenge = Buffer.from(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(code_verifier),
    ),
  ).toString("base64url");
const approval = await root("oauth/approve", {
  client_id,
  redirect_uri,
  resource,
  code_challenge,
  code_challenge_method: "S256",
  response_type: "code",
  write: true,
});
const exchange = async (b) =>
  (
    await app.handle(
      new Request(origin + "/api/oauth/token", {
        method: "POST",
        body: new URLSearchParams({ client_id, resource, ...b }),
      }),
    )
  ).json();
const pair = await exchange({
  grant_type: "authorization_code",
  redirect_uri,
  code_verifier,
  code: new URL(approval.url).searchParams.get("code"),
});
const refresh = {
  grant_type: "refresh_token",
  refresh_token: pair.refresh_token,
};
const second = await exchange(refresh);
assert.ok(second.access_token);
assert.equal((await exchange(refresh)).error, "invalid_request");
const call = (n, b) => mcp(second.access_token, n, b);
const newItem = (
  await call("create_shop_item", { name: "Pins", price: 7, stock: 5 })
).after;
const ref = newItem.id;
await call("set_shop_item_region_price", { id: ref, region: "in", price: 1 });
await maker("ops/region", { region: "in" });
assert.equal((await maker("state")).items.find((i) => i.id === ref).price, 1);
const preview = await call("bulk_update_shop_prices", {
  ids: [ref],
  price: 22,
  dryRun: true,
});
assert.equal(preview[0].after.price, 22);
assert.equal((await call("get_shop_item", { id: ref })).price, 7);
await maker("buy", { id: ref });
const sale = ops.all("purchase").find((x) => x.item === ref);
assert.equal(
  (await call("refund_shop_order", { id: sale.id, confirm: true })).after
    .status,
  "refunded",
);
assert.equal(
  await call("refund_shop_order", { id: sale.id, confirm: true }),
  "denied",
);
assert.equal(
  await call("delete_shop_item", { id: ref, confirm: true }),
  "denied",
);
await call("add_budget_entry", { dollars: 29.5 });
assert.equal((await call("get_budget_overview")).manualAndSyncedCents, 2950);
console.log(
  "Passed: DM opt-out, results, journals, batches, team, bearer revocation, OAuth rotation, pricing, refunds, budget",
);

import vm from "node:vm";
import { readFileSync } from "node:fs";
for (const [account, pages] of Object.entries({
  owner: [
    "admin",
    "admin/projects",
    "admin/journals",
    "admin/batches",
    "admin/slack",
    "admin/budget",
    "admin/mcp",
    "admin/operations",
    "oauth/authorize",
    "shop",
  ],
  reader: ["reviewer", "admin/batches"],
  maker: ["dashboard", "shop"],
})) {
  const data = await run(account, "state");
  for (const page of pages) {
    const el = {},
      dom = {
        querySelector: (k) => (el[k] ??= {}),
        addEventListener: () => {},
      };
    const src = readFileSync("public/ui.js", "utf8").replace(
      /load\(\)\.catch[\s\S]*$/,
      "load()",
    );
    await vm.runInNewContext(src, {
      location: { search: "", pathname: "/" + page, origin, search: "" },
      document: dom,
      fetch: async () => Response.json(data),
      sessionStorage: { getItem: () => null },
      URLSearchParams,
    });
    assert.ok(el["#app"].innerHTML.length > 60, page);
    if (page==="reviewer") {
      assert.match(el["#app"].innerHTML,/2 possible matches/);
      assert.match(el["#app"].innerHTML,/Terra/);
    }
  }
}
console.log("Passed: staff and maker UI rendering with fixture state");

assert.equal(
  (await req("maker", "/admin")).headers.get("Location"),
  "/dashboard",
);
assert.equal((await req("reader", "/reviewer")).status, 204);
assert.equal(
  (await req("reader", "/admin")).headers.get("Location"),
  "/dashboard",
);
await run("reader", "maker", { mode: "name", name: "Sample Maker" });
q(
  "insert into ships values('proof','reader',1,'Sample','','',80,'pending',0,'')",
);
await root("review", { ...decision, id: "proof", hours: 32 });
assert.equal((await run("reader", "state")).maker.cert.code, undefined);
q(
  "insert into ships values('proof2','reader',2,'Sample','','',8,'pending',0,'')",
);
await root("review", { ...decision, id: "proof2", hours: 8 });
const code = (await run("reader", "state")).maker.cert.code;
assert.ok(code);
const verifyURL = "/verify/" + code;
for (const name of ["Sample One", "Sample Two", "Sample Three"])
  await run("reader", "maker", { mode: "name", name });
await run("reader", "maker", { mode: "name", name: "Fourth" }, 400);
const doc = await (await req("", verifyURL + "?name=Fake")).text();
assert.ok(
  doc.includes("Sample Three") &&
    doc.includes("<svg") &&
    !doc.includes("Fake") &&
    !doc.includes("reader@test"),
);
await root("rollback", { id: "proof2", reason: "test eligibility" });
assert.equal((await req("", verifyURL)).status, 410);
console.log(
  "Passed: route guard, 32 + 8 certificate, 3 edits, read-only QR and rollback",
);

const {checkShips} = await import("./ships.js");
const description = 'My custom pocket keyboard has a tiny {display} and programmable switches with colourful lights and "music" 🐻';
const feed = JSON.stringify([{id:"abc",ysws:"Example",description,code_url:null,demo_url:"javascript:void(0)"}]);
globalThis.fetch = async () => new Response(new ReadableStream({
  start(controller){
    for(const byte of new TextEncoder().encode(feed)) controller.enqueue(Uint8Array.of(byte));
    controller.close();
  }
}));
const similar = await checkShips("https://demo.test/a","",description+"!");
assert.deepEqual(similar.matches[0].reasons,["Similar description"]);
assert.equal(similar.matches[0].demo,"");
assert.equal((await checkShips("https://demo.test/b","","hello")).status,"none");
for(const body of ["[]", "{}", feed.slice(0,-1), "not json"]){
  globalThis.fetch = async () => new Response(body);
  assert.equal((await checkShips("https://demo.test/c","","")).status,"unavailable");
}
globalThis.fetch = async () => {throw Error("offline")};
assert.equal((await checkShips("https://demo.test/d","","")).status,"unavailable");
console.log("Passed: Ships matches, reviewer confirmation, access, cache, streamed data and outages");
