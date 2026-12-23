import type { UnitMaterial } from "@/lib/textbooks/materials";

/**
 * 고른 자료의 정답만 고른다 — 「Unit 1 Biweekly Test」만 골랐는데 그날 숙제 정답까지 붙던 것(선생님 2026-12-23).
 * group: 한 단원(또는 한 교재의 누적 테스트)의 자료 모두. 정답 이름은 「자료 이름 + 정답」이라 이름으로 짝을 찾고,
 * 이름만으로 짝을 모르는 정답(「정답」·「교사용(정답·해설)」)은 그 단원에서 하나라도 골랐을 때 붙인다.
 */
export function answersForPicked(group: UnitMaterial[], isPicked: (m: UnitMaterial) => boolean): UnitMaterial[] {
  const papers = group.filter((m) => !m.isAnswer);
  const picked = papers.filter(isPicked);
  if (picked.length === 0) return [];
  return group.filter((a) => {
    if (!a.isAnswer) return false;
    const stem = a.label.replace(/\s*정답$/, "").trim();
    const own = papers.filter((m) => m.label.trim() === stem);
    return own.length > 0 ? own.some(isPicked) : true;
  });
}
