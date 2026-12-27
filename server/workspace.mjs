import { randomBytes, randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import { examples } from "./examples.mjs";
export const secret = () => randomBytes(32).toString("base64url");
export const digest = (s) => createHash("sha256").update(s).digest("hex");
export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export const title = z.string().trim().min(1).max(100);
export const source = z.string().max(800000);
function checkBody(format, text) {
  if (format !== "note" && !text.trim()) fail(400, "본문을 입력하세요.");
}
const format = z.enum(["html", "markdown", "note"]);
const revision = z.number().int().positive();
const folder = z.string().trim().max(50);
export const input = {
  create: {
    title,
    format,
    source,
    collection: folder.optional(),
    requestId: z.string().uuid().optional(),
  },
  update: {
    baseVersion: revision,
    title: title.optional(),
    source: source.optional(),
    format: format.optional(),
    note: z.string().trim().max(200).optional(),
  },
  comment: {
    body: z.string().trim().min(1).max(3000),
    version: revision,
    x: z.number().min(0).max(1).optional(),
    y: z.number().min(0).max(1).optional(),
  },
  meta: {
    favorite: z.boolean().optional(),
    archived: z.boolean().optional(),
    collection: folder.optional(),
  },
  restore: { version: revision, baseVersion: revision },
};
export const parse = (fields, data) => z.object(fields).strict().parse(data);
export class WorkspaceStore {
  initialize(demo) {
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS credentials(hash TEXT PRIMARY KEY,body TEXT NOT NULL);CREATE TABLE IF NOT EXISTS boards(id TEXT PRIMARY KEY, info TEXT NOT NULL);CREATE TABLE IF NOT EXISTS versions(board TEXT REFERENCES boards(id),n INTEGER,body TEXT NOT NULL,PRIMARY KEY(board,n));CREATE TABLE IF NOT EXISTS comments(id TEXT PRIMARY KEY,board TEXT REFERENCES boards(id),body TEXT NOT NULL);CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY, signature TEXT NOT NULL, board TEXT);CREATE TABLE IF NOT EXISTS folders(name TEXT PRIMARY KEY);CREATE TABLE IF NOT EXISTS flags(k TEXT PRIMARY KEY)",
    );
    if (demo)
      this.atomic(() => {
        if (
          !this.query("INSERT OR IGNORE INTO flags(k) VALUES(?)", "firstRun")
            .changes
        )
          return;
        examples()
          .reverse()
          .forEach((x, i) =>
            this.create(x, "시작 예제", true, Date.now() - (6 - i) * 60000),
          );
      });
  }
  query(sql, ...args) {
    return this.db.prepare(sql).run(...args);
  }
  rows(sql, ...args) {
    return this.db
      .prepare(sql)
      .all(...args)
      .map((row) => JSON.parse(row.body));
  }
  issue(kind, name, data = {}) {
    const token = secret();
    const item = { id: randomUUID(), name, kind, created: Date.now(), ...data };
    this.query(
      "INSERT INTO credentials VALUES (?,?)",
      digest(token),
      JSON.stringify(item),
    );
    return { ...item, token };
  }
  auth(token, kind) {
    if (!token || typeof token !== "string") return null;
    const item = this.rows(
      "SELECT body FROM credentials WHERE hash=?",
      digest(token),
    )[0];
    if (!item || item.kind !== kind || item.expires <= Date.now()) return null;
    return item;
  }
  revoke(id, kind) {
    this.query(
      "DELETE FROM credentials WHERE json_extract(body,'$.id')=? AND json_extract(body,'$.kind')=?",
      id,
      kind,
    );
  }
  credentials(kind, board) {
    return this.rows(
      "SELECT body FROM credentials WHERE json_extract(body,'$.kind')=? ORDER BY rowid DESC",
      kind,
    ).filter((c) => !board || c.board === board);
  }
  info(id) {
    return (
      this.rows("SELECT info AS body FROM boards WHERE id=?", id)[0] ||
      fail(404, "문서를 찾을 수 없어요.")
    );
  }
  get(id, v) {
    const b = this.info(id),
      n = v ?? b.version;
    const data =
      this.rows("SELECT body FROM versions WHERE board=? AND n=?", id, n)[0] ||
      fail(404, "해당 버전이 없어요.");
    return { ...b, ...data, latest: b.version };
  }
  history(id) {
    this.info(id);
    return this.rows(
      "SELECT json_remove(body,'$.source') AS body FROM versions WHERE board=? ORDER BY n DESC",
      id,
    );
  }
  list() {
    return this.rows(
      "SELECT info as body FROM boards ORDER BY json_extract(info,'$.updated') DESC,rowid DESC",
    ).map((b) => ({
      ...b,
      shared:
        this.db
          .prepare(
            "SELECT 1 FROM credentials WHERE json_extract(body,'$.kind')='share' AND json_extract(body,'$.board')=? LIMIT 1",
          )
          .get(b.id) != null,
      openComments: this.db
        .prepare(
          "SELECT count(*) AS n FROM comments WHERE board=? AND json_extract(body,'$.resolved')=0",
        )
        .get(b.id).n,
    }));
  }
  folders() {
    return this.db
      .prepare("SELECT name FROM folders ORDER BY rowid")
      .all()
      .map((x) => x.name);
  }
  folder(name) {
    if (name) this.query("INSERT OR IGNORE INTO folders VALUES(?)", name);
  }
  removeFolder(name) {
    this.atomic(() => {
      this.query("DELETE FROM folders WHERE name=?", name);
      this.query(
        "UPDATE boards SET info=json_set(info,'$.collection','') WHERE json_extract(info,'$.collection')=?",
        name,
      );
    });
  }
  create(raw, author, example = false, created = Date.now()) {
    const {
      title,
      source,
      format,
      collection = "",
      requestId,
    } = parse(input.create, raw);
    checkBody(format, source);
    return this.atomic(() => {
      if (requestId) {
        const r = this.db
          .prepare("SELECT * FROM requests WHERE id=?")
          .get(requestId);
        if (r) {
          if (
            r.signature !==
            digest(JSON.stringify([title, format, source, collection, author]))
          )
            fail(409, "요청 ID가 다른 입력에 사용됐어요.");
          return this.get(r.board, 1);
        }
      }
      const id = randomUUID();
      this.folder(collection);
      const info = {
        id,
        title,
        format,
        collection,
        created,
        updated: created,
        author,
        version: 1,
        favorite: false,
        archived: false,
        example,
      };
      this.query("INSERT INTO boards VALUES(?,?)", id, JSON.stringify(info));
      this.query(
        "INSERT INTO versions VALUES(?,?,?)",
        id,
        1,
        JSON.stringify({
          title,
          source,
          format,
          version: 1,
          updated: created,
          author,
          note: "처음 생성",
        }),
      );
      if (requestId)
        this.query(
          "INSERT INTO requests VALUES (?,?,?)",
          requestId,
          digest(JSON.stringify([title, format, source, collection, author])),
          id,
        );
      return this.get(id);
    });
  }
  update(id, raw, author) {
    const data = parse(input.update, raw);
    return this.atomic(() => {
      const b = this.info(id);
      if (b.archived) fail(409, "보관함에서 복원한 뒤 수정하세요.");
      if (data.baseVersion !== b.version)
        fail(
          409,
          "최신 버전은 v" +
            b.version +
            "이에요. 변경 내용을 보관하고 최신 버전과 비교하세요.",
        );
      const old = this.get(id),
        title = data.title ?? b.title,
        format = data.format ?? b.format,
        source = data.source ?? old.source;
      if ((format === "note") !== (old.format === "note"))
        fail(400, "노트와 대시보드 간에는 형식을 바꿀 수 없어요.");
      checkBody(format, source);
      if (title === old.title && format === old.format && source === old.source)
        return old;
      const version = b.version + 1,
        updated = Date.now();
      this.query(
        "INSERT INTO versions VALUES (?,?,?)",
        id,
        version,
        JSON.stringify({
          source,
          title,
          format,
          author,
          version,
          updated,
          note: data.note || "내용 수정",
        }),
      );
      this.query(
        "UPDATE boards SET info=? WHERE id=?",
        JSON.stringify({
          ...b,
          title,
          format,
          version,
          author,
          updated,
          example: false,
        }),
        id,
      );
      return this.get(id);
    });
  }
  restore(id, raw, author) {
    const { version, baseVersion } = parse(input.restore, raw),
      { source, title, format } = this.get(id, version);
    return this.update(
      id,
      { source, title, format, baseVersion, note: "v" + version + "에서 복원" },
      author,
    );
  }
  meta(id, raw) {
    const data = parse(input.meta, raw);
    return this.atomic(() => {
      const b = { ...this.info(id), ...data };
      if (data.archived)
        this.query(
          "DELETE FROM credentials WHERE json_extract(body,'$.kind')='share' AND json_extract(body,'$.board')=?",
          id,
        );
      this.folder(b.collection);
      this.query("UPDATE boards SET info=? WHERE id=?", JSON.stringify(b), id);
      return b;
    });
  }
  comments(id) {
    this.info(id);
    return this.rows(
      "SELECT body FROM comments WHERE board=? ORDER BY rowid",
      id,
    );
  }
  comment(id, raw, author) {
    const data = parse(input.comment, raw);
    if ((data.x == null) !== (data.y == null))
      fail(400, "좌표가 올바르지 않아요.");
    if (this.get(id, data.version).archived) fail(409, "보관된 문서예요.");
    const c = {
      ...data,
      author,
      id: randomUUID(),
      created: Date.now(),
      resolved: false,
    };
    this.query(
      "INSERT INTO comments VALUES (?,?,?)",
      c.id,
      id,
      JSON.stringify(c),
    );
    return c;
  }
  resolve(id, cid, resolved, actor) {
    const c =
      this.comments(id).find((x) => x.id === cid) ||
      fail(404, "댓글을 찾지 못했어요.");
    const next = { ...c, resolved, resolvedBy: resolved ? actor : null };
    this.query(
      "UPDATE comments SET body=? WHERE board=? AND id=?",
      JSON.stringify(next),
      id,
      cid,
    );
    return next;
  }
}
