import Link from "next/link";
import { notFound } from "next/navigation";
import { teacherOwnStudentIds } from "@/lib/auth/teacher-scope";
import { PageHeader } from "@/components/ui/PageHeader";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadStudyPlan } from "@/lib/study-plan";
import { ensureContinuedPlanQuietly } from "@/lib/study-plan/continue-month";
import { loadPlanFacts } from "@/lib/study-plan/plan-done";
import { isStudyPlanEnabled } from "@/lib/study-plan/access";
import { weekdayLabel } from "@/lib/study-plan/weekday-dates";
import { loadCumulativeRanges } from "@/lib/textbooks/materials";
import { StudyPlanEditor, type PlanStudent } from "@/components/study-plan/StudyPlanEditor";
import { ClassNudgeButton } from "@/components/study-plan/ClassNudgeButton";
import {
  StudyPlanPicker,
  type PickerClass,
  type PickerTeacher,
} from "@/components/study-plan/StudyPlanPicker";
import { listTextbooks } from "@/lib/textbooks";
import { getAcademyBrandingForCurrentUser } from "@/lib/tenant/academy-branding";

export type StudyPlansSearchParams = Promise<{
  student?: string;
  class?: string;
  teacher?: string;
  year?: string;
  month?: string;
}>;

/** 반 이름 옆에 붙는 한 줄: "월수금 17:00~19:00" */
function classTimeLabel(c: {
  weekdays?: number[] | null;
  start_time?: string | null;
  end_time?: string | null;
}): string | null {
  const time = [String(c.start_time ?? "").slice(0, 5), String(c.end_time ?? "").slice(0, 5)]
    .filter(Boolean)
    .join("~");
  const label = [weekdayLabel(c.weekdays), time].filter(Boolean).join(" ");
  return label || null;
}

/**
 * 학습일정표 — 반을 고르고, 그 반 학생의 한 달 계획을 채운다.
 * 원장님(/admin)과 선생님(/teacher, 정수학원은 학원 학생 전부 — 2026-12-14) 화면이 같이 쓴다.
 */
export async function StudyPlansScreen({
  searchParams,
  base,
}: {
  searchParams: StudyPlansSearchParams;
  base: "/admin" | "/teacher";
}) {
  const [profile, sp] = await Promise.all([getCurrentProfile(), searchParams]);
  if (!(await isStudyPlanEnabled(profile?.academy_id))) notFound();
  const admin = createAdminClient();
  const academyId = profile?.academy_id ?? null;
  const now = new Date();
  const year = Number(sp.year) || now.getFullYear();
  const month = Number(sp.month) || now.getMonth() + 1;

  /** 다음 달 표가 아직 없으면 지난달에 이어 만든 뒤 읽는다(선생님 2026-12-30 「만들 필요 없이 쫙」) */
  const readPlan = async (id: string) => {
    if (academyId) await ensureContinuedPlanQuietly(admin, { academyId, studentId: id, year, month });
    return loadStudyPlan(admin, id, year, month);
  };

  // 주소에 학생이 있으면(학생을 바꿀 때) 일정표·한 것·교재를 학생 목록과 함께 처음부터 읽는다.
  // 그 학생이 볼 수 있는 학생인지는 아래에서 확인한 뒤에만 쓴다(2026-12-17 「학생별 이동이 너무 오래」)
  const early = sp.student
    ? {
        id: sp.student,
        plan: readPlan(sp.student).catch(() => null),
        facts: loadPlanFacts(admin, { studentId: sp.student, year, month }).catch(() => null),
      }
    : null;
  const ownPromise = base === "/teacher" && profile ? teacherOwnStudentIds(profile.id, academyId) : Promise.resolve(null);
  const booksPromise = academyId ? listTextbooks(admin, academyId) : Promise.resolve([]);
  const brandingPromise = getAcademyBrandingForCurrentUser();
  const cumulativePromise = booksPromise.then((bs) => loadCumulativeRanges(admin, bs.filter((b) => b.catalogKey).map((b) => b.id)));

  const [{ data: students }, { data: classRows }, { data: memberRows }, { data: teacherRows }] =
    await Promise.all([
    academyId
      ? admin
          .from("profiles")
          .select("id, name, school, school_grade, phone, parent_phone, enrolled_on")
          .eq("academy_id", academyId)
          .eq("role", "student")
          .not("approved_at", "is", null)
          .order("name")
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    academyId
      ? admin
          .from("classes")
          .select("id, name, weekdays, start_time, end_time, is_active, teacher_id")
          .eq("academy_id", academyId)
          .order("name")
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      academyId
        ? admin.from("class_students").select("class_id, student_id")
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      academyId
        ? admin
            .from("profiles")
            .select("id, name")
            .eq("academy_id", academyId)
            .in("role", ["teacher", "admin"])
            .order("name")
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ]);

  // 선생님 아이디는 내 학생만(내 반 학생 + 내가 등록한 학생) — 원장님은 전부(선생님 2026-12-16)
  const own = await ownPromise;
  const list = (students ?? []).filter((s) => !own || own.has(String(s.id)));
  const byId = new Map(list.map((s) => [String(s.id), s]));

  // 반 → 학생. 어느 반에도 없는 학생은 맨 뒤 '반 없음' 칸으로.
  const studentIdsByClass = new Map<string, string[]>();
  const inSomeClass = new Set<string>();
  for (const m of memberRows ?? []) {
    const cid = String(m.class_id);
    const sid = String(m.student_id);
    if (!byId.has(sid)) continue;
    const arr = studentIdsByClass.get(cid) ?? [];
    arr.push(sid);
    studentIdsByClass.set(cid, arr);
    inSomeClass.add(sid);
  }

  const toPicker = (sid: string) => {
    const r = byId.get(sid)!;
    return { id: sid, name: String(r.name ?? ""), school: (r.school as string | null) ?? null };
  };

  const classes: PickerClass[] = (classRows ?? [])
    .filter((c) => c.is_active !== false)
    .filter((c) => !own || String(c.teacher_id ?? "") === profile?.id)
    .map((c) => ({
      id: String(c.id),
      name: String(c.name ?? ""),
      time: classTimeLabel(
        c as { weekdays?: number[] | null; start_time?: string | null; end_time?: string | null },
      ),
      teacherId: String(c.teacher_id ?? ""),
      students: (studentIdsByClass.get(String(c.id)) ?? []).map(toPicker),
    }));
  const shown = new Set(classes.flatMap((c) => c.students.map((x) => x.id)));
  // 보이는 반에 없는 학생(선생님 아이디: 내가 등록했지만 다른 선생님 반 학생 포함)은 '반 없음' 칸으로
  const loose = list.filter((s) => !inSomeClass.has(String(s.id)) || !shown.has(String(s.id))).map((s) => toPicker(String(s.id)));
  if (loose.length > 0) {
    classes.push({ id: "", name: "반 없음", time: null, teacherId: "", students: loose });
  }

  // 반을 맡고 있는 선생님만 보여 준다. 담당이 비어 있는 반은 '담당 없음' 칸으로.
  const teacherName = new Map((teacherRows ?? []).map((t) => [String(t.id), String(t.name ?? "")]));
  const usedTeacherIds = [...new Set(classes.map((c) => c.teacherId))];
  const teachers: PickerTeacher[] = usedTeacherIds
    .filter((id) => id !== "")
    .map((id) => ({ id, name: teacherName.get(id) ?? "이름 없음" }))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  if (usedTeacherIds.includes("")) teachers.push({ id: "", name: "담당 없음" });

  // 고른 선생님·반·학생 — 주소에 없으면 학생이 있는 첫 반의 첫 학생
  const wantedClass = sp.class ?? null;
  const currentClass =
    (wantedClass !== null ? classes.find((c) => c.id === wantedClass) : null) ??
    classes.find((c) => c.students.some((s) => s.id === sp.student)) ??
    classes.find((c) => c.students.length > 0) ??
    classes[0] ??
    null;
  const classId = currentClass?.id ?? "";
  const teacherId =
    (sp.teacher !== undefined && teachers.some((t) => t.id === sp.teacher) ? sp.teacher : null) ??
    currentClass?.teacherId ??
    teachers[0]?.id ??
    "";
  const studentId =
    (sp.student && currentClass?.students.some((s) => s.id === sp.student) ? sp.student : null) ??
    currentClass?.students[0]?.id ??
    "";
  const row = studentId ? byId.get(studentId) : undefined;

  // 일정표 머리에 넣을 반·수업 시간 — 이미 읽은 반 목록에서 찾는다(따로 한 번 더 묻지 않음, 2026-12-16 속도)
  const clsRow = studentId
    ? (classRows ?? []).find((c) => (studentIdsByClass.get(String(c.id)) ?? []).includes(studentId))
    : undefined;
  const cls = (clsRow ?? null) as
    | { name?: string; weekdays?: number[] | null; start_time?: string | null; end_time?: string | null }
    | null;
  const classTime = cls ? classTimeLabel(cls) : null;

  // 한꺼번에 읽는다 — 학생을 바꿀 때마다 차례로 기다리던 것을 줄임(2026-12-16 「다른 학생으로 넘어갈 때 너무 느려」)
  const useEarly = early && early.id === studentId;
  const [plan, books, branding, cumulative, initialFacts] = await Promise.all([
    useEarly ? early.plan : studentId ? readPlan(studentId) : Promise.resolve(null),
    booksPromise,
    brandingPromise,
    // 2027 본수업 교재의 누적 테스트 범위 — 일정표 칸에 「누적 1~3」 꼬리표를 붙인다
    cumulativePromise,
    // 학생이 한 것(단어·듣기·강의) — 화면이 뜬 뒤 한 번 더 묻지 않게 같이 읽는다
    useEarly ? early.facts : studentId ? loadPlanFacts(admin, { studentId, year, month }).catch(() => null) : Promise.resolve(null),
  ]);
  const student: PlanStudent | null = row
    ? {
        id: String(row.id),
        name: String(row.name ?? ""),
        school: (row.school as string | null) ?? null,
        schoolGrade: (row.school_grade as string | null) ?? null,
        phone: (row.phone as string | null) ?? null,
        parentPhone: (row.parent_phone as string | null) ?? null,
        enrolledOn: (row.enrolled_on as string | null) ?? null,
        className: cls?.name ?? null,
        classTime,
      }
    : null;

  const link = (o: {
    teacherId?: string;
    classId?: string;
    studentId?: string;
    y?: number;
    m?: number;
  }) => {
    const q = new URLSearchParams({
      teacher: o.teacherId ?? teacherId,
      class: o.classId ?? classId,
      student: o.studentId ?? studentId,
      year: String(o.y ?? year),
      month: String(o.m ?? month),
    });
    return `${base}/study-plans?${q.toString()}`;
  };
  const prev = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
  const next = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageHeader title="학습일정표" />
        <div className="flex flex-wrap items-center gap-2">
          {/* L자 화일 첫 장 가로 표지 — 이름·학교·연락처·교재(선생님 2026-12-16) */}
          {studentId ? (
            <a
              href={`/api/study-plans/cover?students=${studentId}&y=${year}&m=${month}`}
              target="_blank"
              rel="noopener"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              표지 인쇄
            </a>
          ) : null}
          {currentClass && currentClass.students.length > 1 ? (
            <a
              href={`/api/study-plans/cover?students=${currentClass.students.map((s) => s.id).join(",")}&y=${year}&m=${month}`}
              target="_blank"
              rel="noopener"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              반 표지 인쇄 ({currentClass.students.length}명)
            </a>
          ) : null}
          {/* 반 학생 중 안 한 학생에게 차례로 카톡 — 듣기학습 현황 알림과 같은 창(선생님 2026-12-17) */}
          {currentClass && currentClass.students.length > 0 ? (
            <ClassNudgeButton
              key={currentClass.id}
              className={currentClass.name}
              students={currentClass.students.map((s) => ({ id: s.id, name: s.name }))}
              academyName={branding.name}
            />
          ) : null}
          <Link
            href={`${base}/textbooks`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            교재 목차
          </Link>
        </div>
      </div>

      <StudyPlanPicker
        teachers={teachers}
        classes={classes}
        selectedTeacherId={teacherId}
        selectedClassId={classId}
        selectedStudentId={studentId}
        href={(o) => link({ teacherId: o.teacherId, classId: o.classId, studentId: o.studentId })}
      />

      <div className="mb-4 flex items-center justify-end gap-1">
        <Link
          href={link({ y: prev.y, m: prev.m })}
          className="h-9 rounded-lg border border-slate-200 px-3 text-sm leading-9 text-slate-600 hover:bg-slate-50"
        >
          ‹ 지난달
        </Link>
        <span className="px-2 text-sm font-bold text-slate-900">
          {year}년 {month}월
        </span>
        <Link
          href={link({ y: next.y, m: next.m })}
          className="h-9 rounded-lg border border-slate-200 px-3 text-sm leading-9 text-slate-600 hover:bg-slate-50"
        >
          다음달 ›
        </Link>
      </div>

      {student ? (
        /*
         * 선생님 지적(2026-10-01): 8월·9월·10월로 넘겨도 아래 표가 안 바뀌었다.
         * 편집기는 받은 일정표로 처음 한 번만 칸을 채우고, 그 뒤로는 손으로 고친
         * 것이 날아가지 않게 제 안에 들고 있다. 그래서 달이 바뀌어도 첫 달 표가
         * 그대로 남아 있었다. 학생·달이 바뀌면 아예 새로 그리게 한다.
         */
        <StudyPlanEditor
          key={`${student.id}-${year}-${month}`}
          student={student}
          year={year}
          month={month}
          plan={plan}
          books={books}
          cumulative={cumulative}
          academyName={branding.name}
          initialFacts={plan ? initialFacts : null}
        />
      ) : (
        <p className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500">
          {classes.length === 0 ? "등록된 학생이 없어요." : "이 반에 학생이 없어요. 다른 반을 골라 주세요."}
        </p>
      )}
    </div>
  );
}
