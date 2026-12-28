import React, { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { StarterKit } from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import {
  ChevronLeft,
  MoreHorizontal,
  History,
  MessageSquare,
  Share2,
  Download,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  SquareCode,
  Minus,
  Bold,
  Italic,
  Strikethrough,
  Code,
  Link2,
  Check,
} from "lucide-react";
import { Icon, api, clientError } from "./core.jsx";
import { noteWriter } from "./noteSave.js";
import "./note.css";

const blocks = [
  [Heading1, "큰 제목", "h1", (c) => c.setHeading({ level: 1 })],
  [Heading2, "소제목", "h2", (c) => c.setHeading({ level: 2 })],
  [ListChecks, "할 일", "task todo 체크", (c) => c.toggleTaskList()],
  [List, "글머리 목록", "bullet", (c) => c.toggleBulletList()],
  [ListOrdered, "번호 목록", "number", (c) => c.toggleOrderedList()],
  [Quote, "인용", "quote", (c) => c.toggleBlockquote()],
  [SquareCode, "코드 블록", "code", (c) => c.toggleCodeBlock()],
  [Minus, "구분선", "divider", (c) => c.setHorizontalRule()],
];
const marks = [
  [Bold, "굵게", "bold", (c) => c.toggleBold()],
  [Italic, "기울임", "italic", (c) => c.toggleItalic()],
  [Strikethrough, "취소선", "strike", (c) => c.toggleStrike()],
  [Code, "인라인 코드", "code", (c) => c.toggleCode()],
];

function BlockEditor({ source, writer, editorRef }) {
  const [popup, show] = useState(null);
  const active = useRef(null);
  function display(value) {
    active.current = value;
    show(value);
  }
  function suggest({ editor }) {
    const { $from, empty, from } = editor.state.selection;
    const value = $from.parent.textContent;
    if (
      !empty ||
      $from.parent.type.name !== "paragraph" ||
      $from.depth !== 1 ||
      $from.parentOffset !== value.length ||
      !/^\/[^/]{0,16}$/.test(value)
    )
      return display(null);
    const query = value.slice(1).toLowerCase().replace(/\s/g, "");
    const choices = blocks.filter(([, name, alias]) =>
      (name + alias).replace(/\s/g, "").includes(query),
    );
    if (!choices.length) return display(null);
    const rect = editor.view.coordsAtPos(from);
    const bottom = window.visualViewport?.height ?? innerHeight;
    const above =
      bottom - rect.bottom < choices.length * 37 + 24 && rect.top > bottom / 2;
    const style = {
      left: Math.max(8, Math.min(rect.left, innerWidth - 202)),
      top: above ? rect.top - 7 : rect.bottom + 7,
      maxHeight: Math.max(
        82,
        above ? rect.top - 16 : bottom - rect.bottom - 16,
      ),
      transform: above ? "translateY(-100%)" : undefined,
    };
    display({ choices, index: 0, from: from - value.length, to: from, style });
  }
  function apply(choice) {
    const { from, to } = active.current;
    display(null);
    choice[3](editor.chain().focus().deleteRange({ from, to })).run();
  }
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, autolink: false },
        underline: false,
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Markdown,
      Placeholder.configure({
        placeholder: ({ node, editor }) =>
          editor.isEmpty && node.type.name === "paragraph"
            ? "글을 쓰거나 /를 입력하세요"
            : "",
      }),
    ],
    content: source,
    contentType: "markdown",
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": "노트 본문",
        "aria-multiline": "true",
        spellcheck: "false",
      },
      handleKeyDown(_view, e) {
        const current = active.current;
        if (!current || e.isComposing || e.keyCode === 229) return false;
        const { choices, index } = current;
        if (e.key === "Escape") display(null);
        else if (e.key === "Enter" || e.key === "Tab") apply(choices[index]);
        else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          const next =
            (index + (e.key === "ArrowUp" ? -1 : 1) + choices.length) %
            choices.length;
          display({ ...current, index: next });
        } else return false;
        return true;
      },
    },
    onUpdate(props) {
      const { editor } = props;
      writer.change({ source: editor.isEmpty ? "" : editor.getMarkdown() });
      suggest(props);
    },
    onSelectionUpdate: suggest,
    onBlur: () => display(null),
  });
  useEffect(() => {
    editorRef.current = editor;
    const close = () => display(null);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close);
      editorRef.current = null;
    };
  }, [editor]);
  useEffect(() => {
    if (popup)
      document
        .querySelector(".blockPicker .marked")
        ?.scrollIntoView({ block: "nearest" });
  }, [popup?.index]);
  function link() {
    const url = prompt(
      "링크 주소를 입력하세요. 비우면 링크를 지워요.",
      editor.getAttributes("link").href || "",
    );
    const c = editor.chain().focus().extendMarkRange("link");
    if (url === null) return;
    if (!url.trim()) c.unsetLink().run();
    else if (/^https?:\/\//i.test(url.trim()))
      c.setLink({ href: url.trim() }).run();
    else alert("http 또는 https 주소를 입력하세요.");
  }
  return (
    <>
      <EditorContent editor={editor} />
      {popup && (
        <div
          className="popover blockPicker"
          role="listbox"
          aria-label="블록 추가"
          style={popup.style}
          onMouseDown={(e) => e.preventDefault()}
        >
          {popup.choices.map((choice, i) => {
            const [I, name] = choice;
            return (
              <button
                key={name}
                className={i === popup.index ? "marked" : ""}
                onMouseEnter={() => display({ ...popup, index: i })}
                onClick={() => apply(choice)}
              >
                <I />
                {name}
              </button>
            );
          })}
        </div>
      )}
      {editor && (
        <BubbleMenu
          editor={editor}
          options={{ placement: "top", offset: 8 }}
          className="markPicker row"
          onMouseDown={(e) => e.preventDefault()}
        >
          {marks.map(([I, label, type, command]) => (
            <Icon
              key={type}
              label={label}
              aria-pressed={editor.isActive(type)}
              onClick={() => command(editor.chain().focus()).run()}
            >
              <I />
            </Icon>
          ))}
          <Icon label="링크" onClick={link}>
            <Link2 />
          </Icon>
        </BubbleMenu>
      )}
    </>
  );
}

function download({ title, source }) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([source], { type: "text/markdown;charset=utf-8" }),
  );
  a.download = title + ".md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Preserve unsupported Markdown from an agent verbatim instead of dropping
// tables, media, or raw HTML during rich-text serialization.
const htmlTag =
  /<!--[\s\S]*?-->|<\/[a-z][a-z0-9-]*\s*>|(?<![\w$])<(?:a|abbr|article|aside|audio|b|blockquote|br|button|canvas|caption|center|cite|code|col|colgroup|dd|del|details|dfn|div|dl|dt|em|embed|fieldset|figcaption|figure|font|footer|form|h[1-6]|header|hr|i|iframe|img|input|ins|kbd|label|legend|li|main|mark|math|nav|object|ol|option|p|picture|pre|q|rp|rt|ruby|s|samp|script|section|select|small|source|span|strong|style|sub|summary|sup|svg|table|tbody|td|textarea|tfoot|th|thead|time|tr|u|ul|var|video|wbr)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*\/?>|<br\s*\/?>/i;
function needsSource(source) {
  const prose = source.replace(/^```[^\n]*\n[\s\S]*?^``` *$|`[^`\n]+`/gm, "");
  return (
    /!\[.*?\]\(|^\s*\|?\s*:?-{3,}:?\s*\|/im.test(prose) || htmlTag.test(prose)
  );
}

export default function Note({ board, close, guard, saved, inspect, notify }) {
  const [menu, setMenu] = useState(false);
  const [status, report] = useState({});
  const [title, setTitle] = useState(
    board.title === "제목 없음" ? "" : board.title,
  );
  const [raw] = useState(() => needsSource(board.source));
  const [waiting, lock] = useState(false);
  const copyRequest = useRef(null);
  const editorRef = useRef(),
    head = useRef(),
    menuRef = useRef(),
    rawRef = useRef();
  const [writer] = useState(() =>
    noteWriter(
      board,
      api,
      (result) => {
        if (location.pathname === "/b/new")
          history.replaceState({}, "", "/b/" + result.id);
        saved(result);
      },
      (state, error) => report({ state, error }),
    ),
  );
  useEffect(() => {
    window.backboardFlush = writer.save;
    guard.current = {
      path: writer.path,
      async leave() {
        lock(true);
        const ok = await writer.save();
        if (!ok) lock(false);
        return ok;
      },
    };
    const before = (e) => {
      if (writer.pending()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const keys = (e) => {
      if (e.key === "Escape") setMenu(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        writer.save();
      }
    };
    const outside = (e) => {
      if (!menuRef.current?.contains(e.target)) setMenu(false);
    };
    const hidden = () => {
      if (document.hidden && writer.pending()) writer.save();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("beforeunload", before);
    window.addEventListener("keydown", keys);
    window.addEventListener("pointerdown", outside);
    return () => {
      delete window.backboardFlush;
      guard.current = null;
      writer.cancel();
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("beforeunload", before);
      window.removeEventListener("keydown", keys);
      window.removeEventListener("pointerdown", outside);
    };
  }, [writer]);
  useEffect(() => {
    if (status.state !== "saved") return;
    const t = setTimeout(() => report({}), 1600);
    return () => clearTimeout(t);
  }, [status]);
  useEffect(() => {
    const size = () => {
      head.current.style.height = "auto";
      head.current.style.height = head.current.scrollHeight + "px";
    };
    size();
    window.addEventListener("resize", size);
    return () => window.removeEventListener("resize", size);
  }, [title]);
  async function go(action) {
    if (waiting) return;
    setMenu(false);
    lock(true);
    try {
      if (!(await writer.save())) return;
      if (!action) return close();
      if (!writer.id()) return notify("먼저 제목이나 내용을 입력하세요.");
      await inspect(writer.id(), action);
    } finally {
      lock(false);
    }
  }
  async function copyDraft() {
    if (waiting) return;
    lock(true);
    try {
      const draft = writer.snapshot();
      if (
        copyRequest.current?.title !== draft.title ||
        copyRequest.current?.source !== draft.source
      )
        copyRequest.current = {
          ...draft,
          format: "note",
          collection: board.collection,
          requestId: crypto.randomUUID(),
        };
      const copy = await api("/boards", copyRequest.current);
      await inspect(copy.id, "");
      if (location.pathname !== "/b/" + copy.id)
        history.replaceState({}, "", "/b/" + copy.id);
    } catch (e) {
      notify(clientError(e));
    } finally {
      lock(false);
    }
  }
  return (
    <div className="notePage">
      <header className="row spread noteHeader">
        <button className="noteBack" aria-label="모음으로" onClick={() => go()}>
          <ChevronLeft />{" "}
          <span className="truncate">{board.collection || "모든 문서"}</span>
        </button>
        <div className="row">
          <span className="saveState" role="status">
            {status.state === "saving" ? (
              "저장 중"
            ) : status.state === "saved" ? (
              <>
                <Check />
                저장됨
              </>
            ) : (
              ""
            )}
          </span>
          <div className="menuHost" ref={menuRef}>
            <Icon
              label="노트 메뉴"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <MoreHorizontal />
            </Icon>
            {menu && (
              <div className="popover">
                <button onClick={() => go("share")}>
                  <Share2 />
                  공유
                </button>
                <button onClick={() => go("comments")}>
                  <MessageSquare />
                  댓글
                </button>
                <button onClick={() => go("history")}>
                  <History />
                  버전 기록
                </button>
                <button
                  onClick={() => {
                    setMenu(false);
                    download(writer.snapshot());
                  }}
                >
                  <Download />
                  Markdown 저장
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      {status.error && (
        <div role="alert" className="noteAlert">
          {clientError(status.error)}
          <button onClick={() => writer.save()}>다시 저장</button>
          <button onClick={copyDraft}>복사본으로 저장</button>
          <button
            onClick={() => {
              if (confirm("이 화면의 미저장 내용을 버릴까요?")) close();
            }}
          >
            변경 취소
          </button>
        </div>
      )}
      <main className="notePaper" inert={waiting}>
        <textarea
          ref={head}
          aria-label="노트 제목"
          placeholder="제목 없음"
          autoFocus={!board.id}
          rows={1}
          maxLength={100}
          value={title}
          onChange={(e) => {
            const text = e.target.value.replace(/[\r\n]+/g, " ");
            setTitle(text);
            writer.change({ title: text });
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.nativeEvent.isComposing &&
              e.keyCode !== 229
            ) {
              e.preventDefault();
              if (raw) rawRef.current.focus();
              else if (editorRef.current) {
                editorRef.current.commands.setTextSelection(1);
                editorRef.current.view.focus();
              }
            }
          }}
        />
        {raw ? (
          <textarea
            ref={rawRef}
            className="rawNote"
            aria-label="노트 본문"
            defaultValue={board.source}
            onChange={(e) => writer.change({ source: e.target.value })}
          />
        ) : (
          <BlockEditor
            source={board.source}
            writer={writer}
            editorRef={editorRef}
          />
        )}
      </main>
    </div>
  );
}
