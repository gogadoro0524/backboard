import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  X,
  Check,
  Copy,
  FileCode2,
  NotebookPen,
  FileText,
  LoaderCircle,
  ChevronDown,
} from "lucide-react";
import { marked } from "marked";
import DOMPurify from "dompurify";
const reviewPath = location.pathname === "/review";
const fragment = new URLSearchParams(location.hash.slice(1));
export const launch = fragment.get("login");
export const guest = reviewPath
  ? { id: fragment.get("id"), token: fragment.get("access") }
  : null;
if (launch) history.replaceState(null, "", "/");
export const boardUrl = (id) => location.origin + "/b/" + id;
export const api = async (path, data) => {
  const r = await fetch("/api" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Boards": "web",
      ...(guest ? { "X-Review": guest.token || "invalid" } : {}),
    },
    body: JSON.stringify(data),
    cache: "no-store",
  });
  const b = await r
    .json()
    .catch(() => ({ error: "연결에 실패했어요. 잠시 뒤 다시 시도하세요." }));
  if (!r.ok || b.error)
    throw Object.assign(new Error(b.error || "요청 실패"), {
      status: r.status,
    });
  return b;
};
export const pretty = (t) =>
  new Date(t).toLocaleString("ko-KR", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export function ago(t) {
  const n = Math.max(0, Date.now() - t) / 60000;
  return n < 1
    ? "방금 전"
    : n < 60
      ? Math.floor(n) + "분 전"
      : n < 1440
        ? Math.floor(n / 60) + "시간 전"
        : n < 10080
          ? Math.floor(n / 1440) + "일 전"
          : pretty(t).split("일")[0] + "일";
}
export function Brand() {
  return (
    <div className="brand">
      <img src="/mark.svg" alt="" width="28" />
      Backboard
    </div>
  );
}
export function Spin() {
  return (
    <div className="center pad">
      <LoaderCircle className="spin" size={24} />
    </div>
  );
}
export function Icon({ label, children, className = "", ...other }) {
  return (
    <button
      title={label}
      aria-label={label}
      className={"icon " + className}
      {...other}
    >
      {children}
    </button>
  );
}
export function Modal({ title, desc, close, children, wide }) {
  const d = useRef();
  useEffect(() => {
    const el = d.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={d}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === d.current) close();
      }}
      className={wide ? "wide" : ""}
    >
      <div className="modal">
        <div className="row spread">
          <h2>{title}</h2>
          <Icon label="닫기" onClick={close}>
            <X />
          </Icon>
        </div>
        {desc && <p className="help">{desc}</p>}
        {children}
      </div>
    </dialog>
  );
}
export function CopyButton({ value, label = "복사", done }) {
  const [ok, set] = useState(false);
  return (
    <button
      className="btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set(true);
          setTimeout(() => set(false), 1800);
          done?.();
        } catch {
          window.prompt("아래 값을 복사하세요", value);
        }
      }}
    >
      {ok ? <Check /> : <Copy />}
      {ok ? "복사됨" : label}
    </button>
  );
}
export function Select({ label, children, ...props }) {
  return (
    <div className="select">
      <select aria-label={label} {...props}>
        {children}
      </select>
      <ChevronDown size={14} />
    </div>
  );
}
export function Kind({ format }) {
  return format === "note" ? (
    <NotebookPen />
  ) : format === "html" ? (
    <FileCode2 color="#e97339" size={16} />
  ) : (
    <FileText color="#4b6ef5" size={16} />
  );
}
const mdCss =
  "body{max-width:920px;padding:5.6%;margin:auto;color:#232738;font:18px/1.73 -apple-system,BlinkMacSystemFont,Arial,sans-serif;letter-spacing:-.02em;overflow-wrap:anywhere}h1{font-size:2.15em;line-height:1.25;margin:0 0 .8em}h2{margin-top:1em;font-size:1.44em}li{margin:.38em 0}ul:has(input){list-style:none;padding:0}blockquote{margin:1.3em 0;padding:.2em 1.3em;background:#f0f3ff;border-radius:9px;color:#4259ab}input[type=checkbox]{width:19px;height:19px;vertical-align:text-bottom;margin-right:10px;accent-color:#4169ff}input:checked{filter:none}pre,code{white-space:pre-wrap;background:#f4f5f9;border-radius:6px;padding:.15em .3em}pre{padding:1em}table{border-spacing:0;border-collapse:collapse;width:100%}td,th{padding:.5em;text-align:left;border:1px solid #dae0ec}img{max-width:100%}a{color:#354de3}";
export function markup(format, source, run) {
  const raw =
    format === "note"
      ? "<style>" +
        mdCss +
        "body{max-width:800px;font-size:17px;color:#272727}blockquote{background:none;color:#666;border-left:2px solid #ccc;border-radius:0}input[type=checkbox]{accent-color:#333}</style>" +
        DOMPurify.sanitize(marked.parse(source), {
          ALLOWED_TAGS: [
            "p",
            "table",
            "tbody",
            "thead",
            "td",
            "th",
            "tr",
            "h1",
            "h2",
            "h3",
            "h4",
            "h5",
            "h6",
            "b",
            "i",
            "s",
            "em",
            "strong",
            "ul",
            "ol",
            "li",
            "br",
            "pre",
            "code",
            "hr",
            "blockquote",
            "del",
            "input",
            "a",
          ],
          ALLOWED_ATTR: ["type", "disabled", "checked", "start"],
        })
      : format === "markdown"
        ? "<style>" +
          mdCss +
          "</style>" +
          DOMPurify.sanitize(marked.parse(source), {
            USE_PROFILES: { html: true },
          })
        : source;
  // A restrictive policy comes before all user markup. No network, same-origin,
  // forms, popups, downloads, top navigation or inherited session access.
  const csp =
    "default-src 'none';img-src data: blob:;font-src data:;style-src 'unsafe-inline';media-src data: blob:;base-uri 'none';form-action 'none';frame-src 'none';" +
    (run ? "script-src 'unsafe-inline';" : "");
  const clean = run
    ? raw
    : DOMPurify.sanitize(raw, {
        WHOLE_DOCUMENT: true,
        FORBID_TAGS: [
          "iframe",
          "meta",
          "base",
          "object",
          "embed",
          "link",
          "form",
          "script",
        ],
        FORBID_ATTR: [
          "href",
          "xlink:href",
          "srcset",
          "action",
          "formaction",
          "background",
          "ping",
        ],
        ALLOW_DATA_ATTR: true,
      });
  return (
    '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
    csp +
    '"><style>html{background:white}body{margin:0}::-webkit-scrollbar{width:0}</style>' +
    clean
  );
}
export function Frame({ board, thumb = false, run = false }) {
  const ref = useRef(),
    [w, width] = useState(0);
  useEffect(() => {
    if (!thumb) return;
    const o = new ResizeObserver(([a]) => width(a.contentRect.width));
    o.observe(ref.current);
    return () => o.disconnect();
  }, [thumb]);
  const doc = useMemo(
    () => markup(board.format, board.source || board.preview || "", run),
    [board.format, board.source, board.preview, run],
  );
  return (
    <div className={thumb ? "thumb" : "frame"} ref={ref}>
      <iframe
        key={String(run)}
        sandbox={run ? "allow-scripts" : ""}
        referrerPolicy="no-referrer"
        title={board.title || "미리보기"}
        tabIndex={thumb ? -1 : 0}
        loading={thumb ? "lazy" : "eager"}
        style={
          thumb
            ? {
                width: 800,
                height: 464,
                transform: "scale(" + w / 800 + ")",
                visibility: w ? "visible" : "hidden",
              }
            : {}
        }
        srcDoc={doc}
      />
    </div>
  );
}
export function FolderSelect({ folders, value, change }) {
  return (
    <Select
      value={value}
      label="컬렉션"
      onChange={(e) => change(e.target.value)}
    >
      <option value="">컬렉션 없음</option>
      {folders.map((f) => (
        <option key={f}>{f}</option>
      ))}
    </Select>
  );
}
export function Notice({ error }) {
  return error ? (
    <p role="alert" className="error">
      {error}
    </p>
  ) : null;
}
export const clientError = (e) =>
  e.message === "Failed to fetch"
    ? "연결이 끊겼어요. 다시 시도하세요."
    : e.message;
