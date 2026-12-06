import { useEffect, useRef, useState } from 'react';
import ModalMotion from './ModalMotion';
import { habitDeletionIssue } from '../habitDeletion';
import { supabase } from '../supabase';
import { workspaceUser } from '../workspaceStorage';
import { deletionStatus } from '../habitDeletionStatus';
import {
  Check,
  Moon,
  Plus,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Play,
  Pencil,
} from 'lucide-react';
import { addDays, weekStart } from '../planner';
import {
  cycleLog,
  habitProgress,
  loadHabits,
  localDate,
  saveHabits,
  type Habit,
  type HabitEnding,
  habitScheduledOn,
  validDate,
  setHabitSchedule,
  recurrenceState,
  pauseHabit,
  resumeHabit,
  endHabit,
  archiveHabit,
  restoreHabit,
  deleteHabit,
  mergeHabitDeletions,
} from '../habits';
const blank: Omit<Habit, 'id' | 'logs'> = {
  name: '',
  category: 'Cá nhân',
  days: [1, 3, 5],
  weeklyTarget: 3,
  minutes: 25,
  archived: false,
};
const weekday = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const streakSlots = 7;
export default function HabitTracker({
  connect,
}: {
  connect: (h: Habit, date: string, destination: 'calendar' | 'focus') => void;
}) {
  const [loaded] = useState(loadHabits),
    [habits, setHabits] = useState(loaded.habits),
    [error, setError] = useState(
      loaded.error
        ? 'Không đọc được dữ liệu thói quen. Giữ nguyên dữ liệu gốc và tạm khóa chỉnh sửa.'
        : '',
    ),
    [draft, setDraft] = useState(blank),
    [editing, setEditing] = useState<string | null>(null),
    [view, setView] = useState<'week' | 'month'>('week'),
    [date, setDate] = useState(new Date()),
    [showArchived, setShowArchived] = useState(false),
    [deleting, setDeleting] = useState<string | null>(null),
    [eraseHistory, setEraseHistory] = useState(false),
    [deletingBusy, setDeletingBusy] = useState(false),
    [deletionError, setDeletionError] = useState(''),
    [notice, setNotice] = useState(''),
    [occurrence, setOccurrence] = useState(localDate(new Date())),
    [automatic, setAutomatic] = useState(true),
    [scheduleTime, setScheduleTime] = useState('09:00'),
    [scheduleStart, setScheduleStart] = useState(localDate(new Date())),
    [endingType, setEndingType] = useState<'none' | 'count' | 'date'>('none'),
    [repeatCount, setRepeatCount] = useState(10),
    [endDate, setEndDate] = useState(localDate(new Date()));
  const [, refreshDeletionStatus] = useState(0);
  useEffect(() => {
    const refresh = () => refreshDeletionStatus((n) => n + 1);
    window.addEventListener('lbd-habit-deletion-status', refresh);
    return () =>
      window.removeEventListener('lbd-habit-deletion-status', refresh);
  }, []);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const refresh = () => {
      const latest = loadHabits();
      if (latest.error) {
        setError(
          'Không đọc được dữ liệu thói quen mới nhất. Dữ liệu gốc vẫn được giữ.',
        );
        return;
      }
      setHabits(latest.habits);
    };
    window.addEventListener('lbd-habits-updated', refresh);
    return () => {
      mounted.current = false;
      window.removeEventListener('lbd-habits-updated', refresh);
    };
  }, []);
  const start = weekStart(date, 1),
    days =
      view === 'week'
        ? Array.from({ length: 7 }, (_, i) => addDays(start, i))
        : Array.from(
            {
              length: new Date(
                date.getFullYear(),
                date.getMonth() + 1,
                0,
              ).getDate(),
            },
            (_, i) => new Date(date.getFullYear(), date.getMonth(), i + 1),
          );
  const commit = (next: Habit[]) => {
    const latest = loadHabits();
    if (loaded.error || latest.error) {
      setError('Không đọc được dữ liệu thói quen mới nhất. Chưa lưu thay đổi.');
      return false;
    }
    // A stale form or event must never overwrite a tombstone already on this device.
    const protectedNext = mergeHabitDeletions(next, latest.habits);
    if (!saveHabits(protectedNext)) {
      setError(
        'Không lưu được thói quen. Kiểm tra quyền hoặc dung lượng lưu trữ, rồi thử lại.',
      );
      return false;
    }
    setHabits(protectedNext);
    setError('');
    return true;
  };
  const deleteRunning = useRef(false);
  const removeHabit = async (id: string, erase = false) => {
    const scope = workspaceUser();
    setDeletionError('');
    if (deleteRunning.current) return;
    deleteRunning.current = true;
    setDeletingBusy(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      if (scope) {
        if (!supabase) {
          setDeletionError(
            'Chưa cấu hình kết nối Supabase. Chưa xóa thói quen; dữ liệu vẫn được giữ.',
          );
          return;
        }
        const result = await supabase
          .rpc('lbd_habit_deletion_capabilities')
          .abortSignal(controller.signal);
        if (!mounted.current || workspaceUser() !== scope) return;
        const issue = controller.signal.aborted
          ? 'Máy chủ phản hồi quá lâu. Chưa xóa thói quen; hãy kiểm tra mạng rồi thử lại.'
          : habitDeletionIssue(result);
        if (issue) {
          setDeletionError(issue);
          return;
        }
      }
      if (!mounted.current || workspaceUser() !== scope) return;
      // Re-read after awaiting RPC: another operation may have updated the workspace.
      const latest = loadHabits();
      if (latest.error || !latest.habits.some((h) => h.id === id)) {
        setDeletionError(
          'Không đọc được thói quen cần xóa trong dữ liệu mới nhất. Chưa thay đổi dữ liệu; hãy đóng bảng và kiểm tra lại.',
        );
        return;
      }
      if (
        !commit(
          latest.habits.map((h) => (h.id === id ? deleteHabit(h, erase) : h)),
        )
      ) {
        setDeletionError(
          'Không lưu được dấu xóa trên thiết bị. Chưa xóa thói quen; kiểm tra quyền hoặc dung lượng lưu trữ rồi thử lại.',
        );
        return;
      }
      setDeleting(null);
      setEditing(null);
      setDraft(blank);
      setNotice(
        scope
          ? 'Đã lưu dấu xóa và ẩn thói quen trên thiết bị này. Hãy chờ trạng thái Đã đồng bộ trước khi kiểm tra trên thiết bị khác. Nếu đồng bộ lỗi, dấu xóa vẫn chờ gửi trên thiết bị này.'
          : 'Đã xóa thói quen trên thiết bị này. Dữ liệu khách chưa được đồng bộ lên tài khoản.',
      );
    } catch {
      if (mounted.current && workspaceUser() === scope)
        setDeletionError(
          'Chưa kết nối được máy chủ để bảo vệ dấu xóa. Chưa xóa thói quen; dữ liệu vẫn được giữ. Hãy thử lại khi có mạng.',
        );
    } finally {
      clearTimeout(timeout);
      deleteRunning.current = false;
      if (mounted.current && workspaceUser() === scope) setDeletingBusy(false);
    }
  };
  return (
    <section className="habit-tracker">
      <div className="habit-heading">
        <div>
          <div className="eyebrow">THỰC HIỆN TỪNG NGÀY, TIẾN BỘ TỪNG TUẦN</div>
          <h1>Thói quen của tôi</h1>
          <p>
            Tạo một lần, tự đánh dấu mỗi ngày. Thói quen không phải Task một
            lần.
          </p>
        </div>
        <span className="habit-badge">HABITS</span>
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <form
        className="habit-form workspace-card"
        data-editing={!!editing || undefined}
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.name.trim() || !draft.days.length) return;
          const current = habits.find((h) => h.id === editing);
          let h: Habit = {
            ...draft,
            name: draft.name.trim(),
            id: editing ?? crypto.randomUUID(),
            logs: current?.logs ?? {},
            checklistRules: current?.checklistRules,
          };
          const ending: HabitEnding | undefined =
            endingType === 'count'
              ? { type: 'count', count: repeatCount }
              : endingType === 'date'
                ? { type: 'date', date: endDate }
                : undefined;
          if (
            !validDate(scheduleStart) ||
            (ending?.type === 'count' &&
              (!Number.isSafeInteger(ending.count) || ending.count < 1)) ||
            (ending?.type === 'date' &&
              (!validDate(ending.date) || ending.date < scheduleStart))
          ) {
            setError(
              'Chọn ngày bắt đầu và kết thúc hợp lệ; số lần phải là số nguyên dương. Chưa lưu thay đổi.',
            );
            return;
          }
          h = setHabitSchedule(
            h,
            scheduleStart,
            scheduleTime,
            new Date(),
            ending,
          );
          if (h.recurrence)
            h = {
              ...h,
              recurrence: { ...h.recurrence, trackingOnly: !automatic },
            };
          if (
            commit(
              editing
                ? habits.map((x) => (x.id === editing ? h : x))
                : [...habits, h],
            )
          ) {
            setDraft(blank);
            setEditing(null);
            setAutomatic(true);
            setScheduleTime('09:00');
            setScheduleStart(localDate(new Date()));
            setEndingType('none');
            setRepeatCount(10);
            setEndDate(localDate(new Date()));
          }
        }}
      >
        <label>
          Tên thói quen
          <input
            value={draft.name}
            required
            maxLength={120}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <label>
          Nhóm thói quen
          <select
            value={draft.category}
            onChange={(e) => setDraft({ ...draft, category: e.target.value })}
          >
            {['Cá nhân', 'Học tập', 'Sức khỏe', 'Công việc'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Mục tiêu mỗi tuần
          <input
            type="number"
            min={1}
            max={draft.days.length || 1}
            required
            value={draft.weeklyTarget}
            onChange={(e) =>
              setDraft({ ...draft, weeklyTarget: Number(e.target.value) })
            }
          />
        </label>
        <label>
          Phút khi kết nối Focus
          <input
            type="number"
            min={1}
            max={1440}
            required
            value={draft.minutes}
            onChange={(e) =>
              setDraft({ ...draft, minutes: Number(e.target.value) })
            }
          />
        </label>
        <label className="habit-auto-toggle">
          <input
            type="checkbox"
            checked={automatic}
            disabled={!!draft.recurrence && !draft.recurrence.trackingOnly}
            onChange={(e) => setAutomatic(e.target.checked)}
          />
          Lịch lặp tự động trên Calendar
        </label>
        <>
          <label>
            Ngày bắt đầu lặp
            <input
              type="date"
              required
              value={scheduleStart}
              disabled={draft.recurrence?.endedAt !== undefined}
              onChange={(e) => setScheduleStart(e.target.value)}
            />
          </label>
          <label>
            Giờ bắt đầu lặp
            <input
              type="time"
              required
              value={scheduleTime}
              disabled={draft.recurrence?.endedAt !== undefined}
              onChange={(e) => setScheduleTime(e.target.value)}
            />
          </label>
          <p className="habit-schedule-help">
            Lặp theo các ngày và giới hạn bên dưới. Khi tắt Calendar chỉ theo
            dõi ngày; không tự tạo Time Block. Thời lượng dùng “Phút khi kết nối
            Focus”. Đổi lịch áp dụng từ hôm nay nếu chưa bắt đầu; nếu lần hôm
            nay đã bắt đầu hoặc ghi nhận thì áp dụng từ ngày mai. Lịch sử được
            giữ. Lịch dùng múi giờ trình duyệt.
          </p>
        </>
        <fieldset className="habit-repeat">
          <legend>Ngày lặp lại</legend>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <label key={d} className={draft.days.includes(d) ? 'selected' : ''}>
              <input
                type="checkbox"
                checked={draft.days.includes(d)}
                onChange={() => {
                  const days = draft.days.includes(d)
                    ? draft.days.filter((n) => n !== d)
                    : [...draft.days, d];
                  setDraft({
                    ...draft,
                    days,
                    weeklyTarget: Math.max(
                      1,
                      Math.min(draft.weeklyTarget, days.length),
                    ),
                  });
                }}
              />
              {weekday[d]}
            </label>
          ))}
        </fieldset>
        <fieldset className="habit-ending">
          <legend>Kết thúc lặp lại</legend>
          <label>
            <input
              type="radio"
              name="habit-ending"
              checked={endingType === 'none'}
              onChange={() => setEndingType('none')}
            />
            Không giới hạn
          </label>
          <label>
            <input
              type="radio"
              name="habit-ending"
              checked={endingType === 'count'}
              onChange={() => setEndingType('count')}
            />
            Sau{' '}
            <input
              type="number"
              aria-label="Số lần xuất hiện"
              min={1}
              step={1}
              required={endingType === 'count'}
              disabled={
                endingType !== 'count' ||
                draft.recurrence?.endedAt !== undefined
              }
              value={repeatCount}
              onChange={(e) => setRepeatCount(Number(e.target.value))}
            />{' '}
            lần xuất hiện
          </label>
          <label>
            <input
              type="radio"
              name="habit-ending"
              checked={endingType === 'date'}
              onChange={() => setEndingType('date')}
            />
            Đến ngày{' '}
            <input
              type="date"
              aria-label="Ngày kết thúc lặp"
              min={scheduleStart}
              required={endingType === 'date'}
              disabled={
                endingType !== 'date' || draft.recurrence?.endedAt !== undefined
              }
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </label>
          <p className="habit-repeat-preview">
            {[1, 2, 3, 4, 5, 6, 0]
              .filter((d) => draft.days.includes(d))
              .map((d) => weekday[d])
              .join(', ')}{' '}
            ·{' '}
            {endingType === 'count'
              ? `Tổng ${repeatCount} lần`
              : endingType === 'date'
                ? `Đến ${endDate}`
                : 'Không giới hạn'}{' '}
            · Bắt đầu {scheduleStart}
          </p>
          <small>
            Số lần tính các lần được lên lịch, kể cả bỏ lỡ; không phải số lần
            hoàn thành. Sửa giới hạn tiếp tục tính cho cùng Habit, không đặt lại
            lịch sử. Tạm dừng lịch không tính các ngày bị tạm dừng.
          </small>
        </fieldset>
        <button
          className="button primary"
          disabled={loaded.error || deletingBusy || !draft.days.length}
        >
          <Plus size={16} />
          {editing ? 'Lưu thói quen' : 'Tạo thói quen'}
        </button>
        {editing && (
          <button
            type="button"
            className="button outline"
            disabled={deletingBusy}
            onClick={() => {
              setDeletionError('');
              setEditing(null);
              setDraft(blank);
              setAutomatic(true);
              setScheduleStart(localDate(new Date()));
              setScheduleTime('09:00');
              setEndingType('none');
              setRepeatCount(10);
              setEndDate(localDate(new Date()));
            }}
          >
            Hủy sửa thói quen
          </button>
        )}
        {editing && (
          <button
            type="button"
            className="button danger"
            disabled={loaded.error || deletingBusy}
            onClick={() => void removeHabit(editing)}
          >
            {deletingBusy ? 'Đang xóa…' : 'Xóa vĩnh viễn'}
          </button>
        )}
        {!deleting && deletionError && (
          <p role="alert" className="habit-deletion-error">
            {deletionError}
          </p>
        )}
        {editing && (
          <details>
            <summary>Tùy chọn xóa lịch sử</summary>
            <button
              type="button"
              className="button danger"
              disabled={loaded.error || deletingBusy}
              onClick={() => {
                setDeleting(editing);
                setEraseHistory(false);
                setDeletionError('');
                setNotice('');
              }}
            >
              Xóa kèm tùy chọn lịch sử
            </button>
          </details>
        )}
      </form>
      <ModalMotion backdrop>
        {deleting ? (
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-habit-title"
            aria-busy={deletingBusy}
            className="block-editor habit-delete-dialog"
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !deletingBusy) setDeleting(null);
              if (e.key === 'Tab') {
                const els = e.currentTarget.querySelectorAll<HTMLElement>(
                  'button:not(:disabled),input',
                );
                const first = els[0],
                  last = els[els.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                  e.preventDefault();
                  last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                  e.preventDefault();
                  first.focus();
                }
              }
            }}
          >
            <h2 id="delete-habit-title">Xóa vĩnh viễn thói quen?</h2>
            <p>
              “{habits.find((h) => h.id === deleting)?.name}” sẽ không thể khôi
              phục trong ứng dụng. Dừng lịch lặp và bỏ các Time Block của Habit
              khỏi mọi chế độ Calendar; bản ghi lịch sử vẫn được giữ trong dữ
              liệu. Task độc lập và Focus History được giữ nguyên.
            </p>
            <p>
              Mặc định giữ lịch sử đánh dấu trong bản ghi đã xóa để có thể xuất
              sao lưu, không hiển thị trong danh sách thói quen. Máy chủ vẫn giữ
              dấu xóa để chống phục hồi từ thiết bị cũ; đây không phải xóa vật
              lý toàn bộ dữ liệu cá nhân.
            </p>
            {deletionError && (
              <p role="alert" className="habit-deletion-error">
                {deletionError}
              </p>
            )}
            {deletingBusy && (
              <p role="status">
                Đang kiểm tra bảo vệ dấu xóa… Chưa xóa thói quen.
              </p>
            )}
            <label className="import-consent">
              <input
                type="checkbox"
                checked={eraseHistory}
                disabled={deletingBusy}
                onChange={(e) => setEraseHistory(e.target.checked)}
              />
              Xóa cả lịch sử đánh dấu thói quen
            </label>
            <button
              autoFocus
              className="button outline"
              disabled={deletingBusy}
              onClick={() => setDeleting(null)}
            >
              Hủy xóa
            </button>
            <button
              className="button danger"
              disabled={deletingBusy}
              onClick={async () => {
                if (
                  eraseHistory &&
                  !window.confirm(
                    'Xác nhận lần hai: xóa cả lịch sử đánh dấu của thói quen này? Focus Session vẫn được giữ.',
                  )
                )
                  return;
                await removeHabit(deleting, eraseHistory);
              }}
            >
              Xác nhận xóa vĩnh viễn
            </button>
          </section>
        ) : null}
      </ModalMotion>
      {habits.some((h) => h.deletedAt !== undefined) && (
        <section
          className="habit-deletion-status"
          aria-label="Trạng thái xóa thói quen"
        >
          <h2>Trạng thái xóa thói quen</h2>
          {habits
            .filter((h) => h.deletedAt !== undefined)
            .sort((a, b) => b.deletedAt! - a.deletedAt!)
            .slice(0, 5)
            .map((h) => {
              const status = deletionStatus(h, workspaceUser());
              return (
                <p
                  key={h.id}
                  role={status.phase === 'error' ? 'alert' : 'status'}
                  data-deletion-phase={status.phase}
                >
                  <strong>Thói quen đã xóa · </strong>
                  {status.text}
                </p>
              );
            })}
          <small>
            Dấu xóa được giữ để chống phục hồi. Lịch sử đánh dấu mặc định được
            giữ; Task độc lập và Focus History không bị xóa.
          </small>
        </section>
      )}
      <div className="habit-toolbar">
        <div>
          <button
            className="icon-button"
            aria-label="Khoảng thói quen trước"
            onClick={() =>
              setDate(
                view === 'week'
                  ? addDays(date, -7)
                  : new Date(date.getFullYear(), date.getMonth() - 1, 1),
              )
            }
          >
            <ChevronLeft size={18} />
          </button>
          <button
            className="button outline"
            onClick={() => setDate(new Date())}
          >
            Hôm nay
          </button>
          <button
            className="icon-button"
            aria-label="Khoảng thói quen sau"
            onClick={() =>
              setDate(
                view === 'week'
                  ? addDays(date, 7)
                  : new Date(date.getFullYear(), date.getMonth() + 1, 1),
              )
            }
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <strong>
          {view === 'week'
            ? `${localDate(start)} — ${localDate(addDays(start, 6))}`
            : date.toLocaleDateString('vi-VN', {
                month: 'long',
                year: 'numeric',
              })}
        </strong>
        <label>
          Xem thói quen
          <select
            aria-label="Xem thói quen"
            value={view}
            onChange={(e) => setView(e.target.value as typeof view)}
          >
            <option value="week">Tuần</option>
            <option value="month">Tháng</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Hiện thói quen đã lưu trữ
        </label>
      </div>
      <div className="habit-table-scroll">
        <table className="habit-table">
          <thead>
            <tr>
              <th>Thói quen</th>
              {days.map((d) => (
                <th key={+d}>
                  {weekday[d.getDay()]}
                  <small>
                    {d.getDate()}/{d.getMonth() + 1}
                  </small>
                </th>
              ))}
              <th>Tiến độ</th>
            </tr>
          </thead>
          <tbody>
            {habits
              .filter(
                (h) =>
                  h.deletedAt === undefined && (showArchived || !h.archived),
              )
              .map((h) => {
                const p = habitProgress(h, date);
                const filled = Math.min(p.streak, streakSlots);
                return (
                  <tr key={h.id} data-editing={editing === h.id || undefined}>
                    <th>
                      <strong>{h.name}</strong>
                      <small>
                        {h.category}
                        {h.archived ? ' · Đã lưu trữ' : ''}
                      </small>
                      <div
                        className="habit-streak"
                        role="status"
                        aria-label={`Chuỗi thói quen ${h.name}`}
                        title="Số lần hoàn thành liên tiếp theo lịch"
                        data-streak={p.streak}
                      >
                        <span className="habit-streak-nodes" aria-hidden="true">
                          {Array.from({ length: streakSlots }, (_, i) => (
                            <span
                              key={i}
                              className="habit-streak-node"
                              data-filled={i < filled || undefined}
                              data-head={i === filled - 1 || undefined}
                            >
                              {i < filled && (
                                <Check size={10} strokeWidth={3} />
                              )}
                              {i === filled - 1 && (
                                <span className="habit-streak-rays" />
                              )}
                            </span>
                          ))}
                        </span>
                        <small className="habit-streak-count">
                          {p.streak} lần liên tiếp
                        </small>
                      </div>
                      <button
                        className="habit-edit"
                        aria-label={`Sửa thói quen ${h.name}`}
                        disabled={loaded.error || deletingBusy}
                        onClick={() => {
                          setDeletionError('');
                          setEditing(h.id);
                          setDraft({ ...h });
                          const ending = h.recurrence?.rules.at(-1)?.ending;
                          setEndingType(ending?.type ?? 'none');
                          setRepeatCount(
                            ending?.type === 'count' ? ending.count : 10,
                          );
                          setEndDate(
                            ending?.type === 'date'
                              ? ending.date
                              : localDate(new Date()),
                          );
                          setAutomatic(
                            !!h.recurrence && !h.recurrence.trackingOnly,
                          );
                          setScheduleTime(
                            h.recurrence?.rules.at(-1)?.time ?? '09:00',
                          );
                          setScheduleStart(
                            h.recurrence?.rules.at(-1)?.startDate ??
                              localDate(new Date()),
                          );
                        }}
                      >
                        <Pencil size={14} />
                      </button>
                    </th>
                    {days.map((d) => {
                      const key = localDate(d),
                        status = h.logs[key],
                        scheduled = !!h.logs[key] || habitScheduledOn(h, key);
                      return (
                        <td key={key}>
                          <button
                            className={`habit-cell ${status ?? ''}`}
                            aria-label={`${h.name} ${key}: ${status === 'done' ? 'Đã làm' : status === 'rest' ? 'Tạm nghỉ' : 'Chưa nhập'}`}
                            title={
                              !scheduled ? 'Không thuộc lịch lặp' : undefined
                            }
                            disabled={
                              loaded.error ||
                              h.archived ||
                              key > localDate(new Date()) ||
                              !scheduled
                            }
                            onClick={() =>
                              commit(
                                habits.map((x) =>
                                  x.id === h.id ? cycleLog(x, key) : x,
                                ),
                              )
                            }
                          >
                            {status === 'done' ? (
                              <Check size={19} />
                            ) : status === 'rest' ? (
                              <Moon size={17} />
                            ) : (
                              '—'
                            )}
                          </button>
                        </td>
                      );
                    })}
                    <td>
                      <strong>
                        {p.weekDone}/{h.weeklyTarget} tuần
                      </strong>
                      <small>
                        {p.monthDone}/{p.monthScheduled} ngày lên lịch trong
                        tháng
                      </small>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {!habits.some((h) => h.deletedAt === undefined) && (
        <p className="habit-empty">
          Chưa có thói quen. Tạo thói quen của bạn để bắt đầu.
        </p>
      )}
      <p className="habit-legend">
        <span>
          <Check size={16} /> Đã làm
        </span>
        <span>— Chưa nhập</span>
        <span>
          <Moon size={16} /> Tạm nghỉ
        </span>
      </p>
      <p className="muted">
        Bấm một ô để chuyển: Chưa nhập → Đã làm → Tạm nghỉ → Chưa nhập. Chưa
        nhập không có nghĩa là thất bại. Không ghi nhận trước ngày thực tế.
      </p>
      <section className="workspace-card habit-connections">
        <h2>Kết nối với Lịch và Focus</h2>
        <p>
          Lịch tự động được tạo khi mở từng tuần/tháng, không cần thiết lập lại.
          Các nút dưới đây vẫn cho phép mở một lần thực hiện cụ thể. Hoàn thành
          timer không tự đánh dấu thói quen.
        </p>
        <label>
          Ngày thực hiện
          <input
            type="date"
            required
            value={occurrence}
            onChange={(e) => setOccurrence(e.target.value)}
          />
        </label>
        {habits
          .filter((h) => h.deletedAt === undefined && !h.archived)
          .map((h) => (
            <div
              className="habit-connect-row"
              key={h.id}
              data-editing={editing === h.id || undefined}
            >
              <strong>
                {h.name}
                <small className="habit-rule-status">
                  {recurrenceState(h) === 'off'
                    ? 'Chưa bật lịch tự động'
                    : recurrenceState(h) === 'active'
                      ? 'Lịch đang lặp'
                      : recurrenceState(h) === 'paused'
                        ? 'Lịch đang tạm dừng'
                        : 'Lịch đã kết thúc'}
                </small>
              </strong>
              {recurrenceState(h) === 'active' && (
                <button
                  className="button outline"
                  disabled={loaded.error || deletingBusy}
                  onClick={() =>
                    commit(
                      habits.map((x) => (x.id === h.id ? pauseHabit(x) : x)),
                    )
                  }
                >
                  Tạm dừng lịch {h.name}
                </button>
              )}
              {recurrenceState(h) === 'paused' && (
                <button
                  className="button outline"
                  disabled={loaded.error || deletingBusy}
                  onClick={() =>
                    commit(
                      habits.map((x) => (x.id === h.id ? resumeHabit(x) : x)),
                    )
                  }
                >
                  Tiếp tục lịch {h.name}
                </button>
              )}
              {['active', 'paused'].includes(recurrenceState(h)) && (
                <button
                  className="button outline"
                  disabled={loaded.error || deletingBusy}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Kết thúc lịch lặp “${h.name}”? Lịch sử được giữ, các lần tương lai dừng lại. Hành động này không bật lại lịch đã kết thúc.`,
                      )
                    )
                      commit(
                        habits.map((x) => (x.id === h.id ? endHabit(x) : x)),
                      );
                  }}
                >
                  Kết thúc lịch {h.name}
                </button>
              )}
              <button
                className="button outline"
                disabled={loaded.error || !occurrence}
                onClick={() => connect(h, occurrence, 'calendar')}
              >
                <CalendarDays size={16} />
                Lên lịch {h.name}
              </button>
              <button
                className="button outline"
                disabled={loaded.error || !occurrence}
                onClick={() => connect(h, occurrence, 'focus')}
              >
                <Play size={16} />
                Focus {h.name}
              </button>
              <button
                className="text-button"
                disabled={loaded.error || deletingBusy}
                onClick={() => {
                  if (
                    window.confirm(
                      `Lưu trữ thói quen “${h.name}”? Các dấu đã ghi vẫn được giữ.`,
                    )
                  )
                    commit(
                      habits.map((x) => (x.id === h.id ? archiveHabit(x) : x)),
                    );
                }}
              >
                Lưu trữ
              </button>
            </div>
          ))}
        {habits
          .filter((h) => h.archived && showArchived)
          .map((h) => (
            <button
              key={h.id}
              className="button outline"
              disabled={loaded.error || deletingBusy}
              onClick={() =>
                commit(habits.map((x) => (x.id === h.id ? restoreHabit(x) : x)))
              }
            >
              Khôi phục {h.name}
            </button>
          ))}
        <p className="muted">
          Mục tiêu tuần tính số lần đã làm. Mẫu số tháng là số ngày được lên
          lịch trong tháng; tạm nghỉ không phá chuỗi, ngày theo lịch chưa nhập
          đã qua sẽ ngắt chuỗi.
        </p>
      </section>
    </section>
  );
}
