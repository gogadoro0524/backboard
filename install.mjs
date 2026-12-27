// Standalone bootstrap. Run this file from a new parent folder, outside a checkout.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";

const upstream = "gogadoro0524/backboard";
const options = process.argv.slice(2);
const target = options[0];
const root = process.cwd();
const dir = resolve("backboard");
const env = {
  ...process.env,
  GH_PROMPT_DISABLED: "1",
  GIT_TERMINAL_PROMPT: "0",
};
delete env.GH_TOKEN;
delete env.GITHUB_TOKEN;
function run(bin, args, cwd = root, inherit = false) {
  const result = spawnSync(bin, args, {
    cwd,
    encoding: "utf8",
    stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"],
    env: bin === "gh" ? { ...process.env, GH_PROMPT_DISABLED: "1" } : env,
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw Error(
      bin +
        " " +
        args[0] +
        " 실패 · " +
        (result.stderr || "").trim().slice(0, 250),
    );
  return (result.stdout || "").trim();
}
function api(route, extra = []) {
  return JSON.parse(
    run("gh", ["api", "--hostname", "github.com", route, ...extra]),
  );
}
async function ensureFork() {
  const user = api("user").login;
  const full = user + "/backboard";
  if (full.toLowerCase() === upstream.toLowerCase())
    throw Error("본인 저장소는 포크할 수 없습니다. --fork 없이 설치하세요.");
  let fork;
  try {
    fork = api("repos/" + full);
  } catch (e) {
    if (!e.message.includes("404")) throw e;
    fork = api("repos/" + upstream + "/forks", ["--method", "POST"]);
  }
  if (
    fork.full_name.toLowerCase() !== full.toLowerCase() ||
    !fork.fork ||
    fork.parent?.full_name.toLowerCase() !== upstream.toLowerCase()
  )
    throw Error("같은 이름의 다른 저장소가 있습니다. 변경하지 않았습니다.");
  console.log("Fork · https://github.com/" + full);
  for (let i = 0; i < 15; i++) {
    try {
      return { full, sha: api("repos/" + full + "/commits/main").sha };
    } catch (e) {
      if (!e.message.match(/404|409/)) throw e;
    }
    await wait(2000);
  }
  throw Error("포크를 준비 중입니다. 조금 뒤 다시 실행하세요.");
}
async function install() {
  process.umask(0o077);
  if (
    Number(process.versions.node.split(".")[0]) < 24 ||
    !["cloud", "local"].includes(target) ||
    options
      .slice(1)
      .some((x) => !["--fork", "--stats", "--no-open"].includes(x))
  )
    throw Error(
      "Node 24+ · node install.mjs cloud|local [--fork] [--stats] [--no-open]",
    );
  if (existsSync(dir))
    throw Error(
      "backboard 폴더가 이미 있습니다. 해당 폴더에서 node setup.mjs 명령을 사용하세요.",
    );
  run("unzip", ["-v"]);
  const release = api("repos/" + upstream + "/releases/latest");
  const asset = release.assets.find((x) => x.name === "Backboard-source.zip");
  if (
    !/^v\d+\.\d+\.\d+$/.test(release.tag_name) ||
    !/^sha256:[a-f0-9]{64}$/.test(asset?.digest)
  )
    throw Error("공식 ZIP 파일 또는 체크섬이 없습니다.");
  const sha = api("repos/" + upstream + "/commits/" + release.tag_name).sha;
  const fork = options.includes("--fork") ? await ensureFork() : null;
  if (fork && fork.sha !== sha)
    throw Error(
      "포크와 최신 릴리스가 다릅니다. 기존 변경을 보존했습니다. 포크를 직접 clone한 뒤 README의 setup 명령을 사용하세요.",
    );
  const staging = mkdtempSync(join(root, ".backboard-"));
  try {
    const zip = join(staging, asset.name);
    run("gh", [
      "release",
      "download",
      release.tag_name,
      "--repo",
      "github.com/" + upstream,
      "--pattern",
      asset.name,
      "--output",
      zip,
    ]);
    const digest =
      "sha256:" + createHash("sha256").update(readFileSync(zip)).digest("hex");
    if (digest !== asset.digest) throw Error("다운로드 검증 실패");
    console.log("GitHub Release · " + release.tag_name + " · " + digest);
    const entries = run("unzip", ["-Z1", zip]).split("\n");
    if (
      entries.some(
        (x) =>
          !x.startsWith("Backboard/") ||
          x.includes("\\") ||
          x.split("/").some((y) => ["..", ".git", ".private"].includes(y)),
      )
    )
      throw Error("Invalid archive path");
    run("unzip", ["-q", zip, "-d", staging]);
    const checkout = join(staging, "Backboard");
    if (fork) {
      const git = (...args) => run("git", args, checkout);
      git("init", "-q", "-b", "main");
      git(
        "remote",
        "add",
        "origin",
        "https://github.com/" + fork.full + ".git",
      );
      git(
        "remote",
        "add",
        "upstream",
        "https://github.com/" + upstream + ".git",
      );
      git("fetch", "--quiet", "origin", "main");
      if (git("rev-parse", "origin/main") !== sha)
        throw Error("포크 내용이 변경되었습니다.");
      git("update-ref", "refs/heads/main", sha);
      git("read-tree", "HEAD");
      git("branch", "--set-upstream-to=origin/main", "main");
      if (git("status", "--porcelain", "--untracked-files=all"))
        throw Error("ZIP과 포크 내용이 다릅니다.");
      console.log("Verified fork · " + sha);
    }
    if (existsSync(dir)) throw Error("Destination exists");
    renameSync(checkout, dir);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  process.chdir(dir);
  mkdirSync(".private", { mode: 0o700 });
  if (options.includes("--stats")) {
    const { report } = await import(pathToFileURL(join(dir, "bin/report.mjs")));
    await report("download", true);
  }
  run(
    process.execPath,
    ["setup.mjs", target, ...options.slice(1).filter((x) => x !== "--fork")],
    dir,
    true,
  );
}
install().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
