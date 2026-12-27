import express from "express";
import { z } from "zod";
import { root, fail, digest, title, parse } from "./store.mjs";
import { mcp } from "./mcp.mjs";
import { timingSafeEqual } from "node:crypto";
export function appFor(store, origin, ownerKey) {
  const app = express(),
    site = new URL(origin),
    secure = site.protocol === "https:";
  const cookie = secure ? "__Host-boards" : "boards_session";
  const getSession = (req) =>
    req.headers.cookie
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Cache-Control": "private, no-store",
      "Permissions-Policy":
        "camera=(), microphone=(), geolocation=(), payment=()",
    });
    if (
      req.headers.host !== site.host ||
      (req.headers.origin !== undefined && req.headers.origin !== site.origin)
    )
      return res.sendStatus(403);
    if (
      req.method === "POST" &&
      (!req.is("application/json") ||
        (req.path !== "/mcp" && req.get("x-boards") !== "web"))
    )
      return res.sendStatus(415);
    next();
  });
  app.use(express.json({ limit: "4mb" }));
  app.use("/api", (q, r, next) => {
    if (q.method === "POST" && store.flush) {
      const send = r.json.bind(r);
      r.json = (data) => {
        if (r.statusCode >= 400) return send(data);
        store
          .flush()
          .then(() => send(data))
          .catch((e) => {
            r.removeHeader("Set-Cookie");
            r.status(e.status || 503);
            send({
              error: e.status ? e.message : "저장 실패. 다시 시도하세요.",
            });
          });
        return r;
      };
    }
    next();
  });
  app.get("/health", (_, r) => r.json({ service: "backboard", ok: true }));
  app.all("/mcp", async (q, r) => {
    const token = q.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    const agent = store.auth(token, "agent");
    if (!agent)
      return r
        .set("WWW-Authenticate", 'Bearer realm="Backboard"')
        .status(401)
        .json({ error: "MCP 연결 키를 확인하세요." });
    if (q.method !== "POST") return r.set("Allow", "POST").sendStatus(405);
    await mcp(q, r, store, agent, site.origin);
  });
  app.post("/api/login", (q, r) => {
    const k = title.parse(q.body.key);
    const code = store.auth(k, "login");
    if (
      !code &&
      (!ownerKey ||
        !timingSafeEqual(Buffer.from(digest(ownerKey)), Buffer.from(digest(k))))
    )
      fail(401, "접속 키를 확인하세요.");
    if (code) store.revoke(code.id, "login");
    store.query(
      "DELETE FROM credentials WHERE json_extract(body,'$.expires')<=?",
      Date.now(),
    );
    if (q.body.issue && !code)
      return r.json({
        key: store.issue("login", "일회용", { expires: Date.now() + 90000 })
          .token,
      });
    const maxAge = 30 * 86400000,
      session = store.issue("session", "웹", { expires: Date.now() + maxAge });
    r.cookie(cookie, session.token, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      maxAge,
      path: "/",
    }).json({ ok: true });
  });
  app.use("/api", (q, r, next) => {
    if (q.method !== "GET" && q.method !== "POST") return r.sendStatus(405);
    if (q.get("x-review")) {
      const link = store.auth(q.get("x-review"), "share");
      if (!link || store.info(link.board).archived)
        fail(403, "이 링크의 공유가 종료됐거나 잘못된 주소예요.");
      if (
        ![
          "/boards/" + link.board,
          "/boards/" + link.board + "/comments",
        ].includes(q.path)
      )
        fail(403, "허용된 대시보드만 열 수 있어요.");
      if (
        q.method !== "GET" &&
        !(link.role === "comment" && q.path.endsWith("/comments"))
      )
        fail(403, "읽기 전용 링크예요.");
      q.link = link;
    } else {
      q.session = store.auth(getSession(q), "session");
      if (!q.session) fail(401, "로그인이 필요해요.");
    }
    next();
  });
  app.post("/api/logout", (q, r) => {
    store.revoke(q.session.id, "session");
    r.clearCookie(cookie, { path: "/" }).json({ ok: true });
  });
  app.get("/api/boards", (q, r) => {
    let left = 1300000;
    const boards = store.list().map((b) => {
      const source = store.get(b.id).source;
      const s = b.format === "note" ? source.slice(0, 1200) : source;
      if (s.length < 75000 && left > s.length) {
        left -= s.length;
        return { ...b, preview: s };
      }
      return b;
    });
    r.json({
      boards,
      folders: store.folders(),
      agents: store.credentials("agent"),
    });
  });
  app.post("/api/boards", (q, r) => r.json(store.create(q.body, "나")));
  app.post("/api/folders", (q, r) => {
    const name = title.max(50).parse(q.body.name);
    if (q.body.remove) store.removeFolder(name);
    else store.folder(name);
    r.json({ ok: true });
  });
  app.get("/api/boards/:id", (q, r) => {
    const id = q.params.id;
    if (q.link && q.query.version)
      fail(403, "공유 링크는 최신 버전만 열 수 있어요.");
    const b = store.get(
      id,
      q.query.version == null
        ? undefined
        : z.coerce.number().int().positive().parse(q.query.version),
    );
    const comments = store.comments(id);
    if (q.link) {
      const { title, source, format, updated, version } = b;
      return r.json({
        id,
        title,
        source,
        format,
        updated,
        version,
        latest: version,
        role: q.link.role,
        comments:
          q.link.role === "comment"
            ? comments.filter((c) => c.version >= q.link.since)
            : [],
      });
    }
    return r.json({
      ...b,
      comments,
      history: store.history(id),
      links: store.credentials("share", id),
    });
  });
  const change = (path, fn) =>
    app.post("/api/boards/:id/" + path, (q, r) =>
      r.json(fn(q.params.id, q.body, q)),
    );
  change("update", (id, d) => store.update(id, d, "나"));
  change("restore", (id, d) => store.restore(id, d, "나"));
  change("meta", (id, d) => store.meta(id, d));
  change("comments", (id, d, q) => {
    if (q.link && d.version !== store.info(id).version)
      fail(409, "최신 버전을 다시 열어주세요.");
    return store.comment(id, d, q.link ? "게스트 · " + q.link.name : "나");
  });
  change("resolve", (id, d) =>
    store.resolve(
      id,
      z.string().uuid().parse(d.id),
      z.boolean().parse(d.resolved),
      "나",
    ),
  );
  change("share", (id, d) => {
    const b = store.info(id);
    if (b.archived) fail(409, "보관함에서 먼저 복원하세요.");
    const { name, role } = parse(
      { name: title, role: z.enum(["view", "comment"]) },
      d,
    );
    return store.issue("share", name, { board: id, role, since: b.version });
  });
  app.post("/api/agents", (q, r) => {
    const { name, board, readOnly } = parse(
      {
        name: title,
        board: z.string().uuid().optional(),
        readOnly: z.boolean(),
      },
      q.body,
    );
    if (board) store.info(board);
    r.json(store.issue("agent", name, { board, readOnly }));
  });
  app.post("/api/revoke", (q, r) => {
    store.revoke(
      z.string().uuid().parse(q.body.id),
      z.enum(["share", "agent"]).parse(q.body.kind),
    );
    r.json({ ok: true });
  });
  app.use("/api", (_, r) => r.status(404).json({ error: "없는 경로입니다." }));
  app.use(express.static(root + "/dist", { index: false }));
  app.get(["/", "/b/:id", "/review"], (_, r) =>
    r.sendFile("index.html", { root: root + "/dist" }),
  );
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const code = err instanceof z.ZodError ? 400 : err.status || 500;
    if (code >= 500) console.error(err.name, err.code);
    res.status(code).json({
      error:
        code === 500
          ? "처리 중 문제가 발생했어요."
          : code === 400
            ? "입력값과 길이를 다시 확인하세요."
            : code === 413
              ? "파일이 너무 커요."
              : err.message,
    });
  });
  return app;
}
