import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getTodayIsoKorea } from "@/lib/date/korea-today";
import { ensureStudentScheduleDailyTasks } from "@/lib/listening/schedule/today-summary";
import { createStudyPlan, emptyEntry, loadStudyPlan, saveStudyPlanRows, type Attendance, type PlanEntry, type StudyPlan } from "@/lib/study-plan";
import { syncPlan } from "@/lib/study-plan/auto-check";
import { listeningPlanRow } from "@/lib/study-plan/auto-fill";
import { holidayNameOf } from "@/lib/study-plan/holidays";
import { dayNumberOf, monthEnd, planAreaKind } from "@/lib/study-plan/plan-done";
import { studentClassWeekdays } from "@/lib/study-plan/student-weekdays";
import { continueVocabDays, lastVocabRun } from "@/lib/study-plan/vocab-continue";
import { monthSessionDates, sessionsPerWeekFrom, weeksInMonth } from "@/lib/study-plan/weekday-dates";
import { findBookByName, listTextbooks, type Textbook, type TextbookUnit } from "@/lib/textbooks";
import { loadUnitMaterials } from "@/lib/textbooks/materials";

/**
 * 서버 전용. 다음 달 일정표를 지난달에 이어서 미리 만들어 둔다(선생님 2026-12-30).
 * 단어는 다음 Day, 듣기는 배정된 다음 문항, 교재는 지난달 속도로 다음 단원부터.
 *
 * created_by 가 비어 있으면 「저절로 만든 표」다. 선생님이 저장하면 created_by 가 채워지고 그 뒤로는 손대지 않는다.
 * 그 전까지는 지난달을 고치거나 하루가 지나면 다시 이어 만든다.
 */

type Slot = { week: number; index: number; date: string; weekday: number; skip: boolean };

const weekdayOf = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;
const norm = (t: string) => t.toLowerCase().replace(/\s+/g, "");
const unitText = (u: TextbookUnit) => (u.detail ? `${u.title} — ${u.detail}` : u.title);

/** 지난달 한 줄의 칸을 날짜 차례로 */
function cellsOf(plan: StudyPlan, area: string): { entry: PlanEntry; weekday: number }[] {
  return plan.rows
    .filter((r) => r.area === area)
    .sort((a, b) => a.week - b.week)
    .flatMap((r) =>
      r.entries.map((entry, i) => {
        const date = plan.sessionDates[String(r.week)]?.[i] ?? "";
        return { entry, weekday: date ? weekdayOf(date) : -1 };
      }),
    );
}

/** 교재 한 줄 — 지난달에 한 단원·속도·요일을 보고 회차마다 넣을 단원 */
export function continueUnits(book: Textbook, past: { entry: PlanEntry; weekday: number }[], slots: Slot[]): Map<Slot, TextbookUnit[]> {
  const out = new Map<Slot, TextbookUnit[]>();
  const byId = new Map(book.units.map((u) => [u.id, u]));
  const byTitle = [...book.units].sort((a, b) => b.title.length - a.title.length);
  const did = past
    .map((c) => {
      const picked = (c.entry.units ?? []).map((id) => byId.get(id)).filter((u): u is TextbookUnit => Boolean(u));
      const text = c.entry.progress.trim();
      // 목차에서 고르지 않고 글로만 적은 칸은 단원 이름으로 찾는다
      const hit = picked.length || !text ? undefined : byTitle.find((u) => u.title.length >= 4 && text.includes(u.title));
      return { units: hit ? [hit] : picked, weekday: c.weekday };
    })
    .filter((c) => c.units.length > 0);
  if (did.length === 0) return out;

  const orderOf = new Map(book.units.map((u, i) => [u.id, i]));
  const at = (u: TextbookUnit) => orderOf.get(u.id) ?? -1;
  const last = did.flatMap((c) => c.units).reduce((a, b) => (at(b) > at(a) ? b : a));
  // 층이 있는 목차는 지난달에 고른 것과 같은 층만 차례로 간다
  const line = book.units.filter((u) => u.depth === last.depth);
  const start = line.findIndex((u) => u.id === last.id);

  const distinct = new Set(did.flatMap((c) => c.units.map((u) => u.id))).size;
  const perSession = Math.min(5, Math.max(1, Math.round(distinct / did.length)));
  const sessionsPerUnit = Math.min(4, Math.max(1, Math.round(did.length / distinct)));

  const days = new Set(did.map((c) => c.weekday).filter((d) => d >= 0));
  const usable = slots.filter((s) => !s.skip && (days.size === 0 || days.has(s.weekday)));
  const use = usable.length ? usable : slots.filter((s) => !s.skip);

  // 마지막 단원을 평소 회차만큼 못 했으면 남은 회차부터 마저 한다
  const spent = did.filter((c) => c.units.some((u) => u.id === last.id)).length;
  const queue: TextbookUnit[][] = Array.from({ length: Math.max(0, sessionsPerUnit - spent) }, () => [last]);
  for (let i = start + 1; i < line.length && queue.length < use.length; i += perSession) {
    for (let n = 0; n < sessionsPerUnit; n += 1) queue.push(line.slice(i, i + perSession));
  }
  use.forEach((s, i) => {
    if (queue[i]) out.set(s, queue[i]!);
  });
  return out;
}

/** 단원 자료 이름으로 숙제 칸을 채운다 — 편집 화면의 「진도 자동 배치」와 같은 규칙 */
async function homeworkByUnit(admin: SupabaseClient, academyId: string, units: TextbookUnit[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const got = units.length ? await loadUnitMaterials(admin, academyId, units.map((u) => u.id)) : null;
  if (!got) return out;
  const noOf = new Map(units.map((u) => [u.id, u.unitNo]));
  for (const u of got.units) {
    const labels = u.materials.filter((m) => !m.isAnswer && (m.kind === "worksheet" || m.kind === "test")).map((m) => m.label);
    if (u.appLink?.kind === "eogudok") labels.push("주간지·주간 테스트");
    const no = noOf.get(u.unitId);
    for (const c of got.cumulative) if (!c.isAnswer && c.textbookId === u.textbookId && c.to === no) labels.push(c.label);
    out.set(u.unitId, [...new Set(labels)]);
  }
  return out;
}

/** 그 책의 Day 번호 — 배정 여부와 상관없이 책 전체 */
async function bookDays(admin: SupabaseClient, academyId: string, book: string): Promise<number[]> {
  const words = book.trim().replace(/[%_\\]/g, "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const { data } = await admin.from("vocab_sets").select("title").eq("academy_id", academyId).ilike("title", `%${words.join("%")}%`).limit(1000);
  const days = (data ?? [])
    .map((s) => String(s.title))
    .filter((t) => norm(t).includes(norm(book)))
    .map((t) => dayNumberOf(t))
    .filter((d): d is number => d !== null);
  return [...new Set(days)];
}

/** 지난달 표에 이어서 이 달 칸을 채운다 */
async function build(
  admin: SupabaseClient,
  input: { academyId: string; studentId: string; year: number; month: number },
  prev: StudyPlan,
  base: StudyPlan,
  sessionDates: Record<string, string[]>,
  books: Textbook[],
) {
  const { academyId, studentId, year, month } = input;
  const slots: Slot[] = Object.entries(sessionDates)
    .flatMap(([week, list]) =>
      list.map((date, index) => ({ week: Number(week), index, date, weekday: date ? weekdayOf(date) : -1, skip: Boolean(date && holidayNameOf(date)) })),
    )
    .filter((s) => s.date)
    .sort((a, b) => a.date.localeCompare(b.date));

  const rows = base.rows.map((r) => ({ week: r.week, area: r.area, textbook: r.textbook, orderIndex: r.orderIndex, entries: r.entries.map(() => emptyEntry()) }));
  const put = (area: string, s: { week: number; index: number }, patch: Partial<PlanEntry>) => {
    const e = rows.find((r) => r.area === area && r.week === s.week)?.entries[s.index];
    if (e) Object.assign(e, patch);
  };

  for (const [area, textbook] of new Map(rows.map((r) => [r.area, r.textbook]))) {
    const past = cellsOf(prev, area);
    const kind = planAreaKind(area);
    if (kind === "vocab") {
      const run = lastVocabRun(past.map((c) => c.entry.progress));
      if (!textbook.trim() || !run) continue;
      const days = await bookDays(admin, academyId, textbook);
      const chunks = continueVocabDays({ cells: slots.map((s) => ({ text: "", skip: s.skip })), days, ...run });
      slots.forEach((s, i) => {
        if (chunks[i]!.length) put(area, s, { progress: `Day ${chunks[i]!.join(", ")}` });
      });
    } else if (kind === "listening") {
      if (slots.length === 0) continue;
      const lastDate = monthEnd(year, month);
      const today = getTodayIsoKorea();
      if (lastDate >= today) {
        const ahead = Math.round((Date.parse(lastDate) - Date.parse(today)) / 86_400_000);
        await ensureStudentScheduleDailyTasks(admin, studentId, today, { futureDays: Math.max(30, ahead + 1) });
      }
      const fill = await listeningPlanRow(admin, studentId, slots, lastDate);
      for (const c of fill?.cells ?? []) if (c.text) put(area, c, { progress: c.text });
      if (fill?.textbook) for (const r of rows) if (r.area === area) r.textbook = fill.textbook;
    } else {
      const book = findBookByName(books, textbook);
      if (!book) continue;
      const plan = continueUnits(book, past, slots);
      const homework = await homeworkByUnit(admin, academyId, [...new Set([...plan.values()].flat())]);
      for (const [s, units] of plan) {
        put(area, s, {
          units: units.map((u) => u.id),
          progress: units.map(unitText).join(" / "),
          homework: [...new Set(units.flatMap((u) => homework.get(u.id) ?? []))].join(" · "),
        });
      }
    }
  }
  return rows;
}

/**
 * 화면을 그리는 동안 같은 주소의 읽기는 처음 읽은 값이 되풀이해 나온다(React·Next 의 fetch 묶기).
 * 그래서 만들기 전에 읽은 빈 표가 만든 뒤에도 화면에 나왔다. signal 을 붙이면 묶이지 않아 늘 새로 읽는다.
 */
function freshClient(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (url, init) => fetch(url, { ...init, cache: "no-store", signal: init?.signal ?? new AbortController().signal }) },
  });
}

/** 표 하나를 만드는 데 넉넉히 걸리는 시간 — 이보다 오래 비어 있으면 만들다 끊긴 것이다 */
const BUILDING_MS = 20_000;

function hasDates(v: unknown): boolean {
  return Object.values((v ?? {}) as Record<string, string[]>).some((ds) => ds.some(Boolean));
}

/** 다른 요청이 만들고 있는 표가 다 채워지기를 기다린다 */
async function waitUntilBuilt(admin: SupabaseClient, planId: string): Promise<boolean> {
  for (let i = 0; i < 16; i++) {
    const { data } = await admin.from("study_plans").select("session_dates").eq("id", planId).maybeSingle();
    if (!data) return false;
    if (hasDates(data.session_dates)) return true;
    await new Promise((r) => setTimeout(r, 600));
  }
  return false;
}

/**
 * 이 달 표가 없거나 저절로 만든 채 그대로면 지난달에 이어 만든다. 지난달 표가 없으면 아무것도 안 한다.
 * 만들거나 고쳤으면 true.
 */
export async function ensureContinuedPlan(
  input: { academyId: string; studentId: string; year: number; month: number; books?: Textbook[]; force?: boolean },
): Promise<boolean> {
  const { academyId, studentId, year, month } = input;
  const admin = freshClient();
  const ym = (y: number, m: number) => y * 12 + m - 1;
  const today = getTodayIsoKorea();
  const ahead = ym(year, month) - ym(Number(today.slice(0, 4)), Number(today.slice(5, 7)));
  // 이번 달과 다음 달만 — 지나간 달이나 먼 달을 넘겨 본다고 표가 생기면 안 된다
  if (ahead < 0 || ahead > 1) return false;
  const p = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };

  const { data: metas, error } = await admin
    .from("study_plans")
    .select("id, year, month, created_by, updated_at, academy_id, session_dates")
    .eq("student_id", studentId)
    .eq("academy_id", academyId)
    .in("year", [p.year, year])
    .in("month", [p.month, month]);
  if (error) throw new Error(error.message);
  const before = metas?.find((x) => x.year === p.year && x.month === p.month);
  const now = metas?.find((x) => x.year === year && x.month === month);
  if (!before) return false;
  if (now?.created_by) {
    // 사람이 만든 표는 덮지 않는다. 다만 「만들기」만 누르고 한 칸도 안 적은 표는 채워 준다
    const mine = await loadStudyPlan(admin, studentId, year, month);
    if (mine?.rows.some((r) => r.entries.some((e) => e.progress.trim() || e.homework.trim() || e.note.trim() || e.check || e.units?.length))) return false;
  }
  // 날짜가 비어 있으면 아직 만드는 중이거나 만들다 끊긴 표다 — 잠깐 기다리고, 끝내 안 채워지면 아래에서 다시 만든다
  const unfinished = Boolean(now) && !now?.created_by && !hasDates(now?.session_dates);
  if (now && unfinished && Date.now() - Date.parse(now.updated_at) < BUILDING_MS && (await waitUntilBuilt(admin, now.id))) return false;
  if (now && !now.created_by && !unfinished && !input.force && now.updated_at > before.updated_at && Date.now() - Date.parse(now.updated_at) < 86_400_000) return false;

  const prev = await loadStudyPlan(admin, studentId, p.year, p.month);
  if (!prev?.rows.some((r) => r.entries.some((e) => e.progress.trim() || e.units?.length))) return false;

  // 수업 요일: 반 → 없으면 지난달 날짜의 요일
  const ofClass = await studentClassWeekdays(admin, studentId);
  const weekdays = ofClass.length ? ofClass : [...new Set(Object.values(prev.sessionDates).flat().filter(Boolean).map(weekdayOf))];
  if (weekdays.length === 0) return false;
  const sessions = sessionsPerWeekFrom(weekdays);
  const sessionDates = monthSessionDates(year, month, weekdays);
  const attendance: Record<string, Attendance[]> = Object.fromEntries(
    weeksInMonth(year, month).map((w) => [String(w), (sessionDates[String(w)] ?? []).map((d) => (d && holidayNameOf(d) ? "holiday" : ""))]),
  );

  let planId = now?.id as string | undefined;
  let shell: StudyPlan;
  if (planId) {
    // 줄 구성은 지난달 마지막 주를 다시 따른다
    const lastWeek = Math.max(...prev.rows.map((r) => r.week));
    const areas = prev.rows.filter((r) => r.week === lastWeek).sort((a, b) => a.orderIndex - b.orderIndex);
    shell = {
      ...prev,
      rows: weeksInMonth(year, month).flatMap((week) =>
        areas.map((r, i) => ({ id: "", week, area: r.area, textbook: r.textbook, orderIndex: i, entries: Array.from({ length: sessions }, emptyEntry) })),
      ),
    };
  } else {
    try {
      shell = await createStudyPlan(admin, { academyId, studentId, year, month, sessionsPerWeek: sessions, teacherId: prev.teacherId, copyFrom: p });
    } catch (e) {
      // 같은 화면이 동시에 두 번 읽혀 저쪽이 먼저 만들었다 — 다 채워질 때까지 기다렸다가 그것을 보여 준다
      const { data: other } = await admin.from("study_plans").select("id").eq("student_id", studentId).eq("year", year).eq("month", month).maybeSingle();
      if (other && (await waitUntilBuilt(admin, other.id))) return false;
      throw e;
    }
    planId = shell.id;
  }
  const rows = await build(admin, input, prev, shell, sessionDates, input.books ?? (await listTextbooks(admin, academyId)));

  // 만드는 사이에 선생님이 저장했으면 덮지 않는다
  const { data: still } = await admin.from("study_plans").select("created_by").eq("id", planId).maybeSingle();
  if (!still || still.created_by !== (now?.created_by ?? null)) return false;
  await saveStudyPlanRows(admin, planId, sessions, rows, sessionDates, attendance);
  if (ahead === 0) await syncPlan(admin, { planId, studentId, year, month, sessionDates, sessions });
  return true;
}

/** 화면·저장 뒤에 부른다 — 못 이어 만들어도 화면과 저장을 막지 않는다 */
export async function ensureContinuedPlanQuietly(input: Parameters<typeof ensureContinuedPlan>[0]): Promise<void> {
  try {
    await ensureContinuedPlan(input);
  } catch (e) {
    console.error("[study-plan] continue failed", e instanceof Error ? e.message : e);
  }
}
