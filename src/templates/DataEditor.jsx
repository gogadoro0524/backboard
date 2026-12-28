import React, { useEffect, useState } from "react";
import { Check, Copy, Database, Film, Plus, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { Popup } from "./Gallery.jsx";
import { types, validKey, validateDatasets, newId } from "./model.mjs";

const initial = { text: "", number: 0, boolean: false };
const blankField = { label: "", key: "", type: "text" };
const ACCESS_LABELS = {
  private: "비공개 (나만)",
  public_read: "공개 읽기",
  public_append: "폼 제출 허용 (쓰기만)",
  public_read_write: "양방향 공개 (읽기·쓰기)",
};

function formatBytes(n) {
  if (!n || n < 1024) return `${n || 0} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function MetaDbPanel({ metaRequest }) {
  const [tables, setTables] = useState([]);
  const [selected, setSelected] = useState("");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAccess, setNewAccess] = useState("public_append");
  const [newRowJson, setNewRowJson] = useState("");
  const [addingRow, setAddingRow] = useState(false);

  async function loadTables(preferName) {
    setLoading(true);
    setError("");
    try {
      const list = (await metaRequest("tables", {})) || [];
      setTables(list);
      const next =
        preferName && list.some((t) => t.name === preferName)
          ? preferName
          : selected && list.some((t) => t.name === selected)
            ? selected
            : list[0]?.name || "";
      setSelected(next);
      if (next) {
        const rows =
          (await metaRequest("query", { collection: next, limit: 500 })) || [];
        setRecords(rows);
      } else {
        setRecords([]);
      }
    } catch (e) {
      setError(e.message || "메타 DB를 불러오지 못했어요.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTables();
  }, []);

  async function pickTable(name) {
    setSelected(name);
    setError("");
    try {
      const rows =
        (await metaRequest("query", { collection: name, limit: 500 })) || [];
      setRecords(rows);
    } catch (e) {
      setError(e.message);
    }
  }

  async function createTable(e) {
    e.preventDefault();
    setError("");
    try {
      const name = newName.trim();
      await metaRequest("ensureTable", {
        name,
        label: name,
        fields: [],
        access: newAccess,
      });
      setNewName("");
      setCreating(false);
      await loadTables(name);
    } catch (e) {
      setError(e.message);
    }
  }

  async function updateAccess(table, access) {
    setError("");
    try {
      await metaRequest("ensureTable", {
        name: table.name,
        label: table.label || table.name,
        fields: table.fields || [],
        access,
      });
      await loadTables(table.name);
    } catch (e) {
      setError(e.message);
    }
  }

  async function deleteTable(name) {
    setError("");
    try {
      await metaRequest("deleteTable", { name });
      await loadTables("");
    } catch (e) {
      setError(e.message);
    }
  }

  async function insertRow(e) {
    e.preventDefault();
    setError("");
    try {
      const body = JSON.parse(newRowJson || "{}");
      await metaRequest("insert", { collection: selected, body });
      setNewRowJson("");
      setAddingRow(false);
      await loadTables(selected);
    } catch (e) {
      setError(e.message || "올바른 JSON 객체를 입력하세요.");
    }
  }

  async function removeRow(id) {
    setError("");
    try {
      await metaRequest("delete", { collection: selected, id });
      await loadTables(selected);
    } catch (e) {
      setError(e.message);
    }
  }

  const active = tables.find((t) => t.name === selected);
  const cols = (() => {
    const keys = [];
    for (const f of active?.fields || []) {
      if (!keys.includes(f.key)) keys.push(f.key);
    }
    for (const r of records) {
      if (r?.body && typeof r.body === "object") {
        for (const k of Object.keys(r.body)) {
          if (!keys.includes(k)) keys.push(k);
        }
      }
    }
    return keys;
  })();

  return (
    <>
      <div className="bb-row bb-slots">
        {tables.map((t) => (
          <button
            className="bb-btn"
            key={t.name}
            aria-pressed={selected === t.name}
            onClick={() => pickTable(t.name)}
          >
            {t.label || t.name}
            <small>{t.count ?? 0}</small>
          </button>
        ))}
        <button className="bb-btn" onClick={() => setCreating((v) => !v)}>
          <Plus />
          컬렉션
        </button>
        <button
          className="bb-icon"
          aria-label="새로고침"
          onClick={() => loadTables(selected)}
        >
          <RefreshCw />
        </button>
      </div>

      {creating && (
        <form onSubmit={createTable} className="bb-fields">
          <label>
            컬렉션 이름
            <input
              required
              value={newName}
              placeholder="responses"
              maxLength={64}
              onChange={(e) => setNewName(e.target.value)}
            />
          </label>
          <label>
            외부 공유 권한
            <select
              value={newAccess}
              onChange={(e) => setNewAccess(e.target.value)}
            >
              {Object.entries(ACCESS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <button className="bb-btn bb-primary" type="submit">
            만들기
          </button>
          <button
            className="bb-icon"
            type="button"
            onClick={() => setCreating(false)}
          >
            <X />
          </button>
        </form>
      )}

      {!loading && !tables.length && !creating && (
        <p style={{ margin: "14px 0" }}>
          아직 메타 DB 컬렉션이 없어요. 대시보드 JS에서{" "}
          <code>await backboard.insert("responses", &#123;...&#125;)</code>를
          호출하면 자동으로 생성됩니다.
        </p>
      )}

      {active && (
        <>
          <div
            className="bb-row"
            style={{ justifyContent: "space-between", margin: "8px 0" }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 12,
              }}
            >
              공유 권한
              <select
                value={active.access || "private"}
                onChange={(e) => updateAccess(active, e.target.value)}
              >
                {Object.entries(ACCESS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <div className="bb-row">
              <button
                className="bb-btn"
                onClick={() => {
                  setAddingRow((v) => !v);
                  if (!newRowJson) {
                    const tpl = Object.fromEntries(
                      cols.map((k) => [k, ""]),
                    );
                    setNewRowJson(JSON.stringify(tpl, null, 2));
                  }
                }}
              >
                <Plus />행 추가
              </button>
              <button
                className="bb-btn bb-danger"
                onClick={() => deleteTable(active.name)}
              >
                <Trash2 />
                컬렉션 삭제
              </button>
            </div>
          </div>

          {addingRow && (
            <form onSubmit={insertRow} style={{ marginBottom: 10 }}>
              <textarea
                rows={4}
                style={{
                  width: "100%",
                  fontFamily: "monospace",
                  fontSize: 12,
                  padding: 8,
                }}
                value={newRowJson}
                onChange={(e) => setNewRowJson(e.target.value)}
                placeholder='{"name": "홍길동", "message": "안녕하세요"}'
              />
              <div className="bb-row" style={{ marginTop: 6 }}>
                <button className="bb-btn bb-primary" type="submit">
                  <Check />
                  저장
                </button>
                <button
                  className="bb-btn"
                  type="button"
                  onClick={() => setAddingRow(false)}
                >
                  취소
                </button>
              </div>
            </form>
          )}

          <div className="bb-table">
            <table>
              <thead>
                <tr>
                  <th>작성자</th>
                  {cols.map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                  <th>시각</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <small>
                        {r.author === "public" ? "외부 방문자" : "나"}
                      </small>
                    </td>
                    {cols.map((k) => {
                      const val = r.body?.[k];
                      const shown =
                        val === undefined || val === null
                          ? ""
                          : typeof val === "object"
                            ? JSON.stringify(val)
                            : String(val);
                      return (
                        <td key={k} style={{ maxWidth: 220, wordBreak: "break-word" }}>
                          {shown}
                        </td>
                      );
                    })}
                    <td>
                      <small>
                        {r.created
                          ? new Date(r.created).toLocaleString("ko-KR", {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </small>
                    </td>
                    <td>
                      <button
                        className="bb-icon"
                        aria-label="행 삭제"
                        onClick={() => removeRow(r.id)}
                      >
                        <Trash2 />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!records.length && <p>저장된 레코드가 없어요.</p>}
          </div>

          <details>
            <summary>JS에서 이 컬렉션 사용하는 방법</summary>
            <pre>{`// 조회
const rows = await window.backboard.query("${active.name}");
// 추가 (폼 제출 포함)
await window.backboard.insert("${active.name}", { ${cols.slice(0, 3).map((k) => `${k}: ""`).join(", ") || 'title: "값"'} });
// 수정 · 삭제
await window.backboard.update("${active.name}", rowId, { done: true });
await window.backboard.remove("${active.name}", rowId);`}</pre>
          </details>
        </>
      )}

      {error && (
        <div className="bb-error" role="alert">
          {error}
        </div>
      )}
    </>
  );
}

function MediaPanel({ metaRequest }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  async function load() {
    setError("");
    try {
      setItems((await metaRequest("media", {})) || []);
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function attach() {
    setError("");
    try {
      const added = await metaRequest("attachMedia", {});
      if (added) await load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function remove(id) {
    setError("");
    try {
      await metaRequest("deleteMedia", { id });
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  function copyRef(name) {
    const ref = `bb-media://${name}`;
    navigator.clipboard?.writeText(ref).catch(() => {});
    setCopied(name);
    setTimeout(() => setCopied(""), 1500);
  }

  return (
    <>
      <div className="bb-row" style={{ marginBottom: 10 }}>
        <button className="bb-btn bb-primary" onClick={attach}>
          <Upload />
          영상 · 오디오 · 파일 첨부
        </button>
        <small style={{ color: "#787975" }}>
          최대 512 MiB · <code>&lt;video src="bb-media://파일명" controls&gt;</code>
        </small>
      </div>
      <div className="bb-table">
        <table>
          <thead>
            <tr>
              <th>파일명</th>
              <th>형식</th>
              <th>크기</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>
                  <small>{m.mime}</small>
                </td>
                <td>
                  <small>{formatBytes(m.bytes)}</small>
                </td>
                <td className="bb-row" style={{ justifyContent: "flex-end" }}>
                  <button
                    className="bb-btn"
                    onClick={() => copyRef(m.name)}
                    title="bb-media:// 주소 복사"
                  >
                    {copied === m.name ? <Check /> : <Copy />}
                    {copied === m.name ? "복사됨" : "경로 복사"}
                  </button>
                  <button
                    className="bb-icon"
                    aria-label="미디어 삭제"
                    onClick={() => remove(m.id)}
                  >
                    <Trash2 />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!items.length && <p>첨부된 미디어가 없어요.</p>}
      </div>
      {error && (
        <div className="bb-error" role="alert">
          {error}
        </div>
      )}
    </>
  );
}

export default function DataEditor({ board, save, metaRequest, close }) {
  const hasStatic = (board.datasets || []).length > 0;
  const [mode, setMode] = useState(
    !metaRequest || hasStatic ? "static" : "meta",
  );
  const [leaving, ask] = useState(false);
  const [sets, update] = useState(board.datasets || []),
    [index, select] = useState(0),
    [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [adding, add] = useState(!sets.length ? "set" : ""),
    [slot, enter] = useState(""),
    [field, edit] = useState(blankField);
  const set = sets[index];
  const reset = (kind = "") => {
    fail("");
    edit(blankField);
    enter("");
    add(kind);
  };
  const change = (delta) =>
    update(sets.map((s, i) => (i === index ? { ...s, ...delta } : s)));
  const rows = (records) => change({ records });
  const modify = (id, key, value) =>
    rows(
      set.records.map((r) =>
        r.id === id ? { ...r, body: { ...r.body, [key]: value } } : r,
      ),
    );
  const newRow = () =>
    rows([
      ...set.records,
      {
        id: newId(),
        body: Object.fromEntries(
          set.fields.map((f) => [f.key, initial[f.type]]),
        ),
      },
    ]);
  function create(e) {
    e.preventDefault();
    if (!validKey(field.key) || (adding === "set" && !validKey(slot)))
      return fail(
        "키는 영문자로 시작하고 영문, 숫자, 밑줄로 48자까지 입력하세요.",
      );
    const f = { ...field, label: field.label.trim() || field.key };
    if (adding === "set") {
      if (sets.some((s) => s.slot === slot))
        return fail("이미 사용 중인 데이터셋 이름이에요.");
      update([...sets, { slot, fields: [f], records: [] }]);
      select(sets.length);
    } else {
      if (set.fields.some((v) => v.key === f.key))
        return fail("이미 사용 중인 필드 키예요.");
      change({
        fields: [...set.fields, f],
        records: set.records.map((r) => ({
          ...r,
          body: { ...r.body, [f.key]: initial[f.type] },
        })),
      });
    }
    reset();
  }
  async function commit() {
    lock(true);
    fail("");
    try {
      validateDatasets(sets);
      await save({ id: board.id, baseVersion: board.version, datasets: sets });
    } catch (e) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  const dirty = JSON.stringify(sets) !== JSON.stringify(board.datasets || []);
  function leave() {
    if (!busy) {
      if (dirty) ask(true);
      else close();
    }
  }
  if (leaving)
    return (
      <Popup title="저장하지 않은 변경 사항" close={() => ask(false)}>
        <p>데이터 수정을 취소할까요?</p>
        <footer className="bb-row">
          <button className="bb-btn bb-danger" onClick={close}>
            변경 버리기
          </button>
          <button className="bb-btn bb-primary" onClick={() => ask(false)}>
            계속 편집
          </button>
        </footer>
      </Popup>
    );
  return (
    <Popup title="대시보드 데이터" wide close={leave}>
      <div
        className="bb-row"
        style={{ justifyContent: "space-between", marginBottom: 8 }}
      >
        <p style={{ margin: 0 }}>
          {board.title} · v{board.version}
        </p>
        {metaRequest && (
          <div className="bb-row">
            <button
              className="bb-btn"
              aria-pressed={mode === "meta"}
              onClick={() => setMode("meta")}
            >
              <Database />
              메타 DB
            </button>
            <button
              className="bb-btn"
              aria-pressed={mode === "media"}
              onClick={() => setMode("media")}
            >
              <Film />
              미디어
            </button>
            <button
              className="bb-btn"
              aria-pressed={mode === "static"}
              onClick={() => setMode("static")}
            >
              정적 바인딩
            </button>
          </div>
        )}
      </div>

      {mode === "meta" && metaRequest ? (
        <>
          <MetaDbPanel metaRequest={metaRequest} />
          <footer className="bb-row">
            <button className="bb-btn bb-primary" onClick={leave}>
              닫기
            </button>
          </footer>
        </>
      ) : mode === "media" && metaRequest ? (
        <>
          <MediaPanel metaRequest={metaRequest} />
          <footer className="bb-row">
            <button className="bb-btn bb-primary" onClick={leave}>
              닫기
            </button>
          </footer>
        </>
      ) : (
        <>
          <div className="bb-row bb-slots">
            {sets.map((s, i) => (
              <button
                className="bb-btn"
                key={s.slot}
                aria-pressed={index === i}
                onClick={() => {
                  select(i);
                  reset();
                }}
              >
                {s.slot}
                <small>{s.records.length}</small>
              </button>
            ))}
            <button
              className="bb-btn"
              disabled={sets.length >= 32}
              onClick={() => reset("set")}
            >
              <Plus />
              데이터셋
            </button>
          </div>
          {adding && (
            <form onSubmit={create} className="bb-fields">
              {adding === "set" && (
                <label>
                  데이터셋 키
                  <input
                    required
                    value={slot}
                    placeholder="sales"
                    maxLength={48}
                    onChange={(e) => enter(e.target.value)}
                  />
                </label>
              )}
              <label>
                {adding === "set" ? "첫 필드 키" : "필드 키"}
                <input
                  required
                  value={field.key}
                  placeholder="amount"
                  maxLength={48}
                  onChange={(e) => edit({ ...field, key: e.target.value })}
                />
              </label>
              <label>
                표시 이름
                <input
                  value={field.label}
                  maxLength={60}
                  placeholder="금액"
                  onChange={(e) => edit({ ...field, label: e.target.value })}
                />
              </label>
              <label>
                유형
                <select
                  value={field.type}
                  onChange={(e) => edit({ ...field, type: e.target.value })}
                >
                  {Object.entries(types).map(([k, t]) => (
                    <option key={k} value={k}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <button className="bb-btn" type="submit">
                추가
              </button>
              {set && (
                <button
                  className="bb-icon"
                  type="button"
                  aria-label="추가 취소"
                  onClick={() => reset()}
                >
                  <X />
                </button>
              )}
            </form>
          )}
          {set && (
            <>
              <div className="bb-table">
                <table>
                  <thead>
                    <tr>
                      {set.fields.map((f) => (
                        <th key={f.key}>
                          {f.label}
                          <small>
                            {f.key} · {types[f.type]}
                          </small>
                        </th>
                      ))}
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {set.records.map((r, i) => (
                      <tr key={r.id}>
                        {set.fields.map((f) => (
                          <td key={f.key}>
                            {f.type === "boolean" ? (
                              <input
                                type="checkbox"
                                aria-label={f.label + " " + (i + 1)}
                                checked={r.body[f.key]}
                                onChange={(e) =>
                                  modify(r.id, f.key, e.target.checked)
                                }
                              />
                            ) : (
                              <input
                                aria-label={f.label + " " + (i + 1)}
                                type={f.type}
                                step={f.type === "number" ? "any" : undefined}
                                value={r.body[f.key]}
                                maxLength={10000}
                                onChange={(e) =>
                                  modify(
                                    r.id,
                                    f.key,
                                    f.type === "text"
                                      ? e.target.value
                                      : e.target.value === ""
                                        ? ""
                                        : e.target.valueAsNumber,
                                  )
                                }
                              />
                            )}
                          </td>
                        ))}
                        <td>
                          <button
                            className="bb-icon"
                            aria-label={i + 1 + "행 삭제"}
                            onClick={() =>
                              rows(set.records.filter((o) => o !== r))
                            }
                          >
                            <Trash2 />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!set.records.length && (
                  <p>아직 행이 없어요. 첫 행을 추가해 보세요.</p>
                )}
              </div>
              <div className="bb-row">
                <button
                  className="bb-btn"
                  onClick={newRow}
                  disabled={set.records.length >= 2000}
                >
                  <Plus />행 추가
                </button>
                <button
                  className="bb-btn"
                  onClick={() => reset("field")}
                  disabled={set.fields.length >= 48}
                >
                  <Plus />
                  필드 추가
                </button>
              </div>
              <details>
                <summary>HTML에 연결하는 방법</summary>
                <p>
                  아래 코드를 HTML에 붙여넣으면 행마다 값이 표시됩니다. 첫 행만
                  표시하려면 양쪽의 주석을 빼세요.
                </p>
                <pre>
                  {"<!--bb:" +
                    set.slot +
                    "-->\n<div>\n" +
                    set.fields
                      .map(
                        (f) =>
                          '  <span data-bb="' +
                          set.slot +
                          "." +
                          f.key +
                          '">—</span>',
                      )
                      .join("\n") +
                    "\n</div>\n<!--/bb:" +
                    set.slot +
                    "-->"}
                </pre>
              </details>
            </>
          )}
          {error && (
            <div className="bb-error" role="alert">
              {error}
            </div>
          )}
          <footer className="bb-row">
            <button className="bb-btn" disabled={busy} onClick={leave}>
              취소
            </button>
            <button
              className="bb-btn bb-primary"
              data-save="datasets"
              disabled={!dirty || busy || !!adding}
              onClick={commit}
            >
              <Check />
              데이터 저장
            </button>
          </footer>
        </>
      )}
    </Popup>
  );
}
