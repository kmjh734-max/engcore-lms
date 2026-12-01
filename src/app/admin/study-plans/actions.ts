"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { createStudyPlan, saveStudyPlanRows, type Attendance, type PlanRow } from "@/lib/study-plan";
import { isStudyPlanEnabled } from "@/lib/study-plan/access";
import { syncPlan } from "@/lib/study-plan/auto-check";
import { monthSessionDates, sessionsPerWeekFrom, weekdayLabel } from "@/lib/study-plan/weekday-dates";
import { studentClassWeekdays } from "@/lib/study-plan/student-weekdays";
import { loadStudentTodayStatus, type TodayStudyStatus } from "@/lib/study-plan/today-status";

type Result = { ok: boolean; message: string };

async function staff() {
  const profile = await getCurrentProfile();
  if (!profile || !["admin", "teacher"].includes(profile.role) || !profile.academy_id) return null;
  if (!(await isStudyPlanEnabled(profile.academy_id))) return null;
  return profile;
}

/** 이 학생의 그 달 일정표를 만든다(지난달이 있으면 영역·교재를 물려받는다) */
export async function createPlanAction(input: {
  studentId: string;
  year: number;
  month: number;
  sessionsPerWeek: number;
}): Promise<Result> {
  const profile = await staff();
  if (!profile) return { ok: false, message: "권한이 없어요." };
  const admin = createAdminClient();

  const { data: student } = await admin
    .from("profiles")
    .select("id, academy_id")
    .eq("id", input.studentId)
    .maybeSingle();
  if (!student || student.academy_id !== profile.academy_id) {
    return { ok: false, message: "우리 학원 학생이 아니에요." };
  }

  // 반에 수업 요일이 정해져 있으면 회차 수와 날짜를 그대로 따라간다
  const weekdays = await studentClassWeekdays(admin, input.studentId);
  const sessions = weekdays.length ? sessionsPerWeekFrom(weekdays) : input.sessionsPerWeek;

  const prevMonth = input.month === 1 ? 12 : input.month - 1;
  const prevYear = input.month === 1 ? input.year - 1 : input.year;
  try {
    const plan = await createStudyPlan(admin, {
      academyId: profile.academy_id as string,
      studentId: input.studentId,
      year: input.year,
      month: input.month,
      sessionsPerWeek: sessions,
      teacherId: profile.id,
      createdBy: profile.id,
      copyFrom: { year: prevYear, month: prevMonth },
    });
    if (weekdays.length) {
      await admin
        .from("study_plans")
        .update({ session_dates: monthSessionDates(input.year, input.month, weekdays) })
        .eq("id", plan.id);
    }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "만들지 못했어요." };
  }
  revalidatePath("/admin/study-plans");
  return { ok: true, message: "일정표를 만들었어요." };
}

/** 표 저장 */
export async function savePlanAction(input: {
  planId: string;
  sessionsPerWeek: number;
  rows: Array<Omit<PlanRow, "id">>;
  sessionDates?: Record<string, string[]>;
  attendance?: Record<string, Attendance[]>;
}): Promise<Result> {
  const profile = await staff();
  if (!profile) return { ok: false, message: "권한이 없어요." };
  const admin = createAdminClient();

  const { data: plan } = await admin
    .from("study_plans")
    .select("id, academy_id, student_id, year, month, session_dates")
    .eq("id", input.planId)
    .maybeSingle();
  if (!plan || plan.academy_id !== profile.academy_id) {
    return { ok: false, message: "우리 학원 일정표가 아니에요." };
  }

  try {
    await saveStudyPlanRows(
      admin,
      input.planId,
      input.sessionsPerWeek,
      input.rows,
      input.sessionDates,
      input.attendance,
    );
  } catch (e) {
    // 실패를 삼키지 않는다 — 삼키면 저장된 줄 알고 화면을 닫는다
    return { ok: false, message: e instanceof Error ? e.message : "저장하지 못했어요." };
  }
  /*
   * 화면을 열어 둔 사이에 학생이 듣기·단어를 끝냈으면 서버가 찍은 「완료」가 이 저장으로 덮였을 수 있다.
   * 저장한 표를 학생 기록과 다시 맞춘다(선생님 2026-12-02). 못 맞춰도 저장은 된 것이다.
   */
  try {
    await syncPlan(admin, {
      planId: input.planId,
      studentId: String(plan.student_id),
      year: Number(plan.year),
      month: Number(plan.month),
      sessionDates: input.sessionDates ?? ((plan.session_dates ?? {}) as Record<string, string[]>),
      sessions: input.sessionsPerWeek,
    });
  } catch (e) {
    console.error("[study-plan] sync after save failed", e);
  }
  revalidatePath("/admin/study-plans");
  // 학생이 보는 화면도 다시 그리게 한다
  revalidatePath("/student/plan");
  return { ok: true, message: "저장했어요." };
}

/** 오늘 이 학생이 단어·듣기·강좌를 했는지 — 일정표 머리의 「오늘 학습 현황」 */
export async function todayStatusAction(input: {
  studentId: string;
}): Promise<{ ok: true; status: TodayStudyStatus } | { ok: false; message: string }> {
  const profile = await staff();
  if (!profile) return { ok: false, message: "권한이 없어요." };
  const admin = createAdminClient();
  const { data: student } = await admin
    .from("profiles")
    .select("id, academy_id")
    .eq("id", input.studentId)
    .maybeSingle();
  if (!student || student.academy_id !== profile.academy_id) {
    return { ok: false, message: "우리 학원 학생이 아니에요." };
  }
  try {
    return { ok: true, status: await loadStudentTodayStatus(admin, input.studentId) };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "오늘 현황을 읽지 못했어요." };
  }
}

/** 이 학생이 다니는 반의 수업 요일로 그 달 회차 수와 날짜를 뽑아 준다 */
export async function classScheduleAction(input: {
  studentId: string;
  year: number;
  month: number;
}): Promise<
  | { ok: true; label: string; sessionsPerWeek: number; sessionDates: Record<string, string[]> }
  | { ok: false; message: string }
> {
  const profile = await staff();
  if (!profile) return { ok: false, message: "권한이 없어요." };
  const admin = createAdminClient();

  const { data: student } = await admin
    .from("profiles")
    .select("id, academy_id")
    .eq("id", input.studentId)
    .maybeSingle();
  if (!student || student.academy_id !== profile.academy_id) {
    return { ok: false, message: "우리 학원 학생이 아니에요." };
  }

  const weekdays = await studentClassWeekdays(admin, input.studentId);
  if (weekdays.length === 0) {
    return { ok: false, message: "이 학생 반에 수업 요일이 아직 정해져 있지 않아요." };
  }
  return {
    ok: true,
    label: weekdayLabel(weekdays),
    sessionsPerWeek: sessionsPerWeekFrom(weekdays),
    sessionDates: monthSessionDates(input.year, input.month, weekdays),
  };
}
