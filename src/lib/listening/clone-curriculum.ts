/**
 * 듣기 교재는 더 이상 학원마다 복사하지 않는다(2026-12-22, migration 220).
 *
 * 예전엔 학원이 가입할 때 정수학원의 잠긴 듣기 세트 600개(문항·음성 조각)를 통째로 복사했다.
 * 19곳 × 600 = 듣기 자료의 95%가 사본이었고(사본은 배정·시험·받아쓰기 한 번도 안 씀),
 * 12-21 가입 두 곳이 1,200세트를 한꺼번에 복사한 날 DB 가 멈췄다(522).
 * 이제 모든 학원이 정수학원 원본을 함께 본다 — shared-curriculum.ts.
 *
 * 부르는 곳(가입·학원 만들기·교재 맞추기)은 그대로 두고, 여기서 아무것도 하지 않는다.
 */

export type CloneCurriculumResult = {
  sourceAcademyId: string;
  foldersCreated: number;
  setsCloned: number;
  setsSkipped: number;
  questionsCloned: number;
};

const NOTHING: Omit<CloneCurriculumResult, "sourceAcademyId"> = {
  foldersCreated: 0,
  setsCloned: 0,
  setsSkipped: 0,
  questionsCloned: 0,
};

export async function cloneListeningCurriculumToAcademy(opts: {
  targetAcademyId: string;
  ownerProfileId: string;
  sourceAcademyId?: string;
}): Promise<CloneCurriculumResult> {
  return { sourceAcademyId: opts.sourceAcademyId ?? "", ...NOTHING };
}

export async function syncListeningCurriculumToAllAcademies(
  fallbackOwnerProfileId: string
): Promise<Array<{ academyId: string; slug: string; result: CloneCurriculumResult }>> {
  void fallbackOwnerProfileId;
  return [];
}
