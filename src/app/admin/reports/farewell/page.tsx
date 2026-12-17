import { FarewellWorkspace } from "@/components/reports/FarewellWorkspace";
import { getAcademyBrandingForCurrentUser } from "@/lib/tenant/academy-branding";

/** 그만두는 학생 마무리 안내 — 관리자만(관리 화면 레이아웃이 관리자만 들인다) */
export default async function AdminFarewellPage() {
  const branding = await getAcademyBrandingForCurrentUser();
  return <FarewellWorkspace academyName={branding.name} logoSrc={branding.logoUrl} />;
}
