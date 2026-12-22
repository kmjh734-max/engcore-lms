import type { SupabaseClient } from "@supabase/supabase-js";
import {
  listListeningSetFolders,
  type ListeningSetFolderRow,
} from "@/lib/listening/folder-access";
import type { UserRole } from "@/types/database";
import { sharedCurriculumAcademyFor } from "@/lib/listening/shared-curriculum";

export interface ListeningSetListItem {
  id: string;
  title: string;
  is_published: boolean;
  created_at: string;
  folder_id: string | null;
  order_index: number;
  is_locked?: boolean;
  description?: string | null;
  grade_level?: string | null;
  dictation_enabled?: boolean | null;
  dictation_pass_score?: number | null;
}

export type ListeningSetFolderItem = ListeningSetFolderRow;

const BASE_COLUMNS =
  "id, title, is_published, created_at, folder_id, order_index, description, grade_level, dictation_enabled, dictation_pass_score";

export async function loadListeningPageData(
  supabase: SupabaseClient,
  role: UserRole,
  viewerId: string,
  /**
   * 관리자 RLS 는 자기 학원 세트만 보여 준다. 학원을 직접 걸면 같은 행을
   * 학원 색인으로 읽어, 다른 학원 행마다 권한 함수를 돌리지 않는다.
   */
  academyId?: string | null,
  /** 학원 전부를 보는 선생님(정수학원) — 학원 세트를 모두 본다 */
  wholeAcademy = false
) {
  const buildSetsQuery = (columns: string) => {
    let query = supabase
      .from("listening_sets")
      .select(columns)
      .order("order_index", { ascending: true })
      .order("created_at", { ascending: false })
      // 학년마다 50회를 넘기면 300세트를 넘는다. 200에서 끊으면 학년당 33회쯤에서
      // 목록이 잘리므로 PostgREST 한 번에 주는 최대치까지 받는다.
      .limit(1000);
    if (role === "teacher") {
      // 본인 세트 + 커리큘럼 잠금 세트(description 마커; is_locked 컬럼 있으면 RLS로도 허용)
      // 학원을 직접 걸어야 학원 색인으로 읽는다 — 안 걸면 RLS 가 모든 행을 훑어 3~4초 걸렸다(12-14)
      if (academyId) query = query.eq("academy_id", academyId);
      if (!wholeAcademy) {
        query = query.or(
          `teacher_id.eq.${viewerId},description.ilike.%curriculum_locked%`
        );
      }
    } else if (role === "admin" && academyId) {
      query = query.eq("academy_id", academyId);
    }
    return query;
  };

  const loadSets = async (): Promise<ListeningSetListItem[]> => {
    const withLock = await buildSetsQuery(`${BASE_COLUMNS}, is_locked`);
    if (!withLock.error) {
      return (withLock.data ?? []) as unknown as ListeningSetListItem[];
    }
    // is_locked 컬럼이 없는 환경
    const fallback = await buildSetsQuery(BASE_COLUMNS);
    return (fallback.data ?? []) as unknown as ListeningSetListItem[];
  };

  /*
   * 정수학원이 아닌 학원은 정수학원 교재(잠긴 세트)를 함께 본다 — 예전엔 가입 때 600세트를 복사했다(2026-12-22).
   * RLS(migration 220)가 선생님·관리자에게 그 세트와 폴더를 읽게 해 준다.
   */
  const loadShared = async (): Promise<{ sets: ListeningSetListItem[]; folders: ListeningSetFolderRow[] }> => {
    const templateId = await sharedCurriculumAcademyFor(academyId);
    if (!templateId) return { sets: [], folders: [] };
    const { data: sharedSets } = await supabase
      .from("listening_sets")
      .select(`${BASE_COLUMNS}, is_locked`)
      .eq("academy_id", templateId)
      .eq("is_locked", true)
      .order("order_index", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(1000);
    const setsList = (sharedSets ?? []) as unknown as ListeningSetListItem[];
    const folderIds = [...new Set(setsList.map((s) => s.folder_id).filter(Boolean))] as string[];
    if (folderIds.length === 0) return { sets: setsList, folders: [] };
    const { data: sharedFolders } = await supabase
      .from("listening_set_folders")
      .select("id, name, description, parent_id, teacher_id, created_by, order_index, created_at, updated_at")
      .in("id", folderIds)
      .order("order_index", { ascending: true })
      .order("name", { ascending: true });
    return { sets: setsList, folders: (sharedFolders ?? []) as ListeningSetFolderRow[] };
  };

  const [ownFolders, ownSets, shared] = await Promise.all([
    listListeningSetFolders(supabase, role, viewerId, academyId).catch(
      () => [] as ListeningSetFolderRow[]
    ),
    loadSets(),
    loadShared().catch(() => ({ sets: [] as ListeningSetListItem[], folders: [] as ListeningSetFolderRow[] })),
  ]);
  // 함께 보는 교재를 앞에(예전 사본도 「학원 교재」 칸 맨 위였다). 같은 id 는 한 번만.
  const seenSet = new Set(shared.sets.map((s) => s.id));
  const sets = [...shared.sets, ...ownSets.filter((s) => !seenSet.has(s.id))];
  const seenFolder = new Set(shared.folders.map((f) => f.id));
  const folders = [...shared.folders, ...ownFolders.filter((f) => !seenFolder.has(f.id))];

  const setList = sets.map((s) => ({
    ...s,
    is_locked:
      s.is_locked === true ||
      (s.description ?? "").includes("curriculum_locked"),
  }));

  return { sets: setList, folders };
}
