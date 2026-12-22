import type { SupabaseClient } from "@supabase/supabase-js";
import { chunkList as chunk, fetchPagesParallel } from "@/lib/fetch-pages";
import type { ScheduleAssignmentListItem } from "@/lib/listening/schedule/list-assignments";
import type { UserRole } from "@/types/database";
import { sharedCurriculumAcademyFor } from "@/lib/listening/shared-curriculum";

/** 목록·배정 화면에서 쓰는 읽기 전용 요약 (문항 수, 음성 준비, 배정 대상, 진행) */

const ID_CHUNK = 50;
/** 세트·배정 id 를 잘게 나눠 동시에 읽는다 (한 묶음이 1000줄을 넘으면 쪽을 넘겨야 해서) */
const SET_ID_CHUNK = 20;
const ASSIGNMENT_ID_CHUNK = 20;

export interface ListeningSetQuestionStats {
  questionCount: number;
  /** audio_url(학생 재생용 mp3)이 있는 문항 수 */
  audioReadyCount: number;
}

/** 세트별 문항 수 · 음성 준비된 문항 수 (세트 50개씩 묶어 1000행 단위로 읽음) */
export async function loadListeningSetQuestionStats(
  supabase: SupabaseClient,
  setIds: string[]
): Promise<Record<string, ListeningSetQuestionStats>> {
  const out: Record<string, ListeningSetQuestionStats> = {};
  for (const id of setIds) out[id] = { questionCount: 0, audioReadyCount: 0 };
  if (setIds.length === 0) return out;

  /*
   * 2026-12-22 DB 메모리: 세트 600개면 문항 번호 1만여 줄을 쪽 나눠 1,000번 넘게 받아 셌다.
   * DB 안에서 세트별로 한 번에 센다(migration 219). 함수가 아직 없으면 아래 옛 방식으로.
   */
  try {
    const rows: Array<{ set_id: string; question_count: number; missing_audio_count: number }> = [];
    await Promise.all(
      chunk(setIds, 300).map(async (ids) => {
        const { data, error } = await supabase.rpc("listening_set_question_stats", { set_ids: ids });
        if (error) throw error;
        rows.push(...((data ?? []) as typeof rows));
      })
    );
    for (const r of rows) {
      const stats = out[r.set_id];
      if (!stats) continue;
      stats.questionCount = Number(r.question_count) || 0;
      stats.audioReadyCount = Math.max(0, stats.questionCount - (Number(r.missing_audio_count) || 0));
    }
    return out;
  } catch {
    for (const id of setIds) out[id] = { questionCount: 0, audioReadyCount: 0 };
  }

  /*
   * 문항 수는 세트 번호만 받아 센다 — 음성 주소(긴 글)까지 1만여 줄을 받던 것이 듣기 화면의 대부분 시간이었다.
   * 음성이 없는 문항은 드물어서 따로 조금만 받아 빼 준다(2026-12-16 속도).
   */
  const missingAudio = new Map<string, number>();
  await Promise.all([
    ...chunk(setIds, SET_ID_CHUNK * 2).map(async (ids) => {
      const rows = await fetchPagesParallel<{ set_id: string }>((from, to, withCount) =>
        supabase
          .from("listening_questions")
          .select("set_id", withCount ? { count: "exact" } : undefined)
          .in("set_id", ids)
          .order("id", { ascending: true })
          .range(from, to)
      );
      for (const row of rows) {
        const stats = out[row.set_id];
        if (stats) stats.questionCount += 1;
      }
    }),
    ...chunk(setIds, SET_ID_CHUNK * 5).map(async (ids) => {
      const rows = await fetchPagesParallel<{ set_id: string }>((from, to, withCount) =>
        supabase
          .from("listening_questions")
          .select("set_id", withCount ? { count: "exact" } : undefined)
          .in("set_id", ids)
          .or("audio_url.is.null,audio_url.eq.")
          .order("id", { ascending: true })
          .range(from, to)
      );
      for (const row of rows) missingAudio.set(row.set_id, (missingAudio.get(row.set_id) ?? 0) + 1);
    }),
  ]);
  for (const [id, stats] of Object.entries(out)) {
    stats.audioReadyCount = Math.max(0, stats.questionCount - (missingAudio.get(id) ?? 0));
  }

  return out;
}

/** 진행 중인 스케줄 배정의 대상 이름을 세트별로 모은다 */
export function activeScheduleTargetsBySet(
  assignments: ScheduleAssignmentListItem[]
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const a of assignments) {
    if (!a.isActive || !a.targetLabel) continue;
    for (const setId of a.setIds) {
      const list = out[setId] ?? [];
      if (!list.includes(a.targetLabel)) list.push(a.targetLabel);
      out[setId] = list;
    }
  }
  return out;
}

async function teacherActiveClassIds(
  admin: SupabaseClient,
  teacherId: string,
  academyId: string
): Promise<string[]> {
  const { data } = await admin
    .from("classes")
    .select("id")
    .eq("teacher_id", teacherId)
    .eq("academy_id", academyId)
    .eq("is_active", true);
  return (data ?? []).map((r) => r.id as string);
}

/** 탭 옆 숫자: 볼 수 있는 세트 수, 진행 중인 배정 수 */
export async function loadListeningModuleCounts(
  supabase: SupabaseClient,
  admin: SupabaseClient,
  role: UserRole,
  viewerId: string,
  academyId: string | null,
  wholeAcademy = false
): Promise<{ setCount: number; activeAssignmentCount: number }> {
  let setsQuery = supabase
    .from("listening_sets")
    .select("id", { count: "exact", head: true });
  if (role === "teacher") {
    if (academyId) setsQuery = setsQuery.eq("academy_id", academyId);
    if (!wholeAcademy) {
      setsQuery = setsQuery.or(
        `teacher_id.eq.${viewerId},description.ilike.%curriculum_locked%`
      );
    }
  } else if (role === "admin" && academyId) {
    // 관리자 RLS 와 같은 범위 — 학원 색인으로 센다
    setsQuery = setsQuery.eq("academy_id", academyId);
  }

  const assignmentCount = async (): Promise<number> => {
    if (!academyId) return 0;
    let query = admin
      .from("listening_schedule_assignments")
      .select("id", { count: "exact", head: true })
      .eq("academy_id", academyId)
      .eq("is_active", true);
    if (role === "teacher") {
      const classIds = await teacherActiveClassIds(admin, viewerId, academyId);
      query =
        classIds.length === 0
          ? query.eq("assigned_by", viewerId)
          : query.or(
              `assigned_by.eq.${viewerId},target_class_id.in.(${classIds.join(",")})`
            );
    }
    const { count } = await query;
    return count ?? 0;
  };

  // 정수학원 교재를 함께 보는 학원은 그 세트도 센다(2026-12-22)
  const sharedCount = async (): Promise<number> => {
    const templateId = await sharedCurriculumAcademyFor(academyId);
    if (!templateId) return 0;
    const { count } = await admin
      .from("listening_sets")
      .select("id", { count: "exact", head: true })
      .eq("academy_id", templateId)
      .eq("is_locked", true);
    return count ?? 0;
  };

  const [{ count: setCount }, activeAssignmentCount, shared] = await Promise.all([
    setsQuery,
    assignmentCount(),
    sharedCount().catch(() => 0),
  ]);

  return { setCount: (setCount ?? 0) + shared, activeAssignmentCount };
}

export interface ScheduleAssignmentProgress {
  /** 오늘까지 과제가 나간 날 수 */
  studyDays: number;
  /** 오늘까지 나간 일일 과제 수 (학생 × 날) */
  dueTasks: number;
  completedTasks: number;
}

/** 배정별 진행: 오늘까지 나간 일일 과제 중 끝낸 비율 */
export async function loadScheduleAssignmentProgress(
  admin: SupabaseClient,
  assignmentIds: string[],
  todayIso: string
): Promise<Record<string, ScheduleAssignmentProgress>> {
  const out: Record<string, ScheduleAssignmentProgress> = {};
  const dates = new Map<string, Set<string>>();
  for (const id of assignmentIds) {
    out[id] = { studyDays: 0, dueTasks: 0, completedTasks: 0 };
    dates.set(id, new Set());
  }
  if (assignmentIds.length === 0) return out;

  await Promise.all(
    chunk(assignmentIds, ASSIGNMENT_ID_CHUNK).map(async (ids) => {
      // 한 번에 너무 많이 읽지 않도록 30쪽(3만 행)에서 멈춘다
      const rows = await fetchPagesParallel<{
        assignment_id: string;
        task_date: string;
        status: string;
      }>(
        (from, to, withCount) =>
          admin
            .from("listening_daily_tasks")
            .select("assignment_id, task_date, status", withCount ? { count: "exact" } : undefined)
            .in("assignment_id", ids)
            .lte("task_date", todayIso)
            .order("id", { ascending: true })
            .range(from, to),
        { maxPages: 30 }
      );
      for (const row of rows) {
        const aid = row.assignment_id;
        const bucket = out[aid];
        if (!bucket) continue;
        bucket.dueTasks += 1;
        if (row.status === "completed") bucket.completedTasks += 1;
        dates.get(aid)?.add(row.task_date);
      }
    })
  );

  for (const [id, set] of dates) {
    out[id]!.studyDays = set.size;
  }
  return out;
}

/** 반별 학생 수 */
export async function loadClassStudentCounts(
  admin: SupabaseClient,
  classIds: string[]
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const id of classIds) out[id] = 0;
  if (classIds.length === 0) return out;

  await Promise.all(
    chunk(classIds, ID_CHUNK).map(async (ids) => {
      const rows = await fetchPagesParallel<{ class_id: string }>((from, to, withCount) =>
        admin
          .from("class_students")
          .select("class_id", withCount ? { count: "exact" } : undefined)
          .in("class_id", ids)
          .order("id", { ascending: true })
          .range(from, to)
      );
      for (const row of rows) {
        out[row.class_id] = (out[row.class_id] ?? 0) + 1;
      }
    })
  );
  return out;
}

/** 학생별 소속 반 이름 (여러 반이면 쉼표로) */
export async function loadStudentClassNames(
  admin: SupabaseClient,
  studentIds: string[]
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (studentIds.length === 0) return out;

  const { data } = await admin
    .from("class_students")
    .select("student_id, class:classes(name)")
    .in("student_id", studentIds.slice(0, 200));

  const names = new Map<string, string[]>();
  for (const row of data ?? []) {
    const sid = row.student_id as string;
    const rel = row.class as { name?: string } | { name?: string }[] | null;
    const name = Array.isArray(rel) ? rel[0]?.name : rel?.name;
    if (!name) continue;
    const list = names.get(sid) ?? [];
    if (!list.includes(name)) list.push(name);
    names.set(sid, list);
  }
  for (const [sid, list] of names) out[sid] = list.join(", ");
  return out;
}
