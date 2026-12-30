import { createAdminClient } from "@/lib/supabase/admin";
import { SPECIAL_VOCAB_PREFIX } from "@/lib/vocab/module-types";
import { PLAN_NAMES, planBook, planDays, type PlanDay, type PlanNote, type PlanProgram, type WordResult } from "./plan";
import { SEASON, WORD_TIMES, type PickedProgram } from "./types";

/** 서버 전용. 특강 전용 학습일정표를 읽고 쓴다. */

export type SpecialPlan = {
  signupId: string;
  studentId: string | null;
  name: string;
  grade: string;
  program: PlanProgram;
  title: string;
  book: string;
  /** 단어특강 시험 시간 */
  time: string;
  timeLabel: string;
  days: PlanDay[];
  /** 날짜 → 선생님이 적은 것 */
  notes: Record<string, PlanNote>;
  /** Day 번호 → 잉코어 결과 */
  words: Record<number, WordResult>;
};

type Row = { id: string; student_name: string; grade: string; parent_phone: string; programs: PickedProgram[]; student_id: string | null; word_book: string };
const COLS = "id, student_name, grade, parent_phone, programs, student_id, word_book";

const samePerson = (a: Row, b: Row) => (a.student_id && a.student_id === b.student_id) || (a.student_name === b.student_name && a.parent_phone === b.parent_phone);

async function build(targets: Row[], all: Row[], program: PlanProgram): Promise<SpecialPlan[]> {
  const rows = targets.filter((r) => r.programs.some((p) => p.key === program));
  if (!rows.length) return [];
  const admin = createAdminClient();
  const students = [...new Set(rows.map((r) => r.student_id).filter((s): s is string => Boolean(s)))];
  const [notes, progress] = await Promise.all([
    admin.from("special_plan_days").select("signup_id, date, study, score, note, done").eq("program", program).in("signup_id", rows.map((r) => r.id)).limit(5000),
    program === "word" && students.length
      ? admin
          .from("vocab_stage_progress")
          .select("student_id, stage1_completed_at, stage2_completed_at, stage3_completed_at, stage4_passed, stage4_passed_at, stage4_best_score, set:vocab_sets!inner(title)")
          .in("student_id", students)
          .like("set.title", `${SPECIAL_VOCAB_PREFIX}%`)
          .limit(5000)
      : { data: [], error: null },
  ]);
  if (notes.error) throw new Error(notes.error.message);
  if (progress.error) throw new Error(progress.error.message);
  return rows.map((r) => {
    // 윈터와 단어특강을 따로 신청했어도 한 표에 같이 보인다. 이 신청에 적힌 것이 먼저다.
    const programs = [...r.programs, ...all.filter((o) => o.id !== r.id && samePerson(o, r)).flatMap((o) => o.programs)];
    const book = program === "word" ? planBook(programs, r.word_book) : "";
    const time = programs.find((p) => p.key === "word")?.time ?? "";
    const words: Record<number, WordResult> = {};
    for (const p of (progress.data ?? []) as unknown as Record<string, unknown>[]) {
      const title = String((p.set as { title?: string } | null)?.title ?? "");
      if (p.student_id !== r.student_id || !title.startsWith(`${SPECIAL_VOCAB_PREFIX} ${book} Day`)) continue;
      const stages = [p.stage1_completed_at, p.stage2_completed_at, p.stage3_completed_at, p.stage4_passed_at].filter(Boolean).length;
      words[Number(/Day\s*(\d+)$/.exec(title)?.[1])] = { stages, passed: Boolean(p.stage4_passed), score: Number(p.stage4_best_score ?? 0) };
    }
    return {
      signupId: r.id,
      studentId: r.student_id,
      name: r.student_name,
      grade: r.grade,
      program,
      title: PLAN_NAMES[program],
      book,
      time,
      timeLabel: WORD_TIMES.find((t) => t.value === time)?.label ?? "",
      days: planDays(program, programs),
      notes: Object.fromEntries((notes.data ?? []).filter((n) => n.signup_id === r.id).map((n) => [String(n.date), { study: n.study, score: n.score, note: n.note, done: n.done } as PlanNote])),
      words,
    };
  });
}

async function activeRows(filter: { academyId?: string; studentId?: string }): Promise<Row[]> {
  let q = createAdminClient().from("special_signups").select(COLS).eq("season", SEASON).neq("status", "canceled");
  if (filter.academyId) q = q.eq("academy_id", filter.academyId);
  if (filter.studentId) q = q.eq("student_id", filter.studentId);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}

/** 관리 화면·인쇄. ids 를 비우면 그 특강을 신청한 학생 모두 */
export async function loadPlans(academyId: string, program: PlanProgram, ids: string[] = []): Promise<SpecialPlan[]> {
  const all = await activeRows({ academyId });
  const list = ids.length ? all.filter((r) => ids.includes(r.id)) : all.filter((r, i) => all.findIndex((o) => samePerson(o, r) && o.programs.some((p) => p.key === program)) === i);
  return (await build(list, all, program)).sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

/** 학생 화면. 신청한 특강마다 가장 최근 신청 하나 */
export async function loadStudentPlans(studentId: string): Promise<SpecialPlan[]> {
  const all = await activeRows({ studentId });
  const out = await Promise.all((["word", "winter"] as const).map((p) => build(all.filter((r) => r.programs.some((x) => x.key === p)).slice(0, 1), all, p)));
  return out.flat();
}

const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const noteRow = (signupId: string, program: PlanProgram, date: string, n: PlanNote) => ({
  signup_id: signupId, program, date, study: clip(n.study, 200), score: clip(n.score, 10), note: clip(n.note, 200), done: n.done === true, updated_at: new Date().toISOString(),
});

/** 하루치를 여러 학생 한꺼번에 저장한다. 그 특강 학생이 아닌 줄은 버린다. */
export async function savePlanDay(academyId: string, program: PlanProgram, date: string, notes: Record<string, PlanNote>): Promise<void> {
  const ids = Object.keys(notes);
  if (!ids.length) return;
  const plans = await loadPlans(academyId, program, ids);
  const rows = plans.filter((p) => p.days.some((d) => d.date === date)).map((p) => noteRow(p.signupId, program, date, notes[p.signupId]!));
  if (rows.length !== ids.length) throw new Error("신청이 바뀐 학생이 있습니다. 새로고침한 뒤 다시 저장해 주세요.");
  const { error } = await createAdminClient().from("special_plan_days").upsert(rows, { onConflict: "signup_id,program,date" });
  if (error) throw new Error(error.message);
}

/** 적은 것 저장. 그 특강 날짜가 아닌 줄은 버린다. */
export async function savePlanNotes(academyId: string, signupId: string, program: PlanProgram, notes: Record<string, PlanNote>): Promise<void> {
  const [plan] = await loadPlans(academyId, program, [signupId]);
  if (!plan) throw new Error("신청을 찾지 못했습니다.");
  const rows = plan.days.filter((d) => notes[d.date]).map((d) => noteRow(signupId, program, d.date, notes[d.date]!));
  if (!rows.length) return;
  const { error } = await createAdminClient().from("special_plan_days").upsert(rows, { onConflict: "signup_id,program,date" });
  if (error) throw new Error(error.message);
}
