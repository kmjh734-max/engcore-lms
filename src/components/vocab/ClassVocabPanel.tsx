"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AssignedList } from "@/components/accounts/AssignedList";
import { removeStudentVocabSets } from "@/lib/accounts/student-assignment-actions";
import type { StudentDetailAssignment } from "@/lib/accounts/student-detail";
import { Button } from "@/components/ui/Button";
import { VocabAssignModal } from "@/components/vocab/VocabAssignModal";
import type { VocabRole } from "@/lib/vocab/module-types";

export interface VocabSetOption {
  id: string;
  title: string;
  folder_name: string | null;
}

export interface ClassStudentVocabRow {
  student_id: string;
  name: string;
  assignments: StudentDetailAssignment[];
}

interface ClassVocabPanelProps {
  classId: string;
  /** 배정 창을 여기서도 연다 (선생님 요청 2026-09-28: 반 상세에서도 배정하게) */
  role?: VocabRole;
  students: ClassStudentVocabRow[];
  setOptions: VocabSetOption[];
  onAssign: (
    classId: string,
    studentId: string,
    setId: string
  ) => Promise<{ ok: boolean; message: string }>;
}

export function ClassVocabPanel({
  classId,
  role = "admin",
  students,
  setOptions,
  onAssign,
}: ClassVocabPanelProps) {
  const router = useRouter();
  /** 배정 창을 어디에 대고 여는지 — 반 전체인지, 학생 한 명인지 */
  const [assignTo, setAssignTo] = useState<{ kind: "class" } | { kind: "student"; id: string } | null>(null);
  const [studentId, setStudentId] = useState("");
  const [setId, setSetId] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const selectedStudent = students.find((s) => s.student_id === studentId);
  const assignedSetIds = new Set(
    selectedStudent?.assignments.map((a) => a.setId) ?? []
  );
  const availableSets = setOptions.filter((s) => !assignedSetIds.has(s.id));

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!studentId || !setId) return;
    setLoading(true);
    setMessage(null);
    try {
      const result = await onAssign(classId, studentId, setId);
      setMessage(result.message);
      if (result.ok) {
        setSetId("");
        router.refresh();
      }
    } catch {
      setMessage("배정하지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRemove(student: ClassStudentVocabRow, keys: string[]) {
    const r = await removeStudentVocabSets(student.student_id, keys);
    setMessage(r.ok ? `${student.name} 학생에게서 단어장 ${keys.length}개를 뺐어요.` : r.message);
    if (r.ok) router.refresh();
    return r.ok;
  }

  if (students.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        반에 등록된 학생이 없습니다. 학생 관리에서 먼저 학생을 추가하세요.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-sm text-slate-600">
          배정된 단어장만 그 학생의 단어학습에 보여요. 아래 학생 이름 옆에서 그 학생만 골라
          배정할 수도 있어요.
        </p>
        <Button type="button" onClick={() => setAssignTo({ kind: "class" })}>
          이 반에 배정하기
        </Button>
      </div>

      <form
        onSubmit={handleAssign}
        className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
      >
        <div className="min-w-[140px] flex-1">
          <label className="ui-label">학생</label>
          <select
            className="ui-select"
            value={studentId}
            onChange={(e) => {
              setStudentId(e.target.value);
              setSetId("");
            }}
            required
          >
            <option value="">학생 선택</option>
            {students.map((s) => (
              <option key={s.student_id} value={s.student_id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[180px] flex-[2]">
          <label className="ui-label">단어장</label>
          <select
            className="ui-select"
            value={setId}
            onChange={(e) => setSetId(e.target.value)}
            required
            disabled={!studentId}
          >
            <option value="">단어장 선택</option>
            {availableSets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.folder_name ? `[${s.folder_name}] ` : ""}
                {s.title}
              </option>
            ))}
          </select>
        </div>
        <Button
          type="submit"
          disabled={
            loading || !studentId || !setId || availableSets.length === 0
          }
        >
          {loading ? "배정 중..." : "배정"}
        </Button>
      </form>

      {studentId && availableSets.length === 0 && setOptions.length > 0 && (
        <p className="text-sm text-amber-700">
          선택한 학생에게 배정 가능한 단어장이 없습니다.
        </p>
      )}

      {setOptions.length === 0 && (
        <p className="text-sm text-slate-500">
          단어학습 → 세트에서 단어장을 먼저 만들어 주세요.
        </p>
      )}

      {message && (
        <p className="text-sm text-slate-600" role="status">
          {message}
        </p>
      )}

      <div className="space-y-3">
        {students.map((student) => (
          <div
            key={student.student_id}
            className="rounded-lg border border-slate-200 bg-white px-4 py-3"
          >
            <AssignedList
              title={student.name}
              items={student.assignments}
              emptyText="배정된 단어장 없음"
              classRemovable
              removeWarning="이 학생에게서만 빠지고, 같은 반 다른 학생은 그대로예요. 단어 학습 기록도 남아요."
              onRemove={(keys) => handleRemove(student, keys)}
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setAssignTo({ kind: "student", id: student.student_id })}
                >
                  이 학생에게 배정
                </Button>
              }
            />
          </div>
        ))}
      </div>

      <VocabAssignModal
        open={assignTo !== null}
        onClose={() => setAssignTo(null)}
        role={role}
        setIds={[]}
        presetClassId={assignTo?.kind === "class" ? classId : undefined}
        presetStudentId={assignTo?.kind === "student" ? assignTo.id : undefined}
        onChanged={() => router.refresh()}
      />
    </div>
  );
}
