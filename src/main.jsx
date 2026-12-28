import React, { useRef, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Cable,
  Check,
  CloudUpload,
  FileUp,
  Link2,
  LockKeyhole,
  LogOut,
  Plus,
  Trash2,
  ArrowRight,
  X,
  KeyRound,
} from "lucide-react";
import {
  Icon,
  Modal,
  Spin,
  api,
  FolderSelect,
  Notice,
  guest,
  launch,
  Brand,
  CopyButton,
  Select,
  pretty,
  clientError,
  boardUrl,
} from "./core.jsx";
import Library from "./Library.jsx";
const Note = React.lazy(() => import("./Note.jsx"));
import { Detail, Editor } from "./Detail.jsx";
import "@fontsource-variable/pretendard";
import "./style.css";
import "./templates/gallery.css";
const filters = {
  query: "",
  section: "all",
  collection: "",
  kind: "all",
  sort: "updated",
  layout: localStorage.getItem("backboardView") === "list" ? "list" : "grid",
};
function Login({ ready, problem }) {
  const [key, enter] = useState(""),
    [error, err] = useState(problem || ""),
    [busy, lock] = useState(false);
  return (
    <div className="login center">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          lock(true);
          try {
            await api("/login", { key: key.trim() });
            await ready();
          } catch (e) {
            err(clientError(e));
          } finally {
            lock(false);
          }
        }}
      >
        <Brand />
        <h1>내 워크스페이스 열기</h1>
        <p className="help">
          비공개 공간입니다. 소유자 접속 키로 로그인하세요.
        </p>
        <input
          autoFocus
          type="password"
          placeholder="워크스페이스 접속 키"
          value={key}
          onChange={(e) => enter(e.target.value)}
          autoComplete="current-password"
        />
        <Notice error={error} />
        <button className="primary btn" disabled={!key.trim() || busy}>
          로그인 <ArrowRight />
        </button>
      </form>
    </div>
  );
}
function Settings({ which, seed, board, data, close, update, dialog, notify }) {
  const [name, enter] = useState(""),
    [value, change] = useState(seed.collection || ""),
    [kind, set] = useState("view"),
    [result, show] = useState(""),
    [error, err] = useState(""),
    [busy, lock] = useState(false),
    [target, choose] = useState("");
  const file = useRef();
  async function act(fn) {
    if (busy) return;
    err("");
    lock(true);
    try {
      await fn();
    } catch (e) {
      err(clientError(e));
    } finally {
      lock(false);
    }
  }
  const share = which === "share",
    mcp = which === "mcp",
    connect = share || mcp;
  const names = {
    folder: "컬렉션 만들기",
    deleteFolder: "컬렉션 삭제",
    move: "컬렉션으로 이동",
    mcp: "MCP 연결",
    share: board?.format === "note" ? "노트 공유" : "대시보드 공유",
    import: "파일 가져오기",
    account: "내 워크스페이스",
  };
  const revoke = (row) =>
    act(async () => {
      if (!confirm("이 " + (share ? "링크를 해제" : "연결을 해제") + "할까요?"))
        return;
      await api("/revoke", { id: row.id, kind: row.kind });
      show("");
      await update();
      notify("해제했어요.");
    });
  const submit = () =>
    act(async () => {
      if (connect) {
        const r = share
          ? await api("/boards/" + board.id + "/share", {
              name: name.trim() || "검토 링크",
              role: kind,
            })
          : await api("/agents", {
              name,
              board: target || undefined,
              readOnly: kind === "read",
            });
        show(
          share
            ? location.origin + "/review#id=" + board.id + "&access=" + r.token
            : r.token,
        );
        enter("");
        await update();
        return;
      }
      if (which === "move")
        await api("/boards/" + seed.id + "/meta", { collection: value });
      else if (which === "folder") {
        await api("/folders", { name });
        seed.go("folder", name.trim());
      } else if (which === "deleteFolder") {
        await api("/folders", { name: value, remove: true });
        seed.go("all");
      }
      await update();
      close();
    });
  const selectFile = (f) =>
    act(async () => {
      if (!f) return;
      if (!/\.(html?|md|markdown)$/i.test(f.name))
        throw Error("HTML 또는 Markdown 파일을 선택하세요.");
      if (f.size > 3200000) throw Error("80만 글자 이하 파일을 선택하세요.");
      const source = await f.text();
      if (!source.trim() || source.length > 800000)
        throw Error("본문은 1~800,000자로 입력하세요.");
      dialog("editor", {
        collection: value,
        format: /\.html?$/i.test(f.name) ? "html" : "markdown",
        title: f.name.replace(/\.[^.]+$/, "").slice(0, 100),
        source,
      });
    });
  return (
    <Modal title={names[which]} close={close}>
      {connect ? (
        <>
          {share ? (
            <>
              <p className="help">
                링크를 가진 사람이 최신 버전을 볼 수 있어요. 댓글 링크는 발급
                시점의 버전부터 피드백을 함께 표시해요.
              </p>
              <div className="row spread entry">
                <div className="truncate">
                  <LockKeyhole size={14} /> 소유자 전용 주소
                </div>
                <CopyButton value={boardUrl(board.id)} />
              </div>
            </>
          ) : (
            <>
              <p className="help">
                Codex, Claude Code 등에서 노트와 대시보드를 읽고 수정하세요.
                원격 MCP를 추가하고 인증 방식은 Bearer 토큰으로 설정하세요.
              </p>
              <div className="row codeLine">
                <code>{location.origin}/mcp</code>
                <CopyButton value={location.origin + "/mcp"} />
              </div>
            </>
          )}
          {result ? (
            <div className="secret">
              <b>{share ? "검토 링크" : "새 연결 키"}</b>
              <p>
                지금 한 번만 보여요.{" "}
                {share
                  ? "링크를 복사해 전달하세요."
                  : "안전한 곳에 보관하세요."}
              </p>
              <div className="row codeLine">
                <input
                  readOnly
                  value={result}
                  type={share ? "text" : "password"}
                  onClick={(e) => e.target.select()}
                />
                <CopyButton value={result} />
              </div>
              <button className="btn" onClick={() => show("")}>
                완료
              </button>
            </div>
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <label>
                {share ? "링크 이름" : "연결 이름"}
                <input
                  value={name}
                  placeholder={share ? "예) 디자인 리뷰" : "예) Claude Code"}
                  onChange={(e) => enter(e.target.value)}
                  maxLength={60}
                />
              </label>
              {mcp && (
                <label>
                  범위
                  <Select
                    label="연결 범위"
                    value={target}
                    onChange={(e) => choose(e.target.value)}
                  >
                    <option value="">전체 · 생성 가능</option>
                    {data.boards
                      .filter((b) => !b.archived)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title}
                        </option>
                      ))}
                  </Select>
                </label>
              )}
              <div className="row spread">
                <Select
                  label="권한"
                  value={kind}
                  onChange={(e) => set(e.target.value)}
                >
                  {share ? (
                    <>
                      <option value="view">보기만 가능</option>
                      <option value="comment">보기 및 댓글</option>
                    </>
                  ) : (
                    <>
                      <option value="view">읽기 및 수정</option>
                      <option value="read">읽기 전용</option>
                    </>
                  )}
                </Select>
                <button
                  className="btn primary"
                  disabled={busy || (mcp && !name.trim())}
                >
                  {share ? <Link2 /> : <KeyRound />}
                  {share ? "링크 만들기" : "연결 키 발급"}
                </button>
              </div>
            </form>
          )}
          <div className="entries">
            {(share ? board.links : data.agents).map((row) => (
              <div key={row.id} className="row spread entry">
                <span className="truncate">
                  {row.name}
                  <small>
                    {share
                      ? row.role === "view"
                        ? "보기"
                        : "댓글"
                      : (row.readOnly ? "읽기" : "수정") +
                        " · " +
                        (data.boards.find((b) => b.id === row.board)?.title ||
                          "전체")}{" "}
                    · {pretty(row.created)}
                  </small>
                </span>
                <Icon label={row.name + " 해제"} onClick={() => revoke(row)}>
                  <Trash2 />
                </Icon>
              </div>
            ))}
          </div>
        </>
      ) : which === "account" ? (
        <>
          <p className="help">
            내 문서 {data.boards.length}개 · MCP 연결 {data.agents.length}개
          </p>
          <button
            className="btn"
            onClick={() =>
              act(async () => {
                await api("/logout", {});
                location.replace("/");
              })
            }
          >
            <LogOut />
            로그아웃
          </button>
        </>
      ) : which === "import" ? (
        <>
          <p className="help">
            HTML이나 Markdown 파일을 열고 미리보기에서 확인한 후 저장하세요.
            외부 리소스는 불러오지 않아요.
          </p>
          <input
            hidden
            ref={file}
            type="file"
            accept=".html,.htm,.md,.markdown"
            onChange={(e) => selectFile(e.target.files[0])}
          />
          <button
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              selectFile(e.dataTransfer.files[0]);
            }}
            onClick={() => file.current.click()}
          >
            <CloudUpload />
            파일을 끌어놓거나 선택하세요<small>HTML · MD · 최대 80만 자</small>
          </button>
        </>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {which === "folder" ? (
            <input
              autoFocus
              placeholder="컬렉션 이름"
              maxLength={50}
              value={name}
              onChange={(e) => enter(e.target.value)}
            />
          ) : which === "move" ? (
            <FolderSelect
              value={value}
              change={change}
              folders={data.folders}
            />
          ) : (
            <p>‘{value}’ 컬렉션을 삭제할까요? 안에 있는 문서는 남아 있어요.</p>
          )}
          <button
            className="btn primary"
            disabled={busy || (which === "folder" && !name.trim())}
          >
            {which === "folder" ? "만들기" : which === "move" ? "이동" : "삭제"}
          </button>
        </form>
      )}
      <Notice error={error} />
    </Modal>
  );
}
function App() {
  const [data, set] = useState(null),
    [board, select] = useState(null),
    [tab, panel] = useState(""),
    [modal, display] = useState(null),
    [toast, info] = useState(""),
    [login, need] = useState(false),
    [error, err] = useState(""),
    [filter, setFilter] = useState(filters),
    [loading, busy] = useState(false);
  const timer = useRef(),
    ticket = useRef(0),
    noteGuard = useRef(null);
  function newNote(collection = "", push = true) {
    ticket.current++;
    busy(false);
    if (push) history.pushState({}, "", "/b/new");
    setFilter((prev) => ({
      ...prev,
      query: "",
      collection,
      section: collection ? "folder" : "all",
      kind: prev.kind === "note" ? "note" : "all",
    }));
    select({
      format: "note",
      title: "",
      source: "",
      collection,
      links: [],
      comments: [],
      editKey: crypto.randomUUID(),
    });
    panel("");
    dismiss();
  }
  const dialog = (which, seed = {}) => display({ which, seed }),
    dismiss = () => display(null);
  const notify = (msg) => {
    clearTimeout(timer.current);
    info(msg);
    timer.current = setTimeout(() => info(""), 3600);
  };
  const load = async () => {
    const result = await api("/boards");
    set(result);
    return result;
  };
  const refresh = async (id = board?.id) => {
    if (!guest) await load();
    if (id) {
      const b = await api("/boards/" + id);
      select((prev) =>
        prev?.id === id && prev.format === "note"
          ? { ...prev, links: b.links }
          : b,
      );
    }
  };
  async function mutate(path, d) {
    try {
      await api(path, d);
      await load();
      return true;
    } catch (e) {
      notify(clientError(e));
      return false;
    }
  }
  async function open(id, action = "", push = true) {
    const n = ++ticket.current;
    busy(true);
    try {
      const b = await api("/boards/" + id);
      if (ticket.current !== n) return;
      if (action === "copy") {
        const copy = await api("/boards", {
          title: b.title.slice(0, 94) + " 복사본",
          source: b.source,
          datasets: b.datasets,
          format: b.format,
          collection: b.collection,
        });
        await load();
        notify("복제했어요.");
        return open(copy.id);
      }
      setFilter((f) => (f.templateSource ? { ...f, templateSource: null } : f));
      if (push) history.pushState({}, "", "/b/" + id);
      select(b);
      panel(["history", "comments"].includes(action) ? action : "");
      if ((action === "editor" && b.format !== "note") || action === "share")
        dialog(action, b);
    } catch (e) {
      if (n === ticket.current) {
        if (!push) err(clientError(e));
        else notify(clientError(e));
      }
    } finally {
      if (n === ticket.current) busy(false);
    }
  }
  function back() {
    ticket.current++;
    history.pushState({}, "", "/");
    select(null);
    panel("");
    dismiss();
    err("");
    busy(false);
    load().catch((e) => need(e.status === 401));
  }
  const boot = async () => {
    err("");
    need(false);
    try {
      if (guest) {
        if (!guest.id || !guest.token)
          throw Error("올바른 공유 링크를 열어주세요.");
        return await open(guest.id, "", false);
      }
      await load();
      const id = location.pathname.match(/^\/b\/([0-9a-f-]{36})$/)?.[1];
      if (location.pathname === "/b/new") newNote("", false);
      else if (id) await open(id, "", false);
      else select(null);
    } catch (e) {
      if (e.status === 401) need(true);
      else err(clientError(e));
    }
  };
  useEffect(() => {
    (async () => {
      if (launch && !guest)
        try {
          await api("/login", { key: launch });
        } catch (e) {
          notify(clientError(e));
        }
      await boot();
    })();
    const pop = async () => {
      const guard = noteGuard.current;
      const request = ++ticket.current;
      if (guard) {
        const ok = await guard.leave();
        if (request !== ticket.current) return;
        if (!ok) {
          history.pushState({}, "", guard.path());
          return;
        }
        select(null);
      }
      dismiss();
      await boot();
    };
    const focus = () => {
      if (
        !guest &&
        location.pathname === "/" &&
        !document.querySelector("dialog,.editor")
      )
        load().catch(() => {});
    };
    window.addEventListener("popstate", pop);
    window.addEventListener("focus", focus);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("focus", focus);
    };
  }, []);
  useEffect(() => {
    document.title = (board ? board.title + " · " : "") + "109";
  }, [board?.title]);
  const saved = async (id) => {
    dismiss();
    notify("저장했어요.");
    if (id === board?.id) {
      panel("");
      await refresh(id);
    } else {
      setFilter({ ...filters, layout: filter.layout });
      await open(id);
      await load();
    }
  };
  if (login) return <Login ready={boot} />;
  if (error)
    return (
      <div className="login center">
        <div>
          <Brand />
          <p>{error}</p>
          <button
            className="btn"
            onClick={guest ? () => location.reload() : back}
          >
            {guest ? "다시 확인" : "모음으로 돌아가기"}
          </button>
        </div>
      </div>
    );
  return (
    <>
      {modal?.which === "editor" ? (
        <Editor
          seed={modal.seed}
          close={dismiss}
          saved={saved}
          folders={data.folders}
        />
      ) : board?.format === "note" && !board.archived && !guest && !tab ? (
        <React.Suspense fallback={<Spin />}>
          <Note
            key={board.editKey || board.id}
            board={board}
            guard={noteGuard}
            close={back}
            notify={notify}
            saved={(result) => select((prev) => ({ ...prev, ...result }))}
            inspect={(id, action) => open(id, action, false)}
          />
        </React.Suspense>
      ) : board ? (
        <Detail
          key={board.id}
          templates={() => {
            back();
            setFilter((f) => ({
              ...f,
              section: "templates",
              query: "",
              collection: board.collection,
              templateSource: board.id,
            }));
          }}
          board={board}
          tab={tab}
          panel={panel}
          dialog={dialog}
          notify={notify}
          reload={async () => {
            try {
              const b = await api("/boards/" + board.id);
              select(b);
            } catch (e) {
              if (guest) err(clientError(e));
              throw e;
            }
          }}
          close={back}
        />
      ) : data ? (
        <Library
          {...{
            data,
            open,
            newNote,
            dialog,
            notify,
            mutate,
            refresh: load,
            filter,
            setFilter,
          }}
        />
      ) : (
        <Spin />
      )}
      {modal && modal.which !== "editor" && (
        <Settings
          {...modal}
          {...{ data, board, dialog, notify }}
          close={dismiss}
          update={() => refresh()}
        />
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
      {loading && <div className="progress" />}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
