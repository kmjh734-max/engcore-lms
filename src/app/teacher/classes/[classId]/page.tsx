import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { ClassDetailView } from "@/components/classes/ClassDetailView";
import { ClassVocabPanel } from "@/components/vocab/ClassVocabPanel";
import { isVocabEnabled } from "@/lib/academy-features";
import { loadClassPageData, parseClassTab } from "@/lib/classes/load-class-page";
import { getTodayIsoKorea } from "@/lib/date/korea-today";
import { loadClassVocabPanelData } from "@/lib/vocab/load-class-vocab";
import * as classActions from "@/app/teacher/classes/actions";
import { teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";

interface PageProps {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ tab?: string }>;
}

export default async function TeacherClassDetailPage({ params, searchParams }: PageProps) {
  const [{ classId }, sp] = await Promise.all([params, searchParams]);
  const tab = parseClassTab(sp.tab);
  const profile = await getCurrentProfile();
  const admin = createAdminClient();
  // 정수학원 선생님: 내 반만 열고(2026-12-16), 반 정보도 고친다 — 권한 규칙 대신 서버에서 학원·담당으로 확인
  const whole = await teacherSeesWholeAcademy(profile!.academy_id);
  const supabase = whole ? admin : await createClient();

  const data = await loadClassPageData(supabase, admin, {
    variant: "teacher",
    viewerId: profile!.id,
    classId,
    tab,
    todayIso: getTodayIsoKorea(),
    wholeAcademyId: whole ? (profile!.academy_id ?? "") : undefined,
  });

  if (!data) notFound();

  // 담당 반인 것을 확인한 뒤에만 단어장 칸을 읽는다
  const vocabPanel =
    tab === "courses" && isVocabEnabled()
      ? await loadClassVocabPanelData(supabase, "teacher", profile!.id, classId)
      : null;

  return (
    <ClassDetailView
      variant="teacher"
      canEditInfo={whole}
      data={data}
      tab={tab}
      vocabPanel={
        vocabPanel ? (
          <ClassVocabPanel
            classId={classId}
            role="teacher"
            students={vocabPanel.students}
            setOptions={vocabPanel.setOptions}
            onAssign={classActions.teacherAssignVocabSetToStudent}
            onRemove={classActions.teacherRemoveVocabSetFromStudent}
          />
        ) : null
      }
    />
  );
}
