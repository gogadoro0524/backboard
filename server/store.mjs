import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const home = resolve(process.env.BOARDS_HOME || root + "/.var");
export * from "./workspace.mjs";
import { WorkspaceStore, secret } from "./workspace.mjs";
export function localKey(dir = home) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = resolve(dir, "owner.key");
  try {
    writeFileSync(path, secret(), { flag: "wx", mode: 0o600 });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
  }
  return readFileSync(path, "utf8").trim();
}
export class Store extends WorkspaceStore {
  constructor(path = ":memory:", demo = false) {
    super();
    this.db = new DatabaseSync(path);
    if (path !== ":memory:") chmodSync(path, 0o600);
    this.db.exec(
      "PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;",
    );
    this.initialize(demo);
  }
  atomic(fn) {
    if (this.db.isTransaction) return fn();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const v = fn();
      this.db.exec("COMMIT");
      return v;
    } catch (e) {
      if (this.db.isTransaction) this.db.exec("ROLLBACK");
      throw e;
    }
  }
}
