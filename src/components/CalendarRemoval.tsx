import { useEffect, useRef, useState } from 'react';
import { readWorkspace, parseBackup, type Workspace } from '../workspace';
import { workspaceUser, downloadBackup, readMeta } from '../workspaceStorage';
import { cleanupCalendar } from '../calendarCleanup';
import { taskDeletionIssue, taskSeriesDeletionIssue } from '../taskDeletion';
import { supabase } from '../supabase';
import { deleteTaskRepeat, type TaskEditScope } from '../taskRecurrence';
import {
  cancelDeletedTaskBlocks,
  persistTaskCalendar,
} from '../taskScheduling';

export default function CalendarRemoval({
  blockId,
  close,
  done,
}: {
  blockId?: string;
  close: () => void;
  done: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [scope, setScope] = useState<TaskEditScope>();
  const [owner] = useState(workspaceUser);
  const [snapshot] = useState<Workspace | null>(() => {
    try {
      return readWorkspace(owner);
    } catch {
      return null;
    }
  });
  const backup = JSON.stringify(snapshot);
  const block = snapshot?.planner.blocks.find((b) => b.id === blockId);
  const task = snapshot?.tasks.tasks.find((t) => t.id === block?.taskId);
  const summary = snapshot && !blockId ? cleanupCalendar(snapshot) : null;
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  async function commit() {
    if (!snapshot || busy || (!blockId && !verified)) return;
    setBusy(true);
    setError('');
    try {
      if (snapshot.timer.snapshot.run)
        throw Error('Hãy kết thúc phiên Focus trước khi xóa.');
      if (owner) {
        if (!supabase || readMeta(owner).dirty)
          throw Error('Hãy đợi đồng bộ hoàn tất rồi mở lại hộp thoại.');
        const signal = AbortSignal.timeout(15000);
        if (
          blockId ||
          summary?.series ||
          snapshot.tasks.tasks.some((t) => t.repeatSeriesId && !t.deletedAt)
        ) {
          const all = !blockId || scope === 'all';
          const check = await supabase
            .rpc(
              all
                ? 'lbd_task_series_deletion_capabilities'
                : 'lbd_task_repeat_capabilities',
            )
            .abortSignal(signal);
          const issue = all
            ? taskSeriesDeletionIssue(check)
            : taskDeletionIssue(check);
          if (issue) throw Error(issue);
        }
        const remote = await supabase
          .rpc('lbd_read_workspace')
          .abortSignal(signal);
        if (
          remote.error ||
          remote.data?.revision !== readMeta(owner).revision ||
          readMeta(owner).dirty
        )
          throw Error(
            'Chưa xác minh được bản mới nhất. Hãy đồng bộ rồi thử lại.',
          );
      }
      if (
        !dialog.current?.open ||
        workspaceUser() !== owner ||
        JSON.stringify(readWorkspace(owner)) !== backup
      )
        throw Error('Dữ liệu đã thay đổi. Đóng và mở lại để xem bản mới nhất.');
      let next;
      if (blockId) {
        if (
          !scope ||
          !task?.repeatSeriesId ||
          task.habitId ||
          block?.recurringHabitId
        )
          throw Error('Không tìm thấy chuỗi Task.');
        const tasks = deleteTaskRepeat(snapshot.tasks.tasks, task, scope);
        next = {
          tasks,
          planner: cancelDeletedTaskBlocks(snapshot.planner, tasks),
        };
      } else next = cleanupCalendar(snapshot);
      if (!persistTaskCalendar(next.tasks, next.planner))
        throw Error(
          'Không lưu được thay đổi. Giữ tệp sao lưu và kiểm tra dung lượng.',
        );
      done();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Chưa thể xóa. Kiểm tra kết nối.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="calendar-removal"
      data-workspace-editing="true"
      aria-labelledby="removal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <h2 id="removal-title">
        {blockId ? 'Xóa Task lặp và lịch liên quan' : 'Dọn sạch lịch và Task'}
      </h2>
      {!snapshot ? (
        <p role="alert">Không đọc được dữ liệu. Chưa xóa.</p>
      ) : summary ? (
        <>
          <p>Tất cả các ngày, kể cả quá khứ và tương lai</p>
          <strong>
            {summary.removedBlocks} Time Block · {summary.removed} Task và lần
            lặp · {summary.series} chuỗi
          </strong>
          <p>
            Xóa cả Task gốc, Task đã hoàn thành, checklist và lịch ôn trên Lịch.
            Giữ Thói quen cùng lịch liên quan, Mind Map, thẻ và lịch sử ôn, lịch
            sử Focus và dữ liệu khác.
          </p>
          <p>
            {owner
              ? 'Thay đổi sẽ đồng bộ đến các thiết bị cùng tài khoản.'
              : 'Chỉ áp dụng cho dữ liệu khách tại trình duyệt này.'}{' '}
            Việc xóa chuỗi không thể hoàn tác bằng nhập lại tệp.
          </p>
          <button
            className="button outline"
            onClick={() =>
              downloadBackup(
                { version: 1, userId: owner, data: snapshot },
                'LBD-truoc-khi-don-lich-' + Date.now() + '.json',
              )
            }
          >
            1. Tải bản sao lưu JSON
          </button>
          <label>
            2. Chọn lại tệp vừa tải để kiểm tra trước khi xóa
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                setVerified(false);
                setError('');
                if (!file) return;
                try {
                  const text = await file.text();
                  if (
                    JSON.parse(text).userId !== owner ||
                    JSON.stringify(parseBackup(text)) !== backup
                  )
                    throw Error();
                  setVerified(true);
                } catch {
                  setError(
                    'Tệp không khớp dữ liệu hiện tại. Hãy chọn lại bản vừa tải.',
                  );
                }
              }}
            />
          </label>
          {verified && (
            <p role="status">Đã kiểm tra tệp sao lưu. Nội dung khớp.</p>
          )}
        </>
      ) : (
        <>
          <p>
            {task?.title} · {task?.repeatDate}
          </p>
          <p>
            Gỡ Task và các Time Block liên quan. Lịch sử Focus được giữ nguyên.
          </p>
          {(['single', 'future', 'all'] as const).map((s, i) => (
            <button
              key={s}
              className="button outline"
              aria-pressed={scope === s}
              disabled={busy}
              onClick={() => setScope(s)}
            >
              {
                ['Chỉ lần này', 'Lần này và các lần sau', 'Toàn bộ chuỗi lặp'][
                  i
                ]
              }
            </button>
          ))}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={close}
        >
          Hủy
        </button>
        <button
          type="button"
          className="button danger"
          disabled={
            busy ||
            !snapshot ||
            (summary
              ? !verified ||
                !(summary.removed + summary.series + summary.removedBlocks)
              : !scope)
          }
          onClick={() => void commit()}
        >
          {busy
            ? 'Đang kiểm tra…'
            : blockId
              ? 'Xác nhận xóa'
              : 'Xác nhận dọn sạch'}
        </button>
      </footer>
    </dialog>
  );
}
