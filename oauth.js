import { context, ok, uuid } from "./ops.js";
import { definitions, tools } from "./tools.js";
const secret = () => uuid() + uuid();
const hash = async (s) =>
  btoa(
    String.fromCharCode(
      ...new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
      ),
    ),
  )
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const scope = (w) => (w ? "admin:read admin:write" : "admin:read");
const reply = (x, status = 200, headers = {}) =>
  Response.json(x, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
export async function mint(c, name, write, days, client = null) {
  const key = secret(),
    id = uuid(),
    expires = Date.now() + days * 86400000;
  c.put("grant", {
    id,
    name,
    write,
    client,
    expires,
    uid: c.uid,
    access: await hash(key),
    until: expires,
  });
  return key;
}
async function pair(c, g) {
  const access_token = secret(),
    refresh_token = secret();
  const access = await hash(access_token),
    refresh = await hash(refresh_token);
  c.put("grant", { ...g, access, refresh, until: Date.now() + 900000 });
  return reply({
    access_token,
    refresh_token,
    token_type: "Bearer",
    expires_in: 900,
    scope: scope(g.write),
  });
}
function current(c, g) {
  ok(g && g.expires > Date.now());
  const user = ok(c.one("select * from users where uid=?", g.uid));
  ok(!c.get("ban", user.uid));
  const owner = user.email === c.env.OWNER_EMAIL?.trim().toLowerCase();
  ok(
    owner ||
      c.one(
        "select * from roles where role='admin' and handle in (?,?)",
        user.email,
        user.slack,
      ),
  );
  return context(c.app, user, "admin", owner);
}
export async function authorize(c, req) {
  const u = new URL(req.url),
    base = u.origin,
    p = u.pathname,
    resource = base + "/api/mcp",
    meta = base + "/.well-known/oauth-protected-resource/api/mcp";
  if (p.startsWith("/.well-known/oauth-protected-resource"))
    return reply({
      resource,
      authorization_servers: [base],
      scopes_supported: scope(true).split(" "),
    });
  if (p === "/.well-known/oauth-authorization-server")
    return reply({
      issuer: base,
      authorization_endpoint: base + "/oauth/authorize",
      registration_endpoint: base + "/api/oauth/register",
      token_endpoint: base + "/api/oauth/token",
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      token_endpoint_auth_methods_supported: ["none"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: scope(true).split(" "),
    });
  const { get, put, del, all, env } = c;
  if (p === "/api/mcp") {
    if (req.headers.has("Origin") && req.headers.get("Origin") !== base)
      return reply({}, 403);
    const bearer = req.headers
      .get("Authorization")
      ?.match(/^Bearer (.+)$/i)?.[1];
    const digest = bearer && (await hash(bearer));
    const g = all("grant").find(
      (x) => x.access === digest && x.until > Date.now(),
    );
    let actor;
    try {
      actor = current(c, g);
    } catch {
      return reply({ error: "invalid_token" }, 401, {
        "WWW-Authenticate": 'Bearer resource_metadata="' + meta + '"',
      });
    }
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const { id, method, params = {} } = await req.json();
    if (id === undefined) return new Response(null, { status: 202 });
    const rpc = (result) => reply({ id, jsonrpc: "2.0", result });
    if (method === "initialize")
      return rpc({
        protocolVersion: ["2025-03-26", "2025-06-18", "2025-11-25"].includes(
          params.protocolVersion,
        )
          ? params.protocolVersion
          : "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "commitment", version: "2.0.0" },
      });
    if (method === "ping") return rpc({});
    if (method === "tools/list")
      return rpc({ tools: definitions(actor, g.write) });
    if (method === "tools/call") {
      try {
        const data = tools(
          actor,
          g.write,
          params.name,
          params.arguments || {},
          g,
        );
        return rpc({ content: [{ type: "text", text: JSON.stringify(data) }] });
      } catch (e) {
        return rpc({
          isError: true,
          content: [{ type: "text", text: e.message.slice(0, 180) }],
        });
      }
    }
    return reply({
      id,
      jsonrpc: "2.0",
      error: { code: -32601, message: "Unknown method" },
    });
  }
  try {
    ok(req.method === "POST");
    if (p === "/api/oauth/register") {
      const { redirect_uris, client_name } = await req.json();
      const allowed = (env.MCP_REDIRECTS || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      ok(
        Array.isArray(redirect_uris) &&
          redirect_uris.length &&
          redirect_uris.every(
            (x) =>
              allowed.includes(x) &&
              !new URL(x).hash &&
              (/^https:\/\//.test(x) ||
                /^http:\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(x)),
          ),
      );
      const id = await hash(JSON.stringify(redirect_uris)),
        name = String(client_name || "Agent").slice(0, 70);
      put("client", { id, redirect_uris, name });
      return reply(
        {
          client_id: id,
          client_name: name,
          redirect_uris,
          token_endpoint_auth_method: "none",
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
        },
        201,
      );
    }
    if (p === "/api/oauth/approve") {
      ok(
        c.admin &&
          req.headers.get("origin") === base &&
          req.headers.get("content-type") === "application/json",
      );
      const b = await req.json(),
        client = ok(get("client", b.client_id));
      ok(
        client.redirect_uris.includes(b.redirect_uri) &&
          b.resource === resource &&
          b.code_challenge_method === "S256" &&
          /^[\w-]{43}$/.test(b.code_challenge) &&
          b.response_type === "code",
      );
      const url = new URL(b.redirect_uri),
        code = secret();
      put("code", {
        id: await hash(code),
        uid: c.uid,
        name: client.name,
        client: client.id,
        redirect: b.redirect_uri,
        challenge: b.code_challenge,
        write: b.write === true,
        expires: Date.now() + 120000,
      });
      url.searchParams.set("code", code);
      url.searchParams.set("state", b.state || "");
      return reply({ url: url.href });
    }
    ok(p === "/api/oauth/token");
    const b = Object.fromEntries(new URLSearchParams(await req.text()));
    ok(b.resource === resource);
    if (b.grant_type === "refresh_token") {
      const key = await hash(ok(b.refresh_token)),
        g = all("grant").find((x) => x.refresh === key);
      current(c, g);
      ok(g.client === b.client_id);
      put("grant", { ...g, refresh: null });
      return await pair(c, g);
    }
    ok(b.grant_type === "authorization_code");
    const k = await hash(ok(b.code)),
      challenge = await hash(ok(b.code_verifier)),
      g = get("code", k);
    current(c, g);
    ok(
      g.redirect === b.redirect_uri &&
        g.client === b.client_id &&
        challenge === g.challenge,
    );
    del("code", k);
    return await pair(c, {
      ...g,
      id: uuid(),
      expires: Date.now() + 30 * 86400000,
    });
  } catch {
    return reply(
      {
        error: "invalid_request",
        error_description:
          "Check admin access, exact allowed callback, resource and S256 verifier.",
      },
      400,
    );
  }
}
