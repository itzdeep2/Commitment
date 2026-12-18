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
      fn();
      db.exec("COMMIT");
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
globalThis.fetch = async (url) =>
  Response.json(
    url.endsWith("token")
      ? { access_token: "test" }
      : url.endsWith("me")
        ? { id: 12, emails: ["maker@test.org"] }
        : { total_seconds: 36000 },
  );
const cb = () =>
  req(
    "maker; __Host-state=" + state,
    "/auth/hackatime/callback?code=mock&state=" + state,
  );
assert.equal((await cb()).status, 303);
assert.equal((await cb()).status, 400);
await maker("ship", ship);
await maker("ship", ship, 400);
const id = (await maker("state")).ships[0].id;
const decision = { id, status: "approved", hours: 10, feedback: "Checked" };
await run("reader", "review", { ...decision, hours: 11 }, 400);
await run("reader", "review", decision);
await run("reader", "review", decision, 400);
assert.equal((await maker("state")).me.balance, 10);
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
await maker("buy", grand);
await maker("buy", grand, 400);
assert.equal((await maker("state")).me.balance, 5);
console.log(
  "Passed: permissions, OAuth state, shipments, review limits, rollback, fraud, orders, grand prize",
);
