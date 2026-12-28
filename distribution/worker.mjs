// Maintainer service. This Worker is never part of a user's workspace.
import { DurableObject } from "cloudflare:workers";

const respond = (body, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const actions = new Set(["download", "local", "cloud"]);
async function equal(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const xa = new Uint8Array(ha),
    xb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < xa.length; i++) diff |= xa[i] ^ xb[i];
  return diff === 0;
}
async function readBounded(req, limit = 256) {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(out);
}
export class Totals extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS events (fingerprint TEXT PRIMARY KEY, action TEXT NOT NULL, version TEXT NOT NULL, day TEXT NOT NULL)",
    );
  }
  record(fingerprint, action, version) {
    return (
      this.sql.exec(
        "INSERT OR IGNORE INTO events VALUES (?,?,?,?)",
        fingerprint,
        action,
        version,
        new Date().toISOString().slice(0, 10),
      ).rowsWritten > 0
    );
  }
  totals() {
    return this.sql
      .exec(
        "SELECT day, action, version, COUNT(*) AS total FROM events GROUP BY day, action, version ORDER BY day DESC, action, version",
      )
      .toArray();
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.search || req.headers.has("origin"))
      return respond({ ok: false }, 400);
    const totals = env.TOTALS.getByName("distribution");
    if (url.pathname === "/v1/totals" && req.method === "GET") {
      const token = env.STATS_KEY;
      const auth = req.headers.get("authorization") || "";
      if (
        !token ||
        token.length < 32 ||
        !(await equal(auth, "Bearer " + token))
      )
        return respond({ ok: false }, 401);
      return respond(await totals.totals());
    }
    if (url.pathname !== "/v1/events" || req.method !== "POST")
      return respond({ ok: false }, 404);
    if (
      !/^application\/json(?:\s*;|$)/i.test(
        (req.headers.get("content-type") || "").trim(),
      )
    )
      return respond({ ok: false }, 415);
    const raw = await readBounded(req, 256);
    if (raw === null) return respond({ ok: false }, 413);
    let event = null;
    try {
      event = JSON.parse(raw);
    } catch {}
    if (
      !event ||
      typeof event !== "object" ||
      Array.isArray(event) ||
      Object.keys(event).sort().join() !== "action,id,version" ||
      !actions.has(event.action) ||
      typeof event.version !== "string" ||
      !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(event.version) ||
      typeof event.id !== "string" ||
      !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/.test(event.id)
    )
      return respond({ ok: false }, 400);
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(event.action + "/" + event.id),
    );
    const fingerprint = Array.from(new Uint8Array(digest), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    const added = await totals.record(fingerprint, event.action, event.version);
    return respond({ ok: true, added });
  },
};
