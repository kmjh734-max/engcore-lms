import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { resolveLessonTeacherId } from "@/lib/courses/resolve-lesson-teacher-id";
import { flattenCourseLessons } from "@/lib/courses/course-lessons";
import { unwrapRelation } from "@/lib/progress/enrollment-progress";
import { loadLessonVideoMeta } from "@/lib/video/video-meta";
import { loadCourseFolders } from "@/lib/courses/load-course-folders";
import { CourseManageView } from "@/components/courses/CourseManageView";
import type { Course, Lesson, Section } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { teacherOwnStudentIds, teacherSeesWholeAcademy } from "@/lib/auth/teacher-scope";

interface PageProps {
  params: Promise<{ courseId: string }>;
}

export default async function TeacherCoursePage({ params }: PageProps) {
  const { courseId } = await params;
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  // 정수학원 선생님은 원장님이 올린 강좌도 연다(보기·배정만, 고치기는 만든 사람 — 선생님 2026-12-21).
  // 강사 RLS는 담당 강좌만 읽히므로 이 학원 강좌인지 확인한 뒤 서비스 키로 읽는다.
  const whole = await teacherSeesWholeAcademy(profile?.academy_id);
  let db = supabase;
  let readOnly = false;
  if (whole && profile?.academy_id) {
    const admin = createAdminClient();
    const { data: owner } = await admin
      .from("courses")
      .select("teacher_id")
      .eq("id", courseId)
      .eq("academy_id", profile.academy_id)
      .maybeSingle();
    if (owner && owner.teacher_id !== profile.id) {
      db = admin;
      readOnly = true;
    }
  }

  // 담당 강좌 확인과 목록 읽기를 한 번에
  let courseQuery = db.from("courses").select("*").eq("id", courseId);
  courseQuery = readOnly ? courseQuery.eq("academy_id", profile!.academy_id!) : courseQuery.eq("teacher_id", profile!.id);
  const [{ data: course }, { data: sections }, { data: lessons, error: lessonsError }, { data: enrollments }] =
    await Promise.all([
      courseQuery.maybeSingle(),
      db.from("sections").select("*").eq("course_id", courseId).order("order_index"),
      db.from("lessons").select("*").eq("course_id", courseId).order("order_index"),
      db
        .from("enrollments")
        .select("student_id, student:profiles!enrollments_student_id_fkey(name, username)")
        .eq("course_id", courseId),
    ]);

  if (!course) notFound();
  const typedCourse = course as Course;
  // 남의 강좌에서는 수강생도 내 학생만 보인다
  const mine = readOnly ? await teacherOwnStudentIds(profile!.id, profile!.academy_id) : null;
  const visibleEnrollments = mine
    ? (enrollments ?? []).filter((e) => mine.has(String(e.student_id)))
    : (enrollments ?? []);
  const flatLessons = flattenCourseLessons((sections ?? []) as Section[], (lessons ?? []) as Lesson[]);
  const [meta, folders] = await Promise.all([loadLessonVideoMeta(flatLessons), loadCourseFolders(supabase)]);

  return (
    <CourseManageView
      variant="teacher"
      course={typedCourse}
      lessons={flatLessons}
      meta={meta}
      readOnly={readOnly}
      students={visibleEnrollments.map((e) => {
        const s = unwrapRelation(e.student as unknown as { name: string | null; username: string | null } | null);
        return { id: e.student_id as string, name: s?.name ?? null, username: s?.username ?? null };
      })}
      lessonTeacherId={resolveLessonTeacherId(typedCourse.teacher_id, profile!.id)}
      listHref="/teacher/courses"
      lessonsError={lessonsError?.message ?? null}
      folders={folders}
    />
  );
}
