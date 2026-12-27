// Original templates with sample metrics. All are normal, editable boards.
const frame = (bg, body, style = "") =>
  '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:' +
  bg +
  ';font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;color:#1f2532;letter-spacing:-.036em}main{width:100%;min-height:100vh;padding:5vw}h1,p,h3{margin:0}p{font-size:2.2vw}h1{font-size:4vw}b{font-weight:700}.row{display:flex;align-items:center;justify-content:space-between}.sub{color:#8b8e98;font-size:1.9vw}.tag{padding:.7vw 1.45vw;border-radius:3vw;letter-spacing:0;font-size:1.8vw;background:#f4f5f7}' +
  style +
  "</style><main>" +
  body +
  "</main></html>";
const svg = (content, box = "0 0 800 460") =>
  '<svg width="100%" viewBox="' +
  box +
  '" xmlns="http://www.w3.org/2000/svg">' +
  content +
  "</svg>";
const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
function sales() {
  const line =
    "M1 144 L22 142 L43 152 L67 138 L96 143 L115 126 L142 112 L164 119 L189 110 L208 90 L237 98 L266 92 L300 109 L316 101 L335 104 L356 87 L372 93 L399 72 L416 70 L451 37 L469 46 L488 40 L504 61 L524 63 L546 50 L567 53 L583 39 L602 45 L624 31 L658 12 L682 20 L720 4";
  const chart = svg(
    '<defs><linearGradient id="f" x2="0" y2="1"><stop stop-color="#5979ff" stop-opacity=".38"/><stop offset="1" stop-color="#5979ff" stop-opacity=".015"/></linearGradient></defs>' +
      times(
        5,
        (i) =>
          '<path stroke="#e1e6f2" stroke-dasharray="6 5" d="M0 ' +
          (i * 49 + 6) +
          'h720"/>',
      ) +
      '<path fill="url(#f)" d="' +
      line +
      ' V202H1Z"/><path fill="none" stroke="#365fff" stroke-width="5" stroke-linejoin="round" d="' +
      line +
      '"/><path stroke="#4d6bff" stroke-width="2" stroke-dasharray="4 4" d="M451 37V200"/><circle cx="451" cy="37" r="8" fill="#3c60ff" stroke="#fff" stroke-width="4"/>' +
      times(
        6,
        (i) =>
          '<text y="230" x="' +
          i * 134 +
          '" fill="#858b9e" font-size="15">Dec ' +
          (i * 5 + 1) +
          "</text>",
      ),
    "0 -3 720 240",
  );
  return frame(
    "#fbfcff",
    '<div class="row"><h1>Revenue overview</h1><span class="tag">Dec 2026 ⌄</span></div><section class="row">' +
      ["Total revenue", "New orders", "Conversion"]
        .map(
          (x, i) =>
            '<div><p class="sub">' +
            x +
            "</p><b>" +
            ["$128,430", "3,642", "5.82%"][i] +
            "</b><em>↗ " +
            [18.6, 9.2, 3.1][i] +
            "%</em></div>",
        )
        .join("") +
      "</section>" +
      chart,
    "section{margin:4.4vw 0 3vw}b{font-size:4.4vw;line-height:1.6}em{color:#149668;background:#e6f7ef;font:bold 1.6vw Arial;padding:.45vw .6vw;border-radius:.7vw;margin-left:1vw}",
  );
}
function orbit() {
  const graphic = svg(
    '<defs><linearGradient id="g" x2=".9" y2=".5"><stop stop-color="#8565ff"/><stop offset=".45" stop-color="#b9afff"/><stop offset=".77" stop-color="#7e6efe"/><stop offset="1" stop-color="#443db7"/></linearGradient></defs><g fill="none" stroke-width="2.15" stroke="url(#g)">' +
      times(
        66,
        (i) =>
          '<ellipse cx="' +
          (534 + i * 0.7) +
          '" cy="' +
          (240 - i * 0.45) +
          '" rx="' +
          (170 + Math.sin(i * 0.052) * 56) +
          '" ry="' +
          (65 + i * 0.62) +
          '" transform="rotate(' +
          (-75 + i * 2.5) +
          ' 540 220)"/>',
      ) +
      "</g>",
  );
  return frame(
    "#14131d",
    '<div class="row"><b>✳ &nbsp;NOVA</b><small>DESIGN SYSTEM &nbsp;&nbsp; / &nbsp;&nbsp; VOL. 01</small></div>' +
      graphic +
      "<h1>Brand<br>Guidelines<span>.</span></h1><p>Visual identity &nbsp; / &nbsp; 2026</p>",
    "main{color:white;background:radial-gradient(ellipse at 78% 52%,#35246b77,transparent 52%);position:relative}svg{position:absolute;top:0;left:0}h1{position:relative;font-size:8.3vw;font-weight:550;letter-spacing:-.065em;line-height:.99;margin-top:11.5vw}span{color:#ab93ff}b{font-size:2.7vw}p,small{font-size:1.8vw;letter-spacing:.08em;color:#bcbac9}p{margin-top:11vw;letter-spacing:0}",
  );
}
function work() {
  return frame(
    "#f6f6f4",
    '<div class="row"><h1>Product roadmap</h1><span class="sub">Sprint &nbsp; 08 &nbsp; ⟶</span></div><section>' +
      ["Backlog", "In progress", "Done"]
        .map(
          (t, i) =>
            '<article style="--c:' +
            ["#a39c91", "#688bfa", "#36b896"][i] +
            '"><header>● &nbsp;' +
            t +
            "</header>" +
            times(
              2,
              (j) =>
                '<div class="task"><span>' +
                ["Design", "Product", "Research", "Dev", "Design", "Review"][
                  i * 2 + j
                ] +
                "</span><p>" +
                [
                  "플로우 정리",
                  "리서치 설계",
                  "온보딩 개선",
                  "API 연결",
                  "컴포넌트 정리",
                  "모바일 QA",
                ][i * 2 + j] +
                '</p><div class="row"><i>' +
                ["Y", "N", "R", "J", "W", "M"][i * 2 + j] +
                "</i>≡ &nbsp; ◌</div></div>",
            ) +
            "</article>",
        )
        .join("") +
      "</section>",
    "section{display:grid;grid-template-columns:1fr 1fr 1fr;gap:1.9vw}header{font-size:2.25vw;color:var(--c);font-weight:600;margin:3.7vw 0 1.8vw}.task{border-radius:1.6vw;background:white;padding:1.7vw 2vw;margin-bottom:1.7vw;border:1px solid #e6e6e6;box-shadow:0 .3vw .3vw #171c2806}.task span{color:var(--c);background:color-mix(in srgb,var(--c) 12%,white);padding:.35vw .9vw;font-size:1.6vw;border-radius:.6vw}p{font-weight:650;margin:1.2vw 0 1.9vw}.task .row{font-size:1.9vw;color:#878e96}i{background:var(--c);font:1.6vw/3.4vw Arial;width:3.4vw;text-align:center;color:white;border-radius:50%}",
  );
}
function pulse() {
  return frame(
    "#f1f7f3",
    '<div class="row"><h1>Weekly activity</h1><span class="tag">● &nbsp; Active users</span></div><div class="num">24,892 <small>↗ 12.8%</small></div><section>' +
      [
        39, 57, 46, 77, 62, 90, 54, 50, 71, 62, 100, 90, 83, 66, 75, 76, 95, 65,
        84, 72, 89, 81, 100, 94,
      ]
        .map(
          (v, i) =>
            '<i title="' +
            (i + 1) +
            "일 · " +
            v +
            '%" style="height:' +
            v +
            "%;background:" +
            (i % 7 == 5 ? "#aedd58" : "#137560") +
            '"></i>',
        )
        .join("") +
      '</section><div class="row sub">Mon <span>Tue</span> Wed <span>Thu</span>Fri <span>Sat</span>Sun</div>',
    "body{color:#103f32}.num{font-size:6.5vw;font-weight:650;margin-top:2.5vw}small,.tag{font-size:2vw;color:#15725f;background:#dceee4}small{padding:.6vw 1vw;border-radius:1vw}section{display:flex;gap:1.1vw;align-items:end;height:24vw;margin:3.6vw 0 1.4vw;background:repeating-linear-gradient(0deg,#d8e5de 0 1px,transparent 1px 33%)}i{border-radius:.9vw .9vw 0 0;flex:1}i:hover{opacity:.55}",
  );
}
function field() {
  const art = svg(
    '<g transform="translate(600 264) rotate(-28)">' +
      times(
        15,
        (i) =>
          '<ellipse fill="' +
          (i % 2 ? "#ff6c3d" : "#e84d23") +
          '" rx="' +
          (183 - i * 5.1) +
          '" ry="' +
          (182 - i * 8) +
          '" cy="' +
          -i * 7 +
          '" stroke="#ffdbb6" stroke-width="2.1"/>',
      ) +
      "</g>",
  );
  return frame(
    "#ffead4",
    art +
      '<div class="row"><b>FIELDWORK®</b><small>ISSUE 04 &nbsp; / &nbsp; RESEARCH</small></div><h1>Field<br>Notes</h1><p>Customer research &nbsp; ↗</p>',
    "body{color:#382612}main{position:relative;overflow:hidden}svg{position:absolute;left:0;top:0}h1{position:relative;font:italic 14vw/.82 Georgia,serif;letter-spacing:-.07em;margin-top:6vw}b,small{font-size:1.8vw;letter-spacing:.04em;position:relative}p{position:relative;font-size:2vw;margin-top:10vw}",
  );
}
export function examples() {
  return [
    ["매출 현황 대시보드", "비즈니스", sales()],
    ["NOVA 브랜드 가이드", "디자인", orbit()],
    ["프로덕트 로드맵", "프로덕트", work()],
    ["주간 활성 사용자 분석", "비즈니스", pulse()],
    ["고객 인터뷰 리포트", "리서치", field()],
    [
      "제품 출시 체크리스트",
      "프로덕트",
      "# 제품 출시 체크리스트\n\n> Release 1.0　·　출시 준비 및 팀별 점검 사항\n\n## 출시 전 확인할 일\n\n- [x] 디자인 시스템과 모바일 화면 검토\n- [x] 테스트 데이터와 실제 고객 데이터 분리\n- [ ] 사용자별 접근 권한 검증\n- [ ] 백업 및 복원 동작 확인\n\n## 출시 후\n\n첫 방문부터 첫 문서 생성까지 걸리는 시간과 공유 링크 재방문을 확인합니다.",
    ],
  ].map(([title, collection, source], i) => ({
    title,
    collection,
    source,
    format: i === 5 ? "markdown" : "html",
  }));
}
