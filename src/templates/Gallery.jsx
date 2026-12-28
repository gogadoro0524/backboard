import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  FileUp,
  LayoutTemplate,
  Plus,
  Search,
  Share2,
  Trash2,
  X,
  Blocks,
  ChevronLeft,
} from "lucide-react";
import { catalog } from "./catalog.mjs";
import {
  categories,
  instantiate,
  renderData,
  templateFrom,
  validateTemplate,
} from "./model.mjs";

export function Popup({ title, children, close, wide = false }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={"bb-ui bb-pop" + (wide ? " bb-wide" : "")}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="bb-body">
        <header className="bb-row">
          <h2>{title}</h2>
          <button
            type="button"
            className="bb-icon"
            aria-label="닫기"
            onClick={close}
          >
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

function Preview({ item, thumb = false, example = true }) {
  const ref = useRef();
  const [width, resize] = useState(0);
  const fit = thumb || item.builtin;
  const component = item.template.category === "component";
  const height = component ? 327 : 445;
  const html = useMemo(() => {
    let source = item.template.source;
    if (example && item.samples) {
      const { datasets } = instantiate(item.template, item.samples);
      source = renderData(source, datasets);
    }
    const csp =
      "default-src 'none';style-src 'unsafe-inline';img-src data:;base-uri 'none';form-action 'none';frame-src 'none';script-src 'none'";
    // Inert previews must not navigate on their own when a package is imported.
    source = source.replace(/<meta\b[^>]*>/gi, "");
    return (
      '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
      csp +
      '"><style>body{margin:0;background:white}::-webkit-scrollbar{display:none}</style>' +
      source
    );
  }, [item, example]);
  useEffect(() => {
    if (!fit) return;
    const o = new ResizeObserver(([{ contentRect: r }]) =>
      resize(thumb ? r.width : Math.min(r.width, (r.height * 760) / height)),
    );
    o.observe(ref.current);
    return () => o.disconnect();
  }, [fit, thumb, height]);
  return (
    <div
      className={
        (thumb ? "bb-thumb" : "bb-preview") +
        (component ? " bb-block" : "") +
        (!thumb && fit ? " bb-fit" : "")
      }
      ref={ref}
    >
      <iframe
        title={item.template.title + " 미리보기"}
        tabIndex={thumb ? -1 : 0}
        sandbox=""
        referrerPolicy="no-referrer"
        srcDoc={html}
        style={
          fit
            ? {
                width: 760,
                height,
                left: thumb ? 0 : "calc(50% - 380px)",
                transform: "scale(" + width / 760 + ")",
              }
            : undefined
        }
      />
    </div>
  );
}

export default function Gallery({ context, request, menu }) {
  const [saved, setSaved] = useState([]),
    [filter, choose] = useState("all"),
    [query, search] = useState(""),
    [mode, show] = useState(""),
    [item, select] = useState(null),
    [draft, write] = useState(null),
    [board, from] = useState(""),
    [dest, target] = useState(""),
    [folder, place] = useState(context.folder),
    [name, rename] = useState(""),
    [examples, seed] = useState(true),
    [paste, text] = useState(""),
    [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [notice, tell] = useState("");
  const input = useRef(),
    timer = useRef();
  const boards = context.boards;
  const options = boards.map((b) => (
    <option key={b.id} value={b.id}>
      {b.space ? b.space + " / " : ""}
      {b.title || "제목 없음"} · v{b.version}
    </option>
  ));
  const flash = (message) => {
    tell(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => tell(""), 2600);
  };
  async function act(fn) {
    if (busy) return;
    lock(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e.message || "다시 시도해 주세요.");
    } finally {
      lock(false);
    }
  }
  function close() {
    if (!busy) {
      show("");
      fail("");
    }
  }
  function change(mode) {
    show(mode);
    fail("");
    tell("");
  }
  async function draftFrom(id) {
    const b = id ? await request("read", { id }) : null;
    if (b && (b.archived || (b.format && b.format !== "html")))
      throw Error("HTML 대시보드를 다시 선택하세요.");
    from(id);
    write(templateFrom(b, filter === "component" ? "component" : "layout"));
    change("create");
  }
  useEffect(() => {
    act(async () => {
      setSaved(await request("list"));
      if (context.create) await draftFrom(context.selected || "");
      else if (context.example) {
        const example = catalog.find((i) => i.id === context.example);
        if (example) inspect(example);
      }
    });
    return () => clearTimeout(timer.current);
  }, []);
  const all = [...saved, ...catalog];
  const entries = all.filter(
    (i) =>
      filter === "all" ||
      (filter === "mine" ? !i.builtin : i.template.category === filter),
  );
  const visible = entries.filter(({ template: t }) =>
    (t.title + " " + t.description + " " + categories[t.category])
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function inspect(i, mode = "use") {
    select(i);
    rename(i.template.title);
    seed(!!i.samples);
    target(i.template.category === "component" ? context.selected || "" : "");
    change(mode);
  }
  async function apply() {
    const old = dest ? await request("read", { id: dest }) : null;
    if (old && (old.archived || (old.format && old.format !== "html")))
      throw Error("편집할 수 있는 HTML 대시보드를 선택하세요.");
    if (old && old.version !== boards.find((b) => b.id === dest)?.version)
      throw Error(
        "그 사이 대시보드가 바뀌었어요. 템플릿 메뉴를 다시 열어 주세요.",
      );
    const result = instantiate(
      item.template,
      examples ? item.samples : null,
      old,
    );
    await request("apply", {
      ...result,
      folder,
      title: name.trim(),
      id: dest,
      baseVersion: old?.version,
    });
  }
  async function save() {
    const added = await request("add", {
      template: validateTemplate({ ...draft, title: draft.title.trim() }),
    });
    setSaved([added, ...saved]);
    show("");
    choose("mine");
    search("");
    flash("내 템플릿에 저장했어요.");
  }
  function readFile(value) {
    if (!value) return;
    let parsed;
    try {
      parsed = JSON.parse(value);
    } catch {
      throw Error("올바른 JSON 파일이나 코드를 넣어 주세요.");
    }
    write(validateTemplate(parsed));
    from("");
    change("imported");
  }
  const t = item?.template;
  const message = error ? (
    <div role="alert" className="bb-error">
      {error}
    </div>
  ) : null;
  const status = notice ? (
    <div role="status" className="bb-status">
      {notice}
    </div>
  ) : null;
  return (
    <div className="bb-ui bb-gallery">
      <header className="bb-row bb-head">
        {menu}
        <h1>템플릿</h1>
        <button
          className="bb-btn"
          onClick={() => {
            text("");
            change("import");
          }}
        >
          <FileUp />
          가져오기
        </button>
        <button
          className="bb-btn bb-primary"
          disabled={busy}
          onClick={() => act(() => draftFrom(context.selected || ""))}
        >
          <Plus />새 템플릿
        </button>
      </header>
      <div className="bb-row bb-filters">
        <div className="bb-tabs">
          {Object.entries({
            all: "전체",
            ...categories,
            mine: "내 템플릿",
          }).map(([k, label]) => (
            <button
              key={k}
              aria-pressed={k === filter}
              onClick={() => choose(k)}
            >
              {label}
              {k === "mine" && saved.length > 0 && (
                <small>{saved.length}</small>
              )}
            </button>
          ))}
        </div>
        <label className="bb-search">
          <Search />
          <input
            type="search"
            aria-label="템플릿 검색"
            placeholder="검색"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      {!mode && (
        <>
          {message}
          {status}
        </>
      )}
      <div className="bb-cards">
        {visible.map((i) => {
          const t = i.template,
            Icon = t.category === "layout" ? LayoutTemplate : Blocks;
          return (
            <article key={i.id} className="bb-card">
              <button
                className="bb-open"
                aria-label={t.title + " 열기"}
                onClick={() => inspect(i)}
              >
                <div className={"bb-mat bb-" + (i.builtin ? i.id : t.category)}>
                  <Preview item={i} thumb />
                </div>
                <div className="bb-caption">
                  <b>{t.title}</b>
                  <small>
                    <Icon />
                    {categories[t.category]}
                    {!i.builtin ? " · 내 템플릿" : ""}
                  </small>
                </div>
              </button>
              <button
                className="bb-icon bb-share"
                title="공유"
                aria-label={t.title + " 공유"}
                onClick={() => inspect(i, "share")}
              >
                <Share2 />
              </button>
            </article>
          );
        })}
      </div>
      {!visible.length && !busy && (
        <div className="bb-empty">
          <LayoutTemplate />
          <h3>
            {query ? "검색 결과가 없어요" : "아직 저장한 템플릿이 없어요"}
          </h3>
          {query ? (
            <button className="bb-btn" onClick={() => search("")}>
              검색 지우기
            </button>
          ) : (
            <p>대시보드를 템플릿으로 저장하거나 전달받은 파일을 가져오세요.</p>
          )}
        </div>
      )}
      {mode === "use" && (
        <Popup title={t.title} wide close={close}>
          <p>
            {categories[t.category]}
            {t.description ? " · " + t.description : ""}
          </p>
          <Preview item={item} example={examples} />
          <div className="bb-line">
            {t.category === "component" && (
              <label>
                추가할 위치
                <select value={dest} onChange={(e) => target(e.target.value)}>
                  <option value="">새 대시보드</option>
                  {options}
                </select>
              </label>
            )}
            {!dest && (
              <>
                <label>
                  대시보드 이름
                  <input
                    maxLength={100}
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                  />
                </label>
                <label>
                  {context.folderLabel || "프로젝트"}
                  <select
                    value={folder}
                    onChange={(e) => place(e.target.value)}
                  >
                    {context.folders.map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
          {item.samples && (
            <label className="bb-tick">
              <input
                type="checkbox"
                checked={examples}
                onChange={(e) => seed(e.target.checked)}
              />
              예시 데이터 포함
            </label>
          )}
          {dest && (
            <p>
              기존 내용 아래에 추가하고 새 버전으로 저장합니다.
              {boards.find((b) => b.id === dest)?.shared
                ? " 기존 공유 링크에도 변경 내용이 표시됩니다."
                : ""}
            </p>
          )}
          {message}
          <footer className="bb-row">
            {!item.builtin && (
              <button
                className="bb-icon bb-danger"
                title="삭제"
                aria-label="템플릿 삭제"
                onClick={() => change("remove")}
              >
                <Trash2 />
              </button>
            )}
            <button className="bb-btn" onClick={() => change("share")}>
              <Share2 />
              공유
            </button>
            <button
              className="bb-btn bb-primary"
              disabled={busy || (!dest && !name.trim())}
              onClick={() => act(apply)}
            >
              {dest ? "컴포넌트 추가" : "대시보드 만들기"}
              <ArrowRight />
            </button>
          </footer>
        </Popup>
      )}
      {mode === "remove" && (
        <Popup title="템플릿 삭제" close={close}>
          <p>
            ‘{t.title}’을 내 템플릿에서 삭제할까요? 이미 만든 대시보드는
            유지됩니다.
          </p>
          {message}
          <footer className="bb-row">
            <button className="bb-btn" onClick={() => change("use")}>
              취소
            </button>
            <button
              className="bb-btn bb-danger"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  await request("remove", { id: item.id });
                  setSaved(saved.filter((x) => x.id !== item.id));
                  show("");
                  flash("템플릿을 삭제했어요.");
                })
              }
            >
              삭제
            </button>
          </footer>
        </Popup>
      )}
      {mode === "share" && (
        <Popup title="템플릿 공유" close={close}>
          <b>{t.title}</b>
          <p>
            HTML과 필드 구조만 전달합니다. 데이터 행과 원본 대시보드 링크는
            제외됩니다. HTML에 직접 쓴 내용은 포함되니 확인하세요.
          </p>
          <details>
            <summary>전달할 내용 확인</summary>
            <textarea
              readOnly
              aria-label="공유할 코드"
              value={JSON.stringify(t, null, 2)}
            />
          </details>
          <p>받는 사람은 템플릿 메뉴에서 가져오기를 선택하면 됩니다.</p>
          {status}
          {message}
          <footer className="bb-row">
            <button
              className="bb-btn"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  await request("copy", { template: t });
                  flash("공유 코드를 복사했어요.");
                })
              }
            >
              <Copy />
              코드 복사
            </button>
            <button
              className="bb-btn bb-primary"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  if (await request("export", { template: t }))
                    flash("파일을 저장했어요.");
                })
              }
            >
              <Download />
              파일로 저장
            </button>
          </footer>
        </Popup>
      )}
      {mode === "import" && (
        <Popup title="템플릿 가져오기" close={close}>
          <input
            type="file"
            hidden
            accept=".json,application/json"
            ref={input}
            onChange={(e) => {
              const file = e.target.files[0];
              e.target.value = "";
              if (file)
                act(async () => {
                  if (file.size > 4194304) throw Error("파일이 너무 커요.");
                  readFile(await file.text());
                });
            }}
          />
          <button
            className="bb-drop"
            disabled={busy}
            onClick={() =>
              context.native
                ? act(async () => readFile(await request("import")))
                : input.current.click()
            }
          >
            <FileUp />
            템플릿 파일 선택<small>.backboard.json</small>
          </button>
          <label>
            또는 공유 코드 붙여넣기
            <textarea
              value={paste}
              onChange={(e) => text(e.target.value)}
              placeholder="공유 코드를 붙여넣으세요."
              spellCheck={false}
            />
          </label>
          {message}
          <footer className="bb-row">
            <button
              className="bb-btn bb-primary"
              disabled={busy || !paste.trim()}
              onClick={() => act(() => readFile(paste))}
            >
              미리보기
              <ArrowRight />
            </button>
          </footer>
        </Popup>
      )}
      {(mode === "create" || mode === "imported") && (
        <Popup
          title={mode === "create" ? "새 템플릿" : "템플릿 가져오기"}
          wide
          close={close}
        >
          {mode === "create" && (
            <label>
              원본
              <select
                value={board}
                disabled={busy}
                onChange={(e) => act(() => draftFrom(e.target.value))}
              >
                <option value="">HTML 직접 입력</option>
                {options}
              </select>
            </label>
          )}
          <div className="bb-line">
            <label>
              이름
              <input
                placeholder="템플릿 이름"
                maxLength={100}
                value={draft.title}
                onChange={(e) => write({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              분류
              <select
                value={draft.category}
                onChange={(e) => write({ ...draft, category: e.target.value })}
              >
                {Object.entries(categories).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            설명
            <input
              placeholder="어떤 용도로 쓰는지 적어 주세요 (선택)"
              maxLength={200}
              value={draft.description}
              onChange={(e) => write({ ...draft, description: e.target.value })}
            />
          </label>
          <div className="bb-compose">
            <textarea
              aria-label="템플릿 HTML"
              placeholder={
                draft.category === "layout"
                  ? "대시보드 HTML을 입력하세요."
                  : "재사용할 HTML 조각을 입력하세요."
              }
              spellCheck={false}
              value={draft.source}
              onChange={(e) => write({ ...draft, source: e.target.value })}
            />
            <Preview item={{ template: draft }} />
          </div>
          <p>
            데이터 행은 제외됩니다. HTML에 직접 쓴 개인정보나 키는 미리 지워
            주세요.
          </p>
          {message}
          <footer className="bb-row">
            {mode === "imported" && (
              <button className="bb-btn" onClick={() => change("import")}>
                <ChevronLeft />
                다시 선택
              </button>
            )}
            <button
              className="bb-btn bb-primary"
              data-save="template"
              disabled={busy || !draft.title.trim() || !draft.source.trim()}
              onClick={() => act(save)}
            >
              <Check />내 템플릿에 저장
            </button>
          </footer>
        </Popup>
      )}
    </div>
  );
}
