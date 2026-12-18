import { NextResponse } from "next/server";
import { adminJsonError, getAdminClientSafe } from "@/lib/admin/api-json";
import { requireTeacherApi } from "@/lib/auth/require-teacher-api";
import { unwrapRelation } from "@/lib/progress/enrollment-progress";
import { teacherOwnStudentIds, teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const auth = await requireTeacherApi();
    if ("error" in auth && auth.error) {
      return auth.error;
    }

    const clientResult = getAdminClientSafe();
    if (!clientResult.ok) {
      return clientResult.response;
    }

    let body: { student_id?: string; course_id?: string };
    try {
      body = await request.json();
    } catch {
      return adminJsonError("요청 형식이 올바르지 않습니다.", 400);
    }

    const studentId = body.student_id;
    const courseId = body.course_id;

    if (!studentId || !courseId) {
      return adminJsonError("학생과 강좌를 모두 선택해 주세요.", 400);
    }

    const admin = clientResult.admin;
    const teacherId = auth.profile.id;
    const academyId = auth.profile.academy_id ?? null;
    // 정수학원: 내 학생에게 학원 강좌 모두 배정(원장님이 만든 강좌 포함 — 선생님 2026-12-18)
    const whole = await teacherSeesWholeAcademy(academyId);

    // 내가 등록한 학생이거나 내 반 학생
    const [{ data: student }, { data: inMyClass }] = await Promise.all([
      admin
        .from("profiles")
        .select("id")
        .eq("id", studentId)
        .eq("role", "student")
        .eq("created_by", teacherId)
        .maybeSingle(),
      admin
        .from("class_students")
        .select("id, classes!inner(teacher_id)")
        .eq("student_id", studentId)
        .eq("classes.teacher_id", teacherId)
        .limit(1)
        .maybeSingle(),
    ]);

    if (!student && !inMyClass) {
      return adminJsonError(
        "내가 등록한 학생이나 내 반 학생만 강좌에 배정할 수 있습니다.",
        403
      );
    }

    let courseQuery = admin.from("courses").select("id").eq("id", courseId).is("deleted_at", null);
    courseQuery = whole ? courseQuery.eq("academy_id", academyId!) : courseQuery.eq("teacher_id", teacherId);
    const { data: course } = await courseQuery.maybeSingle();

    if (!course) {
      return adminJsonError(whole ? "우리 학원 강좌만 선택할 수 있습니다." : "담당 강좌만 선택할 수 있습니다.", 403);
    }

    const { data: existing } = await admin
      .from("enrollments")
      .select("id")
      .eq("student_id", studentId)
      .eq("course_id", courseId)
      .maybeSingle();

    if (existing) {
      return adminJsonError("이미 배정된 강좌입니다.", 409);
    }

    const { error: insertError } = await admin.from("enrollments").insert({
      student_id: studentId,
      course_id: courseId,
      assigned_by: teacherId,
    });

    if (insertError) {
      const duplicate =
        insertError.code === "23505" ||
        insertError.message.toLowerCase().includes("unique");
      return adminJsonError(
        duplicate ? "이미 배정된 강좌입니다." : insertError.message,
        400
      );
    }

    return NextResponse.json({
      ok: true,
      message: "강좌가 학생에게 배정되었습니다.",
    });
  } catch (error) {
    console.error("[POST /api/teacher/enrollments] unexpected error:", error);
    const message =
      error instanceof Error ? error.message : "서버 오류가 발생했습니다.";
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireTeacherApi();
    if ("error" in auth && auth.error) {
      return auth.error;
    }

    const clientResult = getAdminClientSafe();
    if (!clientResult.ok) {
      return clientResult.response;
    }

    const enrollmentId = new URL(request.url).searchParams.get("id");
    if (!enrollmentId) {
      return adminJsonError("배정 정보를 찾을 수 없습니다.", 400);
    }

    const admin = clientResult.admin;
    const teacherId = auth.profile.id;

    const { data: enrollment, error: lookupError } = await admin
      .from("enrollments")
      .select("id, course_id, student_id, course:courses(teacher_id, academy_id)")
      .eq("id", enrollmentId)
      .maybeSingle();

    if (lookupError) {
      return adminJsonError(lookupError.message, 400);
    }

    if (!enrollment) {
      return adminJsonError("배정 내역을 찾을 수 없습니다.", 404);
    }

    type C = { teacher_id: string; academy_id: string | null };
    const course = unwrapRelation(enrollment.course as C | C[] | null);
    const academyId = auth.profile.academy_id ?? null;
    let allowed = Boolean(course && course.teacher_id === teacherId);
    // 정수학원: 내 학생이면 학원 강좌 배정도 해제(잘못 배정한 원장님 강좌 지우기 — 선생님 2026-12-18)
    if (!allowed && course && academyId && course.academy_id === academyId && (await teacherSeesWholeAcademy(academyId))) {
      allowed = (await teacherOwnStudentIds(teacherId, academyId)).has(String(enrollment.student_id));
    }
    if (!allowed) {
      return adminJsonError("담당 강좌나 내 학생의 배정만 해제할 수 있습니다.", 403);
    }

    const { error: deleteError } = await admin
      .from("enrollments")
      .delete()
      .eq("id", enrollmentId);

    if (deleteError) {
      return adminJsonError(deleteError.message, 400);
    }

    return NextResponse.json({
      ok: true,
      message: "수강 배정이 해제되었습니다.",
    });
  } catch (error) {
    console.error("[DELETE /api/teacher/enrollments] unexpected error:", error);
    const message =
      error instanceof Error ? error.message : "서버 오류가 발생했습니다.";
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
