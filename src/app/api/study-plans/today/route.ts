import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { isStudyPlanEnabled } from "@/lib/study-plan/access";
import { loadStudentTodayStatus } from "@/lib/study-plan/today-status";

/**
 * 학습일정표 「오늘 학습 현황」 — ?student=id
 * 서버 함수(server action)로 부르면 도는 동안 다른 화면으로 넘어가는 것이 그 뒤에 줄을 서서
 * 학생 바꾸기·메뉴 누르기가 몇 초씩 걸렸다 — 보통 주소로 읽게 옮김(선생님 2026-12-17 「이동 시간이 오래 걸려」).
 */
export async function GET(req: Request) {
  const profile = await getCurrentProfile();
  if (!profile?.academy_id || !["admin", "teacher"].includes(profile.role)) return NextResponse.json({ ok: false, message: "권한이 없어요." }, { status: 403 });
  if (!(await isStudyPlanEnabled(profile.academy_id))) return NextResponse.json({ ok: false, message: "권한이 없어요." }, { status: 403 });
  const studentId = new URL(req.url).searchParams.get("student") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(studentId)) return NextResponse.json({ ok: false, message: "학생을 골라 주세요." }, { status: 400 });
  const admin = createAdminClient();
  const { data: student } = await admin.from("profiles").select("id, academy_id").eq("id", studentId).maybeSingle();
  if (!student || student.academy_id !== profile.academy_id) {
    return NextResponse.json({ ok: false, message: "우리 학원 학생이 아니에요." }, { status: 404 });
  }
  try {
    // 진도표 칸이 이미 다루는 영역은 건너뛴다(?skip=listening,vocab)
    const skip = new Set((new URL(req.url).searchParams.get("skip") ?? "").split(","));
    const kinds = (["vocab", "listening", "course"] as const).filter((k) => !skip.has(k));
    const status = await loadStudentTodayStatus(admin, studentId, undefined, kinds);
    return NextResponse.json({ ok: true, status }, { headers: { "cache-control": "private, no-store" } });
  } catch (e) {
    return NextResponse.json({ ok: false, message: e instanceof Error ? e.message : "오늘 현황을 읽지 못했어요." });
  }
}
