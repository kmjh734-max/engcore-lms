import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpecialSignupForm } from "@/components/special-signup/SpecialSignupForm";
import { loadSettings, signupAcademyId } from "@/lib/special-signup/server";
import { SEASON, SEASON_TITLE } from "@/lib/special-signup/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `정수학원 ${SEASON_TITLE} 신청`,
  robots: { index: false, follow: false },
  openGraph: { title: `정수학원 ${SEASON_TITLE} 신청`, description: "윈터스쿨 · 모의고사 특강 · 단어특강 · 진로진학특강" },
};

export default async function SpecialSignupPage({ params }: { params: Promise<{ season: string }> }) {
  if ((await params).season !== SEASON) notFound();
  const academyId = await signupAcademyId();
  if (!academyId) notFound();
  const settings = await loadSettings(academyId);
  return <SpecialSignupForm isOpen={settings.isOpen} closed={settings.closed} />;
}
