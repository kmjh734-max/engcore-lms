import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { ClassListView } from "@/components/classes/ClassListView";
import { PageHeader } from "@/components/ui/PageHeader";
import { loadClassListRows } from "@/lib/classes/load-class-list";
import { getTodayIsoKorea } from "@/lib/date/korea-today";
import { teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";

export default async function TeacherClassesPage() {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const admin = createAdminClient();
  // 정수학원 선생님은 학원 반 전부(선생님 2026-12-14) — 내 반이 아니면 권한 규칙에 막혀 서버에서 학원으로 좁혀 읽는다
  const whole = await teacherSeesWholeAcademy(profile!.academy_id);

  const rows = whole
    ? await loadClassListRows(admin, admin, {
        academyId: profile!.academy_id ?? "",
        todayIso: getTodayIsoKorea(),
      })
    : await loadClassListRows(supabase, admin, {
        teacherId: profile!.id,
        todayIso: getTodayIsoKorea(),
      });

  return (
    <div>
      <PageHeader
        title="반 관리"
        description={
          whole
            ? "학원 반의 학생·강좌·학습을 한곳에서 관리합니다."
            : "담당 반의 학생·강좌·학습을 한곳에서 관리합니다."
        }
      />
      <ClassListView
        rows={rows}
        basePath="/teacher/classes"
        teachers={
          whole
            ? [
                ...new Map(
                  rows
                    .filter((r) => r.teacherId && r.teacherName)
                    .map((r) => [r.teacherId!, { id: r.teacherId!, name: r.teacherName! }]),
                ).values(),
              ].sort((a, b) => a.name.localeCompare(b.name, "ko"))
            : undefined
        }
        emptyMessage="담당 반이 없어요. 관리자에게 반 배정을 요청해 주세요."
      />
    </div>
  );
}
