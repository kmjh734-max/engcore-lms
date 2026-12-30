import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { teacherOwnStudentIds } from "@/lib/auth/teacher-scope";
import { fetchAllRows } from "@/lib/supabase/fetch-all-rows";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * 선생님이 학생의 강의를 손으로 「완료」로 표시한다(선생님 2026-12-30 — 학원에서 들은 강의가 안 들은 것으로 알림에 떴다).
 * 영상을 다 본 것과 같은 기록(lesson_progress)에 남겨서 일정표·수강 현황·리포트·알림이 모두 함께 바뀐다.
 * 본 시간·본 비율은 건드리지 않아, 표시를 풀면 원래대로 돌아간다.
 */
const UUID = /^[0-9a-f-]{36}$/i;

async function guard(studentId: string) {
  const profile = await getCurrentProfile();
  if (!profile?.academy_id || !["admin", "teacher"].includes(profile.role)) {
    return { error: NextResponse.json({ ok: false, message: "권한이 없어요." }, { status: 403 }) };
  }
  if (!UUID.test(studentId)) return { error: NextResponse.json({ ok: false, message: "학생을 골라 주세요." }, { status: 400 }) };
  const admin = createAdminClient();
  const { data: student } = await admin.from("profiles").select("id, academy_id").eq("id", studentId).maybeSingle();
  const mine =
    student?.academy_id === profile.academy_id &&
    (profile.role === "admin" || (await teacherOwnStudentIds(profile.id, profile.academy_id)).has(studentId));
  if (!mine) return { error: NextResponse.json({ ok: false, message: "볼 수 있는 학생이 아니에요." }, { status: 404 }) };
  const { data: enrollments, error } = await admin
    .from("enrollments")
    .select("course_id, course:courses(id, title, deleted_at)")
    .eq("student_id", studentId);
  if (error) return { error: NextResponse.json({ ok: false, message: "강좌를 읽지 못했어요." }, { status: 500 }) };
  const courses = (enrollments ?? [])
    .flatMap((e) => (e.course ?? []) as unknown as { id: string; title: string | null; deleted_at: string | null })
    .filter((c) => !c.deleted_at);
  return { admin, courses };
}

export async function GET(req: Request) {
  const studentId = new URL(req.url).searchParams.get("student") ?? "";
  const g = await guard(studentId);
  if (g.error) return g.error;
  const { admin, courses } = g;
  if (courses.length === 0) return NextResponse.json({ ok: true, courses: [] });
  try {
    const [lessons, progress] = await Promise.all([
      fetchAllRows<{ id: string; course_id: string; title: string | null }>((from, to) =>
        admin
          .from("lessons")
          .select("id, course_id, title")
          .in("course_id", courses.map((c) => c.id))
          .eq("is_published", true)
          .order("order_index")
          .order("id")
          .range(from, to),
      ),
      fetchAllRows<{ lesson_id: string; is_completed: boolean; progress_percent: number | null }>((from, to) =>
        admin
          .from("lesson_progress")
          .select("lesson_id, is_completed, progress_percent")
          .eq("student_id", studentId)
          .order("id")
          .range(from, to),
      ),
    ]);
    const byLesson = new Map(progress.map((p) => [p.lesson_id, p]));
    return NextResponse.json(
      {
        ok: true,
        courses: courses.map((c) => ({
          id: c.id,
          title: c.title ?? "강좌",
          lessons: lessons
            .filter((l) => l.course_id === c.id)
            .map((l) => ({
              id: l.id,
              title: l.title ?? "강의",
              done: Boolean(byLesson.get(l.id)?.is_completed),
              percent: Math.round(Number(byLesson.get(l.id)?.progress_percent ?? 0)),
            })),
        })),
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json({ ok: false, message: "강의 목록을 읽지 못했어요." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { studentId?: unknown; lessonId?: unknown; done?: unknown } | null;
  const studentId = String(body?.studentId ?? "");
  const lessonId = String(body?.lessonId ?? "");
  if (!UUID.test(lessonId) || typeof body?.done !== "boolean") {
    return NextResponse.json({ ok: false, message: "강의를 골라 주세요." }, { status: 400 });
  }
  const g = await guard(studentId);
  if (g.error) return g.error;
  const { admin, courses } = g;
  const { data: lesson } = await admin.from("lessons").select("id, course_id").eq("id", lessonId).maybeSingle();
  if (!lesson || !courses.some((c) => c.id === lesson.course_id)) {
    return NextResponse.json({ ok: false, message: "이 학생이 듣는 강의가 아니에요." }, { status: 404 });
  }
  const { error } = await admin.from("lesson_progress").upsert(
    {
      student_id: studentId,
      lesson_id: lessonId,
      is_completed: body.done,
      completed_at: body.done ? new Date().toISOString() : null,
    },
    { onConflict: "student_id,lesson_id" },
  );
  if (error) {
    console.error("[lesson-done]", error.message);
    return NextResponse.json({ ok: false, message: "저장하지 못했어요." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
