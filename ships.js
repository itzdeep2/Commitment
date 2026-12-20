// Read only the public feed. Never forward session headers or project details.
const endpoint = "https://ships.hackclub.com/api/v1/ysws_entries";
const reports = new Map();
const ttl = 300000;

function key(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return "";
    const host = url.host.toLowerCase().replace(/^www\./, "");
    const path = url.pathname.replace(/\/+$/, "");
    if (host === "github.com") {
      const parts = path.split("/");
      if (!parts[1] || !parts[2]) return "";
      return host + "/" + parts[1].toLowerCase() + "/" + parts[2].toLowerCase().replace(/\.git$/, "");
    }
    for (const k of [...url.searchParams.keys()])
      if (/^(utm_|fbclid$|gclid$)/i.test(k)) url.searchParams.delete(k);
    url.searchParams.sort();
    return host + path + url.search + (url.hash.startsWith("#/") ? url.hash : "");
  } catch { return ""; }
}

function words(text) {
  return new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
}
function similar(a, text) {
  if (a.size < 8 || text.length < 40) return false;
  const b = words(text);
  let same = 0;
  for (const word of b) if (a.has(word)) same++;
  return same >= 8 && same / (a.size + b.size - same) >= 0.75;
}

// Split the JSON array at object boundaries, including when strings span chunks.
// Keep a bounded projection in memory, never the full response or unrelated fields.
async function readFeed(visit) {
  const response = await fetch(endpoint, {
    headers: { Accept: "application/json" }, redirect: "manual",
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok || !response.body) throw Error("Ships unavailable");
  let buffer = "", pos = 0, depth = 0, quoted = false, escaped = false;
  let phase = "start";
  const decoder = new TextDecoder("utf-8", {fatal:true});
  const reader = response.body.getReader();
  try {
    while (true) {
      const {value, done} = await reader.read();
      buffer += decoder.decode(value, {stream:!done});
      let consumed = 0;
      for (; pos < buffer.length; pos++) {
        const ch = buffer[pos];
        if (!depth) {
          if (/\s/.test(ch)) continue;
          if (phase === "start" && ch === "[") phase = "row";
          else if (phase === "after" && ch === ",") phase = "row";
          else if (phase === "after" && ch === "]") phase = "end";
          else if (phase === "row" && ch === "{") {
            depth = 1; consumed = pos;
          } else throw Error("Unexpected Ships format");
          continue;
        }
        if (escaped) escaped = false;
        else if (quoted && ch === "\\") escaped = true;
        else if (ch === '"') quoted = !quoted;
        else if (!quoted && ch === "{") depth++;
        else if (!quoted && ch === "}" && --depth === 0) {
          const x = JSON.parse(buffer.slice(consumed, pos+1));
          consumed = pos+1; phase = "after";
          if (!x.id || typeof x.ysws !== "string" ||
              !("code_url" in x || "demo_url" in x || "description" in x))
            throw Error("Invalid Ships entry");
          if (x.ysws.trim().toLowerCase() === "commitment") continue;
          const repo = String(x.code_url || ""), demo = String(x.demo_url || "");
          const description = String(x.description || "").slice(0,2000);
          visit({repo,demo,description, program:x.ysws.slice(0,100),
            hours:Number.isFinite(x.hours)?x.hours:null,
            approved:Number.isFinite(x.approved_at)?x.approved_at:null});
        }
      }
      buffer = buffer.slice(consumed); pos -= consumed;
      if (buffer.length > 1000000) throw Error("Oversized entry");
      if (done) break;
    }
    if (depth || phase !== "end") throw Error("Incomplete feed");

  } finally { await reader.cancel().catch(()=>{}); }
}

export async function checkShips(url, repo, description) {
  try {
    const links = new Set([key(url),key(repo)].filter(Boolean));
    if (!links.size) throw Error("No comparable link");
    const tokens = words(description || "");
    let count = 0, matches = [];
    const cacheKey = JSON.stringify([[...links].sort(),description]);
    const cached = reports.get(cacheKey);
    if (cached && Date.now() - cached.at < ttl) return cached;
    await readFeed(row => {
      const reasons = [];
      if (links.has(key(row.repo))) reasons.push("Repository");
      if (links.has(key(row.demo))) reasons.push("Demo");
      if (!reasons.length && similar(tokens,row.description)) reasons.push("Similar description");
      if (!reasons.length) return;
      count++;
      const match = {...row, reasons, description:row.description.slice(0,220)};
      for (const k of ["repo","demo"]) {
        if (!key(match[k]) || match[k].length>1500) match[k]="";
      }
      if (reasons[0]==="Similar description") matches.push(match);
      else matches.unshift(match);
      if (matches.length>8) matches.pop();
    });
    const result = {at:Date.now(),status:count?"possible":"none",count,matches};
    if (reports.size >= 64) reports.delete(reports.keys().next().value);
    reports.set(cacheKey, result);
    return result;
  } catch {
    return {at:Date.now(),status:"unavailable",matches:[]};
  }
}
