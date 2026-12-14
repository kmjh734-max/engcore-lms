import { StudyPlansScreen, type StudyPlansSearchParams } from "@/components/study-plan/StudyPlansScreen";

export default function StudyPlansPage({ searchParams }: { searchParams: StudyPlansSearchParams }) {
  return <StudyPlansScreen searchParams={searchParams} base="/admin" />;
}
