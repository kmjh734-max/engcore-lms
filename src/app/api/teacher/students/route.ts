import { NextResponse } from "next/server";
import { adminJsonError, getAdminClientSafe } from "@/lib/admin/api-json";
import { createManagedAccount } from "@/lib/admin/manage-user";
import { requireTeacherApi } from "@/lib/auth/require-teacher-api";
import { pickStudentDetails, saveStudentDetails } from "@/lib/accounts/student-details";
import { addStudentToClass } from "@/lib/classes/class-assignments";
import { teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";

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

    let body: Record<string, unknown> & { name?: string; username?: string; password?: string };
    try {
      body = await request.json();
    } catch {
      return adminJsonError("요청 형식이 올바르지 않습니다.", 400);
    }

    const result = await createManagedAccount(clientResult.admin, {
      name: body.name ?? "",
      username: body.username ?? "",
      password: body.password ?? "",
      role: "student",
      createdBy: auth.profile.id,
      academyId: auth.profile.academy_id,
    });

    if (!result.ok) {
      return adminJsonError(result.message, result.status);
    }

    // 생년월일·연락처 등은 계정을 만든 뒤 함께 저장한다
    const newId = (result.profile as { id?: string } | null)?.id;
    if (newId) await saveStudentDetails(clientResult.admin, newId, pickStudentDetails(body));

    // 등록하면서 고른 반에 바로 넣는다 — 학원 학생 전부를 다루는 학원만(선생님 2026-12-14)
    const classIds = Array.isArray(body.classIds)
      ? [...new Set(body.classIds.map((v) => String(v)).filter(Boolean))]
      : [];
    const failed: string[] = [];
    const canPickClass = classIds.length > 0 && (await teacherSeesWholeAcademy(auth.profile.academy_id));
    // 고를 수 있는 반은 내 반만(선생님 2026-12-16)
    const { data: myClasses } = canPickClass
      ? await clientResult.admin.from("classes").select("id").eq("teacher_id", auth.profile.id).in("id", classIds)
      : { data: [] as { id: string }[] };
    const mine = new Set((myClasses ?? []).map((c) => String(c.id)));
    if (newId && canPickClass) {
      for (const classId of classIds) {
        if (!mine.has(classId)) {
          failed.push("담당 반이 아니에요.");
          continue;
        }
        const r = await addStudentToClass(clientResult.admin, {
          classId,
          studentId: newId,
          assignedBy: auth.profile.id,
          academyId: auth.profile.academy_id ?? undefined,
        });
        if (!r.ok) failed.push(r.message);
      }
    }
    const added = canPickClass ? classIds.length - failed.length : 0;

    return NextResponse.json({
      ok: true,
      message:
        failed.length > 0
          ? `${result.message} 반 넣기에서 막힌 것이 있어요: ${failed[0]}`
          : added > 0
            ? `${result.message} 반 ${added}개에 넣었어요.`
            : result.message,
      student: result.profile,
    });
  } catch (error) {
    console.error("[POST /api/teacher/students] unexpected error:", error);
    const message =
      error instanceof Error ? error.message : "서버 오류가 발생했습니다.";
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
