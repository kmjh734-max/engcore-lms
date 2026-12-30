"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { createStudyPlan, loadStudyPlan, saveStudyPlanRows, type Attendance, type PlanRow } from "@/lib/study-plan";
import { isStudyPlanEnabled } from "@/lib/study-plan/access";
import { ensureContinuedPlan, ensureContinuedPlanQuietly } from "@/lib/study-plan/continue-month";
import { syncPlan } from "@/lib/study-plan/auto-check";
import { monthSessionDates, sessionsPerWeekFrom, weekdayLabel } from "@/lib/study-plan/weekday-dates";
import { studentClassWeekdays } from "@/lib/study-plan/student-weekdays";
import { loadUnitMaterials, type CumulativeMaterial, type UnitMaterials } from "@/lib/textbooks/materials";
import { loadStudentTodayStatus, type TodayStudyStatus } from "@/lib/study-plan/today-status";

type Result = { ok: boolean; message: string };

async function staff() {
  const profile = await getCurrentProfile();
  if (!profile || !["admin", "teacher"].includes(profile.role) || !profile.academy_id) return null;
  if (!(await isStudyPlanEnabled(profile.academy_id))) return null;
  return profile;
}

async function claimPlan(admin: ReturnType<typeof createAdminClient>, planId: string, profileId: string) {
  const { error } = await admin.from("study_plans").update({ created_by: profileId }).eq("id", planId).is("created_by", null);
  if (error) throw new Error(error.message);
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
    // 지난달 표가 있으면 단어·듣기·교재까지 이어서 만든다(선생님 2026-12-30)
    if (await ensureContinuedPlan(admin, { academyId: profile.academy_id as string, studentId: input.studentId, year: input.year, month: input.month })) {
      revalidatePath("/admin/study-plans");
      revalidatePath("/teacher/study-plans");
      return { ok: true, message: "지난달에 이어서 만들었어요." };
    }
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
  revalidatePath("/teacher/study-plans");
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
    .select("id, academy_id, student_id, year, month, session_dates, created_by")
    .eq("id", input.planId)
    .maybeSingle();
  if (!plan || plan.academy_id !== profile.academy_id) {
    return { ok: false, message: "우리 학원 일정표가 아니에요." };
  }

  try {
    // 저절로 이어 만든 표를 선생님이 저장하면 그때부터 선생님 표다 — 지난달을 고쳐도 덮지 않는다
    if (!plan.created_by) await claimPlan(admin, input.planId, profile.id);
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
  // 다음 달 표를 여기에 이어 미리 만들어 둔다 — 저장은 기다리지 않는다
  const next = Number(plan.month) === 12 ? { year: Number(plan.year) + 1, month: 1 } : { year: Number(plan.year), month: Number(plan.month) + 1 };
  after(() => ensureContinuedPlanQuietly(admin, { academyId: String(plan.academy_id), studentId: String(plan.student_id), ...next }));
  revalidatePath("/admin/study-plans");
  revalidatePath("/teacher/study-plans");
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

/** 일정표 칸에서 고른 단원의 자료(테스트지·학습지·정답)와 그 단원에서 끝나는 누적 테스트 */
export async function unitMaterialsAction(input: {
  unitIds: string[];
}): Promise<
  | { ok: true; bookTitle: string; units: UnitMaterials[]; cumulative: CumulativeMaterial[] }
  | { ok: false; message: string }
> {
  const profile = await staff();
  if (!profile) return { ok: false, message: "권한이 없어요." };
  const r = await loadUnitMaterials(createAdminClient(), String(profile.academy_id), input.unitIds ?? []);
  if (!r) return { ok: false, message: "이 칸에 고른 단원이 없어요. 목차에서 먼저 골라 주세요." };
  return { ok: true, ...r };
}

/** 지난달 일정표에서 교재마다 넣었던 단원 — 진도 자동 배치가 그 다음 단원부터 시작한다 */
export async function previousUnitsAction(input: {
  studentId: string;
  year: number;
  month: number;
}): Promise<{ ok: true; byTextbook: Record<string, string[]> } | { ok: false; message: string }> {
  const profile = await staff();
  if (!profile) return { ok: false, message: "권한이 없어요." };
  const admin = createAdminClient();
  const { data: student } = await admin.from("profiles").select("academy_id").eq("id", input.studentId).maybeSingle();
  if (!student || student.academy_id !== profile.academy_id) return { ok: false, message: "우리 학원 학생이 아니에요." };
  const prev = input.month === 1 ? { y: input.year - 1, m: 12 } : { y: input.year, m: input.month - 1 };
  const plan = await loadStudyPlan(admin, input.studentId, prev.y, prev.m);
  const byTextbook: Record<string, string[]> = {};
  for (const r of plan?.rows ?? []) {
    if (!r.textbook) continue;
    for (const e of r.entries) for (const u of e.units ?? []) (byTextbook[r.textbook] ??= []).push(u);
  }
  return { ok: true, byTextbook };
}

/** 「다른 학생에게도 배정」 고르기 목록 — 우리 학원 학생 가나다순(반 고르기는 화면에서 학생 목록 아래, 2026-12-14) */
export async function assignCandidatesAction(input: {
  studentId: string;
}): Promise<{ ok: true; students: { id: string; name: string; className: string | null; sameClass: boolean }[] } | { ok: false; message: string }> {
  const profile = await staff();
  if (!profile) return { ok: false, message: "권한이 없어요." };
  const admin = createAdminClient();
  const [{ data: people }, { data: links }] = await Promise.all([
    admin
      .from("profiles")
      .select("id, name")
      .eq("academy_id", profile.academy_id)
      .eq("role", "student")
      .not("approved_at", "is", null)
      .order("name")
      .limit(2000),
    admin.from("class_students").select("student_id, class_id, classes!inner(name, academy_id)").eq("classes.academy_id", profile.academy_id).limit(5000),
  ]);
  const classOf = new Map<string, { id: string; name: string }>();
  for (const l of links ?? []) {
    const c = (Array.isArray(l.classes) ? l.classes[0] : l.classes) as { name?: string } | null;
    if (!classOf.has(String(l.student_id))) classOf.set(String(l.student_id), { id: String(l.class_id), name: String(c?.name ?? "") });
  }
  const mine = classOf.get(input.studentId)?.id ?? null;
  const students = (people ?? [])
    .filter((p) => p.id !== input.studentId)
    .map((p) => {
      const c = classOf.get(String(p.id));
      return { id: String(p.id), name: String(p.name ?? ""), className: c?.name ?? null, sameClass: Boolean(mine && c?.id === mine) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  return { ok: true, students };
}

/**
 * 다른 학생에게도 배정 — 이 학생 일정표의 고른 줄(진도·숙제·단원)을 다른 학생들 같은 달 일정표에 똑같이 넣는다.
 * 1:1 학생도, 반 전체가 같은 진도인 학생도 고르는 대로(선생님 2026-12-14 「학생에게 같은 걸 배정하는 느낌」).
 * - 그 달 일정표가 없으면 만든다(지난달 영역을 물려받고 반 요일로 날짜를 넣는다).
 * - 같은 날짜 수업이 있으면 그날에, 없으면 그 학생 회차 차례대로 넣는다.
 * - mode "empty": 빈칸에만 넣는다 / "overwrite": 그 줄 진도·숙제를 지우고 새로 넣는다. 출결·숙제 확인·특이사항은 건드리지 않는다.
 */
export async function assignToStudentsAction(input: {
  sourceStudentId: string;
  year: number;
  month: number;
  areas: string[];
  studentIds: string[];
  mode: "empty" | "overwrite";
}): Promise<{ ok: boolean; message: string; done: string[]; failed: string[] }> {
  const profile = await staff();
  if (!profile) return { ok: false, message: "권한이 없어요.", done: [], failed: [] };
  const admin = createAdminClient();
  const ids = [...new Set(input.studentIds)].filter((id) => id !== input.sourceStudentId).slice(0, 60);
  const { data: people } = await admin.from("profiles").select("id, name, academy_id").in("id", [input.sourceStudentId, ...ids]);
  const own = new Map((people ?? []).filter((p) => p.academy_id === profile.academy_id).map((p) => [String(p.id), String(p.name ?? "")]));
  if (!own.has(input.sourceStudentId)) return { ok: false, message: "우리 학원 학생이 아니에요.", done: [], failed: [] };

  const src = await loadStudyPlan(admin, input.sourceStudentId, input.year, input.month);
  if (!src) return { ok: false, message: "이 학생 일정표를 먼저 저장해 주세요.", done: [], failed: [] };
  const areas = input.areas.filter((a) => src.rows.some((r) => r.area === a));
  if (areas.length === 0) return { ok: false, message: "넣을 줄을 골라 주세요.", done: [], failed: [] };

  const done: string[] = [];
  const failed: string[] = [];
  for (const id of ids) {
    const name = own.get(id);
    if (!name) continue;
    try {
      await ensureContinuedPlanQuietly(admin, { academyId: String(profile.academy_id), studentId: id, year: input.year, month: input.month });
      let plan = await loadStudyPlan(admin, id, input.year, input.month);
      if (!plan) {
        const weekdays = await studentClassWeekdays(admin, id);
        const prev = input.month === 1 ? { year: input.year - 1, month: 12 } : { year: input.year, month: input.month - 1 };
        const created = await createStudyPlan(admin, {
          academyId: String(profile.academy_id),
          studentId: id,
          year: input.year,
          month: input.month,
          sessionsPerWeek: weekdays.length ? sessionsPerWeekFrom(weekdays) : src.sessionsPerWeek,
          teacherId: profile.id,
          createdBy: profile.id,
          copyFrom: prev,
        });
        const dates = weekdays.length ? monthSessionDates(input.year, input.month, weekdays) : src.sessionDates;
        await admin.from("study_plans").update({ session_dates: dates }).eq("id", created.id);
        plan = await loadStudyPlan(admin, id, input.year, input.month);
      }
      if (!plan) throw new Error("일정표를 만들지 못했어요.");

      await claimPlan(admin, plan.id, profile.id);
      const sessions = plan.sessionsPerWeek;
      const weeks = [...new Set([...plan.rows.map((r) => r.week), ...src.rows.map((r) => r.week)])].sort((a, b) => a - b);
      const rows = plan.rows.map((r) => ({ week: r.week, area: r.area, textbook: r.textbook, orderIndex: r.orderIndex, entries: r.entries.map((e) => ({ ...e })) }));
      let nextOrder = Math.max(-1, ...rows.map((r) => r.orderIndex)) + 1;

      for (const area of areas) {
        const srcRows = src.rows.filter((r) => r.area === area);
        const textbook = srcRows.find((r) => r.textbook)?.textbook ?? "";
        const order = rows.find((r) => r.area === area)?.orderIndex ?? nextOrder++;
        for (const week of weeks) {
          if (!rows.some((r) => r.area === area && r.week === week)) {
            rows.push({ week, area, textbook, orderIndex: order, entries: Array.from({ length: sessions }, () => ({ progress: "", homework: "", note: "", check: "" as const })) });
          }
        }
        for (const r of rows) if (r.area === area) r.textbook = textbook || r.textbook;

        // 대상 회차(날짜 차례)
        const slots = weeks.flatMap((week) =>
          Array.from({ length: sessions }, (_, i) => ({ week, i, date: plan!.sessionDates[String(week)]?.[i] ?? "", skip: ["absent", "holiday"].includes(plan!.attendance[String(week)]?.[i] ?? "") })),
        );
        const cellOf = (s: { week: number; i: number }) => rows.find((r) => r.area === area && r.week === s.week)!.entries[s.i]!;
        const filled = (s: { week: number; i: number }) => {
          const e = cellOf(s);
          return Boolean(e.progress.trim() || e.homework.trim() || e.units?.length);
        };
        if (input.mode === "overwrite") {
          for (const s of slots) {
            const e = cellOf(s);
            e.progress = "";
            e.homework = "";
            delete e.units;
          }
        }
        // 원본 칸(날짜 차례, 빈칸 뺌)
        const srcCells = [...srcRows]
          .sort((a, b) => a.week - b.week)
          .flatMap((r) => r.entries.map((e, i) => ({ e, date: src.sessionDates[String(r.week)]?.[i] ?? "" })))
          .filter((c) => c.e.progress.trim() || c.e.homework.trim() || c.e.units?.length);
        let cursor = 0;
        for (const c of srcCells) {
          let at = c.date ? slots.findIndex((s) => s.date === c.date && !s.skip && !filled(s)) : -1;
          if (at < 0) {
            at = slots.findIndex((s, k) => k >= cursor && !s.skip && !filled(s));
          }
          if (at < 0) break; // 넣을 칸이 없다(그 학생 회차가 더 적다)
          const e = cellOf(slots[at]!);
          e.progress = c.e.progress;
          e.homework = c.e.homework;
          if (c.e.units?.length) e.units = [...c.e.units];
          cursor = at + 1;
        }
      }
      await saveStudyPlanRows(admin, plan.id, sessions, rows, plan.sessionDates, plan.attendance);
      done.push(name);
    } catch (e) {
      console.error("[study-plan] assign failed", id, e);
      failed.push(name);
    }
  }
  revalidatePath("/admin/study-plans");
  revalidatePath("/teacher/study-plans");
  revalidatePath("/student/plan");
  return {
    ok: failed.length === 0,
    message: failed.length ? `${done.length}명에게 넣었고 ${failed.join(", ")} 학생은 못 넣었어요.` : `${done.join(", ")} 학생에게 넣었어요.`,
    done,
    failed,
  };
}
