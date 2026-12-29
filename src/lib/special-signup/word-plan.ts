/** 단어특강 단어책과 날짜. 신청 화면·계획표·학생 단어장 목록·자동 배정이 모두 이 표를 쓴다. */

export const WORD_BOOKS = [
  { key: "m1", label: "중1", pick: "", about: "중학 기초 단어" },
  { key: "m2", label: "중2", pick: "", about: "중학 필수 단어" },
  { key: "m3", label: "중3", pick: "", about: "중학 어려운 단어" },
  { key: "mid", label: "중등필수종합", pick: "예비고1 추천", about: "중학 단어 가운데 고등 지문에도 자주 나오는 단어" },
  { key: "high", label: "고등필수종합", pick: "고2, 고3 추천", about: "고등학교 기본 단어" },
] as const;
export type WordBookKey = (typeof WORD_BOOKS)[number]["key"];

export function wordBook(key: unknown) {
  return WORD_BOOKS.find((b) => b.key === key) ?? null;
}

/** 학년에 맞는 책 안내 */
export function bookAdvice(grade: string): string {
  if (grade.startsWith("중")) return `${grade}은 ${grade} 책을 권합니다. 더 쉬운 책이나 어려운 책을 골라도 됩니다.`;
  if (grade === "고1") return "예비고1은 중등필수종합을 권합니다. 다른 책을 골라도 됩니다.";
  if (grade.startsWith("고")) return `${grade}은 고등필수종합을 권합니다. 다른 책을 골라도 됩니다.`;
  return "책마다 1000단어입니다. 지금 실력에 맞는 책을 고르세요.";
}

export type WordDay = { day: number; date: string; label: string };

/** 1월 18일~2월 16일 평일 20일(2월 8·9일 설 연휴 쉼). date 는 2027-01-18 꼴 */
export const WORD_DAYS: WordDay[] = (() => {
  const out: WordDay[] = [];
  const off = ["2027-02-08", "2027-02-09"];
  for (let t = Date.UTC(2027, 0, 18); out.length < 20; t += 86_400_000) {
    const d = new Date(t);
    const date = d.toISOString().slice(0, 10);
    const w = d.getUTCDay();
    if (w === 0 || w === 6 || off.includes(date)) continue;
    out.push({ day: out.length + 1, date, label: `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${"일월화수목금토"[w]})` });
  }
  return out;
})();

/** 「단어특강 중1 Day3」 → 3일째 날짜 */
export function wordDayOf(title: string): WordDay | null {
  const n = Number(/Day\s*(\d+)$/.exec(title)?.[1]);
  return WORD_DAYS[n - 1] ?? null;
}

export function koreaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}
