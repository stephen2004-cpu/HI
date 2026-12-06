import { Target, ChartNoAxesColumnIncreasing } from 'lucide-react';
import { useState, useEffect } from 'react';
import type { Task } from '../tasks';
import { checklistContent, type ChecklistStep } from '../checklist';
import { Checklist } from './TaskSetup';
import TaskScopeChoice from './TaskScopeChoice';
import type { Snapshot } from '../engine';
import { reasons, totals, type Review } from '../performance';

export default function FocusDetails({
  task,
  change,
  saveChecklistScope,
  snapshot,
  blockId,
  reviews,
  reviewError,
  saveReview,
}: {
  task: Task;
  change: (p: Partial<Task>) => boolean;
  saveChecklistScope: (
    baseline: Task,
    checklist: ChecklistStep[],
    scope: 'single' | 'all',
  ) => boolean;
  snapshot: Snapshot;
  blockId?: string;
  reviews: Review[];
  reviewError: boolean;
  saveReview: (r: Review) => boolean;
}) {
  const records = snapshot.history.filter((r) => r.taskId === task.id),
    latest = records.find(
      (r) => r.focusRunId && r.focusRunId !== snapshot.run?.focusRunId,
    );
  const [reason, setReason] = useState(''),
    [comment, setComment] = useState(''),
    [expectedMet, setExpectedMet] = useState(false),
    [message, setMessage] = useState('');
  const [checklistDraft, setChecklistDraft] = useState<{
    baseline: Task;
    steps: ChecklistStep[];
  } | null>(null);
  const habitDate = task.habitId ? task.habitDate : undefined;
  const recurring = !!(task.repeatSeriesId || habitDate);
  const updateChecklist = (patch: Partial<Task>) => {
    if (!recurring || !patch.checklist) return change(patch);
    const previous = checklistDraft?.steps ?? task.checklist ?? [];
    if (
      !checklistDraft &&
      checklistContent(previous) === checklistContent(patch.checklist)
    )
      return change(patch);
    setChecklistDraft({
      baseline: checklistDraft?.baseline ?? task,
      steps: patch.checklist,
    });
    return true;
  };
  const saveChecklist = (scope: 'single' | 'all') => {
    if (
      checklistDraft &&
      saveChecklistScope(checklistDraft.baseline, checklistDraft.steps, scope)
    )
      setChecklistDraft(null);
  };
  useEffect(() => {
    const existing = reviews.find((r) => r.runId === latest?.focusRunId);
    setReason(existing?.reason ?? '');
    setComment(existing?.comment ?? '');
    setExpectedMet(existing?.expectedMet ?? false);
  }, [latest?.focusRunId, reviews]);
  return (
    <aside className="focus-details">
      <header className="workspace-heading">
        <h2>{task.title}</h2>
        <p>
          {blockId
            ? `Liên kết Time Block: ${blockId.slice(0, 8)}`
            : 'Phiên không gắn Time Block'}
        </p>
      </header>
      <Checklist
        task={
          checklistDraft ? { ...task, checklist: checklistDraft.steps } : task
        }
        change={updateChecklist}
        draftOnly={recurring}
      />
      {checklistDraft && (
        <TaskScopeChoice
          name="Phạm vi lưu Checklist"
          description={
            habitDate
              ? `Lưu Checklist cho lần ngày ${habitDate} hay dùng chung cho các lần thói quen sau đó? Những lần đã ghi nhận hoặc có Checklist riêng vẫn được giữ.`
              : `Lưu thay đổi Checklist chỉ cho ngày ${task.repeatDate}, hay áp dụng chung cho chuỗi lặp? Các lần đã hoàn thành hoặc có lịch sử Focus giữ Checklist riêng.`
          }
          allLabel={habitDate ? 'Áp dụng cho các lần sau' : undefined}
          onSingle={() => saveChecklist('single')}
          onAll={() => saveChecklist('all')}
          onCancel={() => setChecklistDraft(null)}
        />
      )}
      <div className="workspace-outputs">
        <section
          className="workspace-card expected-card"
          aria-labelledby="workspace-expected"
        >
          <h3 id="workspace-expected">
            <span className="workspace-icon">
              <Target size={20} />
            </span>
            Đầu ra cần đạt <small>Expected Output</small>
          </h3>
          <p className="output-text">
            {task.expectedOutput || 'Chưa thiết lập kết quả cần đạt.'}
          </p>
        </section>
        <section
          className="workspace-card actual-card"
          aria-labelledby="workspace-actual"
        >
          <h3 id="workspace-actual">
            <span className="workspace-icon">
              <ChartNoAxesColumnIncreasing size={20} />
            </span>
            Kết quả thực tế
          </h3>
          <textarea
            aria-label="Actual Output — Kết quả thực tế"
            value={task.actualOutput ?? ''}
            onChange={(e) => change({ actualOutput: e.target.value })}
            placeholder="Nhập kết quả thực tế sau khi hoàn thành…"
          />
        </section>
      </div>
      {!snapshot.run && latest && (
        <section className="workspace-card session-review">
          <h3>Ghi nhận kết quả phiên</h3>
          <p>
            Hết giờ không tự hoàn thành Task. Bạn có thể ghi nhận kết quả hoặc
            tiếp tục một phiên nữa.
          </p>
          <label>
            Lý do chênh lệch
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Chưa chọn</option>
              {reasons.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            Ghi chú kết quả
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={expectedMet}
              onChange={(e) => setExpectedMet(e.target.checked)}
            />{' '}
            Đã đạt Expected Output
          </label>
          <button
            className="button primary"
            disabled={reviewError}
            onClick={() => {
              const run = records.filter(
                  (r) => r.focusRunId === latest.focusRunId,
                ),
                s = totals(run);
              const review: Review = {
                runId: latest.focusRunId!,
                taskId: task.id,
                at: Date.now(),
                completed: task.completed,
                expectedMet,
                reason,
                comment,
                actualOutput: task.actualOutput ?? '',
                planned: s.planned ?? 0,
                actual: s.actual ?? 0,
              };
              if (saveReview(review)) setMessage('Đã lưu kết quả phiên.');
              else setMessage('Không lưu được kết quả.');
            }}
          >
            Lưu kết quả phiên
          </button>
          <button
            className="button outline"
            onClick={() =>
              change({
                completed: !task.completed,
                completedByChecklist: undefined,
                status: task.completed ? 'doing' : 'done',
              })
            }
          >
            {task.completed ? 'Tiếp tục Task' : 'Xác nhận Task hoàn thành'}
          </button>
          <p role="status">{message}</p>
        </section>
      )}
    </aside>
  );
}
