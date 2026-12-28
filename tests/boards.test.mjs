import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Store, secret } from "../server/store.mjs";
import { appFor } from "../server/app.mjs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createServer } from "node:http";
import { once } from "node:events";

const input = {
  title: "월간 리뷰",
  format: "markdown",
  source: "# Report\n\nNorth 10",
};
test("immutable versions, lost update and idempotent creation", () => {
  const db = new Store(),
    body = { ...input, requestId: randomUUID() },
    a = db.create(body, "a");
  assert.equal(db.create(body, "a").id, a.id);
  assert.throws(() => db.create({ ...body, title: "new" }, "a"), {
    status: 409,
  });
  db.update(a.id, { source: "new", baseVersion: 1 }, "b");
  assert.throws(
    () => db.update(a.id, { source: "conflict", baseVersion: 1 }, "c"),
    { status: 409 },
  );
  assert.equal(db.get(a.id, 1).source, input.source);
  assert.equal(
    db.restore(a.id, { version: 1, baseVersion: 2 }, "a").version,
    3,
  );
  assert.equal(db.get(a.id).source, input.source);
  assert.equal(db.history(a.id).length, 3);
  assert.equal(db.history(a.id)[1].author, "b");
  db.db.close();
});
test("collection removal leaves boards; archiving invalidates review links", () => {
  const db = new Store(":memory:", true);
  assert.equal(db.list().length, 6);
  const a = db.create({ ...input, collection: "testing" }, "me");
  db.removeFolder("testing");
  assert.equal(db.get(a.id).collection, "");
  const link = db.issue("share", "x", { role: "view", board: a.id });
  db.meta(a.id, { archived: true });
  assert(!db.auth(link.token, "share"));
  db.meta(a.id, { archived: false });
  assert(!db.auth(link.token, "share"));
  db.db.close();
});
async function harness(t, { password = secret(), https = false } = {}) {
  const store = new Store(),
    server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  const url = "http://127.0.0.1:" + port;
  const origin = (https ? "https://" : "http://") + "127.0.0.1:" + port;
  server.on("request", appFor(store, origin, password));
  t.after(() => {
    server.closeAllConnections();
    server.close();
    store.db.close();
  });
  const call = (path, data, headers = {}) =>
    fetch(url + path, {
      method: data ? "POST" : "GET",
      body: data ? JSON.stringify(data) : undefined,
      headers: {
        "Content-Type": "application/json",
        "X-Boards": "web",
        ...headers,
      },
    });
  return { call, store, password, url };
}
test("browser identity and one-use login, CSRF checks, share scope, revoke", async (t) => {
  const { call, password, store } = await harness(t);
  const a = store.create(input, "a"),
    b = store.create(input, "b"),
    path = "/api/boards/" + a.id;
  assert.equal((await call("/api/boards")).status, 401);
  assert.equal(
    (
      await call(
        "/api/login",
        { key: password },
        { origin: "https://invalid.example" },
      )
    ).status,
    403,
  );
  const login = await (
    await call("/api/login", { key: password, issue: true })
  ).json();
  assert.notEqual(login.key, password);
  const s = await call("/api/login", { key: login.key });
  assert.equal(s.status, 200);
  assert.equal((await call("/api/login", { key: login.key })).status, 401);
  const h = { cookie: s.headers.get("set-cookie").split(";")[0] };
  assert.equal((await call("/api/boards", null, h)).status, 200);
  for (const role of ["view", "comment"]) {
    const link = await (
      await call(path + "/share", { name: role, role }, h)
    ).json();
    const token = { "X-Review": link.token };
    const page = await (await call(path, null, token)).json();
    assert.equal(page.title, input.title);
    assert(!page.links && !page.history);
    assert.equal((await call("/api/boards/" + b.id, null, token)).status, 403);
    assert.equal((await call(path + "?version=1", null, token)).status, 403);
    assert.equal((await call("/api/boards", null, token)).status, 403);
    assert.equal(
      (await call(path + "/comments", { body: "Q", version: 1 }, token)).status,
      role === "view" ? 403 : 200,
    );
    assert.equal(
      (await call(path + "/update", { baseVersion: 1, source: "hack" }, token))
        .status,
      403,
    );
    await call("/api/revoke", { id: link.id, kind: "share" }, h);
    assert.equal((await call(path, null, token)).status, 403);
  }
  await call("/api/logout", {}, h);
  assert.equal((await call(path, null, h)).status, 401);
});
test("MCP clients exchange content and comments, scoped read-only client cannot mutate", async (t) => {
  const { store, call, url } = await harness(t);
  assert.equal((await call("/mcp", {})).status, 401);
  async function connect(name, data) {
    const auth = store.issue("agent", name, data);
    const c = new Client({ name, version: "1" });
    await c.connect(
      new StreamableHTTPClientTransport(new URL(url + "/mcp"), {
        requestInit: { headers: { authorization: "Bearer " + auth.token } },
      }),
    );
    const ask = async (name, args = {}, error = false) => {
      const r = await c.callTool({ name, arguments: args });
      assert.equal(!!r.isError, error, r.content[0].text.slice(0, 120));
      return error ? null : JSON.parse(r.content[0].text);
    };
    return { ask, c, auth };
  }
  const first = await connect("A"),
    second = await connect("B");
  const a = await first.ask("create_board", input),
    b = await second.ask("create_board", input);
  const reader = await connect("reader", { readOnly: true, board: a.id });
  assert.equal((await reader.ask("list_boards")).length, 1);
  await reader.ask("read_board", { id: b.id }, true);
  assert(
    !(await reader.c.listTools()).tools.some((t) => t.name === "edit_board"),
  );
  const comment = await first.ask("add_comment", {
    id: a.id,
    body: "update",
    version: 1,
    x: 0.4,
    y: 0.6,
  });
  const edit = {
    id: a.id,
    find: "North 10",
    replace: "North 12",
    baseVersion: 1,
  };
  await second.ask("edit_board", edit);
  assert.equal(
    (await first.ask("read_board", { id: a.id })).source,
    "# Report\n\nNorth 12",
  );
  await first.ask("edit_board", edit, true);
  await second.ask("resolve_comment", {
    id: a.id,
    commentId: comment.id,
    resolved: true,
  });
  assert.equal((await first.ask("list_comments", { id: a.id })).length, 0);
  assert.equal((await first.ask("board_history", { id: a.id }))[0].author, "B");
  const restored = await first.ask("restore_board", {
    id: a.id,
    version: 1,
    baseVersion: 2,
  });
  assert.equal(restored.version, 3);
  const note = await first.ask("create_board", {
    title: "작업 노트",
    format: "note",
    source: "- [ ] 확인",
  });
  assert.deepEqual(
    (await second.ask("list_boards", { format: "note" })).map((b) => b.id),
    [note.id],
  );
  await reader.ask("read_board", { id: note.id }, true);
  await second.ask("edit_board", {
    id: note.id,
    baseVersion: 1,
    find: "[ ]",
    replace: "[x]",
  });
  const edited = await first.ask("read_board", { id: note.id });
  assert.equal(edited.source, "- [x] 확인");
  assert.equal(edited.format, "note");
  assert.equal(edited.version, 2);
  await first.ask(
    "update_board",
    { id: note.id, baseVersion: 1, source: "stale" },
    true,
  );
  store.revoke(reader.auth.id, "agent");
  assert(!store.auth(reader.auth.token, "agent"));
  for (const p of [reader, first, second]) await p.c.close();
});
test("archived board rejects resolve and MCP edit_board returns archived error before match check", async (t) => {
  const { call, password, store, url } = await harness(t);
  const s = await call("/api/login", { key: password });
  const h = { cookie: s.headers.get("set-cookie").split(";")[0] };
  const board = store.create(input, "a");
  const comment = store.comment(board.id, { body: "check", version: 1 }, "a");
  store.meta(board.id, { archived: true });

  const httpRes = await call("/api/boards/" + board.id + "/resolve", {
    id: comment.id,
    resolved: true,
  }, h);
  assert.equal(httpRes.status, 409);

  const auth = store.issue("agent", "A");
  const client = new Client({ name: "A", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url + "/mcp"), {
      requestInit: { headers: { authorization: "Bearer " + auth.token } },
    }),
  );
  t.after(() => client.close());

  const resolveRes = await client.callTool({
    name: "resolve_comment",
    arguments: { id: board.id, commentId: comment.id, resolved: true },
  });
  assert.equal(resolveRes.isError, true);
  assert.match(resolveRes.content[0].text, /보관/);
  assert.equal(store.comments(board.id)[0].resolved, false);

  const editRes = await client.callTool({
    name: "edit_board",
    arguments: {
      id: board.id,
      baseVersion: 1,
      find: "NON_EXISTENT_TEXT",
      replace: "updated",
    },
  });
  assert.equal(editRes.isError, true);
  assert.match(editRes.content[0].text, /보관/);
  assert.doesNotMatch(editRes.content[0].text, /일치/);
});
test("login accepts >100-char owner key and HTTPS logout clears cookie with Secure", async (t) => {
  const longKey = "k".repeat(128);
  const { call } = await harness(t, { password: longKey, https: true });
  const login = await call("/api/login", { key: longKey });
  assert.equal(login.status, 200);
  const loginCookie = login.headers.get("set-cookie");
  assert.match(loginCookie, /^__Host-boards=/);
  assert.match(loginCookie, /;\s*Secure\b/i);

  const h = { cookie: loginCookie.split(";")[0] };
  const logout = await call("/api/logout", {}, h);
  assert.equal(logout.status, 200);
  const clearCookie = logout.headers.get("set-cookie");
  assert.match(clearCookie, /^__Host-boards=;/);
  assert.match(clearCookie, /;\s*Secure\b/i);
  assert.match(clearCookie, /;\s*HttpOnly\b/i);
  assert.match(clearCookie, /;\s*SameSite=Lax\b/i);
});
