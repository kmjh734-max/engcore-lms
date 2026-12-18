import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import {
  loadStudentsPageData,
  parseStudentFilters,
} from "@/lib/admin/list-students-page";
import { StudentsBoard } from "@/components/accounts/StudentsBoard";
import { teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";

interface PageProps {
  searchParams: Promise<{
    page?: string;
    q?: string;
    class?: string;
    status?: string;
    new?: string;
  }>;
}

export default async function TeacherStudentsPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const filters = parseStudentFilters(sp);
  const profile = await getCurrentProfile();
  const teacherId = profile!.id;
  const academyId = profile!.academy_id ?? "";
  const whole = await teacherSeesWholeAcademy(academyId);
  // 강사 권한으로는 원장님이 등록한 학생을 읽지 못해, 서버에서 같은 학원·내 학생으로 좁혀 읽는다.
  // 정수학원도 학생은 내 학생만(선생님 2026-12-16) — 등록하면서 반 고르기는 그대로(내 반 중에서).
  const data = await loadStudentsPageData(
    createAdminClient(),
    filters,
    whole
      ? // 강좌는 학원 강좌 모두(원장님이 만든 강좌도 배정 — 선생님 2026-12-18)
        { academyId, teacherVisible: { teacherId, academyId }, classTeacherId: teacherId }
      : {
          teacherVisible: { teacherId, academyId },
          classTeacherId: teacherId,
          courseTeacherId: teacherId,
        },
  );

  return (
    <StudentsBoard
      variant="teacher"
      title="학생 관리"
      description={
        whole
          ? "내 학생을 등록하고 내 반에 넣고, 담당 강좌를 배정합니다."
          : "내가 등록한 학생과 내 반 학생을 관리하고, 담당 강좌를 배정합니다."
      }
      classPickerOnCreate={whole}
      rows={data.rows}
      classOptions={data.classOptions}
      courseOptions={data.courseOptions}
      filters={{ q: filters.search, classId: filters.classId, status: filters.status }}
      pagination={{ page: data.page, total: data.total, pageSize: data.pageSize }}
      apiBasePath="/api/teacher/students"
      allowUsernameEdit={false}
      allowDelete={false}
      reportsHref="/teacher/reports"
      autoOpenCreate={sp.new === "1"}
    />
  );
}
