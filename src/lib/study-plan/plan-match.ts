import type { PlanDoneArea, PlanDoneState } from "@/lib/study-plan/plan-done";

/**
 * 학습일정표 칸에 적힌 진도(계획)와 학생이 실제로 한 기록을 「내용」으로 맞춘다.
 *
 * 선생님 지적(2026-12-16): 「학습일정을 수정하면 그에 따라 숙제나 강의·듣기·단어도 했는지 여부가
 * 수정돼야 해. 지금은 그냥 실시한 날짜로만 나오니 헷갈림」.
 * 예전에는 회차 날짜 사이(그 수업 날 ~ 다음 수업 전날)에 한 것을 그 칸에 붙였다. 그래서 「오리엔테이션」
 * 칸에 Day1 합격이 붙고, 정작 「Day 1, 2」 칸은 비어 있었다. 이제는 칸에 적힌 것을 읽는다.
 * - 단어: 「Day 1, 2」 → 그 교재의 Day1·Day2 단어장을 합격했는지(언제 했든)
 * - 듣기: 「고1 1회 1~10번」 → 그 문항이 든 듣기 과제를 끝냈는지
 * - 강좌: 숙제의 「Unit 47, 48 강의」 또는 진도의 「CH02 … UNIT 01 …」 → 그 영상을 다 봤는지
 * 진도 칸을 고치면 화면에서 바로 다시 맞춘다(서버를 다시 부르지 않는다) — 그래서 이 파일은 순수 함수만 둔다.
 */

export interface VocabFact {
  title: string;
  day: number | null;
  /** 끝낸 단계 수(1~4) */
  stages: number;
  /** 종합테스트 합격 날짜(한국) */
  passedAt: string | null;
  score: number;
  /** 종합테스트를 봤는데 아직 못 붙음 */
  failed: boolean;
  /** 마지막으로 손댄 날짜(한국) */
  lastAt: string | null;
}

export interface ListenFact {
  title: string;
  date: string;
  /** 이 과제의 문항 번호 */
  nums: number[];
  done: number;
  total: number;
  completed: boolean;
}

export interface LessonFact {
  courseTitle: string;
  title: string;
  chapter: number | null;
  unit: number | null;
  /** 「Unit2 일반동사 부정문」의 「일반동사 부정문」 */
  unitName: string;
  completed: boolean;
  /** 마지막으로 본 날짜(한국) — 안 봤으면 null */
  at: string | null;
  percent: number;
}

export interface PlanFacts {
  today: string;
  hasVocab: boolean;
  vocab: VocabFact[];
  listening: ListenFact[];
  courseTitles: string[];
  lessons: LessonFact[];
}

/** 칸 하나를 맞춘 결과 — 「실제」 줄에 그린다 */
export interface PlanMatch {
  area: PlanDoneArea;
  state: PlanDoneState;
  /** 「실제」 줄 한 줄 — "Day1 합격 95 · Day2 안 함" */
  text: string;
  /** 마우스를 올리면 보이는 줄 */
  details: string[];
  /** 계획한 것 가운데 끝낸 것 / 전부 */
  doneCount: number;
  total: number;
}

const norm = (t: string) => t.toLowerCase().replace(/[\s·_\-–—]+/g, "");

/** "2026-12-14" → "12/14" */
export function mdOf(iso: string | null | undefined): string {
  if (!iso) return "";
  return `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
}

/** 진도 칸의 "Day 15, 16" · "Day 9. 10"(쉼표를 점으로 적은 것) · "Day 1~3" 에서 Day 번호들 */
export function plannedDaysOf(text: string): number[] {
  const out: number[] = [];
  const re = /day\s*([\d][\d\s,.~\-]*)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    for (const part of m[1]!.split(/[,.]/)) {
      const range = /(\d+)\s*[~\-]\s*(\d+)/.exec(part);
      if (range) {
        for (let d = Number(range[1]); d <= Number(range[2]) && d - Number(range[1]) < 50; d += 1) out.push(d);
      } else {
        const n = Number(part.trim());
        if (n) out.push(n);
      }
    }
  }
  return [...new Set(out)];
}

/** "1~5, 8" → [1,2,3,4,5,8] */
function numbersOf(text: string): number[] {
  const out: number[] = [];
  for (const part of text.split(",")) {
    const range = /(\d+)\s*[~\-]\s*(\d+)/.exec(part);
    if (range) {
      for (let n = Number(range[1]); n <= Number(range[2]) && n - Number(range[1]) < 200; n += 1) out.push(n);
    } else {
      const n = Number(part.trim());
      if (n) out.push(n);
    }
  }
  return [...new Set(out)];
}

/** 듣기 칸 "고1 2회 16~17번 (하루 5문항) / 고1 3회 1~5번 (하루 5문항)" → 세트 이름과 문항 번호 */
export function plannedListeningOf(text: string): { title: string; nums: number[] }[] {
  const out: { title: string; nums: number[] }[] = [];
  for (const seg of text.split("/")) {
    const m = /^(.*?)\s*([\d][\d\s,~\-]*)\s*번/.exec(seg.trim());
    if (!m || !m[1]!.trim()) continue;
    const nums = numbersOf(m[2]!);
    if (nums.length) out.push({ title: m[1]!.trim(), nums });
  }
  return out;
}

/** 강의 제목 "Chapter2 일반동사 - Unit2 일반동사 부정문" → 챕터·유닛 */
export function lessonKeyOf(title: string): { chapter: number | null; unit: number | null; unitName: string } {
  const ch = /chapter\s*0*(\d+)|\bch\s*0*(\d+)/i.exec(title);
  const un = /unit\s*0*(\d+)\s*(.*)$/i.exec(title);
  return {
    chapter: ch ? Number(ch[1] ?? ch[2]) : null,
    unit: un ? Number(un[1]) : null,
    unitName: un ? un[2]!.trim() : "",
  };
}

/** 계획한 강의 — 숙제에 「Unit 47, 48 강의」가 있으면 그것, 없으면 진도의 「UNIT 01 …」 */
export function plannedLessonsOf(
  progress: string,
  homework: string,
): { chapter: number | null; units: { no: number | null; name: string }[]; fromHomework: boolean } {
  const chm = /\bch(?:apter)?\s*0*(\d+)/i.exec(progress) ?? /\bch(?:apter)?\s*0*(\d+)/i.exec(homework);
  const chapter = chm ? Number(chm[1]) : null;
  if (/강의|인강|영상/.test(homework)) {
    const um = /unit\s*([\d][\d\s,~\-]*)/i.exec(homework);
    if (um) {
      const nos = numbersOf(um[1]!);
      if (nos.length) return { chapter, units: nos.map((no) => ({ no, name: "" })), fromHomework: true };
    }
  }
  const units: { no: number | null; name: string }[] = [];
  const re = /unit\s*0*(\d+)\s*([^·/]*)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(progress)) !== null) units.push({ no: Number(m[1]), name: m[2]!.trim() });
  return { chapter, units, fromHomework: /강의|인강|영상/.test(homework) };
}

/** 칸의 날짜 — 이 회차 날짜와 다음 회차 날짜(그 전날까지가 이 회차) */
export interface PlanSlot {
  date: string;
  /** 다음 회차 날짜, 없으면 그 달 말일 다음 날 */
  nextDate: string;
}

type Item = { done: boolean; touched: boolean; due: string; line: string; detail: string };

/**
 * 할 것들로 칸 상태를 정한다.
 * - 다 했으면 「했음」(미리 했어도)
 * - 아직 기한(다음 회차)이 안 왔으면 「아직」 — 한 만큼은 글로 보인다
 * - 기한이 지났는데 덜 했으면 「덜 함」, 하나도 안 했으면 「안 함」
 */
function stateOf(items: Item[], today: string): PlanDoneState {
  if (items.length === 0) return "none";
  if (items.every((i) => i.done)) return "done";
  const overdue = items.filter((i) => !i.done && i.due <= today);
  if (overdue.length === 0) return "upcoming";
  return items.some((i) => i.done || i.touched) ? "partial" : "missing";
}

function pack(area: PlanDoneArea, items: Item[], today: string): PlanMatch {
  return {
    area,
    state: stateOf(items, today),
    text: items.map((i) => i.line).join(" · "),
    details: items.map((i) => i.detail),
    doneCount: items.filter((i) => i.done).length,
    total: items.length,
  };
}

function nextDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function matchVocab(progress: string, textbook: string, slot: PlanSlot, facts: PlanFacts): PlanMatch | null {
  const days = plannedDaysOf(progress);
  if (days.length === 0) return null;
  if (!facts.hasVocab && facts.vocab.length === 0) {
    return { area: "vocab", state: "none", text: "배정된 단어장 없음", details: [], doneCount: 0, total: 0 };
  }
  const book = norm(textbook);
  const items: Item[] = days.map((day) => {
    // 특강 단어책은 이름이 맞는 줄에서만 본다. 평소 단어장의 같은 Day 가 완료로 찍히지 않게(2026-12-30)
    const special = book.startsWith("단어특강");
    const all = facts.vocab.filter((v) => v.day === day && v.title.startsWith("단어특강") === special);
    const same = book ? all.filter((v) => norm(v.title).includes(book)) : [];
    const sets = same.length ? same : all;
    const due = slot.nextDate;
    if (sets.length === 0) {
      return { done: false, touched: false, due, line: `Day${day} 안 함`, detail: `Day${day}: 아직 시작 안 함` };
    }
    const passed = sets.filter((v) => v.passedAt);
    const done = passed.length === sets.length;
    const best = sets.reduce((a, b) => (b.stages > a.stages ? b : a), sets[0]!);
    const line = done
      ? `Day${day} 합격 ${Math.max(...passed.map((v) => v.score))}`
      : best.failed
        ? `Day${day} 불합격 ${best.score}`
        : best.stages > 0
          ? `Day${day} ${best.stages}단계까지`
          : `Day${day} 안 함`;
    const detail = sets
      .map((v) =>
        v.passedAt
          ? `${v.title}: 종합테스트 합격 ${v.score}점 (${mdOf(v.passedAt)})`
          : v.failed
            ? `${v.title}: 종합테스트 ${v.score}점 불합격 (${mdOf(v.lastAt)})`
            : v.stages > 0
              ? `${v.title}: ${v.stages}단계 끝냄 (${mdOf(v.lastAt)})`
              : `${v.title}: 아직 시작 안 함`,
      )
      .join(" / ");
    return { done, touched: best.stages > 0 || best.failed, due, line, detail };
  });
  return pack("vocab", items, facts.today);
}

function matchListening(progress: string, facts: PlanFacts): PlanMatch | null {
  const planned = plannedListeningOf(progress);
  if (planned.length === 0) return null;
  const items: Item[] = [];
  for (const p of planned) {
    const want = new Set(p.nums);
    const tasks = facts.listening
      .filter((t) => norm(t.title) === norm(p.title) && t.nums.some((n) => want.has(n)))
      .sort((a, b) => a.date.localeCompare(b.date));
    const covered = new Set(tasks.flatMap((t) => t.nums));
    for (const t of tasks) {
      const range = rangeLabel(t.nums.filter((n) => want.has(n)));
      items.push({
        done: t.completed,
        touched: t.done > 0,
        due: nextDay(t.date),
        line: `${mdOf(t.date)} ${range}번 ${t.completed ? "✓" : `${t.done}/${t.total}`}`,
        detail: `${mdOf(t.date)} ${p.title} ${range}번 · ${t.total}문항 중 ${t.done}문항${t.completed ? " · 완료" : t.done === 0 ? " · 안 함" : " · 하다 맒"}`,
      });
    }
    const left = p.nums.filter((n) => !covered.has(n));
    if (left.length > 0) {
      items.push({
        done: false,
        touched: false,
        due: "9999-12-31",
        line: `${rangeLabel(left)}번 과제 없음`,
        detail: `${p.title} ${rangeLabel(left)}번: 학생 듣기 과제에 아직 없음(배정 확인)`,
      });
    }
  }
  return pack("listening", items, facts.today);
}

/** [1,2,3,5] → "1~3, 5" */
function rangeLabel(nums: number[]): string {
  const s = [...new Set(nums)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j]! + 1) j += 1;
    out.push(i === j ? `${s[i]}` : `${s[i]}~${s[j]}`);
    i = j + 1;
  }
  return out.join(", ");
}

/** 교재명과 맞는 강좌 이름 — 영역 이름이 강좌·영상·인강이면 아무 강좌나 */
export function courseOfRow(area: string, textbook: string, courseTitles: string[]): string[] | null {
  if (courseTitles.length === 0) return null;
  // 「문법의 정수 1」 ↔ 「문법의 정수 LEVEL 1」, 「천일문 기본 개정판」 ↔ 「천일문 기본」
  const bookNorm = (t: string) => norm(t).replace(/level|레벨|개정판|\(개정\)/g, "");
  const tb = bookNorm(textbook);
  const hits = tb ? courseTitles.filter((c) => bookNorm(c) === tb || bookNorm(c).includes(tb) || tb.includes(bookNorm(c))) : [];
  if (hits.length) return hits;
  if (/강좌|영상|인강/.test(area)) return courseTitles;
  return null;
}

function matchCourse(
  area: string,
  progress: string,
  homework: string,
  textbook: string,
  slot: PlanSlot,
  facts: PlanFacts,
): PlanMatch | null {
  const courses = courseOfRow(area, textbook, facts.courseTitles);
  if (!courses) return null;
  const plan = plannedLessonsOf(progress, homework);
  if (plan.units.length === 0) return null;
  const pool = facts.lessons.filter((l) => courses.includes(l.courseTitle));
  const inChapter = plan.chapter !== null ? pool.filter((l) => l.chapter === plan.chapter) : pool;
  const due = slot.nextDate;
  const items: Item[] = plan.units.map((u) => {
    const name = norm(u.name);
    const pick =
      (name && (inChapter.find((l) => norm(l.unitName) === name) ?? pool.find((l) => norm(l.unitName) === name))) ||
      (u.no !== null ? (inChapter.find((l) => l.unit === u.no) ?? (plan.fromHomework ? pool.find((l) => l.unit === u.no) : undefined)) : undefined);
    const label = `Unit${u.no ?? ""}`;
    if (!pick) {
      return { done: false, touched: false, due, line: `${label} 영상 없음`, detail: `${label}${u.name ? ` ${u.name}` : ""}: 강좌에서 이 영상을 못 찾음` };
    }
    const line = pick.completed ? `${label} 완료` : pick.at ? `${label} ${pick.percent}%` : `${label} 안 봄`;
    const detail = `${pick.title} · ${pick.completed ? `완료 (${mdOf(pick.at)})` : pick.at ? `${pick.percent}% 시청 (${mdOf(pick.at)})` : "안 봄"}`;
    return { done: pick.completed, touched: Boolean(pick.at), due, line, detail };
  });
  return pack("course", items, facts.today);
}

/** 이 줄이 어떤 실제 기록과 이어지는지 — 듣기·단어는 영역 이름, 강좌는 교재명 */
export function rowKindOf(area: string, textbook: string, courseTitles: string[]): PlanDoneArea | null {
  const t = area.replace(/\s/g, "");
  if (t.includes("듣기")) return "listening";
  if (t.includes("단어") || t.includes("어휘")) return "vocab";
  return courseOfRow(area, textbook, courseTitles) ? "course" : null;
}

/** 칸 하나를 맞춘다 — 맞춰 볼 것이 없으면(오리엔테이션 등) null */
export function matchPlanEntry(
  row: { area: string; textbook: string },
  entry: { progress: string; homework: string },
  slot: PlanSlot | null,
  facts: PlanFacts | null,
): PlanMatch | null {
  if (!facts || !slot) return null;
  const kind = rowKindOf(row.area, row.textbook, facts.courseTitles);
  if (kind === "vocab") return matchVocab(entry.progress, row.textbook, slot, facts);
  if (kind === "listening") return matchListening(entry.progress, facts);
  if (kind === "course") return matchCourse(row.area, entry.progress, entry.homework, row.textbook, slot, facts);
  return null;
}

/**
 * 주차별 회차 날짜 → 칸마다 이 회차 날짜·다음 회차 날짜.
 * 열쇠는 "주-회차" — "3-1".
 */
export function planSlotsOf(
  sessionDates: Record<string, string[]>,
  sessions: number,
  monthEndIso: string,
): Map<string, PlanSlot> {
  const list: { key: string; date: string; index: number }[] = [];
  for (const [week, dates] of Object.entries(sessionDates ?? {})) {
    (dates ?? []).slice(0, sessions).forEach((date, index) => {
      if (date) list.push({ key: `${week}-${index}`, date, index });
    });
  }
  list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.index - b.index));
  const out = new Map<string, PlanSlot>();
  const after = nextDay(monthEndIso);
  list.forEach((s, i) => {
    // 같은 날 두 회차면 다음 「다른 날」을 기한으로
    let next = after;
    for (let j = i + 1; j < list.length; j += 1) {
      if (list[j]!.date > s.date) {
        next = list[j]!.date;
        break;
      }
    }
    out.set(s.key, { date: s.date, nextDate: next });
  });
  return out;
}

/**
 * 영역 차례 — 영단어, 듣기가 먼저 오고 나머지는 넣은 차례(order_index).
 * 선생님 요청(2026-12-16): 「모든 영역이 일단 영단어 듣기 순서로 나오고 그 다음에 추가하는 순으로」.
 */
export function sortPlanAreas(rows: { area: string; orderIndex: number }[]): string[] {
  const first = new Map<string, number>();
  for (const r of rows) {
    const had = first.get(r.area);
    if (had === undefined || r.orderIndex < had) first.set(r.area, r.orderIndex);
  }
  const rank = (area: string) => {
    const t = area.replace(/\s/g, "");
    if (t.includes("단어") || t.includes("어휘")) return 0;
    if (t.includes("듣기")) return 1;
    return 2;
  };
  return [...first.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1])
    .map(([area]) => area);
}
