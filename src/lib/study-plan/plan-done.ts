import type { SupabaseClient } from "@supabase/supabase-js";
import { getTodayIsoKorea } from "@/lib/date/korea-today";
import {
  lessonKeyOf,
  plannedDaysOf,
  type LessonFact,
  type ListenFact,
  type PlanFacts,
  type VocabFact,
} from "@/lib/study-plan/plan-match";

/**
 * 학습일정표 회차마다 듣기·단어·강좌를 실제로 했는지 — 판정 규칙을 한 곳에 둔다.
 *
 * 예전에는 auto-fill.ts("use server")와 편집 화면에 나뉘어 있어서, 선생님이 편집 화면을 열고
 * 저장해야만 「완료」가 남았다. 학생이 듣기·단어를 끝내는 순간 서버가 같은 규칙으로 찍을 수 있게
 * 여기로 모았다(선생님 2026-12-02 「듣기학습에서 학습이 이뤄지면 자동으로 학습일정표도 학습했다고」).
 * 화면(클라이언트)도 이 파일의 순수 함수(plannedDaysOf·refineState·planAreaKind)를 쓴다.
 */

/** 듣기·단어 — 실제 기록을 끌어오는 영역 */
export type AutoFillArea = "listening" | "vocab";

export function one<T>(v: T | T[] | null | undefined): T | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

/** 제목에서 Day 번호를 뽑는다 — "EngCore 중학필수 Day7 …" → 7 */
export function dayNumberOf(title: string): number | null {
  const m = /day\s*0*(\d+)/i.exec(title);
  return m ? Number(m[1]) : null;
}

/** 그 달의 마지막 날 — "2026-09-30" */
export function monthEnd(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month, 0));
  return d.toISOString().slice(0, 10);
}

/** 일정표 한 회차에 그 영역을 실제로 했는지 */
export type PlanDoneState = "done" | "partial" | "missing" | "upcoming" | "none";

/** 실제 기록이 이어지는 영역 — 듣기·단어에 강좌(영상)까지 */
export type PlanDoneArea = AutoFillArea | "course";

export interface PlanDoneCell {
  week: number;
  index: number;
  area: PlanDoneArea;
  state: PlanDoneState;
  /** 칸에 붙일 짧은 글 — "3/3일", "2단계" */
  label: string;
  /**
   * 「실제」 줄에 적을 한 줄 — "Day15 합격 95 · Day16 합격 100", "10/19 4회 0/5 · 10/20 5회 5/5 ✓".
   * 선생님 요청(2026-10-23): 일정표에서 계획과 실제가 한눈에 비교되게.
   */
  text: string;
  /** 마우스를 올리면 보여 줄 날짜별 상세 */
  details: string[];
  /** 단어: 이 회차 안에 종합테스트에 합격한 Day 번호 — 계획 칸의 "Day 15, 16"과 맞춰 본다 */
  passedDays?: number[];
  /** 단어: 이 회차 안에 손댄 Day 번호(합격 못 한 것 포함) */
  touchedDays?: number[];
}

/** UTC 시각 → 한국 날짜 */
function koreaDateOf(ts: string): string {
  return new Date(new Date(ts).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

/**
 * 일정표 칸과 맞춰 볼 학생 기록을 한 번에 읽는다 — 칸 맞추기는 plan-match.ts(순수 함수)가 한다.
 *
 * 선생님 지적(2026-12-16): 예전에는 「회차 날짜 사이에 한 것」을 칸에 붙여, 진도를 고쳐도 실제 줄이
 * 그대로였고 「오리엔테이션」 칸에 Day1 합격이 붙었다. 이제는 날짜가 아니라 칸에 적힌 내용(Day·문항·Unit)으로
 * 맞추므로, 단어는 기간과 상관없이 단어장별 최신 기록을, 듣기는 과제별 문항 번호를, 강좌는 영상별 기록을 읽는다.
 */
export async function loadPlanFacts(
  admin: SupabaseClient,
  input: { studentId: string; year: number; month: number },
): Promise<PlanFacts> {
  const today = getTodayIsoKorea();
  // 듣기 과제는 그 달 앞뒤 한 달까지 — 달 첫 회차 칸에 지난달 말 과제가 적힐 수 있다
  const from = new Date(Date.UTC(input.year, input.month - 2, 1)).toISOString().slice(0, 10);
  const to = monthEnd(input.year, input.month + 1);

  // 서로 기다릴 필요 없는 것은 한꺼번에 읽는다 — 차례로 다섯 번 기다리면 학생 바꿀 때 1초 넘게 걸렸다(2026-12-17)
  const vocabClassCount = admin
    .from("class_students")
    .select("class_id")
    .eq("student_id", input.studentId)
    .then(async ({ data: members }) => {
      const classIds = [...new Set((members ?? []).map((m) => String(m.class_id)))];
      if (!classIds.length) return 0;
      const { count } = await admin.from("vocab_assignments").select("id", { count: "exact", head: true }).in("class_id", classIds);
      return count ?? 0;
    });
  const listenPromise = admin
    .from("listening_daily_tasks")
    .select("task_date, status, completed_count, total_count, set_id, question_ids, set:listening_sets(title)")
    .eq("student_id", input.studentId)
    .gte("task_date", from)
    .lte("task_date", to)
    .order("task_date")
    .limit(1000)
    .then(async ({ data }) => {
      const rows = (data ?? []) as unknown as Record<string, unknown>[];
      // 과제에 든 문항만 번호를 읽는다(세트 문항 전부 말고)
      const qids = [...new Set(rows.flatMap((t) => ((t.question_ids ?? []) as string[]).map(String)))];
      const orderOf = new Map<string, number>();
      await Promise.all(
        Array.from({ length: Math.ceil(qids.length / 150) }, (_, k) =>
          admin
            .from("listening_questions")
            .select("id, order_index")
            .in("id", qids.slice(k * 150, k * 150 + 150))
            .then(({ data: qs }) => {
              for (const q of qs ?? []) orderOf.set(String(q.id), Number(q.order_index));
            }),
        ),
      );
      return { rows, orderOf };
    });
  type Prog = { lesson_id: string; is_completed: boolean; completed_at: string | null; last_watched_at: string | null; progress_percent: number | null };
  const progPromise = admin
    .from("lesson_progress")
    .select("lesson_id, is_completed, completed_at, last_watched_at, progress_percent")
    .eq("student_id", input.studentId)
    .limit(5000);
  const coursesPromise = admin
    .from("enrollments")
    .select("course_id, course:courses(id, title, deleted_at)")
    .eq("student_id", input.studentId)
    .then(async ({ data }) => {
      const courses = (data ?? [])
        .map((e) => one(e.course as unknown as { id: string; title: string | null; deleted_at: string | null } | null))
        .filter((c): c is { id: string; title: string | null; deleted_at: string | null } => Boolean(c && !c.deleted_at));
      const { data: ls } = courses.length
        ? await admin.from("lessons").select("id, course_id, title, order_index").in("course_id", courses.map((c) => c.id)).order("order_index").limit(3000)
        : { data: [] as { id: string; course_id: string; title: string | null; order_index: number }[] };
      return { courses, ls: ls ?? [] };
    });

  const [vocabMine, vocabClass, vocabRows, listen, { courses, ls }, progRes] = await Promise.all([
    admin.from("vocab_assignments").select("id", { count: "exact", head: true }).eq("student_id", input.studentId),
    vocabClassCount,
    admin
      .from("vocab_stage_progress")
      .select(
        "stage1_completed_at, stage2_completed_at, stage3_completed_at, stage4_passed_at, stage4_passed, stage4_best_score, stage4_last_score, stage4_attempt_count, updated_at, set:vocab_sets(title)",
      )
      .eq("student_id", input.studentId)
      .limit(2000),
    listenPromise,
    coursesPromise,
    progPromise,
  ]);
  const hasVocab = (vocabMine.count ?? 0) + vocabClass > 0;

  const vocab: VocabFact[] = ((vocabRows.data ?? []) as unknown as Record<string, unknown>[]).map((r) => {
    const title = one(r.set as { title: string } | { title: string }[] | null)?.title ?? "단어장";
    const stamps = [r.stage1_completed_at, r.stage2_completed_at, r.stage3_completed_at, r.stage4_passed_at] as (string | null)[];
    const passed = Boolean(r.stage4_passed);
    const days = stamps.filter(Boolean).map((t) => koreaDateOf(String(t)));
    const lastAt = r.updated_at ? koreaDateOf(String(r.updated_at)) : (days.sort().at(-1) ?? null);
    return {
      title,
      day: dayNumberOf(title),
      stages: stamps.filter(Boolean).length,
      passedAt: passed ? (r.stage4_passed_at ? koreaDateOf(String(r.stage4_passed_at)) : lastAt) : null,
      score: Number((passed ? r.stage4_best_score : (r.stage4_last_score ?? r.stage4_best_score)) ?? 0),
      failed: !passed && Number(r.stage4_attempt_count ?? 0) > 0,
      lastAt,
    };
  });

  const listening: ListenFact[] = listen.rows.map((t) => ({
    title: one(t.set as { title: string } | { title: string }[] | null)?.title ?? "듣기",
    date: String(t.task_date),
    nums: ((t.question_ids ?? []) as string[]).map((id) => listen.orderOf.get(String(id)) ?? 0).filter((n) => n > 0),
    done: Number(t.completed_count ?? 0),
    total: Number(t.total_count ?? 0),
    completed: t.status === "completed",
  }));

  const lessons: LessonFact[] = [];
  if (courses.length) {
    const titleOf = new Map(courses.map((c) => [c.id, c.title ?? "강좌"]));
    const prog = new Map<string, Prog>();
    for (const p of (progRes.data ?? []) as Prog[]) prog.set(String(p.lesson_id), p);
    for (const l of ls) {
      const p = prog.get(String(l.id));
      const at = p ? (p.is_completed && p.completed_at ? p.completed_at : p.last_watched_at) : null;
      lessons.push({
        courseTitle: titleOf.get(String(l.course_id)) ?? "강좌",
        title: String(l.title ?? ""),
        ...lessonKeyOf(String(l.title ?? "")),
        completed: Boolean(p?.is_completed),
        at: at ? koreaDateOf(at) : null,
        percent: Math.round(Number(p?.progress_percent ?? 0)),
      });
    }
  }

  return {
    today,
    hasVocab,
    vocab,
    listening,
    courseTitles: courses.map((c) => c.title ?? "").filter(Boolean),
    lessons,
  };
}

export { plannedDaysOf };

/** 영역 이름을 보고 듣기·단어 중 무엇과 이어지는지 고른다 */
export function planAreaKind(area: string): AutoFillArea | null {
  const t = area.replace(/\s/g, "");
  if (t.includes("듣기")) return "listening";
  if (t.includes("단어") || t.includes("어휘")) return "vocab";
  return null;
}
