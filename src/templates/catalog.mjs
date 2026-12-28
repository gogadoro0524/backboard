import { templateFrom } from "./model.mjs";
const value = (path, empty = "—") =>
  '<span data-bb="' + path + '">' + empty + "</span>";
const each = (slot, html) =>
  "<!--bb:" + slot + "-->" + html + "<!--/bb:" + slot + "-->";
function item(id, title, description, category, html, sets) {
  const datasets = sets.map(([slot, fields]) => ({
    slot,
    fields: fields.map(([key, label, type = "text"]) => ({ key, label, type })),
    records: [],
  }));
  const samples = Object.fromEntries(
    sets.map(([slot, , rows]) => [slot, rows]),
  );
  const source =
    '<section style="font:16px/1.5 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;color:#252724;letter-spacing:-.02em;max-width:1100px;margin:auto;overflow-wrap:anywhere">' +
    html +
    "</section>";
  return {
    id,
    builtin: true,
    samples,
    template: {
      ...templateFrom({ title, source, datasets }, category),
      description,
    },
  };
}
const heading = (over, title, corner) =>
  '<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:26px"><div><b style="font-size:13px;letter-spacing:.13em">' +
  over +
  '</b><div style="font-size:36px;letter-spacing:-.05em;font-weight:720;margin-top:4px">' +
  title +
  '</div></div><span style="font-size:15px">' +
  corner +
  "</span></div>";
const metricFields = [
  ["name", "지표"],
  ["value", "현재 값", "number"],
  ["unit", "단위"],
  ["change", "지난주 대비"],
];
const stats = [
  { name: "방문자", value: 8420, unit: "명", change: "+12.6%" },
  { name: "가입자", value: 682, unit: "명", change: "+17.8%" },
  { name: "전환율", value: 8.1, unit: "%", change: "+0.4%p" },
];
const tiles =
  '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(155px,100%),1fr));gap:14px">' +
  each(
    "metrics",
    '<div style="padding:21px;border-radius:17px;background:#f0f4fe"><div style="font-weight:590;color:#455a8b">' +
      value("metrics.name", "지표") +
      '</div><div style="font-size:36px;font-weight:700;margin:9px 0;letter-spacing:-.04em">' +
      value("metrics.value") +
      '<small style="font-size:18px;margin-left:4px">' +
      value("metrics.unit", "") +
      '</small></div><b style="font-size:14px;color:#345dd7">' +
      value("metrics.change", "지난주 대비") +
      "</b></div>",
  ) +
  "</div>";
const taskFields = [
  ["name", "할 일"],
  ["owner", "담당자"],
  ["due", "기한"],
];
const taskRows = [
  { name: "화면 흐름 정리", owner: "지우", due: "월요일" },
  { name: "첫 사용자 인터뷰", owner: "지민", due: "수요일" },
  { name: "테스트 결과 공유", owner: "유진", due: "금요일" },
];
const taskList = each(
  "tasks",
  '<div style="display:grid;align-items:center;grid-template-columns:12px 1fr 18% 19%;gap:12px;padding:16px 4px;border-bottom:1px solid #e7e7e3"><i style="width:9px;height:9px;border-radius:50%;background:#729887"></i><b>' +
    value("tasks.name", "할 일") +
    "</b>" +
    value("tasks.owner", "담당자") +
    '<div style="justify-self:end;background:#f0f3ee;padding:4px 11px;border-radius:7px;color:#46634c;font-size:14px">' +
    value("tasks.due", "기한") +
    "</div></div>",
);
const lanes = [
  ["todo", "시작 전", "#e5e5e2", ["리서치 정리", "일정 조율"]],
  ["doing", "진행 중", "#edbc7a", ["시안 검토", "상세 화면 설계"]],
  ["done", "완료", "#82b9a9", ["목표 합의", "킥오프 회의"]],
];
const cardFields = [
  ["task", "작업"],
  ["owner", "담당자"],
];
const memoFields = [
  ["title", "제목"],
  ["body", "내용"],
];
const memo =
  '<div style="padding:26px 30px;background:#fcf3d9;border-left:5px solid #e4b655;border-radius:0 14px 14px 0"><div style="color:#97611b;font-size:13px;letter-spacing:.14em;font-weight:700">KEY TAKEAWAY</div><div style="font-size:26px;font-weight:700;margin:10px 0 7px">' +
  value("memo.title", "핵심 요약") +
  '</div><div style="font-size:18px;color:#6b593c;white-space:pre-wrap">' +
  value("memo.body", "데이터에서 내용을 입력하세요.") +
  "</div></div>";
const wrap = (html) =>
  '<div style="padding:clamp(20px,5.5%,54px)">' + html + "</div>";
export const catalog = [
  item(
    "week",
    "주간 리포트",
    "주요 지표와 이번 주의 발견",
    "layout",
    wrap(
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:18px"><b style="font-size:27px;letter-spacing:-.04em">이번 주 성과</b>' +
        value("report.period", "기간") +
        '</div><div style="display:flex;gap:24px;align-items:center;flex-wrap:wrap"><div style="flex:2 1 310px;min-width:0"><b>일별 방문자</b>' +
        '<svg data-bb="daily.visits"></svg>' +
        '<div style="display:flex;justify-content:space-between;font-size:13px;color:#737782">' +
        each("daily", value("daily.day", "요일")) +
        '</div></div><div style="flex:1 1 158px;display:grid;gap:6px">' +
        each(
          "metrics",
          '<div style="background:#f1f5fd;border-radius:10px;padding:7px 14px"><div style="color:#3a5994;font-size:13px">' +
            value("metrics.name", "지표") +
            '</div><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><b style="font-size:23px">' +
            value("metrics.value") +
            '<small style="font-size:14px;margin-left:3px">' +
            value("metrics.unit", "") +
            '</small></b><b style="color:#325cbb;font-size:13px">' +
            value("metrics.change", "지난주 대비") +
            "</b></div></div>",
        ) +
        '</div></div><div style="margin-top:18px;padding-top:14px;border-top:1px solid #e0e3eb"><b>이번 주의 발견</b><div style="color:#636876;margin-top:4px">' +
        value("report.insight", "발견한 내용을 적어 보세요.") +
        "</div></div>",
    ),
    [
      ["metrics", metricFields, stats],
      [
        "report",
        [
          ["period", "기간"],
          ["insight", "이번 주의 발견"],
        ],
        [
          {
            period: "12월 14일 – 20일",
            insight: "소개 페이지를 바꾼 뒤 가입이 지난주보다 늘었어요.",
          },
        ],
      ],
      [
        "daily",
        [
          ["day", "요일"],
          ["visits", "방문자", "number"],
        ],
        [720, 1090, 880, 1480, 1230, 1350, 1670].map((visits, i) => ({
          day: "월화수목금토일"[i],
          visits,
        })),
      ],
    ],
  ),
  item(
    "pipeline",
    "프로젝트 보드",
    "세 단계로 나눈 작업 현황",
    "layout",
    wrap(
      heading("PROJECT BOARD", "프로젝트 진행 현황", "") +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr));gap:14px">' +
        lanes
          .map(
            ([slot, title, color]) =>
              '<div style="background:#f6f6f4;padding:16px;border-radius:16px"><b style="display:flex;gap:8px;align-items:center;margin:0 0 13px"><i style="width:11px;height:11px;border-radius:100%;background:' +
              color +
              '"></i>' +
              title +
              "</b>" +
              each(
                slot,
                '<div style="background:white;padding:15px;margin-top:9px;border:1px solid #e8e8e5;border-radius:11px"><b>' +
                  value(slot + ".task", "작업") +
                  '</b><div style="font-size:14px;color:#81837f;margin-top:14px">' +
                  value(slot + ".owner", "담당자") +
                  "</div></div>",
              ) +
              "</div>",
          )
          .join("") +
        "</div>",
    ),
    lanes.map(([slot, , , titles], i) => [
      slot,
      cardFields,
      titles.map((task, n) => ({
        task,
        owner: ["지우", "유진", "지민"][i + n === 3 ? 0 : i + n],
      })),
    ]),
  ),
  item(
    "meeting",
    "회의 노트",
    "결정한 내용과 다음 할 일",
    "layout",
    wrap(
      heading("MEETING NOTES", "팀 회의 기록", value("meeting.date", "날짜")) +
        '<div style="background:#eaf3ed;color:#355647;padding:19px 23px;border-radius:12px"><b style="margin-right:18px">결정 사항</b>' +
        value("meeting.decision", "회의에서 결정한 내용") +
        '</div><h3 style="margin:23px 0 2px">다음 할 일</h3>' +
        taskList,
    ),
    [
      [
        "meeting",
        [
          ["date", "날짜"],
          ["decision", "결정 사항"],
        ],
        [
          {
            date: "12월 16일",
            decision: "다음 주부터 소규모 사용자 테스트를 시작합니다.",
          },
        ],
      ],
      ["tasks", taskFields, taskRows.slice(0, 2)],
    ],
  ),
  item(
    "metrics",
    "지표 카드",
    "지표별 수치와 증감률",
    "component",
    wrap(tiles),
    [["metrics", metricFields, stats]],
  ),
  item(
    "tasks",
    "할 일 목록",
    "업무별 담당자와 기한",
    "component",
    wrap(
      '<div style="font-weight:700;font-size:24px;margin-bottom:10px">할 일</div>' +
        taskList,
    ),
    [["tasks", taskFields, taskRows]],
  ),
  item(
    "brief",
    "핵심 요약",
    "강조하고 싶은 문장 한 단락",
    "component",
    wrap(memo),
    [
      [
        "memo",
        memoFields,
        [
          {
            title: "첫 방문에서 중요한 건 첫 화면입니다.",
            body: "사용자 열 명 중 여섯 명이 첫 화면에서 원하는 기능을 찾았어요.",
          },
        ],
      ],
    ],
  ),
];
