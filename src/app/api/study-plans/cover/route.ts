import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { isStudyPlanEnabled } from "@/lib/study-plan/access";
import { buildCoverHtml, loadCoverStudents } from "@/lib/study-plan/cover";
import { getAcademyBrandingForCurrentUser } from "@/lib/tenant/academy-branding";

/**
 * 학생 L자 화일 가로 표지 — ?students=id,id&y=2026&m=12
 * 학습일정표 화면의 「표지 인쇄」·「반 표지 인쇄」에서 새 창으로 연다(2026-12-16).
 * 앱 화면 인쇄 규칙(globals.css 의 숨김)을 안 타게 따로 된 HTML 로 낸다.
 */
export async function GET(req: Request) {
  const profile = await getCurrentProfile();
  if (!profile?.academy_id || !["admin", "teacher"].includes(profile.role)) return new NextResponse("not found", { status: 404 });
  if (!(await isStudyPlanEnabled(profile.academy_id))) return new NextResponse("not found", { status: 404 });
  const u = new URL(req.url);
  const ids = (u.searchParams.get("students") ?? "").split(",").map((s) => s.trim()).filter((s) => /^[0-9a-f-]{36}$/i.test(s));
  if (ids.length === 0) return new NextResponse("학생을 골라 주세요.", { status: 400 });
  const year = Number(u.searchParams.get("y")) || new Date().getFullYear();
  const month = Number(u.searchParams.get("m")) || new Date().getMonth() + 1;

  const [students, branding] = await Promise.all([
    loadCoverStudents(createAdminClient(), { academyId: profile.academy_id, studentIds: ids, year, month }),
    getAcademyBrandingForCurrentUser(),
  ]);
  if (students.length === 0) return new NextResponse("우리 학원 학생이 아니에요.", { status: 404 });
  const html = buildCoverHtml(students, { logoUrl: branding.logoUrl, academyName: branding.name });
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" } });
}
