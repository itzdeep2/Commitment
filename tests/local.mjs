import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { App } from "../app.js";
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
  q("insert into sessions values(?,?,?,'')", name, name, Date.now() + 900000);
}
const root = (a, b) => run("owner", a, b),
  maker = (a, b, c) => run("maker", a, b, c);
await maker("role", { handle: "maker@test.org", role: "admin" }, 400);
await root("role", { handle: "reader@test.org", role: "reviewer" });
await root("start", { start: new Date().toISOString().slice(0, 10) });
await root("race", { days: 7 });
assert.equal((await run("reader", "state")).users, undefined);
const ship = {
  ready: "on",
  platform: "Web",
  url: "https://example.org",
  title: "Game",
  notes: "Week one",
};
await maker("ship", ship, 400);
const start = await req("maker", "/auth/hackatime/start");
const state = new URL(start.headers.get("location")).searchParams.get("state");
let shipsRequests = 0;
ship.repo = "https://github.com/Hacker/My-App.git";
globalThis.fetch = async (url, opts) =>
  url === "https://ships.hackclub.com/api/v1/ysws_entries"
    ? (shipsRequests++,
      assert.deepEqual(opts.headers, { Accept: "application/json" }),
      Response.json([
        {
          id: "1",
          ysws: "Terra",
          code_url: "https://github.com/hacker/my-app/tree/main",
          hours: 12.5,
        },
        {
          id: "2",
          ysws: "Other",
          demo_url: "http://www.example.org/?utm_source=demo",
        },
        { id: "3", ysws: "Commitment", demo_url: ship.url },
      ]))
    : Response.json(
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
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
createServer(async(r,out)=>{
try{
const p=r.url.split('?')[0]
if(p.startsWith('/api/')){
const buf=[];for await(const x of r)buf.push(x)
const who=r.headers['x-fixture']||'maker'
const res=await app.handle(new Request(origin+r.url,{method:r.method,body:buf.length?Buffer.concat(buf):undefined,headers:{...r.headers,origin,cookie:"__Host-session="+who}}))
out.writeHead(res.status,Object.fromEntries(res.headers));out.end(Buffer.from(await res.arrayBuffer()));return
}
const path=/^\/[\w.-]+\.(js|ttf|svg|css|png)$/.test(p)?p:'/index.html'
out.setHeader('content-type',({'js':'text/javascript','css':'text/css','html':'text/html','ttf':'font/ttf','svg':'image/svg+xml','png':'image/png'})[path.split('.').pop()])
out.end(readFileSync('public'+path))
}catch(e){console.error(e);out.end('error')}
}).listen(3923,'127.0.0.1')
