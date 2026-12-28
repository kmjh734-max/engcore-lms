import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { isMiddleSchoolOpen } from "@/lib/middle-school/queries";
import { EG_HW_PARTS, type EgHw, type EgHwCounts } from "./hw-parts";

/**
 * 어구독 (겨울주간지) — 검수를 마친 완성본을 주차 조각으로 나눠 둔 것(content/eogudok)을 읽는다.
 * 조각은 참고파일/어구독/build/export_engcore.py 가 만든다. 내용은 고정이라 언제 뽑아도 같은 쪽이 나온다.
 * 정수학원만(중학교 수업자료와 같은 학원 설정) — 선생님 2026-11-26.
 */

export type EgGrade = 1 | 2 | 3;
export type EgWeek = {
  n: number;
  grammar: string;
  reading: string;
  src: string;
  pages: [number, number] | null;
  vocabCount: number;
  grammarCount: number;
  arrangeCount?: number;
  translateCount?: number;
};
export type EgMeta = { grade: EgGrade; weeks: EgWeek[]; totalPages: number };
export type EgTest = {
  vocab: { en: string; ko: string }[];
  grammar: { q: string; choices: [string, string]; ans: string }[];
  arrange?: { ko: string; bogi: string; ans: string; change: boolean }[];
  translate?: { en: string; ko: string }[];
};

const ROOT = path.join(process.cwd(), "content", "eogudok");

export const isEogudokOpen = isMiddleSchoolOpen;

export function parseGrade(v: string | null | undefined): EgGrade | null {
  return v === "1" || v === "2" || v === "3" ? (Number(v) as EgGrade) : null;
}

async function readJson<T>(g: EgGrade, file: string): Promise<T> {
  return JSON.parse(await fs.readFile(path.join(ROOT, `g${g}`, file), "utf8")) as T;
}

export const loadEgMeta = (g: EgGrade) => readJson<EgMeta>(g, "meta.json");
export const loadEgTest = (g: EgGrade, w: number) => readJson<EgTest>(g, `test_w${String(w).padStart(2, "0")}.json`);
/** 그 주 숙제 은행이 아직 없으면 null */
export async function loadEgHw(g: EgGrade, w: number): Promise<EgHw | null> {
  try {
    return await readJson<EgHw>(g, `hw_w${String(w).padStart(2, "0")}.json`);
  } catch {
    return null;
  }
}
/** 숙제 은행이 있는 주와 파트별 문항 수 — 화면에서 「숙제」 단추·최대값에 쓴다 */
export async function loadEgHwCounts(g: EgGrade): Promise<Record<number, EgHwCounts>> {
  const out: Record<number, EgHwCounts> = {};
  for (let w = 1; w <= 12; w++) {
    const hw = await loadEgHw(g, w);
    if (hw) out[w] = Object.fromEntries(EG_HW_PARTS.map((p) => [p, hw[p]?.length ?? 0])) as EgHwCounts;
  }
  return out;
}

type BookJson = { head: string; pages: { week: number; html: string }[] };
type AnswersJson = { head: string; ahead: string; blocks: Record<string, string> };

const PRINT_BAR = `
<style>@media print{.eg-bar{display:none!important}} .eg-bar{position:fixed;top:12px;right:12px;z-index:9999;display:flex;gap:8px;font:600 13px Pretendard,sans-serif}
.eg-bar button{background:#3a2fd0;color:#fff;border:0;border-radius:8px;padding:9px 14px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.2)}</style>
<div class="eg-bar"><button onclick="window.print()">인쇄 · PDF 저장</button></div>`;

/** 학생용·교사용 책 HTML. weeks 가 비면 12주 전체. front=표지·차례 포함 */
export async function buildEgBook(g: EgGrade, mode: "student" | "teacher", weeks: number[], front: boolean) {
  const book = await readJson<BookJson>(g, mode === "teacher" ? "teacher.json" : "student.json");
  const want = new Set(weeks);
  const pages = book.pages.filter((p) => (p.week === 0 ? front : want.size === 0 || want.has(p.week)));
  return `${book.head}\n${PRINT_BAR}\n${pages.map((p) => p.html).join("\n")}\n</body></html>`;
}

/** 정답은 흐르는 글이라 화면에서 창 너비로 퍼진다 → 학생용처럼 A4(210×297mm) 종이에 두 단으로 나눠 담는다 */
const ANSWER_SHEETS = `
<style>
@page{size:A4;margin:0}
html,body{margin:0;padding:0}body{background:#e9e9ee;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.asheet{box-sizing:border-box;width:210mm;height:297mm;margin:8mm auto;padding:14mm 13mm;background:#fff;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 1px 6px rgba(0,0,0,.18)}
.asheet .ahead{flex:none}
.asheet .abook{flex:1;min-height:0;column-fill:auto}
.asheet:last-child .abook{column-fill:balance}
#asrc{box-sizing:border-box;width:210mm;margin:8mm auto;padding:14mm 13mm;background:#fff}
@media print{body{background:#fff}.asheet{margin:0;box-shadow:none;break-after:page}.asheet:last-child{break-after:auto}}
</style>`;

const ANSWER_PAGINATE_JS = `
(async function(){
  try{await Promise.race([document.fonts.ready,new Promise(function(r){setTimeout(r,4000)})])}catch(e){}
  var src=document.getElementById("asrc"),out=document.getElementById("asheets"),book;
  function sheet(){var s=document.createElement("section");s.className="asheet";book=document.createElement("div");book.className="abook";s.appendChild(book);out.appendChild(s);return s}
  function over(){return book.scrollWidth>book.clientWidth+2||book.scrollHeight>book.clientHeight+2}
  function isHead(n){return n&&(n.tagName==="H4"||n.classList.contains("wkh"))}
  // 새 종이로 넘길 때 끝에 홀로 남은 제목은 함께 데려간다
  function next(){var old=book,carry=[];while(isHead(old.lastElementChild)&&old.children.length>1){carry.unshift(old.lastElementChild);old.lastElementChild.remove()}sheet();carry.forEach(function(n){book.appendChild(n)})}
  var items=[].slice.call(src.querySelector(".abook").children);
  sheet().insertBefore(src.querySelector(".ahead"),book);
  items.forEach(function(it){
    book.appendChild(it);
    if(!over())return;
    it.remove();
    if(isHead(it)||it.children.length<2){next();book.appendChild(it);return}
    var kids=[].slice.call(it.children),box=it.cloneNode(false);
    book.appendChild(box);
    kids.forEach(function(k){
      box.appendChild(k);
      if(!over())return;
      k.remove();
      if(!box.children.length)box.remove();
      next();box=it.cloneNode(false);book.appendChild(box);box.appendChild(k);
    });
  });
  src.remove();
})();`;

export async function buildEgAnswers(g: EgGrade, weeks: number[]) {
  const a = await readJson<AnswersJson>(g, "answers.json");
  const keys = Object.keys(a.blocks).map(Number).sort((x, y) => x - y).filter((k) => weeks.length === 0 || weeks.includes(k));
  const two = (n: number) => String(n).padStart(2, "0");
  const ahead = keys.length === 12 ? a.ahead : a.ahead.replace(/WEEK 01—12/, `WEEK ${keys.map(two).join(" · ")}`);
  return `${a.head}\n${ANSWER_SHEETS}\n${PRINT_BAR}\n<div id="asrc">${ahead}<div class="abook">${keys.map((k) => a.blocks[String(k)]).join("")}</div></div><div id="asheets"></div><script>${ANSWER_PAGINATE_JS}</script></body></html>`;
}
