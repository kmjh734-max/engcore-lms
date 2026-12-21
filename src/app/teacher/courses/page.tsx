import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { PageHeader } from "@/components/ui/PageHeader";
import { ButtonLink } from "@/components/ui/Button";
import { CoursesBrowser, CoursesEmptyState } from "@/components/courses/CoursesBrowser";
import { loadCoursesPage, type CourseScope } from "@/lib/courses/load-courses-page";
import { purgeExpiredTrash } from "@/lib/courses/manage";
import { createAdminClient } from "@/lib/supabase/admin";
import { teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";

/** ?보기=보관함 · ?보기=휴지통 */
function scopeOf(v: string | undefined): CourseScope {
  return v === "보관함" ? "archived" : v === "휴지통" ? "trash" : "alive";
}

export default async function TeacherCoursesPage({
  searchParams,
}: {
  searchParams: Promise<{ 보기?: string }>;
}) {
  const { 보기 } = await searchParams;
  const scope = scopeOf(보기);

  const profile = await getCurrentProfile();
  if (scope === "trash" && profile?.academy_id) {
    await purgeExpiredTrash(profile.academy_id);
  }

  const supabase = await createClient();
  // 정수학원 선생님은 원장님이 올린 강좌까지 학원 강좌 모두 본다(선생님 2026-12-21)
  const whole = await teacherSeesWholeAcademy(profile?.academy_id);
  const data = await loadCoursesPage(supabase, {
    scope,
    teacherId: profile!.id,
    academy: whole && profile?.academy_id ? { id: profile.academy_id, db: createAdminClient() } : undefined,
  });
  const nothingAtAll = data.counts.alive + data.counts.archived + data.counts.trash === 0;

  return (
    <div>
      <PageHeader
        title="동영상강좌 관리"
        description={
          whole
            ? "학원 강좌를 모두 보고 학생에게 배정합니다. 내가 만든 강좌는 영상과 설정도 고칠 수 있어요."
            : "담당 강좌의 영상과 공개 설정을 관리합니다."
        }
        action={
          <ButtonLink href="/teacher/courses/new" variant="primary" size="sm">
            + 새 강좌
          </ButtonLink>
        }
      />
      {nothingAtAll ? (
        <CoursesEmptyState newHref="/teacher/courses/new" />
      ) : (
        <CoursesBrowser
          cards={data.cards}
          folders={data.folders}
          counts={data.counts}
          scope={scope}
          basePath="/teacher/courses"
          canPurge={false}
          showTeacher={whole}
        />
      )}
    </div>
  );
}
