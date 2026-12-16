import type { SupabaseClient } from "@supabase/supabase-js";
import { sortPlanAreas } from "@/lib/study-plan/plan-match";
import { weekdayLabel } from "@/lib/study-plan/weekday-dates";

/**
 * 학생 L자 화일 첫 장에 끼우는 가로 표지 — 이름·학교·연락처·하는 교재.
 * 선생님 요청(2026-12-16): 「학생 구분용 표지, 일정표까지는 필요 없고 이름·학교·전화번호·하는 교재 정도」,
 * 시안 뒤 「가로 표지였으면 좋겠고 학습일정표에서 뽑을 수 있으면」.
 * 인쇄물이라 파란색은 쓰지 않는다(검정·회색·빨강).
 */
export interface CoverStudent {
  name: string;
  school: string;
  grade: string;
  phone: string;
  parentPhone: string;
  className: string;
  classTime: string;
  teacher: string;
  since: string;
  books: { area: string; book: string }[];
}

const hhmm = (t: unknown) => (t ? String(t).slice(0, 5) : "");

/** 학생들 표지 정보 — 교재는 그 달 일정표(없으면 가장 최근 일정표)의 영역·교재명 */
export async function loadCoverStudents(
  admin: SupabaseClient,
  input: { academyId: string; studentIds: string[]; year: number; month: number },
): Promise<CoverStudent[]> {
  const ids = [...new Set(input.studentIds)].slice(0, 200);
  if (ids.length === 0) return [];
  const { data: people } = await admin
    .from("profiles")
    .select("id, name, school, school_grade, phone, parent_phone, enrolled_on, created_at")
    .in("id", ids)
    .eq("academy_id", input.academyId)
    .eq("role", "student");
  const byId = new Map((people ?? []).map((p) => [String(p.id), p]));

  const [{ data: members }, { data: plans }] = await Promise.all([
    admin.from("class_students").select("student_id, class:classes(name, weekdays, start_time, end_time, teacher_id)").in("student_id", ids),
    admin.from("study_plans").select("id, student_id, year, month").in("student_id", ids).order("year", { ascending: false }).order("month", { ascending: false }),
  ]);
  type Cls = { name: string | null; weekdays: number[] | null; start_time: string | null; end_time: string | null; teacher_id: string | null };
  const classOf = new Map<string, Cls>();
  for (const m of (members ?? []) as unknown as { student_id: string; class: Cls | Cls[] | null }[]) {
    const c = Array.isArray(m.class) ? m.class[0] : m.class;
    if (c && !classOf.has(String(m.student_id))) classOf.set(String(m.student_id), c);
  }
  const teacherIds = [...new Set([...classOf.values()].map((c) => c.teacher_id).filter((t): t is string => Boolean(t)))];
  const { data: teachers } = teacherIds.length
    ? await admin.from("profiles").select("id, name").in("id", teacherIds)
    : { data: [] as { id: string; name: string }[] };
  const teacherName = new Map((teachers ?? []).map((t) => [String(t.id), String(t.name ?? "")]));

  // 학생마다 그 달 일정표, 없으면 가장 최근 것
  const planOf = new Map<string, string>();
  for (const p of plans ?? []) {
    const sid = String(p.student_id);
    if (Number(p.year) === input.year && Number(p.month) === input.month) planOf.set(sid, String(p.id));
  }
  for (const p of plans ?? []) if (!planOf.has(String(p.student_id))) planOf.set(String(p.student_id), String(p.id));
  const planIds = [...new Set(planOf.values())];
  const { data: rows } = planIds.length
    ? await admin.from("study_plan_rows").select("plan_id, area, textbook, order_index").in("plan_id", planIds).limit(5000)
    : { data: [] as { plan_id: string; area: string; textbook: string; order_index: number }[] };

  return ids
    .map((id) => byId.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map((p) => {
      const sid = String(p.id);
      const c = classOf.get(sid);
      const days = weekdayLabel(c?.weekdays);
      const time = c ? `${c.name?.includes(days) ? "" : days ? `${days} ` : ""}${hhmm(c.start_time)}${c.end_time ? `~${hhmm(c.end_time)}` : ""}`.trim() : "";
      const mine = (rows ?? [])
        .filter((r) => String(r.plan_id) === planOf.get(sid))
        .map((r) => ({ area: String(r.area ?? ""), textbook: String(r.textbook ?? "").trim(), orderIndex: Number(r.order_index ?? 0) }));
      const books = sortPlanAreas(mine)
        .map((area) => ({ area, book: mine.find((r) => r.area === area && r.textbook)?.textbook ?? "" }))
        .filter((b) => b.book);
      return {
        name: String(p.name ?? ""),
        school: String(p.school ?? ""),
        grade: String(p.school_grade ?? ""),
        phone: String(p.phone ?? ""),
        parentPhone: String(p.parent_phone ?? ""),
        className: String(c?.name ?? ""),
        classTime: time,
        teacher: c?.teacher_id ? (teacherName.get(c.teacher_id) ?? "") : "",
        since: String(p.enrolled_on ?? p.created_at ?? "").slice(0, 10).replace(/-/g, "."),
        books,
      };
    });
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 가로 A4 표지 HTML — 학생 한 명에 한 장 */
export function buildCoverHtml(students: CoverStudent[], opts: { logoUrl: string; academyName: string }): string {
  // 같은 사이트에서 내는 HTML 이라 글꼴·로고는 상대 주소로 — 서버가 아는 주소(개발 서버는 0.0.0.0)를 쓰면 못 불러온다
  const font = (f: string) => `/fonts/print/${f}`;
  const logo = opts.logoUrl;
  const rows = (list: [string, string][]) =>
    list.map(([k, v]) => `<tr><td class="k">${esc(k)}</td><td>${v ? esc(v) : "-"}</td></tr>`).join("");
  const page = (s: CoverStudent) => `<section class="page">
  <div class="left">
    <div class="brand">${logo ? `<img src="${esc(logo)}" alt="">` : `<b>${esc(opts.academyName)}</b>`}</div>
    <div class="who">
      <div class="name${s.name.length > 4 ? " long" : ""}">${esc(s.name)}</div>
      <div class="rule"></div>
      <div class="school">${esc([s.school, s.grade].filter(Boolean).join(" "))}</div>
      <div class="cls">${esc([s.className, s.classTime].filter(Boolean).join(" · "))}</div>
    </div>
    <div class="foot">${esc(opts.academyName)} 영어과 · 학습 파일</div>
  </div>
  <div class="right">
    <p class="label">학생 정보</p>
    <table>${rows([
      ["담당 선생님", s.teacher],
      ["학생 연락처", s.phone],
      ["학부모 연락처", s.parentPhone],
      ["입학", s.since],
    ])}</table>
    <p class="label">수업 교재</p>
    <table class="books">${s.books.length ? s.books.map((b) => `<tr><td class="k">${esc(b.area)}</td><td>${esc(b.book)}</td></tr>`).join("") : `<tr><td class="k">-</td><td>-</td></tr>`}</table>
  </div>
</section>`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>학생 표지</title><style>
@font-face{font-family:N;src:url(${font("NotoSansKR-400.woff2")});font-weight:400}
@font-face{font-family:N;src:url(${font("NotoSansKR-500.woff2")});font-weight:500}
@font-face{font-family:N;src:url(${font("NotoSansKR-700.woff2")});font-weight:700}
@font-face{font-family:N;src:url(${font("NotoSansKR-900.woff2")});font-weight:900}
@page{size:A4 landscape;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#e5e5e5}
body{font-family:N,"Malgun Gothic",sans-serif;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.bar{position:sticky;top:0;display:flex;gap:8px;align-items:center;justify-content:center;padding:10px;background:#fff;border-bottom:1px solid #ccc;font-size:14px}
.bar button{font:inherit;font-weight:700;padding:6px 16px;border:1px solid #111;background:#111;color:#fff;border-radius:6px;cursor:pointer}
.page{width:297mm;height:210mm;margin:8mm auto;background:#fff;display:flex;overflow:hidden;break-after:page}
.page:last-child{break-after:auto}
.left{width:128mm;padding:16mm 12mm 13mm 18mm;display:flex;flex-direction:column;border-right:.4mm solid #111}
.brand img{height:13mm}
.brand b{font-size:15pt}
.who{margin-top:auto;margin-bottom:auto}
.name{font-size:64pt;font-weight:900;letter-spacing:.05em;line-height:1.05;word-break:keep-all}
.name.long{font-size:46pt}
.rule{width:24mm;height:1.3mm;background:#c8102e;margin:8mm 0 7mm}
.school{font-size:21pt;font-weight:700}
.cls{margin-top:2.5mm;font-size:13pt;color:#555}
.foot{font-size:9pt;color:#888;letter-spacing:.05em}
.right{flex:1;padding:18mm 18mm 13mm 14mm}
.label{font-size:10pt;color:#666;letter-spacing:.25em;font-weight:500;padding-bottom:2mm;border-bottom:.6mm solid #111}
.label+table{margin-bottom:9mm}
table{border-collapse:collapse;width:100%}
td{padding:3.3mm 0;border-bottom:.3mm solid #ddd;font-size:13pt;vertical-align:top}
td.k{width:36mm;color:#777;font-size:11pt;padding-top:3.8mm}
.books td{font-size:14pt;font-weight:500}
.books td.k{color:#111;font-weight:700;font-size:12pt}
@media print{html,body{background:#fff}.bar{display:none}.page{margin:0}}
</style></head><body>
<div class="bar">학생 표지 ${students.length}장 · 가로 A4 <button onclick="window.print()">인쇄</button></div>
${students.map(page).join("\n")}
<script>document.fonts.ready.then(function(){setTimeout(function(){window.print()},300)})</script>
</body></html>`;
}
