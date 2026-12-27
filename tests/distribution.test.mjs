import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { report } from "../bin/report.mjs";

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
