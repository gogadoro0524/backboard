import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";

// The release maintainer publishes the collector URL separately from the ZIP.
// A local preview is accepted only on loopback for integration tests.
async function endpoint() {
  const preview = process.env.BACKBOARD_STATS_PREVIEW;
  if (preview && /^http:\/\/127[.]0[.]0[.]1:\d{1,5}$/.test(preview))
    return preview + "/v1/events";
  const response = await fetch(
    "https://github.com/gogadoro0524/backboard/releases/latest/download/collector.json",
    { signal: AbortSignal.timeout(5000) },
  );
  if (!response.ok) throw Error();
  const { origin } = await response.json();
  if (
    typeof origin !== "string" ||
    !/^https:\/\/backboard-counts[.][a-z0-9-]+[.]workers[.]dev$/.test(origin)
  )
    throw Error();
  return origin + "/v1/events";
}
const version = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url)),
).version;

export async function report(
  action,
  enabled,
  send = fetch,
  getEndpoint = endpoint,
) {
  if (!enabled) return;
  try {
    const file = resolve(".private", action + ".id");
    try {
      writeFileSync(file, randomUUID(), { flag: "wx", mode: 0o600 });
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
    }
    const id = readFileSync(file, "utf8").trim();
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))
      throw Error();
    const response = await send(await getEndpoint(), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, id, version }),
    });
    const result = response.ok && (await response.json());
    if (!result?.ok) throw Error();
    console.log(
      "통계 · " + action + " · " + (result.added ? "접수" : "이미 집계됨"),
    );
  } catch {
    console.warn(
      "통계를 전송하지 못했습니다. 설치와 사용에는 영향이 없습니다.",
    );
  }
}
