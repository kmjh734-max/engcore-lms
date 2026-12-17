import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/get-profile";
import { ButtonLink } from "@/components/ui/Button";
import { ReportWorkspace } from "@/components/reports/ReportWorkspace";
import { loadLastReportShares } from "@/lib/reports/last-shared";
import { listReportClasses, listReportStudents } from "@/lib/reports/list-students";
import { getAcademyBrandingForCurrentUser } from "@/lib/tenant/academy-branding";

export default async function AdminReportsPage() {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const [classes, students, branding] = await Promise.all([
    listReportClasses(supabase, "admin", profile!.id),
    listReportStudents(supabase, "admin", profile!.id, {}),
    getAcademyBrandingForCurrentUser(),
  ]);
  const lastShared = await loadLastReportShares(students.map((s) => s.id));

  return (
    <ReportWorkspace
      initialClasses={classes}
      initialStudents={students}
      initialLastShared={lastShared}
      academyName={branding.name}
      logoSrc={branding.logoUrl}
      extraAction={
        <ButtonLink href="/admin/reports/farewell" variant="secondary" size="sm">
          그만두는 학생 마무리 안내
        </ButtonLink>
      }
    />
  );
}
