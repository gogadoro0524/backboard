import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { Store, secret } from "../server/store.mjs";
import { appFor } from "../server/app.mjs";
import { catalog } from "../src/templates/catalog.mjs";
import {
  instantiate,
  renderData,
  templateFrom,
  validateTemplate,
} from "../src/templates/model.mjs";

const week = catalog[0],
  metric = catalog.find((i) => i.id === "metrics");
const input = () => ({
  format: "html",
  title: "테스트",
  ...instantiate(week.template, week.samples),
});
test("all layouts and components are portable, separate and free of live rows", () => {
  for (const { template, samples } of catalog) {
    const board = instantiate(template, samples);
    const exported = templateFrom(
      { ...board, title: "회사 자료", id: "owner-id", links: ["secret-token"] },
      template.category,
    );
    assert.ok(exported.datasets.every((s) => s.records.length === 0));
    assert.ok(!JSON.stringify(exported).includes("secret-token"));
    assert.throws(() =>
      validateTemplate({ ...exported, datasets: board.datasets }),
    );
    const imported = instantiate(JSON.parse(JSON.stringify(exported)));
    assert.deepEqual(imported.datasets, template.datasets);
    assert.ok(renderData(board.source, board.datasets).length);
  }
  const target = input();
  const combined = instantiate(metric.template, metric.samples, target);
  assert.deepEqual(
    combined.datasets.map((s) => s.slot),
    ["metrics", "report", "daily", "metrics_2"],
  );
  const again = instantiate(metric.template, metric.samples, combined);
  assert.match(again.source, /<!--bb:metrics_3-->/);
  assert.match(again.source, /data-bb="metrics_3.value"/);
  assert.notEqual(
    again.datasets[3].records[0].id,
    again.datasets[4].records[0].id,
  );
  assert.equal(target.datasets.length, 3);
});

test("data-only changes are versioned, atomic, typed and covered by conflict checks", (t) => {
  const db = new Store();
  t.after(() => db.db.close());
  const first = db.create(input(), "나");
  const updated = structuredClone(first.datasets);
  updated[0].records[0].body.value = 201;
  assert.equal(
    db.update(first.id, { baseVersion: 1, datasets: updated }, "나").version,
    2,
  );
  assert.throws(
    () => db.update(first.id, { baseVersion: 1, datasets: [] }, "나"),
    { status: 409 },
  );
  assert.equal(
    db.update(first.id, { baseVersion: 2, title: "버전 3" }, "MCP").datasets[0]
      .records[0].body.value,
    201,
  );
  updated[0].records[0].body.value = "not numeric";
  assert.throws(() =>
    db.update(
      first.id,
      { baseVersion: 3, title: "실패", datasets: updated },
      "나",
    ),
  );
  assert.equal(db.get(first.id).title, "버전 3");
  assert.equal(db.history(first.id).length, 3);
  assert.deepEqual(
    db.restore(first.id, { baseVersion: 3, version: 1 }, "나").datasets,
    first.datasets,
  );
  assert.throws(() => db.create({ ...input(), format: "note" }, "나"));
  assert.throws(() =>
    db.create(
      { ...input(), datasets: [first.datasets[0], first.datasets[0]] },
      "나",
    ),
  );
  assert.equal(db.list().length, 1);
});

test("review links see escaped bound values only and cannot manage templates", async (t) => {
  const db = new Store(),
    key = secret(),
    server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  server.on("request", appFor(db, origin, key));
  t.after(() => {
    server.closeAllConnections();
    server.close();
    db.db.close();
  });
  const call = (path, body, headers = {}) =>
    fetch(origin + "/api/" + path, {
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
      headers: {
        "Content-Type": "application/json",
        "X-Boards": "web",
        ...headers,
      },
    });
  const board = input();
  board.source = '<span data-bb="metrics.name">—</span>';
  board.datasets[0].records[0].body.name = "<b>표시</b>";
  board.datasets[1].records[0].body.insight = "excluded-row";
  const created = db.create(board, "나");
  const guest = {
    "X-Review": db.issue("share", "검토", { board: created.id, role: "view" })
      .token,
  };
  const response = await (
    await call("boards/" + created.id, null, guest)
  ).json();
  assert.match(response.source, /&#60;b&#62;표시/);
  assert.equal(response.datasets, undefined);
  assert.ok(!JSON.stringify(response).includes("excluded-row"));
  assert.equal((await call("templates")).status, 401);
  assert.equal((await call("templates", null, guest)).status, 403);
  assert.equal((await call("templates", week.template, guest)).status, 403);
  const login = await call("login", { key }),
    owner = { cookie: login.headers.get("set-cookie").split(";")[0] };
  assert.equal(
    (
      await call(
        "templates",
        { ...week.template, datasets: board.datasets },
        owner,
      )
    ).status,
    400,
  );
  const saved = await (await call("templates", week.template, owner)).json();
  assert.deepEqual(await (await call("templates", null, owner)).json(), [
    saved,
  ]);
  assert.equal(
    (await call("templates/remove", { id: saved.id }, owner)).status,
    200,
  );
  assert.deepEqual(await (await call("templates", null, owner)).json(), []);
});

test("numeric chart follows rows and cannot interpolate untrusted strings", () => {
  const { source, datasets } = input();
  const before = renderData(source, datasets);
  assert.match(before, /<title>720<\/title>/);
  datasets[2].records[0].body.visits = 991;
  const after = renderData(source, datasets);
  assert.match(after, /<title>991<\/title>/);
  assert.notEqual(
    before.match(/<path d="M10 134 C[^"]+/)?.[0],
    after.match(/<path d="M10 134 C[^"]+/)?.[0],
  );
  datasets[2].records[0].body.day = "<script>alert(1)</script>";
  assert.doesNotMatch(
    renderData('<svg data-bb="daily.day"></svg>', datasets),
    /script/,
  );
  for (const r of datasets[2].records) r.body.visits = 0;
  assert.doesNotMatch(renderData(source, datasets), /Infinity|NaN/);
  assert.doesNotMatch(renderData(source, week.template.datasets), /<circle/);
});
