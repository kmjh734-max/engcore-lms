import Link from "next/link";
import { CourseSettingsForm } from "@/components/courses/CourseSettingsForm";
import { CourseStudentVisibilityBanner } from "@/components/courses/CourseStudentVisibilityBanner";
import { CourseStudentsPanel } from "@/components/courses/CourseStudentsPanel";
import { CourseVideoManager } from "@/components/courses/CourseVideoManager";
import { Icon } from "@/components/layout/NavIcon";
import { formatDuration } from "@/lib/video/format-duration";
import type { CourseFolder } from "@/lib/courses/load-courses-page";
import type { VideoMeta } from "@/lib/video/video-meta";
import type { Course, Lesson, Profile } from "@/types/database";

type Student = { id: string; name: string | null; username: string | null };

/** 강좌 관리 화면 (관리자·선생님 공통): 왼쪽 영상, 오른쪽 설정·수강생 */
export function CourseManageView({
  variant,
  course,
  lessons,
  meta,
  students,
  teachers,
  lessonTeacherId,
  listHref,
  lessonsError,
  folders = [],
  readOnly = false,
}: {
  variant: "admin" | "teacher";
  course: Course;
  lessons: Lesson[];
  meta: Record<string, VideoMeta>;
  students: Student[];
  teachers?: Profile[];
  lessonTeacherId: string;
  listHref: string;
  lessonsError?: string | null;
  folders?: CourseFolder[];
  /** 남이 만든 강좌(정수학원 선생님이 원장님 강좌를 볼 때): 영상·설정은 보기만, 배정은 된다 */
  readOnly?: boolean;
}) {
  const published = lessons.filter((l) => l.is_published).length;
  const totalSeconds = lessons.reduce((s, l) => s + (meta[l.id]?.durationSeconds ?? 0), 0);
  const folderLabel = course.folder_id
    ? (folders.find((f) => f.id === course.folder_id)?.name ?? null)
    : null;

  return (
    <div className="space-y-5">
      <div>
        <Link
          href={listHref}
          className="inline-flex items-center gap-1 text-[13px] font-medium text-slate-500 hover:text-slate-900"
        >
          <Icon name="left" size={16} />
          강좌 목록
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {folderLabel ? (
            <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700">{folderLabel}</span>
          ) : null}
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-[22px]">{course.title}</h1>
          {course.archived_at ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
              보관함
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-sm text-slate-500">
          영상 {lessons.length}개{published < lessons.length ? ` (공개 ${published})` : ""}
          {totalSeconds > 0 ? ` · 총 ${formatDuration(totalSeconds)}` : ""} · 수강생 {students.length}명
        </p>
      </div>

      {readOnly ? null : (
        <CourseStudentVisibilityBanner
          courseId={course.id}
          courseTitle={course.title}
          courseIsPublished={course.is_published}
          publishedLessonCount={published}
          totalLessonCount={lessons.length}
          enrollmentCount={students.length}
        />
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          {lessonsError ? (
            <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              영상 목록을 불러오지 못했어요: {lessonsError}
            </p>
          ) : null}
          {readOnly ? (
            <div>
              <h2 className="mb-3 text-sm font-bold text-slate-900">영상 {lessons.length}개</h2>
              {lessons.length === 0 ? (
                <p className="text-sm text-slate-500">아직 올린 영상이 없어요.</p>
              ) : (
                <ol className="divide-y divide-slate-100">
                  {lessons.map((l, i) => (
                    <li key={l.id} className="flex items-center gap-3 py-2.5 text-sm">
                      <span className="w-7 shrink-0 text-right tabular-nums text-slate-400">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-slate-800">{l.title}</span>
                      {meta[l.id]?.durationSeconds ? (
                        <span className="shrink-0 tabular-nums text-xs text-slate-500">
                          {formatDuration(meta[l.id]!.durationSeconds!)}
                        </span>
                      ) : null}
                      {!l.is_published ? (
                        <span className="shrink-0 text-xs text-slate-400">비공개</span>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ) : (
            <CourseVideoManager
              courseId={course.id}
              teacherId={lessonTeacherId}
              lessons={lessons}
              apiVariant={variant}
              meta={meta}
            />
          )}
        </section>

        <div className="space-y-5 lg:sticky lg:top-[72px]">
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">강좌 설정</h2>
            {readOnly ? (
              <p className="text-sm leading-relaxed text-slate-600">
                다른 선생님이 만든 강좌예요. 학생 배정은 여기서 할 수 있고, 영상·설정은 만든 선생님(원장님) 계정에서 고쳐요.
              </p>
            ) : (
              <CourseSettingsForm
                variant={variant}
                course={course}
                teachers={teachers}
                listHref={listHref}
                folders={folders}
                studentCount={students.length}
              />
            )}
          </section>

          <CourseStudentsPanel
            courseId={course.id}
            courseTitle={course.title}
            students={students}
            canAssign={!course.archived_at && !course.deleted_at}
          />
        </div>
      </div>
    </div>
  );
}
