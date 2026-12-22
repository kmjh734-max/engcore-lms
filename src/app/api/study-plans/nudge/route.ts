import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { teacherOwnStudentIds } from "@/lib/auth/teacher-scope";
import { createAdminClient } from "@/lib/supabase/admin";
import { isStudyPlanEnabled } from "@/lib/study-plan/access";
import { loadStudyPlan } from "@/lib/study-plan";
import { loadPlanFacts } from "@/lib/study-plan/plan-done";
import { loadStudentTodayStatus } from "@/lib/study-plan/today-status";
import {
  computeTodayPlan,
  planWeeksOf,
  todayHomeworkOf,
  todaySessionOf,
  undoneForNudge,
  type ClassNudgeStudent,
  type SessionHomeworkLine,
} from "@/lib/study-plan/today-plan";
import { getTodayIsoKorea } from "@/lib/date/korea-today";


/**
 * 학습일정표 「반 전체 알림」 — ?students=id,id
 * 반 학생마다 오늘 학습 현황(진도표 칸과 맞춘 것)을 읽어, 안 한 학생에게 차례로 카톡을 보내게 한다.
 * 선생님 요청(2026-12-17): 「학습일정표에서도 듣기·강의·단어를 안 했으면 듣기학습 현황처럼 리마인드 연락」.
 */
export async function GET(req: Request) {
  const profile = await getCurrentProfile();
  if (!profile?.academy_id || !["admin", "teacher"].includes(profile.role)) {
    return NextResponse.json({ ok: false, message: "권한이 없어요." }, { status: 403 });
  }
  if (!(await isStudyPlanEnabled(profile.academy_id))) {
    return NextResponse.json({ ok: false, message: "권한이 없어요." }, { status: 403 });
  }
  const ids = [
    ...new Set(
      (new URL(req.url).searchParams.get("students") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter((s) => /^[0-9a-f-]{36}$/i.test(s)),
    ),
  ].slice(0, 60);
  if (ids.length === 0) return NextResponse.json({ ok: false, message: "학생을 골라 주세요." }, { status: 400 });

  const admin = createAdminClient();
  const { data: rows } = await admin.from("profiles").select("id, name, academy_id").in("id", ids);
  let students = (rows ?? []).filter((r) => r.academy_id === profile.academy_id);
  if (profile.role === "teacher") {
    const own = await teacherOwnStudentIds(profile.id, profile.academy_id);
    students = students.filter((s) => own.has(String(s.id)));
  }
  if (students.length === 0) return NextResponse.json({ ok: false, message: "볼 수 있는 학생이 없어요." }, { status: 404 });
  const order = new Map(ids.map((id, i) => [id, i]));
  students.sort((a, b) => (order.get(String(a.id)) ?? 0) - (order.get(String(b.id)) ?? 0));

  const todayIso = getTodayIsoKorea();
  const year = Number(todayIso.slice(0, 4));
  const month = Number(todayIso.slice(5, 7));

  async function one(s: { id: string; name: string | null }): Promise<ClassNudgeStudent> {
    const id = String(s.id);
    const name = String(s.name ?? "");
    try {
      const [plan, facts] = await Promise.all([
        loadStudyPlan(admin, id, year, month),
        loadPlanFacts(admin, { studentId: id, year, month }),
      ]);
      let todayPlan = null;
      let homework: SessionHomeworkLine[] = [];
      if (plan) {
        const weeks = planWeeksOf(plan.rows, year, month);
        const session = todaySessionOf(weeks, plan.sessionDates, plan.sessionsPerWeek, todayIso);
        todayPlan = computeTodayPlan({
          rows: plan.rows,
          weeks,
          dates: plan.sessionDates,
          sessions: plan.sessionsPerWeek,
          year,
          month,
          facts,
          todaySession: session,
        });
        homework = (todayHomeworkOf(plan.rows, session) ?? []).filter((h) => h.homework.trim());
      }
      // 진도표 칸이 이미 다루는 영역은 오늘 기록을 따로 읽지 않는다 — 듣기 읽기가 느리다(2026-12-17)
      const covered = new Set((todayPlan?.current ?? []).map((p) => p.kind));
      const kinds = (["vocab", "listening", "course"] as const).filter((k) => !covered.has(k));
      const items = kinds.length > 0 ? (await loadStudentTodayStatus(admin, id, todayIso, kinds)).items : [];
      return { id, name, undone: undoneForNudge(todayPlan, items), homework };
    } catch (e) {
      return { id, name, undone: [], homework: [], error: e instanceof Error ? e.message : "읽지 못했어요." };
    }
  }

  // DB 를 한꺼번에 몰아치지 않게 여섯 명씩
  const out: ClassNudgeStudent[] = new Array(students.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(6, students.length) }, async () => {
      while (next < students.length) {
        const i = next++;
        out[i] = await one(students[i]!);
      }
    }),
  );

  return NextResponse.json({ ok: true, todayIso, students: out }, { headers: { "cache-control": "private, no-store" } });
}

/**
 * 반 전체 알림 창에서 「완료」 — 그 진도표 칸에 선생님 완료를 찍는다(선생님 2026-12-23).
 * 몸: { rowId, index }. 학생이 기록 없이 했다고 확인된 것을 알림에서 빼려는 것이다.
 */
export async function POST(req: Request) {
  const profile = await getCurrentProfile();
  if (!profile?.academy_id || !["admin", "teacher"].includes(profile.role)) {
    return NextResponse.json({ ok: false, message: "권한이 없어요." }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as { rowId?: unknown; index?: unknown } | null;
  const rowId = String(body?.rowId ?? "");
  const index = Number(body?.index);
  if (!/^[0-9a-f-]{36}$/i.test(rowId) || !Number.isInteger(index) || index < 0 || index > 13) {
    return NextResponse.json({ ok: false, message: "칸을 찾지 못했어요." }, { status: 400 });
  }
  const admin = createAdminClient();
  const { data: row } = await admin.from("study_plan_rows").select("id, plan_id, entries").eq("id", rowId).maybeSingle();
  if (!row) return NextResponse.json({ ok: false, message: "칸을 찾지 못했어요." }, { status: 404 });
  const { data: plan } = await admin.from("study_plans").select("academy_id, student_id").eq("id", row.plan_id).maybeSingle();
  if (!plan || plan.academy_id !== profile.academy_id) {
    return NextResponse.json({ ok: false, message: "우리 학원 일정표가 아니에요." }, { status: 403 });
  }
  if (profile.role === "teacher") {
    const own = await teacherOwnStudentIds(profile.id, profile.academy_id);
    if (!own.has(String(plan.student_id))) return NextResponse.json({ ok: false, message: "권한이 없어요." }, { status: 403 });
  }
  const entries = Array.isArray(row.entries) ? [...(row.entries as Record<string, unknown>[])] : [];
  while (entries.length <= index) entries.push({ progress: "", homework: "", note: "", check: "" });
  const { auto: _auto, ...rest } = (entries[index] ?? {}) as Record<string, unknown>;
  void _auto;
  entries[index] = { ...rest, check: "done" }; // 손으로 찍은 완료 — auto 없음, 저절로 지워지지 않는다
  const { error } = await admin.from("study_plan_rows").update({ entries }).eq("id", rowId);
  if (error) return NextResponse.json({ ok: false, message: "저장하지 못했어요." }, { status: 500 });
  revalidatePath("/admin/study-plans");
  revalidatePath("/teacher/study-plans");
  revalidatePath("/student/plan");
  return NextResponse.json({ ok: true });
}
