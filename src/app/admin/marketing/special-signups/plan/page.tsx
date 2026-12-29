import Link from "next/link";
import { notFound } from "next/navigation";
import { SpecialPlanEditor } from "@/components/special-signup/SpecialPlanEditor";
import { PageHeader } from "@/components/ui/PageHeader";
import { getSignupStaff } from "@/lib/special-signup/access";
import { loadPlans } from "@/lib/special-signup/plan-server";
import { listStudents } from "@/lib/special-signup/server";

export const dynamic = "force-dynamic";

export default async function SpecialPlanPage({ searchParams }: { searchParams: Promise<{ id?: string; p?: string }> }) {
  const [staff, sp] = await Promise.all([getSignupStaff(), searchParams]);
  if (!staff || !/^[0-9a-f-]{36}$/.test(sp.id ?? "")) notFound();
  const [[plan], students] = await Promise.all([loadPlans(staff.academyId, sp.p === "word" ? "word" : "winter", [sp.id!]), listStudents(staff.academyId)]);
  if (!plan) notFound();
  return (
    <div className="p-4 sm:p-6">
      <Link href="/admin/marketing/special-signups" className="text-sm font-semibold text-brand-700 hover:underline">특강 신청으로</Link>
      <PageHeader title={`${plan.name} · ${plan.title} 학습일정표`} description={[plan.grade, plan.book].filter(Boolean).join(" · ")} />
      <SpecialPlanEditor plan={plan} students={students} />
    </div>
  );
}
