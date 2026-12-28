import React, { useState, useEffect, useRef } from "react";
import {
  Search,
  LayoutGrid,
  PanelsTopLeft,
  Star,
  Archive,
  ArchiveRestore,
  Link2,
  Cable,
  Plus,
  FileUp,
  Check,
  Grid2X2,
  List,
  ChevronDown,
  Folder,
  ArrowDownWideNarrow,
  MoreHorizontal,
  SquarePen,
  MessageSquare,
  FolderInput,
  Share2,
  Ellipsis,
  Settings2,
  Trash2,
  PanelLeft,
  ArrowUpRight,
  X,
  FolderPlus,
  History,
  CodeXml,
  Copy,
} from "lucide-react";
import {
  Icon,
  Brand,
  Frame,
  Select,
  Kind,
  Modal,
  Notice,
  FolderSelect,
  ago,
  api,
  pretty,
} from "./core.jsx";
import Gallery from "./templates/Gallery.jsx";
import { templateApi } from "./templateApi.js";
const nav = [
  ["all", "모든 문서", LayoutGrid],
  ["templates", "템플릿", PanelsTopLeft],
  ["favorite", "즐겨찾기", Star],
  ["shared", "공유 중", Link2],
  ["archive", "보관함", Archive],
];
export default function Library({
  data,
  open,
  newNote,
  dialog,
  mutate,
  refresh,
  notify,
  filter,
  setFilter,
}) {
  const { boards, folders, agents } = data,
    { section, collection, query, kind, sort, layout } = filter;
  const [menu, pop] = useState(null),
    [mobile, show] = useState(false),
    [compact, toggle] = useState(false);
  const search = useRef();
  const change = (diff) => setFilter((f) => ({ ...f, ...diff }));
  function go(section, collection = "") {
    change({
      section,
      collection,
      kind: "all",
      query: "",
      templateSource: null,
    });
    show(false);
  }
  useEffect(() => {
    const keys = (e) => {
      if (document.querySelector("dialog[open]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (innerWidth < 850) show(true);
        setTimeout(() => search.current?.focus(), 80);
      }
      if (e.key === "Escape") {
        pop(null);
        show(false);
        search.current?.blur();
      }
    };
    const close = (e) => {
      if (!e.target.closest(".menuHost")) pop(null);
    };
    document.addEventListener("keydown", keys);
    document.addEventListener("click", close);
    return () => {
      document.removeEventListener("keydown", keys);
      document.removeEventListener("click", close);
    };
  }, []);
  const live = boards.filter((b) => !b.archived);
  const subset = boards.filter(
    (b) =>
      (section === "archive"
        ? b.archived
        : !b.archived &&
          (section === "all" ||
            (section === "favorite" && b.favorite) ||
            (section === "shared" && b.shared) ||
            (section === "folder" && b.collection === collection))) &&
      (!query ||
        [
          b.title,
          b.author,
          b.collection,
          b.format,
          b.format === "note" ? "노트 " + (b.preview || "") : "대시보드",
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase())),
  );
  const visible = subset
    .filter((b) => kind === "all" || b.format === kind)
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title, "ko")
        : b[sort] - a[sort],
    );
  const heading =
    section === "folder" ? collection : nav.find((n) => n[0] === section)[1];
  const meta = (b, d) => mutate("/boards/" + b.id + "/meta", d);
  const archive = (b) => {
    if (
      b.shared &&
      !confirm("보관하면 기존 공유 링크가 해제됩니다. 보관할까요?")
    )
      return;
    meta(b, { archived: !b.archived }).then((ok) => {
      if (ok) notify(b.archived ? "복원했어요." : "보관함으로 옮겼어요.");
    });
  };
  const create = () => dialog("editor", { collection });
  const item = (IconEl, label, fn, danger = false) => (
    <button
      className={danger ? "red" : ""}
      onClick={() => {
        pop(null);
        fn();
      }}
    >
      <IconEl />
      {label}
    </button>
  );
  return (
    <div
      className={
        "shell " + (mobile ? "mobile " : "") + (compact ? "compact" : "")
      }
    >
      {mobile && <div className="shade" onClick={() => show(false)} />}
      <aside className="sidebar">
        <div className="sidehead">
          <button aria-label="처음으로" onClick={() => go("all")}>
            <Brand />
          </button>
          <Icon
            label="메뉴 닫기"
            className="mobileOnly"
            onClick={() => show(false)}
          >
            <X />
          </Icon>
        </div>
        <label className="search">
          <Search />
          <input
            ref={search}
            aria-label="문서 검색"
            placeholder="검색"
            value={query}
            onChange={(e) =>
              change({
                query: e.target.value,
                ...(section === "templates"
                  ? { section: "all", templateSource: null }
                  : {}),
              })
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") show(false);
            }}
          />
          {query ? (
            <Icon label="검색 지우기" onClick={() => change({ query: "" })}>
              <X />
            </Icon>
          ) : (
            <kbd>⌘ K</kbd>
          )}
        </label>
        <nav>
          {nav.map(([key, label, I]) => (
            <button
              key={key}
              className={section === key ? "active" : ""}
              onClick={() => go(key)}
            >
              <I />
              {label}
            </button>
          ))}
        </nav>
        <div className="side-label row spread">
          컬렉션
          <Icon label="컬렉션 만들기" onClick={() => dialog("folder", { go })}>
            <Plus />
          </Icon>
        </div>
        <nav className="collections">
          {folders.map((f) => (
            <button
              className={
                section === "folder" && collection === f ? "active" : ""
              }
              key={f}
              onClick={() => go("folder", f)}
            >
              <Folder />
              <span className="truncate">{f}</span>
              <small>{live.filter((b) => b.collection === f).length}</small>
            </button>
          ))}
          {!folders.length && (
            <button onClick={() => dialog("folder", { go })}>
              <FolderPlus />
              컬렉션 만들기
            </button>
          )}
        </nav>
        <div className="sidefoot">
          <button className="agent" onClick={() => dialog("mcp")}>
            <Cable />
            MCP 연결{" "}
            {agents.length ? (
              <small className="count">{agents.length}</small>
            ) : (
              <ArrowUpRight />
            )}
          </button>
          <button className="profile" onClick={() => dialog("account")}>
            <div className="avatar">N</div>
            <span>내 워크스페이스</span>
            <Settings2 />
          </button>
        </div>
      </aside>
      <main className="library">
        {section === "templates" ? (
          <Gallery
            request={templateApi(open, refresh)}
            context={{
              boards: live
                .filter((b) => b.format === "html")
                .map((b) => ({ ...b, space: b.collection })),
              folderLabel: "컬렉션",
              folder: collection,
              folders: [["", "컬렉션 없음"], ...folders.map((f) => [f, f])],
              selected: filter.templateSource,
              create: !!filter.templateSource,
            }}
            menu={
              <Icon
                label="사이드바 전환"
                onClick={() =>
                  innerWidth < 850 ? show(true) : toggle(!compact)
                }
              >
                <PanelLeft />
              </Icon>
            }
          />
        ) : (
          <section className="content">
            <div className="head row spread">
              <div className="row title">
                <Icon
                  label="사이드바 전환"
                  onClick={() =>
                    innerWidth < 850 ? show(true) : toggle(!compact)
                  }
                >
                  <PanelLeft />
                </Icon>
                <h1 className="truncate">{query ? "검색 결과" : heading}</h1>
                {section === "folder" && (
                  <Icon
                    label="컬렉션 삭제"
                    onClick={() => dialog("deleteFolder", { collection, go })}
                  >
                    <Trash2 />
                  </Icon>
                )}
              </div>
              <div className="row actions">
                <Icon
                  label="가져오기"
                  onClick={() => dialog("import", { collection })}
                >
                  <FileUp />
                </Icon>
                <button className="btn" onClick={create}>
                  <Plus />새 대시보드
                </button>
                <button
                  className="btn createNote"
                  onClick={() => newNote(collection)}
                >
                  <SquarePen />새 노트
                </button>
              </div>
            </div>
            {query && (
              <button className="chip" onClick={() => change({ query: "" })}>
                {query} <X />
              </button>
            )}
            <div className="tools row spread">
              <div className="tabs">
                {[
                  ["all", "전체"],
                  ["note", "노트"],
                  ["html", "HTML"],
                  ["markdown", "Markdown"],
                ].map(([k, t]) => (
                  <button
                    key={k}
                    className={kind === k ? "chosen" : ""}
                    onClick={() => change({ kind: k })}
                  >
                    {t}
                    {k === "all" && <small>{subset.length}</small>}
                  </button>
                ))}
              </div>
              <div className="row toolsright">
                <div className="menuHost">
                  <button
                    aria-label="정렬"
                    className="sort"
                    onClick={() => pop(menu === "sort" ? null : "sort")}
                  >
                    <ArrowDownWideNarrow />
                    <span>
                      {
                        {
                          updated: "최근 수정순",
                          created: "최근 생성순",
                          title: "이름순",
                        }[sort]
                      }
                    </span>
                    <ChevronDown size={14} />
                  </button>
                  {menu === "sort" && (
                    <div className="popover">
                      {[
                        ["updated", "최근 수정순"],
                        ["created", "최근 생성순"],
                        ["title", "이름순"],
                      ].map(([v, l]) => (
                        <button
                          key={v}
                          onClick={() => {
                            change({ sort: v });
                            pop(null);
                          }}
                        >
                          {l}
                          {sort === v && <Check />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <span className="divider" />
                <div className="viewToggle">
                  {[
                    [LayoutGrid, "grid", "카드 보기"],
                    [List, "list", "목록 보기"],
                  ].map(([I, k, l]) => (
                    <Icon
                      key={k}
                      label={l}
                      className={layout === k ? "on" : ""}
                      onClick={() => {
                        localStorage.setItem("backboardView", k);
                        change({ layout: k });
                      }}
                    >
                      <I />
                    </Icon>
                  ))}
                </div>
              </div>
            </div>
            <div className={layout + " boards"}>
              {visible.map((b) => (
                <article className="card" key={b.id}>
                  <button
                    className="open"
                    aria-label={b.title + " 열기"}
                    onClick={() => open(b.id)}
                  />
                  {b.format === "note" ? (
                    <div className="thumb noteExcerpt">
                      <p>
                        {b.preview
                          ?.replace(/^#{1,6} +/gm, "")
                          .replace(/^- \[([ xX])\] /gm, (_, mark) =>
                            mark === " " ? "☐  " : "☑  ",
                          )
                          .replace(/\*\*|~~|`/g, "")
                          .replace(/\n{2,}/g, "\n")
                          .trim() || <Kind format="note" />}
                      </p>
                    </div>
                  ) : b.preview ? (
                    <Frame thumb board={b} />
                  ) : (
                    <div className="thumb placeholder">
                      <CodeXml size={42} />
                      <h3>{b.title}</h3>
                    </div>
                  )}
                  <div className="cardFoot">
                    <div className="cardBody">
                      <strong className="truncate">{b.title}</strong>
                      <div className="row small">
                        <Kind format={b.format} />
                        {b.format === "note"
                          ? "노트"
                          : b.format === "html"
                            ? "HTML"
                            : "Markdown"}
                        <i />{" "}
                        <time title={pretty(b.updated)}>
                          {b.example ? "예제" : ago(b.updated)}
                        </time>
                        {b.shared && <Link2 />}
                        {b.openComments > 0 && (
                          <>
                            <MessageSquare />
                            {b.openComments}
                          </>
                        )}
                      </div>
                    </div>
                    <div className="row cardcontrols">
                      <Icon
                        label={b.favorite ? "즐겨찾기 해제" : "즐겨찾기 추가"}
                        className={b.favorite ? "starred" : "star"}
                        onClick={() => meta(b, { favorite: !b.favorite })}
                      >
                        <Star fill={b.favorite ? "currentColor" : "none"} />
                      </Icon>
                      <div className="menuHost">
                        <Icon
                          label={b.title + " 메뉴"}
                          onClick={(e) => {
                            const el = e.currentTarget.getBoundingClientRect();
                            pop(
                              menu?.id === b.id
                                ? null
                                : {
                                    id: b.id,
                                    above: innerHeight - el.bottom < 270,
                                  },
                            );
                          }}
                        >
                          <MoreHorizontal />
                        </Icon>
                        {menu?.id === b.id && (
                          <div
                            className={"popover " + (menu.above ? "above" : "")}
                          >
                            {!b.archived && (
                              <>
                                {b.format !== "note" &&
                                  item(SquarePen, "편집", () =>
                                    open(b.id, "editor"),
                                  )}
                                {item(Share2, "공유 링크", () =>
                                  open(b.id, "share"),
                                )}
                                {item(FolderInput, "컬렉션 이동", () =>
                                  dialog("move", b),
                                )}
                                {item(Copy, "복제", () => open(b.id, "copy"))}
                              </>
                            )}
                            {item(History, "버전 기록", () =>
                              open(b.id, "history"),
                            )}
                            {item(
                              b.archived ? ArchiveRestore : Archive,
                              b.archived ? "복원하기" : "보관하기",
                              () => archive(b),
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {!visible.length && (
              <div className="empty">
                <LayoutGrid />
                <h3>
                  {query
                    ? "검색 결과가 없어요"
                    : kind === "note"
                      ? "노트가 없어요"
                      : section === "favorite"
                        ? "별표를 누르면 이곳에 모여요"
                        : section === "shared"
                          ? "공유 중인 문서가 없어요"
                          : section === "archive"
                            ? "보관함이 비어 있어요"
                            : "문서가 없어요"}
                </h3>
                {(query || section !== "all" || kind !== "all") && (
                  <button className="btn" onClick={() => go("all")}>
                    모든 문서 보기
                  </button>
                )}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
