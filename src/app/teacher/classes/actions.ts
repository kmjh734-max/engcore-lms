"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { teacherOwnStudentIds, teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import {
  addStudentToClass,
  assignCourseToClass,
  removeCourseFromClass,
  removeStudentFromClass,
  type ClassActionResult,
} from "@/lib/classes/class-assignments";
import {
  assignVocabSetToStudent,
  removeVocabAssignment,
} from "@/lib/vocab/class-assignments";
import { revalidateVocabPaths } from "@/lib/vocab/revalidate";

async function requireTeacher(): Promise<
  | { ok: true; profileId: string; academyId: string | null }
  | { ok: false; message: string }
> {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "teacher") {
    return { ok: false, message: "강사 권한이 필요합니다." };
  }
  if (profile.is_active === false) {
    return { ok: false, message: "비활성화된 계정입니다." };
  }
  return {
    ok: true,
    profileId: profile.id,
    academyId: profile.academy_id,
  };
}

async function assertTeacherOwnsClass(
  teacherId: string,
  classId: string
): Promise<ClassActionResult | null> {
  // 정수학원 선생님: 내 반만(선생님 2026-12-16) — 권한 규칙 대신 서버로 확인
  const profile = await getCurrentProfile();
  if (profile?.academy_id && (await teacherSeesWholeAcademy(profile.academy_id))) {
    const { data } = await createAdminClient()
      .from("classes")
      .select("id")
      .eq("id", classId)
      .eq("academy_id", profile.academy_id)
      .eq("teacher_id", teacherId)
      .maybeSingle();
    return data ? null : { ok: false, message: "담당 반만 관리할 수 있습니다." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("classes")
    .select("id")
    .eq("id", classId)
    .eq("teacher_id", teacherId)
    .maybeSingle();

  if (error) {
    return { ok: false, message: error.message };
  }
  if (!data) {
    return { ok: false, message: "담당 반만 관리할 수 있습니다." };
  }
  return null;
}

/** 반 확인을 마친 뒤 쓰는 DB — 정수학원 선생님은 다른 선생님 반이라 권한 규칙 대신 서버로 */
async function classDb(academyId: string | null) {
  return (await teacherSeesWholeAcademy(academyId)) ? createAdminClient() : await createClient();
}

function revalidateTeacherClassPaths(classId?: string) {
  revalidatePath("/teacher/classes");
  revalidatePath("/teacher/students");
  revalidatePath("/student");
  if (classId) {
    revalidatePath(`/teacher/classes/${classId}`);
  }
}

export async function teacherAddStudentToClass(
  classId: string,
  studentId: string
): Promise<ClassActionResult> {
  const auth = await requireTeacher();
  if (!auth.ok) return { ok: false, message: auth.message };

  const denied = await assertTeacherOwnsClass(auth.profileId, classId);
  if (denied) return denied;

  const admin = createAdminClient();
  const { data: student } = await admin
    .from("profiles")
    .select("id, created_by, academy_id, role, is_active")
    .eq("id", studentId)
    .eq("role", "student")
    .maybeSingle();

  if (!student || student.is_active === false) {
    return { ok: false, message: "학생을 찾을 수 없습니다." };
  }

  const createdBySelf = student.created_by === auth.profileId;
  const sameAcademy =
    auth.academyId != null && student.academy_id === auth.academyId;

  if (!createdBySelf && !sameAcademy) {
    return {
      ok: false,
      message: "본인이 등록했거나 같은 학원 학생만 반에 추가할 수 있습니다.",
    };
  }

  // 정수학원 선생님은 내 학생(내 반 학생 + 내가 등록한 학생)만 넣는다(선생님 2026-12-23)
  if (
    (await teacherSeesWholeAcademy(auth.academyId)) &&
    !(await teacherOwnStudentIds(auth.profileId, auth.academyId)).has(studentId)
  ) {
    return { ok: false, message: "내 반 학생이나 내가 등록한 학생만 넣을 수 있습니다." };
  }

  const result = await addStudentToClass(admin, {
    classId,
    studentId,
    assignedBy: auth.profileId,
    academyId: auth.academyId ?? undefined,
  });

  if (result.ok) revalidateTeacherClassPaths(classId);
  return result;
}

export async function teacherRemoveStudentFromClass(
  classId: string,
  studentId: string
): Promise<ClassActionResult> {
  const auth = await requireTeacher();
  if (!auth.ok) return { ok: false, message: auth.message };

  const denied = await assertTeacherOwnsClass(auth.profileId, classId);
  if (denied) return denied;

  const admin = createAdminClient();
  const result = await removeStudentFromClass(admin, classId, studentId);

  if (result.ok) revalidateTeacherClassPaths(classId);
  return result;
}

export async function teacherAssignCourseToClass(
  classId: string,
  courseId: string
): Promise<ClassActionResult> {
  const auth = await requireTeacher();
  if (!auth.ok) return { ok: false, message: auth.message };

  const denied = await assertTeacherOwnsClass(auth.profileId, classId);
  if (denied) return denied;

  const admin = createAdminClient();
  const result = await assignCourseToClass(admin, {
    classId,
    courseId,
    assignedBy: auth.profileId,
    // 정수학원 선생님은 원장님처럼 학원 강좌 모두 배정한다(2026-12-23)
    allowAnyCourse: await teacherSeesWholeAcademy(auth.academyId),
    academyId: auth.academyId ?? undefined,
  });

  if (result.ok) revalidateTeacherClassPaths(classId);
  return result;
}

export async function teacherRemoveCourseFromClass(
  classId: string,
  courseId: string
): Promise<ClassActionResult> {
  const auth = await requireTeacher();
  if (!auth.ok) return { ok: false, message: auth.message };

  const denied = await assertTeacherOwnsClass(auth.profileId, classId);
  if (denied) return denied;

  const admin = createAdminClient();
  const result = await removeCourseFromClass(admin, classId, courseId);

  if (result.ok) revalidateTeacherClassPaths(classId);
  return result;
}

export async function teacherAssignVocabSetToStudent(
  classId: string,
  studentId: string,
  setId: string
): Promise<ClassActionResult> {
  const auth = await requireTeacher();
  if (!auth.ok) return { ok: false, message: auth.message };

  const denied = await assertTeacherOwnsClass(auth.profileId, classId);
  if (denied) return denied;

  const supabase = await classDb(auth.academyId);
  const result = await assignVocabSetToStudent(
    supabase,
    setId,
    studentId,
    classId,
    auth.profileId,
    auth.academyId
  );

  if (result.ok) {
    revalidateTeacherClassPaths(classId);
    revalidateVocabPaths("teacher", { classId });
  }
  return result.ok
    ? { ok: true, message: "학생에게 단어장이 배정되었습니다." }
    : { ok: false, message: result.message };
}

export async function teacherDeactivateClass(
  classId: string
): Promise<ClassActionResult> {
  const auth = await requireTeacher();
  if (!auth.ok) return { ok: false, message: auth.message };

  const denied = await assertTeacherOwnsClass(auth.profileId, classId);
  if (denied) return denied;

  const supabase = await classDb(auth.academyId);
  const { data: existing } = await supabase
    .from("classes")
    .select("id, name")
    .eq("id", classId)
    .maybeSingle();

  if (!existing) {
    return { ok: false, message: "반을 찾을 수 없습니다." };
  }

  const { error } = await supabase
    .from("classes")
    .update({ is_active: false })
    .eq("id", classId);

  if (error) return { ok: false, message: error.message };

  revalidateTeacherClassPaths(classId);
  return {
    ok: true,
    message: `「${existing.name}」 반이 비활성화되었습니다.`,
  };
}

export async function teacherRemoveVocabSetFromStudent(
  classId: string,
  assignmentId: string
): Promise<ClassActionResult> {
  const auth = await requireTeacher();
  if (!auth.ok) return { ok: false, message: auth.message };

  const denied = await assertTeacherOwnsClass(auth.profileId, classId);
  if (denied) return denied;

  const supabase = await classDb(auth.academyId);
  // 이 반 배정만 지운다(서버 권한으로 지울 때 다른 반 배정을 건드리지 않게)
  const { data: owned } = await supabase
    .from("vocab_assignments")
    .select("id")
    .eq("id", assignmentId)
    .eq("class_id", classId)
    .maybeSingle();
  if (!owned) return { ok: false, message: "이 반 배정을 찾을 수 없습니다." };
  const result = await removeVocabAssignment(supabase, assignmentId);

  if (result.ok) {
    revalidateTeacherClassPaths(classId);
    revalidateVocabPaths("teacher", { classId });
  }
  return result.ok
    ? { ok: true, message: "단어장 배정이 해제되었습니다." }
    : { ok: false, message: result.message };
}
