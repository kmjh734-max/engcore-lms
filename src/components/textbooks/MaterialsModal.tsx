"use client";

import { useEffect, useState } from "react";
import { unitMaterialsAction } from "@/app/admin/study-plans/actions";
import { answersForPicked } from "@/lib/textbooks/answer-pairs";
import type { CumulativeMaterial, UnitMaterial, UnitMaterials } from "@/lib/textbooks/materials";

/** 처음 열 때 고르는 자료: 학습지·테스트지·누적 테스트(본교재는 학생이 책을 갖고 있어 끔) */
const DEFAULT_ON = new Set(["worksheet", "test", "cumulative"]);

/**
 * 일정표 칸의 「자료」 — 그 칸에 고른 단원의 테스트지·학습지를 골라 PDF 하나로 뽑는다.
 * 정답·교사용은 학생용과 섞지 않고 따로 뽑는다.
 */
/** studentName: 학습일정표에서 열면 그 학생 이름을 파일 이름 앞에 붙인다(선생님 2026-12-14) */
export function MaterialsModal({ label, unitIds, onClose, studentName = "" }: { label: string; unitIds: string[]; onClose: () => void; studentName?: string }) {
  const [data, setData] = useState<{ bookTitle: string; units: UnitMaterials[]; cumulative: CumulativeMaterial[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [on, setOn] = useState<Set<string>>(new Set());
  const [copies, setCopies] = useState(1);

  useEffect(() => {
    let alive = true;
    void unitMaterialsAction({ unitIds }).then((r) => {
      if (!alive) return;
      if (!r.ok) return setErr(r.message);
      setData(r);
      const all = [...r.units.flatMap((u) => u.materials), ...r.cumulative];
      setOn(new Set(all.filter((m) => !m.isAnswer && DEFAULT_ON.has(m.kind)).map((m) => m.id)));
    });
    return () => {
      alive = false;
    };
  }, [unitIds]);

  const all: UnitMaterial[] = data ? [...data.units.flatMap((u) => u.materials), ...data.cumulative] : [];
  const student = all.filter((m) => !m.isAnswer && on.has(m.id));
  // 고른 자료의 정답만 — 고르지 않은 숙제·교재 정답은 붙이지 않는다(선생님 2026-12-23)
  const isPicked = (m: UnitMaterial) => on.has(m.id);
  const groups: UnitMaterial[][] = data ? [...data.units.map((u) => u.materials), data.cumulative] : [];
  const answers = groups.flatMap((g) => answersForPicked(g, isPicked));
  // 정답이 학습지 파일 안에 붙은 자료(천일문 「…+정답」) — 「정답」 단추로 그 쪽만 떼어 뽑는다(2026-12-17)
  const embedded = student.filter((m) => m.label.includes("정답"));
  // 「정답만」도 고른 것 기준, 아무것도 안 골랐으면 전부
  const answerOnlyList = student.length ? [...answers, ...embedded] : all.filter((m) => m.isAnswer || m.label.includes("정답"));
  const pages = student.reduce((a, m) => a + (m.pageCount ?? 0), 0) * copies;
  const toggle = (id: string) => setOn((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  function open(list: UnitMaterial[], name: string, n = 1, withAnswers: UnitMaterial[] = [], answersOnly = false) {
    if (list.length === 0) return;
    const q = new URLSearchParams({ ids: list.map((m) => m.id).join(","), copies: String(n), name: studentName.trim() ? `${studentName.trim()} ${name}` : name, student: studentName.trim() });
    if (answersOnly) q.set("only", "answers");
    // 학습지 뒤에 정답을 홀수 쪽부터 붙인다(선생님 2026-12-17)
    if (withAnswers.length) q.set("answers", withAnswers.map((m) => m.id).join(","));
    window.open(`/api/textbook-materials/pdf?${q.toString()}`, "_blank");
  }

  const eogudok = data?.units.filter((u) => u.appLink?.kind === "eogudok") ?? [];
  const name = `${data?.bookTitle ?? ""} ${data?.units.map((u) => u.code).join("·") ?? ""}`.trim();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <b className="text-slate-900">{label}{data ? ` · ${data.bookTitle}` : ""}</b>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="닫기">✕</button>
        </div>
        <div className="max-h-[65vh] space-y-3 overflow-y-auto p-5">
          {err ? <p className="text-sm text-rose-600">{err}</p> : null}
          {!data && !err ? <p className="text-sm text-slate-500">자료를 읽는 중…</p> : null}

          {data?.units.filter((u) => !u.appLink).map((u) => (
            <Group key={u.unitId} title={u.title}>
              {u.materials.filter((m) => !m.isAnswer).map((m) => (
                <Item key={m.id} m={m} on={on.has(m.id)} onToggle={() => toggle(m.id)} />
              ))}
              {u.materials.length === 0 ? <p className="px-3 py-2 text-xs text-slate-400">붙은 자료가 없어요.</p> : null}
            </Group>
          ))}

          {data?.cumulative.some((m) => !m.isAnswer) ? (
            <Group title="누적 테스트">
              {data.cumulative.filter((m) => !m.isAnswer).map((m) => (
                <Item key={m.id} m={m} on={on.has(m.id)} onToggle={() => toggle(m.id)} />
              ))}
            </Group>
          ) : null}

          {eogudok.length ? (
            <Group title={`어구독 ${eogudok[0]!.appLink!.grade} · ${eogudok.map((u) => u.code).join(", ")}`}>
              <div className="flex flex-wrap gap-2 px-3 py-2">
                {(() => {
                  const g = eogudok[0]!.appLink!.grade;
                  const weeks = eogudok.map((u) => u.appLink!.week).join(",");
                  return (
                    <>
                      <a className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-semibold leading-8 text-slate-600 hover:bg-slate-50" target="_blank" rel="noreferrer" href={`/api/eogudok/print?g=${g}&weeks=${weeks}&mode=student`}>학생용 주간지</a>
                      {eogudok.map((u) => (
                        <a key={u.unitId} className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-semibold leading-8 text-slate-600 hover:bg-slate-50" target="_blank" rel="noreferrer" href={`/api/eogudok/test?g=${g}&w=${u.appLink!.week}`}>{u.code} 주간 테스트</a>
                      ))}
                      <a className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-semibold leading-8 text-slate-600 hover:bg-slate-50" target="_blank" rel="noreferrer" href={`/api/eogudok/print?g=${g}&weeks=${weeks}&mode=answers`}>정답</a>
                    </>
                  );
                })()}
              </div>
            </Group>
          ) : null}

          {data && all.length ? (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              부수
              <input type="number" min={1} max={40} value={copies} onChange={(e) => setCopies(Math.min(40, Math.max(1, Number(e.target.value) || 1)))} className="ui-input h-8 w-16 text-sm" />
              <span className="text-xs text-slate-400">고른 자료의 정답만 뒤에 홀수 쪽부터 붙어요. 정답만 따로 뽑으려면 「정답만」.</span>
            </label>
          ) : null}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="mr-auto text-xs text-slate-500">{student.length ? `고른 것 ${student.length}개 · ${pages}쪽` : ""}</span>
          <button type="button" disabled={answerOnlyList.length === 0} onClick={() => open(answerOnlyList, `${name} 정답`, 1, [], true)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 disabled:opacity-40">
            정답만 {answerOnlyList.length ? answerOnlyList.length : ""}
          </button>
          <button type="button" disabled={student.length === 0} onClick={() => open(student, name, copies, answers)} className="h-9 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white disabled:opacity-40">
            인쇄 / PDF
          </button>
        </div>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <div className="border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-800">{title}</div>
      <div className="divide-y divide-slate-100">{children}</div>
    </div>
  );
}

function Item({ m, on, onToggle }: { m: UnitMaterial; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm hover:bg-slate-50">
      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] text-white ${on ? "border-brand-600 bg-brand-600" : "border-slate-400"}`}>{on ? "✓" : ""}</span>
      <span className="text-slate-800">{m.label}</span>
      <span className="ml-auto text-xs text-slate-400">{m.pageCount ? `${m.pageCount}쪽` : ""}</span>
    </button>
  );
}
