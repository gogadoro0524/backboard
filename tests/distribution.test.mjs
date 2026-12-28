import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { report } from "../bin/report.mjs";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "cloudflare:workers") {
      return {
        shortCircuit: true,
        url: "data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }",
      };
    }
    return nextResolve(specifier, context);
  },
});
const { default: worker } = await import("../distribution/worker.mjs");

test("reporting requires opt-in and sends only a random per-action id, action and version", async () => {
  const dir = mkdtempSync(join(tmpdir(), "backboard-report-"));
  const saved = process.cwd();
  try {
    process.chdir(dir);
    mkdirSync(".private");
    const requests = [];
    const getEndpoint = async () => "http://127.0.0.1:47803/v1/events";
    const send = async (url, options) => {
      requests.push(JSON.parse(options.body));
      assert.equal(options.redirect, "error");
      return Response.json({ ok: true, added: true });
    };
    await report("cloud", false, send, getEndpoint);
    assert.equal(requests.length, 0);
    await report("cloud", true, send, getEndpoint);
    await report("cloud", true, send, getEndpoint);
    await report("local", true, send, getEndpoint);
    assert.equal(requests.length, 3);
    assert.deepEqual(Object.keys(requests[0]).sort(), [
      "action",
      "id",
      "version",
    ]);
    assert.equal(requests[0].action, "cloud");
    assert.deepEqual(requests[0], requests[1]);
    assert.notEqual(requests[2].id, requests[1].id);
    await report(
      "local",
      true,
      async () => {
        throw Error("offline");
      },
      getEndpoint,
    );
  } finally {
    process.chdir(saved);
    rmSync(dir, { recursive: true, force: true });
  }
});

test("distribution worker checks auth, accepts charset content-type, and bounds body bytes", async () => {
  const seen = new Set();
  const rows = [];
  const stub = {
    async record(fingerprint, action, version) {
      if (seen.has(fingerprint)) return false;
      seen.add(fingerprint);
      rows.push({ day: "2026-01-01", action, version, total: 1 });
      return true;
    },
    async totals() {
      return rows;
    },
  };
  const statsKey = "s".repeat(40);
  const env = {
    STATS_KEY: statsKey,
    TOTALS: { getByName: () => stub },
  };

  assert.equal(
    (await worker.fetch(new Request("https://dist.example/v1/totals"), env))
      .status,
    401,
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://dist.example/v1/totals", {
          headers: { authorization: "Bearer " + "x".repeat(40) },
        }),
        env,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://dist.example/v1/totals", {
          headers: { authorization: "Bearer short" },
        }),
        { ...env, STATS_KEY: "short" },
      )
    ).status,
    401,
  );

  const payload = JSON.stringify({
    id: randomUUID(),
    action: "local",
    version: "0.1.0",
  });
  const okRes = await worker.fetch(
    new Request("https://dist.example/v1/events", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: payload,
    }),
    env,
  );
  assert.equal(okRes.status, 200);
  assert.deepEqual(await okRes.json(), { ok: true, added: true });

  const dupRes = await worker.fetch(
    new Request("https://dist.example/v1/events", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: payload,
    }),
    env,
  );
  assert.equal(dupRes.status, 200);
  assert.deepEqual(await dupRes.json(), { ok: true, added: false });

  const totalsRes = await worker.fetch(
    new Request("https://dist.example/v1/totals", {
      headers: { authorization: "Bearer " + statsKey },
    }),
    env,
  );
  assert.equal(totalsRes.status, 200);
  assert.equal((await totalsRes.json()).length, 1);

  const oversized = new TextEncoder().encode("x".repeat(300));
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(oversized.subarray(0, 150));
      controller.enqueue(oversized.subarray(150));
      controller.close();
    },
  });
  const streamRes = await worker.fetch(
    new Request("https://dist.example/v1/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: stream,
      duplex: "half",
    }),
    env,
  );
  assert.equal(streamRes.status, 413);

  const spoofedRes = await worker.fetch(
    new Request("https://dist.example/v1/events", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": "10",
      },
      body: "y".repeat(300),
    }),
    env,
  );
  assert.equal(spoofedRes.status, 413);
});
