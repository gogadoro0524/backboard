// Contract shared by the desktop editor, web client, Express and Worker.
export const categories = { layout: "레이아웃", component: "컴포넌트" };
export const types = { text: "텍스트", number: "숫자", boolean: "체크박스" };
export const validKey = (k) =>
  typeof k === "string" &&
  /^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(k) &&
  !["constructor", "prototype"].includes(k);
const shape = (value, names) =>
  value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).length === names.length &&
  names.every((k) => Object.hasOwn(value, k));
const label = (s, max) =>
  typeof s === "string" && s.trim() && s.length <= max && !/[\r\n\0]/.test(s);
function check(ok, message) {
  if (!ok) throw Object.assign(new Error(message), { status: 400 });
}
export function validateDatasets(sets, schemaOnly = false) {
  check(
    Array.isArray(sets) && sets.length <= 32,
    "데이터셋은 32개까지 만들 수 있어요.",
  );
  const slots = new Set();
  for (const set of sets) {
    check(
      shape(set, ["slot", "fields", "records"]) &&
        validKey(set.slot) &&
        !slots.has(set.slot),
      "데이터셋 이름이 올바르지 않거나 중복돼요.",
    );
    slots.add(set.slot);
    check(
      Array.isArray(set.fields) &&
        set.fields.length &&
        set.fields.length <= 48 &&
        Array.isArray(set.records) &&
        set.records.length <= 2000,
      "필드는 1~48개, 행은 2,000개까지 저장할 수 있어요.",
    );
    check(
      !schemaOnly || !set.records.length,
      "템플릿에는 데이터 행을 넣을 수 없어요.",
    );
    const keys = new Set(),
      ids = new Set();
    for (const f of set.fields) {
      check(
        shape(f, ["key", "type", "label"]) &&
          validKey(f.key) &&
          !keys.has(f.key) &&
          label(f.label, 60) &&
          typeof f.type === "string" &&
          Object.hasOwn(types, f.type),
        "필드 이름, 형식 또는 중복을 확인하세요.",
      );
      keys.add(f.key);
    }
    for (const r of set.records) {
      check(
        shape(r, ["id", "body"]) &&
          typeof r.id === "string" &&
          /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(r.id) &&
          !ids.has(r.id) &&
          shape(r.body, [...keys]),
        "행 ID와 필드를 확인하세요.",
      );
      ids.add(r.id);
      for (const f of set.fields) {
        const v = r.body[f.key];
        check(
          f.type === "text"
            ? typeof v === "string" && v.length <= 10000
            : f.type === "number"
              ? Number.isFinite(v)
              : typeof v === "boolean",
          f.label + " 값을 확인하세요.",
        );
      }
    }
  }
  check(
    new TextEncoder().encode(JSON.stringify(sets)).length <= 512 * 1024,
    "데이터는 512 KiB까지 저장할 수 있어요.",
  );
  return sets;
}

export function validateTemplate(t) {
  check(
    shape(t, [
      "format",
      "version",
      "category",
      "title",
      "description",
      "source",
      "datasets",
    ]) &&
      t.format === "backboard-template" &&
      t.version === 1 &&
      ["layout", "component"].includes(t.category),
    "109 템플릿 파일을 선택하세요.",
  );
  check(
    label(t.title, 100) &&
      typeof t.description === "string" &&
      t.description.length <= 200 &&
      typeof t.source === "string" &&
      t.source.trim() &&
      t.source.length <= 800000,
    "이름과 HTML을 확인하세요. HTML은 최대 80만 자예요.",
  );
  validateDatasets(t.datasets, true);
  return t;
}
export function templateFrom(board, category = "layout") {
  return {
    format: "backboard-template",
    version: 1,
    category,
    title: board?.title?.slice(0, 100) || "",
    description: "",
    source: board?.source || "",
    datasets: (board?.datasets || []).map(({ slot, fields }) => ({
      slot,
      fields,
      records: [],
    })),
  };
}
export const newId = () => {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(
    bytes,
    (n, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + n.toString(16).padStart(2, "0"),
  ).join("");
};
export function instantiate(template, samples, target) {
  validateTemplate(template);
  const datasets = [...(target?.datasets || [])];
  if (target) {
    const owned = new Set(template.datasets.map((s) => s.slot));
    const existing = new Set(datasets.map((s) => s.slot));
    for (const [, key] of template.source.matchAll(
      /(?:data-bb\s*=\s*["']|<!--bb:)([A-Za-z]\w*)(?=\.|-->)/g,
    ))
      check(
        !existing.has(key) || owned.has(key),
        "기존 데이터셋을 직접 참조하는 컴포넌트예요. 템플릿에 필드 구조를 포함하세요.",
      );
  }
  let html = template.source;
  // Inserting a component twice must not attach it to the first copy's rows.
  const reserved = new Set(
    [...datasets, ...template.datasets].map((s) => s.slot),
  );
  const renamed = new Map();
  for (const set of template.datasets) {
    let slot = set.slot,
      n = 2;
    if (datasets.some((s) => s.slot === slot)) {
      do {
        slot = set.slot.slice(0, 43) + "_" + n++;
      } while (reserved.has(slot));
      renamed.set(set.slot, slot);
      reserved.add(slot);
    }
    const rows = Object.hasOwn(samples || {}, set.slot)
      ? samples[set.slot]
      : [];
    datasets.push({
      ...set,
      slot,
      records: rows.map((body) => ({ id: newId(), body: { ...body } })),
    });
  }
  validateDatasets(datasets);
  if (renamed.size)
    html = html.replace(
      /(data-bb\s*=\s*["']|<!--\/?bb:)([A-Za-z]\w*)(?=\.|-->)/g,
      (_, start, key) => start + (renamed.get(key) || key),
    );
  if (target) {
    const end = target.source.search(/<\/body\s*>\s*(?:<\/html\s*>)?\s*$/i);
    const pos = end < 0 ? target.source.length : end;
    html =
      target.source.slice(0, pos) +
      "\n" +
      html +
      "\n" +
      target.source.slice(pos);
  }
  return { source: html, datasets };
}

// Only numbers are allowed into SVG geometry. No field values become markup.
function lineChart(records, field) {
  const values = records?.map((r) => r.body[field]) || [];
  if (!values.length || !values.every(Number.isFinite))
    return '<p style="color:#747985;font-size:14px">숫자 데이터를 입력하면 추이가 표시됩니다.</p>';
  const scale = Math.max(...values.map(Math.abs), 1);
  const normalized = values.map((v) => v / scale);
  const min = Math.min(...normalized),
    range = Math.max(...normalized) - min;
  const step = values.length > 1 ? 460 / (values.length - 1) : 0;
  let path = "",
    dots = "",
    prev;
  normalized.forEach((v, i) => {
    const x = values.length === 1 ? 240 : 10 + i * step;
    const y = range ? 134 - (110 * (v - min)) / range : 79;
    const mid = x - step / 2;
    path += i ? ` C${mid} ${prev} ${mid} ${y} ${x} ${y}` : `M${x} ${y}`;
    if (values.length <= 42)
      dots += `<circle cx="${x}" cy="${y}" r="4.5" fill="#286ae6" stroke="white" stroke-width="2"><title>${values[i]}</title></circle>`;
    prev = y;
  });
  return (
    '<svg viewBox="0 0 480 155" width="100%" role="img" aria-label="값의 추이">' +
    '<path d="M10 24H470M10 61H470M10 98H470M10 135H470" stroke="#dfe4ee" stroke-dasharray="3 4" fill="none"/>' +
    `<path d="${path} V145H10Z" fill="#286ae6" fill-opacity=".09"/><path d="${path}" stroke-width="3" stroke="#286ae6" fill="none"/>${dots}</svg>`
  );
}

// Bind scalar text only. Never interpolate arbitrary HTML, attributes or code.
// Empty datasets retain the author's placeholder. Cap expansion before joining.
const span =
  /<(span|svg)\s+data-bb\s*=\s*["']([A-Za-z]\w*)\.([A-Za-z]\w*)["']\s*>[^<]*<\/\1>/g;
const block = /<!--(\/?)bb:([A-Za-z]\w*)-->/g;
const escapeText = (v) =>
  String(v).replace(/[&<>"'`$\\]/g, (c) => "&#" + c.charCodeAt(0) + ";");
export function renderData(source, sets) {
  if (!sets?.length || !source.includes("data-bb")) return source;
  const rows = new Map(sets.map((s) => [s.slot, s.records]));
  const charts = new Map();
  let left = 5000000;
  const parts = [];
  function part(s) {
    left -= s.length;
    if (left < 0) throw new RangeError();
    parts.push(s);
  }
  function fill(text, slot, row) {
    let at = 0;
    for (const match of text.matchAll(span)) {
      const [token, tag, name, key] = match;
      const body = (name === slot ? row : rows.get(name)?.[0])?.body;
      part(text.slice(at, match.index));
      if (tag === "svg") {
        const id = name + "." + key;
        if (!charts.has(id)) charts.set(id, lineChart(rows.get(name), key));
        part(charts.get(id));
      } else
        part(
          body && Object.hasOwn(body, key)
            ? '<span data-bb="' +
                name +
                "." +
                key +
                '">' +
                escapeText(body[key]) +
                "</span>"
            : token,
        );
      at = match.index + token.length;
    }
    part(text.slice(at));
  }
  try {
    let at = 0,
      start = null;
    for (const token of source.matchAll(block)) {
      const [marker, close, name] = token;
      if (!close && !start) start = token;
      else if (close && start && start[2] === name) {
        fill(source.slice(at, start.index));
        const body = source.slice(start.index + start[0].length, token.index);
        const records = rows.get(name);
        if (records?.length && body)
          for (const row of records) fill(body, name, row);
        else fill(body);
        at = token.index + marker.length;
        start = null;
      }
    }
    fill(source.slice(at));
    return parts.join("");
  } catch (error) {
    if (error instanceof RangeError)
      return "<p>표시할 데이터가 너무 많아요. 반복 영역이나 행 수를 줄여 주세요.</p>";
    throw error;
  }
}
