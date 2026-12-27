import test from "node:test";
import assert from "node:assert/strict";
import { noteWriter } from "../src/noteSave.js";
import { Store } from "../server/store.mjs";

const blank = { title: "", source: "", collection: "기획" };
test("no empty drafts, title-only notes and a single in-flight request while typing", async (t) => {
  const store = new Store();
  t.after(() => store.db.close());
  const barrier = Promise.withResolvers();
  const posts = [];
  const writer = noteWriter(
    blank,
    async (path, data) => {
      posts.push(data);
      await barrier.promise;
      return path === "/boards"
        ? store.create(data, "나")
        : store.update(writer.id(), data, "나");
    },
    () => {},
    () => {},
  );
  assert.equal(await writer.save(), true);
  assert.equal(posts.length, 0);
  writer.change({ title: "소제목" });
  const first = writer.save();
  writer.change({ source: "첫 줄" });
  writer.change({ source: "## 목표\n\n- [ ] 확인" });
  assert.equal(writer.save(), first);
  assert.equal(posts.length, 1);
  barrier.resolve();
  assert.equal(await first, true);
  const id = writer.id();
  assert.equal(posts.length, 2);
  assert.equal(store.get(id, 1).source, "");
  assert.equal(store.get(id).source, "## 목표\n\n- [ ] 확인");
  assert.equal(store.get(id).collection, "기획");
  assert.equal(writer.pending(), false);
  assert.equal(store.list().length, 1);
  writer.change({ source: "" });
  await writer.save();
  assert.equal(store.get(id).source, "");
  assert.equal(
    store.restore(id, { version: 2, baseVersion: 3 }, "나").source,
    posts[1].source,
  );
  assert.throws(
    () => store.update(id, { baseVersion: 4, format: "html" }, "X"),
    { status: 400 },
  );
  assert.throws(
    () => store.create({ title: "X", format: "markdown", source: " " }, "X"),
    { status: 400 },
  );
});
test("uncertain create retries the original request, conflict preserves both texts", async (t) => {
  const store = new Store();
  t.after(() => store.db.close());
  let drop = true;
  const writer = noteWriter(
    blank,
    async (path, data) => {
      if (path !== "/boards") return store.update(writer.id(), data, "나");
      const result = store.create(data, "나");
      if (drop) {
        drop = false;
        throw Error("offline");
      }
      return result;
    },
    () => {},
    () => {},
  );
  writer.change({ source: "첫 문장" });
  assert.equal(await writer.save(), false);
  writer.change({ source: "둘째 문장" });
  assert.equal(await writer.save(), true);
  const id = writer.id();
  assert.equal(store.list().length, 1);
  assert.equal(store.get(id).title, "제목 없음");
  assert.equal(store.get(id).source, "둘째 문장");
  store.update(id, { source: "MCP 수정", baseVersion: 2 }, "MCP");
  writer.change({ source: "내 변경" });
  assert.equal(await writer.save(), false);
  assert.equal(writer.snapshot().source, "내 변경");
  assert.equal(store.get(id).source, "MCP 수정");
  assert.equal(writer.pending(), true);
});
