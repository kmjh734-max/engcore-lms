import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { ClassListView } from "@/components/classes/ClassListView";
import { PageHeader } from "@/components/ui/PageHeader";
import { loadClassListRows } from "@/lib/classes/load-class-list";
import { getTodayIsoKorea } from "@/lib/date/korea-today";
import { teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";
import { CreateClassButton } from "@/components/classes/CreateClassForm";

export default async function TeacherClassesPage() {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const admin = createAdminClient();
  // 정수학원 선생님은 반 만들기까지 원장님처럼, 보이는 반은 내 반만(선생님 2026-12-16)
  const whole = await teacherSeesWholeAcademy(profile!.academy_id);

  const rows = whole
    ? await loadClassListRows(admin, admin, {
        academyId: profile!.academy_id ?? "",
        teacherId: profile!.id,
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
            ? "내 반을 만들고 학생·강좌·학습을 한곳에서 관리합니다."
            : "담당 반의 학생·강좌·학습을 한곳에서 관리합니다."
        }
        action={whole ? <CreateClassButton teachers={[{ id: profile!.id, name: profile!.name ?? "나" }]} basePath="/teacher/classes" /> : undefined}
      />
      <ClassListView
        rows={rows}
        basePath="/teacher/classes"
        emptyMessage={whole ? "아직 내 반이 없어요. 오른쪽 위 '새 반'으로 만들어 보세요." : "담당 반이 없어요. 관리자에게 반 배정을 요청해 주세요."}
      />
    </div>
  );
}
