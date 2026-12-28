// Run from a source checkout. No global packages or admin rights are needed.
import { report } from "./bin/report.mjs";
import {
  mkdirSync,
  existsSync,
  writeFileSync,
  readFileSync,
  openSync,
  closeSync,
} from "node:fs";
import { fork, spawnSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const root = fileURLToPath(new URL(".", import.meta.url));
process.chdir(root);
process.umask(0o077);
const mode = process.argv[2];
const stats = process.argv.includes("--stats");
const win = process.platform === "win32";
const noOpen = process.argv.includes("--no-open");
if (Number(process.versions.node.split(".")[0]) < 24)
  throw Error("Node 24 이상이 필요합니다.");
if (!["local", "stop", "cloud", "check-cloud", "open-cloud"].includes(mode))
  throw Error("node setup.mjs local | stop | cloud | check-cloud | open-cloud");
const data = resolve(".private");
mkdirSync(data, { recursive: true, mode: 0o700 });
const localDir = resolve(data, "local");
const cloudName = resolve(data, "worker-name");
const secrets = resolve(data, "cloud.json");
const endpoint = resolve(data, "cloud-origin");
const env = {
  ...process.env,
  WRANGLER_SEND_METRICS: "false",
  WRANGLER_HIDE_BANNER: "true",
  NO_COLOR: "1",
};
delete env.GH_TOKEN;
delete env.GITHUB_TOKEN;
function run(bin, args, cwd = root, capture = false) {
  const p = spawnSync(bin, args, {
    cwd,
    env,
    stdio: capture ? ["inherit", "pipe", "inherit"] : "inherit",
    encoding: "utf8",
    shell: win && bin === "npm.cmd",
  });
  if (capture && p.stdout)
    process.stdout.write(
      p.stdout.replace(/https:\/\/\S*claim\S*/gi, "[private]"),
    );
  if (p.status !== 0)
    throw Error(
      bin + " 실행을 완료하지 못했습니다. 로그인과 설치 환경을 확인하세요.",
    );
  return p.stdout;
}
const npm = (args, dir) => run(win ? "npm.cmd" : "npm", args, dir);
function install(dir) {
  npm(["ci", "--ignore-scripts", "--no-audit", "--no-fund"], dir);
}
function open(url) {
  if (noOpen) return;
  const opts =
    process.platform === "darwin"
      ? ["open", url]
      : win
        ? ["rundll32.exe", "url.dll,FileProtocolHandler", url]
        : ["xdg-open", url];
  const p = spawn(opts.shift(), opts, { stdio: "ignore", detached: true });
  p.on("error", () =>
    console.warn("브라우저가 없는 환경입니다. 소유자 키 파일로 로그인하세요."),
  );
  p.unref();
}
async function ready(url, file) {
  const action = mode === "local" ? "local" : "cloud";
  const origin = new URL(url).origin;
  console.log(
    "109 · " +
      origin +
      "\nMCP · " +
      origin +
      "/mcp\n소유자 키 보관 위치 · " +
      file,
  );
  open(url);
  if (stats && (mode === "cloud" || mode === "local")) {
    await report(action, true);
  }
}
async function running() {
  const file = resolve(localDir, "running.json");
  if (!existsSync(file)) return false;
  let state;
  try {
    state = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return false;
  }
  if (!state || typeof state !== "object") return false;
  const { origin, control } = state;
  if (typeof origin !== "string" || typeof control !== "string") return false;
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
    throw Error("Invalid local endpoint");
  try {
    const r = await fetch(origin + (mode === "stop" ? "/_stop" : "/_open"), {
      method: "POST",
      redirect: "error",
      headers: { "x-backboard-control": control },
      signal: AbortSignal.timeout(2300),
    });
    if (!r.ok) return false;
    const result = await r.text();
    if (mode === "stop") return result === "ok";
    if (!result.startsWith(origin + "/#login=")) return false;
    await ready(result, resolve(localDir, "owner.key"));
    return true;
  } catch {
    return false;
  }
}
async function local() {
  if ((await running()) || mode === "stop") return;
  install(root);
  npm(["run", "build"]);
  mkdirSync(localDir, { recursive: true, mode: 0o700 });
  const log = openSync(resolve(data, "server.log"), "a", 0o600);
  const child = fork(resolve("bin/serve.mjs"), [], {
    env: {
      ...env,
      BACKBOARD_HOME: localDir,
      BACKBOARD_PORT: process.env.BACKBOARD_PORT || "47351",
    },
    detached: true,
    stdio: ["ignore", log, log, "ipc"],
  });
  closeSync(log);
  const message = await new Promise((yes, no) => {
    const timer = setTimeout(() => {
      child.kill();
      no(Error("서버 시작 시간 초과"));
    }, 30000);
    child.once("message", (x) => {
      clearTimeout(timer);
      yes(x);
    });
    child.once("exit", () => {
      clearTimeout(timer);
      no(
        Error(
          "서버가 종료됐습니다. 포트 충돌 시 BACKBOARD_PORT를 바꿔주세요. .private/server.log에서 확인할 수 있습니다.",
        ),
      );
    });
  });
  child.disconnect();
  child.unref();
  const health = await fetch(new URL("/health", message.url));
  if (!health.ok || (await health.json()).service !== "backboard")
    throw Error("로컬 서버를 확인할 수 없습니다.");
  const auth = await fetch(new URL("/api/login", message.url), {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json", "x-boards": "web" },
    body: JSON.stringify({
      key: readFileSync(resolve(localDir, "owner.key"), "utf8").trim(),
      issue: true,
    }),
  });
  if (!auth.ok || !(await auth.json()).key)
    throw Error("로컬 로그인 확인 실패");
  await ready(message.url, resolve(localDir, "owner.key"));
}
async function cloud() {
  const cloudDir = resolve("cloud");
  const wrangler = (args, capture = false) =>
    run(
      process.execPath,
      [resolve(cloudDir, "node_modules/wrangler/bin/wrangler.js"), ...args],
      cloudDir,
      capture,
    );
  if (mode !== "open-cloud") {
    install(root);
    npm(["run", "build"]);
    install(cloudDir);
    if (mode === "check-cloud") return wrangler(["deploy", "--dry-run"]);
    if (!existsSync(cloudName))
      writeFileSync(cloudName, "backboard-" + randomBytes(7).toString("hex"), {
        flag: "wx",
      });
    if (!existsSync(secrets))
      writeFileSync(
        secrets,
        JSON.stringify({
          BACKBOARD_OWNER_KEY: randomBytes(32).toString("base64url"),
        }),
        { flag: "wx" },
      );
    const name = readFileSync(cloudName, "utf8").trim();
    if (!/^backboard-[a-f0-9]{14}$/.test(name))
      throw Error("Invalid worker name");
    const output = wrangler(
      ["deploy", "--name", name, "--secrets-file", secrets],
      true,
    );
    const origin = output.match(
      new RegExp(
        "https://" + name + "[.][a-z0-9-]+[.]workers[.]dev(?=[/\\s]|$)",
        "i",
      ),
    )?.[0];
    if (!origin)
      throw Error(
        "배포 출력에서 본인 workers.dev 주소를 확인하세요. 동일한 폴더에서 재실행할 수 있습니다.",
      );
    writeFileSync(endpoint, origin);
  }
  const origin = readFileSync(endpoint, "utf8").trim();
  const name = readFileSync(cloudName, "utf8").trim();
  if (
    !/^https:\/\/backboard-[a-f0-9]{14}\.[a-z0-9-]+\.workers\.dev$/i.test(
      origin,
    ) ||
    !origin.toLowerCase().startsWith("https://" + name + ".")
  )
    throw Error("Invalid cloud endpoint");
  const key = JSON.parse(readFileSync(secrets)).BACKBOARD_OWNER_KEY;
  for (let i = 0; i < 10; i++) {
    const options = { redirect: "error", signal: AbortSignal.timeout(10000) };
    const health = await fetch(origin + "/health", options).catch(() => null);
    if (
      health?.ok &&
      (await health.json().catch(() => null))?.service === "backboard"
    ) {
      const auth = await fetch(origin + "/api/login", {
        ...options,
        method: "POST",
        headers: { "content-type": "application/json", "x-boards": "web" },
        body: JSON.stringify({ key, issue: true }),
      });
      if (auth.ok) {
        const { key: code } = await auth.json();
        if (!code) throw Error("일회용 로그인 확인 실패");
        await ready(origin + "/#login=" + encodeURIComponent(code), secrets);
        return;
      }
    }
    await wait(2200);
  }
  throw Error(
    "클라우드 확인 미완료. node setup.mjs open-cloud 로 재확인하세요.",
  );
}
try {
  if (mode === "local" || mode === "stop") await local();
  else await cloud();
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
