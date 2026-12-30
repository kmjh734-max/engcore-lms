import { DONE_WORD, isDone, MINI_TOTAL, wordResultText } from "./plan";
import type { SpecialPlan } from "./plan-server";
import { SEASON_TITLE } from "./types";

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** 학생마다 A4 한 장. 검정·회색·빨강만 쓴다(프린터 파란 잉크). */
export function planPrintHtml(plans: SpecialPlan[]): string {
  const pages = plans.map((p) => {
    const winter = p.program === "winter";
    const head = winter ? ["회", "날짜", "할 일", "오후 자습 계획", `점수(/${MINI_TOTAL})`, "확인"] : ["Day", "날짜", "할 일", "잉코어", "종이 시험", "확인"];
    const body = p.days.map((d, i) => {
      const n = p.notes[d.date];
      const top = i > 0 && p.days[i - 1]!.week !== d.week ? ' class="wk"' : "";
      return `<tr${top}><td class="c b">${d.no}</td><td class="c">${d.label}</td><td>${esc(winter ? d.todo.join(" · ") : `단어 50개 · ${d.todo[2]}`)}</td><td>${esc(winter ? n?.study : wordResultText(p.words[d.no]))}</td><td class="c">${esc(n?.score)}</td><td>${isDone(n, p.words[d.no]) ? `<b>${DONE_WORD[p.program]}</b> ` : ""}${esc(n?.note)}</td></tr>`;
    });
    return `<section class="${p.program}"><header><img src="/image/logo-jeongsu.png" alt=""><div><p>${SEASON_TITLE}</p><h1>${p.title} 학습일정표</h1></div><dl><dt>이름</dt><dd>${esc(p.name)}</dd><dt>학년</dt><dd>${esc(p.grade)}</dd>${p.book ? `<dt>단어책</dt><dd>${esc(p.book)}</dd>` : ""}</dl></header><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${body.join("")}</tbody></table><footer>2월 8일과 9일은 설 연휴로 쉽니다.</footer></section>`;
  });
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${SEASON_TITLE} 학습일정표</title><style>
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}body{font-family:Pretendard,"Malgun Gothic",sans-serif;color:#111;background:#ddd}
section{width:210mm;height:297mm;padding:11mm 12mm 8mm;background:#fff;margin:0 auto 6mm;display:flex;flex-direction:column;overflow:hidden;break-after:page}section:last-child{break-after:auto}
header{display:flex;align-items:center;gap:5mm;padding-bottom:3mm;border-bottom:.6mm solid #111}header img{height:14mm}header p{font-size:10pt;color:#a11;font-weight:700}h1{font-size:18pt}
dl{margin-left:auto;display:grid;grid-template-columns:auto auto;gap:.6mm 3mm;font-size:10pt}dt{color:#555}dd{font-weight:700}
table{width:100%;border-collapse:collapse;margin-top:3mm;table-layout:fixed}th,td{border:.2mm solid #888;padding:0 1.6mm;text-align:left;word-break:keep-all;overflow:hidden}th{background:#eee;font-size:9pt;height:7mm;text-align:center}
.winter td{height:7.05mm;font-size:8pt;line-height:1.15}.word td{height:11mm;font-size:10pt}.wk td{border-top:.6mm solid #111}.c{text-align:center}.b{font-weight:700}
th:nth-child(1){width:10mm}th:nth-child(2){width:18mm}.winter th:nth-child(3){width:80mm}.word th:nth-child(3){width:70mm}th:nth-child(5){width:18mm}.word th:nth-child(4){width:26mm}.winter th:nth-child(6){width:24mm}
footer{margin-top:auto;font-size:8.5pt;color:#555}@media print{body{background:#fff}section{margin:0}}
</style></head><body>${pages.join("") || "<p>신청한 학생이 없습니다.</p>"}<script>addEventListener("load",()=>{if(!location.search.includes("noprint"))print()})</script></body></html>`;
}
