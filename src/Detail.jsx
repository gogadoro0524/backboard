import React, { useState, useRef, useEffect } from "react";
import {
  ChevronLeft,
  Database,
  PanelsTopLeft,
  Folder,
  ArrowUp,
  Check,
  ArchiveRestore,
  Copy,
  CodeXml,
  Download,
  History,
  Share2,
  SquarePen,
  MessageSquare,
  X,
  CornerDownLeft,
  Pin,
  RotateCcw,
  CheckCircle2,
  Play,
  Eye,
  MousePointer2,
  RefreshCw,
} from "lucide-react";
import {
  Frame,
  Brand,
  Notice,
  Icon,
  Select,
  FolderSelect,
  Kind,
  pretty,
  api,
  guest,
  clientError,
} from "./core.jsx";

import DataEditor from "./templates/DataEditor.jsx";

export function Editor({ seed, folders, close, saved }) {
  const [title, name] = useState(seed.title || ""),
    [source, write] = useState(seed.source || ""),
    [format, set] = useState(seed.format || "html"),
    [collection, folder] = useState(seed.collection || ""),
    [note, describe] = useState("");
  const [preview, show] = useState(false),
    [busy, lock] = useState(false),
    [error, err] = useState(""),
    [conflict, compare] = useState(null),
    [baseVersion, setBase] = useState(seed.version);
  const requestId = useRef(crypto.randomUUID());
  const dirty =
    title !== (seed.title || "") ||
    source !== (seed.source || "") ||
    format !== (seed.format || "html") ||
    !!note;
  const leave = () => {
    if (!dirty || confirm("저장하지 않은 변경을 버릴까요?")) close();
  };
  useEffect(() => {
    const warn = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function save(nextBase = baseVersion) {
    lock(true);
    err("");
    if (nextBase !== baseVersion) setBase(nextBase);
    try {
      const data = { title, source, format };
      const b = seed.id
        ? await api("/boards/" + seed.id + "/update", {
            ...data,
            baseVersion: nextBase,
            note,
          })
        : await api("/boards", {
            ...data,
            collection,
            requestId: requestId.current,
          });
      compare(null);
      saved(b.id);
    } catch (e) {
      err(clientError(e));
      if (e.status === 409 && seed.id) {
        const latest = await api("/boards/" + seed.id).catch(() => null);
        compare(latest && !latest.archived ? latest : null);
      }
    } finally {
      lock(false);
    }
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([source], { type: "text/plain" }));
    a.download = (title || "untitled") + (format === "html" ? ".html" : ".md");
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }
  return (
    <section className="full editor">
      <header className="bar">
        <Icon label="편집기 닫기" onClick={leave}>
          <ChevronLeft />
        </Icon>
        <input
          aria-label="대시보드 제목"
          autoFocus={!title}
          className="docTitle"
          value={title}
          maxLength={100}
          onChange={(e) => name(e.target.value)}
          placeholder="대시보드 제목"
        />
        <div className="row right">
          <Icon label="소스 내려받기" onClick={download}>
            <Download />
          </Icon>
          <button
            className="btn primary"
            disabled={!title.trim() || !source.trim() || busy || !!conflict}
            onClick={() => save()}
          >
            <Check />
            {busy ? "저장 중" : seed.id ? "버전 저장" : "만들기"}
          </button>
        </div>
      </header>
      <div className="editTools row">
        <Select
          label="문서 유형"
          value={format}
          onChange={(e) => set(e.target.value)}
        >
          <option value="html">HTML</option>
          <option value="markdown" disabled={!!seed.datasets?.length}>
            Markdown
          </option>
        </Select>
        {!seed.id ? (
          <FolderSelect folders={folders} value={collection} change={folder} />
        ) : (
          <input
            placeholder={"v" + baseVersion + "에서 바꾼 내용 (선택)"}
            value={note}
            onChange={(e) => describe(e.target.value)}
            maxLength={200}
          />
        )}
        <button className="btn mobileOnly" onClick={() => show(!preview)}>
          {preview ? "코드" : "미리보기"}
        </button>
        <small>
          {seed.id
            ? "저장하면 공유 링크에도 반영됩니다."
            : "비공개로 만들어집니다."}
        </small>
      </div>
      <Notice error={error} />
      <div className={"splitEdit " + (preview ? "previewOnly" : "")}>
        <div className="pane">
          <h4>
            <CodeXml /> 원본{" "}
            <span>{source.length.toLocaleString()} / 800,000</span>
          </h4>
          <textarea
            aria-label="원본 소스"
            spellCheck={false}
            autoFocus={!!title}
            value={source}
            onChange={(e) => write(e.target.value)}
            placeholder={
              format === "html"
                ? "<h1>나의 첫 대시보드</h1>\n<p>HTML과 CSS를 붙여넣으세요.</p>"
                : "# 나의 첫 문서\n\nMarkdown을 입력하세요."
            }
          />
        </div>
        <div className={"pane " + (conflict ? "conflict" : "")}>
          {conflict ? (
            <>
              <h4>서버 원본 v{conflict.version} · 내 초안은 왼쪽에 보관 중</h4>
              <textarea readOnly value={conflict.source} />
              <div className="row" style={{ padding: "8px 12px" }}>
                <button className="btn" onClick={download}>
                  내 초안 내려받기
                </button>
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => {
                    setBase(conflict.version);
                    compare(null);
                    err("");
                  }}
                >
                  v{conflict.version} 기준으로 계속
                </button>
                <button
                  className="btn primary"
                  disabled={!title.trim() || !source.trim() || busy}
                  onClick={() => save(conflict.version)}
                >
                  v{conflict.version} 위에 저장
                </button>
              </div>
            </>
          ) : (
            <>
              <h4>
                <Eye /> 미리보기 <span>외부 리소스와 스크립트 차단</span>
              </h4>
              {source ? (
                <Frame
                  board={{ title, format, source, datasets: seed.datasets }}
                />
              ) : (
                <div className="empty">
                  <Eye />
                  입력한 내용이 여기에 표시돼요.
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
export function Detail({
  board: b,
  templates,
  reload,
  close,
  dialog,
  tab,
  panel,
  notify,
}) {
  const [editingData, editData] = useState(false);
  const [old, set] = useState(null),
    [run, exec] = useState(false),
    [busy, lock] = useState(false),
    [comment, say] = useState(""),
    [pin, point] = useState(null),
    [pinMode, aim] = useState(false),
    [showDone, toggle] = useState(false);
  const current = old || b;
  const reviewable = !guest || b.role === "comment";
  const openComments = b.comments.filter((c) => !c.resolved);
  const shown = showDone ? b.comments : openComments;
  const input = useRef();
  const doAction = async (fn) => {
    if (busy) return;
    lock(true);
    try {
      await fn();
    } catch (e) {
      notify(clientError(e));
    } finally {
      lock(false);
    }
  };
  const post = (route, data) => api("/boards/" + b.id + "/" + route, data);
  const add = () => {
    if (comment.trim())
      doAction(async () => {
        await post("comments", { version: b.version, body: comment, ...pin });
        say("");
        point(null);
        await reload();
      });
  };
  function switchTab(next) {
    set(null);
    exec(false);
    panel(next === tab ? "" : next);
    aim(false);
    point(null);
  }
  function tryScript() {
    if (
      run ||
      confirm(
        "이 문서의 스크립트를 격리된 화면에서 실행할까요? 출처를 신뢰하는 경우에만 실행하세요.",
      )
    )
      exec(!run);
  }
  return (
    <section className="full">
      <header className="bar">
        {!guest ? (
          <Icon label="모음으로" onClick={close}>
            <ChevronLeft />
          </Icon>
        ) : (
          <img width="25" src="/mark.svg" />
        )}
        <Kind format={current.format} />
        <b className="truncate">{current.title}</b>
        <small className="ver">v{current.version}</small>
        <div className="right row">
          <Icon
            label="새로고침"
            onClick={() =>
              doAction(async () => {
                set(null);
                exec(false);
                await reload();
                notify("최신 버전을 불러왔어요.");
              })
            }
          >
            <RefreshCw />
          </Icon>
          {current.format === "html" &&
            /<script| on\w+=/i.test(current.source) && (
              <button className="btn" onClick={tryScript}>
                <Play />
                {run ? "실행 중지" : "스크립트 실행"}
              </button>
            )}
          {reviewable && (
            <button
              className={"btn tool " + (tab === "comments" ? "selected" : "")}
              aria-label="댓글"
              onClick={() => switchTab("comments")}
            >
              <MessageSquare />
              <span>댓글</span>
              {openComments.length || ""}
            </button>
          )}
          {!guest && (
            <>
              <Icon
                label="버전 기록"
                className={tab === "history" ? "selected" : ""}
                onClick={() => switchTab("history")}
              >
                <History />
              </Icon>
              {!b.archived ? (
                <>
                  {b.format === "html" && !old && (
                    <>
                      <Icon label="템플릿으로 저장" onClick={templates}>
                        <PanelsTopLeft />
                      </Icon>
                      <button
                        className="btn tool"
                        aria-label="데이터"
                        onClick={() => editData(true)}
                      >
                        <Database />
                        <span>데이터</span>
                      </button>
                    </>
                  )}
                  {b.format !== "note" && (
                    <button
                      className="btn tool"
                      aria-label="편집"
                      onClick={() => dialog("editor", b)}
                    >
                      <SquarePen />
                      <span>편집</span>
                    </button>
                  )}
                  <button
                    aria-label="공유"
                    className="btn tool primary"
                    onClick={() => dialog("share", b)}
                  >
                    <Share2 />
                    <span>공유</span>
                  </button>
                </>
              ) : (
                <button
                  className="btn"
                  onClick={() =>
                    doAction(async () => {
                      await post("meta", { archived: false });
                      await reload();
                    })
                  }
                >
                  <ArchiveRestore />
                  복원
                </button>
              )}
            </>
          )}
        </div>
      </header>
      {editingData && !guest && !b.archived && (
        <DataEditor
          board={b}
          close={() => editData(false)}
          save={async ({ baseVersion, datasets }) => {
            await api("/boards/" + b.id + "/update", {
              baseVersion,
              datasets,
              note: "데이터 수정",
            });
            await reload();
            editData(false);
            notify("데이터를 저장했어요.");
          }}
        />
      )}
      {old && (
        <div className="old row spread">
          <span>이전 버전 v{old.version} 미리보기</span>
          <button className="btn" onClick={() => set(null)}>
            최신 보기
          </button>
          {!b.archived && (
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                doAction(async () => {
                  await post("restore", {
                    version: old.version,
                    baseVersion: b.version,
                  });
                  set(null);
                  exec(false);
                  await reload();
                  notify("이전 내용을 새 버전으로 복원했어요.");
                })
              }
            >
              <RotateCcw />이 버전 복원
            </button>
          )}
        </div>
      )}
      <div className="detailBody">
        <div className="previewWrap">
          <Frame board={current} run={run} />
          {tab === "comments" &&
            shown.map(
              (c, i) =>
                c.version === b.version &&
                c.x != null && (
                  <button
                    key={c.id}
                    className="marker"
                    title={c.body}
                    style={{ left: c.x * 100 + "%", top: c.y * 100 + "%" }}
                    onClick={() =>
                      document
                        .getElementById(c.id)
                        ?.scrollIntoView({ behavior: "smooth" })
                    }
                  >
                    {i + 1}
                  </button>
                ),
            )}
          {pin && (
            <span
              className="marker"
              style={{ left: pin.x * 100 + "%", top: pin.y * 100 + "%" }}
            >
              +
            </span>
          )}
          {pinMode && (
            <button
              className="pinLayer"
              aria-label="화면에 위치 지정"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const clamp = (n) =>
                  Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0.5));
                point({
                  x: clamp((e.clientX - r.x) / r.width),
                  y: clamp((e.clientY - r.y) / r.height),
                });
                aim(false);
                input.current?.focus();
              }}
            />
          )}
        </div>
        {tab && (
          <aside className="drawer">
            <div className="bar">
              <h3>{tab === "history" ? "버전 기록" : "댓글"}</h3>
              <Icon
                label="패널 닫기"
                className="right"
                onClick={() => switchTab(tab)}
              >
                <X />
              </Icon>
            </div>
            {tab === "history" && !guest ? (
              <div className="scroll">
                {b.history.map((v) => (
                  <button
                    key={v.version}
                    className={
                      "version " +
                      (current.version === v.version ? "selected" : "")
                    }
                    onClick={() =>
                      doAction(async () => {
                        exec(false);
                        set(
                          v.version === b.version
                            ? null
                            : await api(
                                "/boards/" + b.id + "?version=" + v.version,
                              ),
                        );
                      })
                    }
                  >
                    <b>
                      v{v.version} {v.version === b.version ? "· 최신" : ""}
                    </b>
                    <p>{v.note}</p>
                    <small>
                      {v.author} · {pretty(v.updated)}
                    </small>
                  </button>
                ))}
              </div>
            ) : (
              <>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={showDone}
                    onChange={(e) => toggle(e.target.checked)}
                  />
                  해결한 댓글 포함
                </label>
                <div className="scroll">
                  {!shown.length && (
                    <div className="empty">
                      <MessageSquare />
                      표시할 댓글이 없어요.
                    </div>
                  )}
                  {shown.map((c, i) => (
                    <div
                      key={c.id}
                      id={c.id}
                      className={"comment " + (c.resolved ? "resolved" : "")}
                    >
                      <div className="row spread">
                        <b>
                          {c.x != null && <small>{i + 1} · </small>}
                          {c.author}
                        </b>
                        {!guest && (
                          <Icon
                            label={c.resolved ? "다시 열기" : "해결"}
                            onClick={() =>
                              doAction(async () => {
                                await post("resolve", {
                                  id: c.id,
                                  resolved: !c.resolved,
                                });
                                await reload();
                              })
                            }
                          >
                            <CheckCircle2 />
                          </Icon>
                        )}
                      </div>
                      <small>
                        v{c.version} · {pretty(c.created)}{" "}
                        {c.resolved ? "· 해결됨" : ""}
                      </small>
                      <p>{c.body}</p>
                    </div>
                  ))}
                </div>
                {!b.archived && (
                  <div className="newComment">
                    <textarea
                      ref={input}
                      placeholder="피드백을 남겨보세요"
                      value={comment}
                      maxLength={3000}
                      onChange={(e) => say(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
                          add();
                      }}
                    />
                    <div className="row spread">
                      <button
                        className="sort"
                        onClick={() => {
                          if (pin) point(null);
                          else aim(!pinMode);
                        }}
                      >
                        <Pin />
                        {pin
                          ? "위치 지우기"
                          : pinMode
                            ? "화면을 눌러 위치 지정"
                            : "위치 표시"}
                      </button>
                      <Icon
                        label="댓글 등록"
                        className="primary"
                        disabled={!comment.trim() || busy}
                        onClick={add}
                      >
                        <ArrowUp />
                      </Icon>
                    </div>
                  </div>
                )}
              </>
            )}
          </aside>
        )}
      </div>
    </section>
  );
}
