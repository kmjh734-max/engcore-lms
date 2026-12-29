import { getDiagStaff, type DiagStaff } from "@/lib/vocab-diagnostic/access";
import { signupAcademyId } from "./server";

/** 특강 신청은 마케팅 메뉴를 켠 학원 가운데 신청을 받는 학원(정수학원)의 관리자만 본다. */
export async function getSignupStaff(): Promise<DiagStaff | null> {
  const staff = await getDiagStaff();
  return staff && staff.academyId === (await signupAcademyId()) ? staff : null;
}

export async function requireSignupStaff(): Promise<DiagStaff> {
  const staff = await getSignupStaff();
  if (!staff) throw new Error("특강 신청을 볼 수 있는 권한이 없습니다.");
  return staff;
}
