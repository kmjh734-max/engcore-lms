import type { PickedProgram } from "./types";
import { WORD_TIMES } from "./types";
import { wordBook, WORD_DAYS } from "./word-plan";

/** 특강 전용 학습일정표. 신청 내용만으로 날짜마다 할 일을 만든다(서버·화면·인쇄가 같이 쓴다). */

export type PlanProgram = "winter" | "word";
export const PLAN_NAMES: Record<PlanProgram, string> = { winter: "윈터스쿨", word: "단어특강" };
/** 하루를 해냈을 때 적는 말 */
export const DONE_WORD: Record<PlanProgram, string> = { winter: "완료", word: "통과" };
/** 미니모의고사 한 회 문항 수 */
export const MINI_TOTAL = 15;

export type PlanDay = { date: string; label: string; week: number; no: number; todo: string[] };
/** 선생님이 적는 칸 */
export type PlanNote = { study: string; score: string; note: string; done: boolean };
/** 잉코어 단어 학습 결과 */
export type WordResult = { stages: number; passed: boolean; score: number };

const OFF = ["2027-02-08", "2027-02-09"];
const MOCK_TIME: Record<string, string> = { g2: "오후 2~4시", g1: "오후 5~7시" };

/** 1월 11일~2월 26일 평일 33일(2월 8·9일 설 연휴 쉼) */
export const WINTER_DAYS: Omit<PlanDay, "todo">[] = (() => {
  const out: Omit<PlanDay, "todo">[] = [];
  const first = Date.UTC(2027, 0, 11);
  for (let t = first; t <= Date.UTC(2027, 1, 26); t += 86_400_000) {
    const d = new Date(t);
    const date = d.toISOString().slice(0, 10);
    const w = d.getUTCDay();
    if (w === 0 || w === 6 || OFF.includes(date)) continue;
    out.push({ date, label: `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${"일월화수목금토"[w]})`, week: Math.floor((t - first) / (7 * 86_400_000)) + 1, no: out.length + 1 });
  }
  return out;
})();

/** 화·목 모의고사 특강(1/12~2/25)이 있는 날 */
export function isMockDay(date: string): boolean {
  const w = new Date(`${date}T00:00:00Z`).getUTCDay();
  return (w === 2 || w === 4) && date >= "2027-01-12" && date <= "2027-02-25" && !OFF.includes(date);
}

/** 이 학생이 신청한 특강 전부로 한 특강의 날짜별 할 일을 만든다. 그 특강을 신청하지 않았으면 빈 목록 */
export function planDays(program: PlanProgram, programs: PickedProgram[]): PlanDay[] {
  const word = programs.find((p) => p.key === "word");
  const time = WORD_TIMES.find((t) => t.value === word?.time)?.label ?? "";
  if (program === "word") {
    if (!word) return [];
    return WORD_DAYS.map((d) => ({ date: d.date, label: d.label, week: Math.floor((d.day - 1) / 5) + 1, no: d.day, todo: [`Day ${d.day} 단어 50개 외우기`, "잉코어 5단계", `${time} 종이 시험`] }));
  }
  const winter = programs.find((p) => p.key === "winter");
  if (!winter) return [];
  return WINTER_DAYS.map((d) => {
    const todo = [`미니모의고사 ${d.no}회`, "해설 강의"];
    if (MOCK_TIME[winter.mock] && isMockDay(d.date)) todo.push(`모의고사 특강 ${MOCK_TIME[winter.mock]}`);
    const w = word && WORD_DAYS.find((x) => x.date === d.date);
    if (w) todo.push(`단어특강 Day ${w.day} (${time})`);
    return { ...d, todo };
  });
}

/** 단어특강 책 이름. 상담 후 결정이면 그렇게 적는다. */
export function planBook(programs: PickedProgram[], assigned = ""): string {
  const book = wordBook(assigned) ?? wordBook(programs.find((p) => p.key === "word")?.book);
  return book?.label ?? "단어책 상담 후 결정";
}

/** 그날을 끝냈는지. 선생님이 체크했거나, 단어특강이면 잉코어 종합테스트에 합격했을 때 */
export function isDone(note: PlanNote | undefined, word: WordResult | undefined): boolean {
  return Boolean(note?.done || word?.passed);
}

export function wordResultText(r: WordResult | undefined): string {
  if (!r || (!r.stages && !r.passed)) return "";
  return r.passed ? `합격 ${r.score}점` : `${r.stages}단계까지`;
}
