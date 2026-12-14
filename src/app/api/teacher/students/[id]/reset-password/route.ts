import { NextResponse } from "next/server";
import { adminJsonError, getAdminClientSafe } from "@/lib/admin/api-json";
import { resetManagedAccountPassword } from "@/lib/admin/manage-user";
import { requireTeacherApi } from "@/lib/auth/require-teacher-api";
import { staffAcademyScope } from "@/lib/tenant/academy-scope";
import { teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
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

    let body: { password?: string };
    try {
      body = await request.json();
    } catch {
      return adminJsonError("요청 형식이 올바르지 않습니다.", 400);
    }

    const result = await resetManagedAccountPassword(
      clientResult.admin,
      id,
      "student",
      body.password ?? "",
      {
        // 정수학원은 학원 학생 전부(선생님 2026-12-14), 다른 학원은 내가 등록한 학생만
        restrictToCreatorId: (await teacherSeesWholeAcademy(auth.profile.academy_id))
          ? undefined
          : auth.profile.id,
        restrictToAcademyId: staffAcademyScope(auth.profile),
      }
    );

    if (!result.ok) {
      return adminJsonError(result.message, result.status);
    }

    return NextResponse.json({ ok: true, message: result.message });
  } catch (error) {
    console.error(
      "[POST /api/teacher/students/[id]/reset-password] unexpected error:",
      error
    );
    const message =
      error instanceof Error ? error.message : "서버 오류가 발생했습니다.";
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
