import { NextResponse } from "next/server";
import { adminJsonError, getAdminClientSafe } from "@/lib/admin/api-json";
import { updateManagedAccount } from "@/lib/admin/manage-user";
import { requireTeacherApi } from "@/lib/auth/require-teacher-api";
import { staffAcademyScope } from "@/lib/tenant/academy-scope";
import { teacherOwnStudentIds, teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";
import { pickStudentDetails, saveStudentDetails } from "@/lib/accounts/student-details";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const auth = await requireTeacherApi();
    if ("error" in auth && auth.error) {
      return auth.error;
    }

    const clientResult = getAdminClientSafe();
    if (!clientResult.ok) {
      return clientResult.response;
    }

    const { id } = await context.params;

    let body: Record<string, unknown> & { name?: string; is_active?: boolean };
    try {
      body = await request.json();
    } catch {
      return adminJsonError("요청 형식이 올바르지 않습니다.", 400);
    }

    // 정수학원 선생님은 내 학생(내 반 학생 + 내가 등록한 학생)만(선생님 2026-12-16)
    const whole = await teacherSeesWholeAcademy(auth.profile.academy_id);
    if (whole && !(await teacherOwnStudentIds(auth.profile.id, auth.profile.academy_id)).has(id)) {
      return adminJsonError("내 반 학생이나 내가 등록한 학생만 고칠 수 있습니다.", 403);
    }
    const result = await updateManagedAccount(
      clientResult.admin,
      id,
      "student",
      {
        name: body.name,
        is_active: body.is_active,
        allowUsernameChange: false,
        // 정수학원은 위에서 내 학생인지 확인했다, 다른 학원은 내가 등록한 학생만
        restrictToCreatorId: whole ? undefined : auth.profile.id,
        restrictToAcademyId: staffAcademyScope(auth.profile),
      }
    );

    if (!result.ok) {
      return adminJsonError(result.message, result.status);
    }

    await saveStudentDetails(clientResult.admin, id, pickStudentDetails(body));

    return NextResponse.json({
      ok: true,
      message: result.message,
      student: result.profile,
    });
  } catch (error) {
    console.error("[PATCH /api/teacher/students/[id]] unexpected error:", error);
    const message =
      error instanceof Error ? error.message : "서버 오류가 발생했습니다.";
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
