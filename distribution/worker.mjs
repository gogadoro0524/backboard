// Maintainer service. This Worker is never part of a user's workspace.
import { DurableObject } from "cloudflare:workers";

const respond = (body, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const actions = new Set(["download", "local", "cloud"]);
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
      if (
        !token ||
        token.length < 32 ||
        req.headers.get("authorization") !== "Bearer " + token
      )
        return respond({ ok: false }, 401);
      return respond(await totals.totals());
    }
    if (url.pathname !== "/v1/events" || req.method !== "POST")
      return respond({ ok: false }, 404);
    if (req.headers.get("content-type") !== "application/json")
      return respond({ ok: false }, 415);
    const length = Number(req.headers.get("content-length"));
    if (!length || length > 256) return respond({ ok: false }, 413);
    const event = await req.json().catch(() => null);
    if (
      !event ||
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
