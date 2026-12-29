import { notFound } from "next/navigation";
import { SpecialSignupAdmin } from "@/components/special-signup/SpecialSignupAdmin";
import { PageHeader } from "@/components/ui/PageHeader";
import { getSignupStaff } from "@/lib/special-signup/access";
import { listSignups, listStudents, loadSettings } from "@/lib/special-signup/server";
import { listSmsLogs, loadWorker } from "@/lib/special-signup/sms";
import { SmsPanel } from "@/components/special-signup/SmsPanel";
import { SEASON_TITLE } from "@/lib/special-signup/types";

export const dynamic = "force-dynamic";

export default async function SpecialSignupsPage() {
  const staff = await getSignupStaff();
  if (!staff) notFound();
  const [rows, settings, students, logs, worker] = await Promise.all([listSignups(staff.academyId), loadSettings(staff.academyId), listStudents(staff.academyId), listSmsLogs(staff.academyId), loadWorker(staff.academyId)]);
  return (
    <div className="p-4 sm:p-6">
      <PageHeader title="특강 신청" description={`${SEASON_TITLE} 신청을 링크와 QR로 받고, 들어온 신청을 여기서 확인합니다.`} />
      <SpecialSignupAdmin rows={rows} students={students} isOpen={settings.isOpen} closed={settings.closed} />
      <div className="mt-4">
        <SmsPanel rows={rows} students={students} logs={logs} worker={worker} />
      </div>
    </div>
  );
}
