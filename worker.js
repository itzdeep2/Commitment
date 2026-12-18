import { context, tick } from "./ops.js";
import { DurableObject } from "cloudflare:workers";
import { App } from "./app.js";
export class EventStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.app = new App(
      (s, ...args) => ctx.storage.sql.exec(s, ...args).toArray(),
      (fn) => ctx.storage.transactionSync(fn),
      env,
    );
  }
  async outreach() {
    await tick(context(this.app));
  }
  fetch(req) {
    return this.app.handle(req);
  }
}
export default {
  scheduled(event, env, ctx) {
    ctx.waitUntil(env.EVENT.getByName("commitment").outreach());
  },
  fetch(req, env) {
    const p = new URL(req.url).pathname;
    if (/^\/(api|auth|[.]well-known)(\/|$)/.test(p))
      return env.EVENT.getByName("commitment").fetch(req);
    return env.ASSETS.fetch(
      p.startsWith("/admin/") ||
        [
          "/oauth/authorize",
          "/organiser",
          "/admin",
          "/reviewer",
          "/dashboard",
          "/shop",
        ].includes(p)
        ? new URL("/", req.url)
        : req,
    );
  },
};
