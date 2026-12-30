import { plannedDaysOf } from "@/lib/study-plan/plan-match";

/**
 * 일정표 단어 줄의 빈칸을 앞뒤 칸에 이어서 채운다.
 *
 * 선생님 요청(2026-12-24): 일정표에서 단어·듣기를 지웠어도 「단어 채우기」를 누르면
 * 앞에 하던 것에 이어서 다시 채워지게. 예전에는 늘 Day 1부터 다시 깔고 적힌 칸도 덮었다.
 * - 적힌 칸(오리엔테이션·누적 테스트 같은 글 포함)은 그대로 둔다
 * - 가운데 지운 칸은 앞 칸과 뒤 칸 사이에 빠진 Day 로 채운다(빠진 Day 가 없으면 비워 둔다)
 * - 뒤쪽 빈칸은 앞 칸 다음 Day 부터 이어 간다. 앞 칸이 없으면 지난 일정표의 마지막 Day 다음부터
 */
export function continueVocabDays(input: {
  /** 회차 차례대로 — 지금 칸에 적힌 글. skip 은 결석·공휴일이라 비워 둘 칸 */
  cells: { text: string; skip?: boolean }[];
  /** 배정된 Day 번호 */
  days: number[];
  /** 지난 일정표에서 마지막으로 한 Day, 없으면 0 */
  lastDay: number;
  perSession: number;
}): number[][] {
  const per = Math.max(1, Math.floor(input.perSession || 1));
  const out: number[][] = input.cells.map(() => []);
  const written = input.cells.map((c) => plannedDaysOf(c.text));
  const used = new Set(written.flat());
  const free = [...new Set(input.days)].sort((a, b) => a - b).filter((d) => !used.has(d));

  let reached = input.lastDay;
  let started = false;
  let blanks: number[] = [];
  const flush = (nextDay: number | null) => {
    if (blanks.length === 0) return;
    let pool = free.filter((d) => d > reached && (nextDay === null || d < nextDay));
    let size = per;
    let skip = 0;
    if (nextDay !== null) {
      if (pool.length <= blanks.length * 5) size = Math.max(per, Math.ceil(pool.length / blanks.length));
      if (!started) {
        // 첫 칸들이 비었으면 뒤 칸에 바로 이어지게 붙인다 — 수업 시작 전 빈칸까지 나눠 넣지 않는다
        pool = pool.slice(-blanks.length * size);
        skip = blanks.length - Math.ceil(pool.length / size);
      }
    }
    blanks.slice(skip).forEach((at, i) => {
      out[at] = pool.slice(i * size, i * size + size);
    });
    blanks = [];
  };
  input.cells.forEach((c, i) => {
    if (written[i]!.length > 0) {
      flush(Math.min(...written[i]!));
      reached = Math.max(reached, ...written[i]!);
      started = true;
    } else if (!c.text.trim() && !c.skip) blanks.push(i);
  });
  flush(null);
  return out;
}

/** 적힌 칸에서 가장 많이 쓴 한 회차 Day 수(1~5) — 없으면 null */
export function usualDaysPerSession(texts: string[]): number | null {
  const count = new Map<number, number>();
  for (const t of texts) {
    const n = plannedDaysOf(t).length;
    if (n >= 1 && n <= 5) count.set(n, (count.get(n) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * 지난달 단어 줄에서 이어 갈 자리 — 마지막 칸의 Day 와 그때 한 회차 분량.
 * 달 중간에 앞 Day 로 되돌아가 다시 시작했으면(1·2 → 1·2·3) 그 뒤부터만 본다: 바뀐 분량이 다음 달로 이어져야 한다
 * (선생님 2026-12-30 「이전 달이 3일치면 3일치」). 분량이 섞여 있으면 가장 많이 쓴 것, 같으면 먼저 쓴 것.
 */
export function lastVocabRun(texts: string[]): { lastDay: number; perSession: number } | null {
  const cells = texts.map(plannedDaysOf).filter((d) => d.length > 0);
  if (cells.length === 0) return null;
  let from = 0;
  for (let i = 1; i < cells.length; i++) if (Math.min(...cells[i]!) <= Math.min(...cells[i - 1]!)) from = i;
  const run = cells.slice(from).map((d) => d.length);
  const times = (n: number) => run.filter((x) => x === n).length;
  const perSession = run.reduce((best, n) => (times(n) > times(best) ? n : best), run[0]!);
  return { lastDay: Math.max(...cells.at(-1)!), perSession: Math.min(5, perSession) };
}
