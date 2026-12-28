import CalendarRemoval from './CalendarRemoval';
import useCalendarSelection from '../useCalendarSelection';
import {
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  type CSSProperties,
} from 'react';
import {
  groups,
  plannedTask,
  type Group,
  type Task,
  type TaskGroupChange,
} from '../tasks';
import { localDate, recurrenceState, validDate, type Habit } from '../habits';
import useCurrentTime from '../useCurrentTime';
import { localNowPosition } from '../currentTime';
import { SlidersHorizontal } from 'lucide-react';
import useCalendarWeekScroll, {
  CALENDAR_HOUR_WIDTH,
  WEEK_SCROLL_DAYS,
} from '../useCalendarWeekScroll';
import TaskScopeChoice from './TaskScopeChoice';
import ModalMotion from './ModalMotion';
import TimeBlockProgress, {
  TimeBlockProgressStatus,
} from './TimeBlockProgress';
import { checklistProgress } from '../checklist';
import {
  addDays,
  blockColor,
  dateInput,
  dayStart,
  layoutDay,
  weekStart,
  type Planner,
  type TimeBlock,
} from '../planner';
type Props = {
  tasks: Task[];
  pendingCompletions: string[];
  acknowledgeCompletion: (taskId: string) => void;
  createTask?: (start: number, end: number) => void;
  initialDate?: string;
  scheduleRequest?: { taskId: string; date: string; token: number };
  onScheduleOpened?: () => void;
  onRange?: (from: Date, to: Date) => void;
  recurrenceToken?: string;
  planner: Planner;
  habits: Habit[];
  update: (
    p: Planner,
    groupChange?: TaskGroupChange,
    habitTimeChange?: TimeBlock,
  ) => boolean;
  focusTask: (id: string, blockId?: string) => void;
  locked: boolean;
};
const shortDate = (d: Date) =>
  `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
const blockColors = [
  { label: 'Theo nhóm ưu tiên', value: undefined },
  { label: 'Đỏ', value: '#f87171' },
  { label: 'Cam', value: '#fb923c' },
  { label: 'Xanh lá', value: '#4ade80' },
  { label: 'Xanh dương', value: '#60a5fa' },
  { label: 'Tím', value: '#c4b5fd' },
];
export default function Calendar({
  tasks,
  pendingCompletions,
  acknowledgeCompletion,
  createTask,
  initialDate,
  scheduleRequest,
  onScheduleOpened,
  onRange,
  recurrenceToken,
  planner,
  habits,
  update,
  focusTask,
  locked,
}: Props) {
  const now = useCurrentTime();
  const scroll = useRef<HTMLDivElement>(null);
  const scrollTop = useRef<number | null>(null);
  const [removal, setRemoval] = useState<{ blockId?: string } | null>(null);
  const [completion, setCompletion] = useState('all');
  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  const isCompleted = (taskId: string) => !!tasksById.get(taskId)?.completed;
  const progressIndicator = (taskId: string, showBadge: boolean) => {
    const task = tasksById.get(taskId);
    return task && (task.checklist?.length || task.completed) ? (
      <TimeBlockProgress
        task={task}
        pending={pendingCompletions.includes(task.id)}
        acknowledge={acknowledgeCompletion}
        showBadge={showBadge}
      />
    ) : null;
  };
  const progressDescription = (taskId: string) => {
    const task = tasksById.get(taskId);
    const { done, total } = checklistProgress(task?.checklist);
    return [
      task?.completed && 'Đã hoàn thành',
      total > 0 && `${done}/${total} bước`,
    ]
      .filter(Boolean)
      .join(' · ');
  };
  const [view, setView] = useState<'day' | 'week' | 'month'>('week');
  const [date, setDate] = useState(
    dayStart(initialDate ? new Date(`${initialDate}T12:00:00`) : new Date()),
  );
  const [draft, setDraft] = useState<TimeBlock | null>(null);
  const [draftGroup, setDraftGroup] = useState<Group | null>(null);
  const [choosingScope, setChoosingScope] = useState<
    'task-group' | 'habit-time' | null
  >(null);
  const [error, setError] = useState('');
  const draftTask = tasks.find((t) => t.id === draft?.taskId);
  const chosenGroup = draftGroup ?? draftTask?.group;
  const draftSeconds = plannedTask(draftTask).total;
  const [resizing, setResizing] = useState(false);
  const resize = useRef<{
    id: string;
    y: number;
    end: number;
    start: number;
  } | null>(null);
  const [resizeEnd, setResizeEnd] = useState<number | null>(null);
  const selectionGesture = useCalendarSelection(
    !locked && !draft && !resizing && view !== 'month' && !!createTask,
    `${view}:${+date}`,
    createTask,
  );
  const clockLabel = (minute: number) =>
    `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  const week = useCalendarWeekScroll(
    scroll,
    view === 'week',
    date,
    planner.preferences.weekStart,
  );
  const weekOrigin = new Date(week.start);
  const first = addDays(weekOrigin, week.first);
  const currentDate =
    view === 'week' &&
    +first !== +weekStart(date, planner.preferences.weekStart)
      ? first
      : date;
  const days =
    view === 'day'
      ? [date]
      : Array.from({ length: week.renderUntil - week.renderFrom }, (_, i) =>
          addDays(weekOrigin, week.renderFrom + i),
        );
  const firstDayColumn = (view === 'week' ? week.renderFrom : 0) + 2;
  const monthFirst = new Date(date.getFullYear(), date.getMonth(), 1);
  const monthDays = Array.from({ length: 42 }, (_, i) =>
    addDays(weekStart(monthFirst, planner.preferences.weekStart), i),
  );
  const rangeStart = view === 'month' ? monthDays[0] : days[0],
    rangeEnd = addDays(
      view === 'month' ? monthDays[41] : days[days.length - 1],
      1,
    );
  const rangeBlocks = planner.blocks.filter(
    (b) => b.start < +rangeEnd && b.end > +rangeStart,
  );
  const blocks = rangeBlocks.filter(
    (b) =>
      completion === 'all' || (completion === 'done') === isCompleted(b.taskId),
  );
  const hasOverlap = rangeBlocks.some((a, i) =>
    rangeBlocks.some((b, j) => j > i && a.start < b.end && b.start < a.end),
  );
  useEffect(() => {
    onRange?.(rangeStart, rangeEnd);
  }, [+rangeStart, +rangeEnd, recurrenceToken]);
  useLayoutEffect(() => {
    if (scroll.current && scrollTop.current !== null)
      scroll.current.scrollTop = scrollTop.current;
  }, [view]);
  // Start near the current hour until the user has a scroll position.
  useLayoutEffect(() => {
    if (
      !scroll.current ||
      scrollTop.current !== null ||
      !days.some((d) => localNowPosition(d, now) !== null)
    )
      return;
    scroll.current.scrollTop = Math.max(
      0,
      now.getHours() * 60 + now.getMinutes() - 120,
    );
    scrollTop.current = scroll.current.scrollTop;
  }, [
    view,
    +rangeStart,
    +rangeEnd,
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ]);
  const changeDate = (n: number) =>
    setDate(
      view === 'month'
        ? new Date(date.getFullYear(), date.getMonth() + n, 1)
        : addDays(currentDate, n * (view === 'week' ? 7 : 1)),
    );
  const newBlock = (
    taskId = tasks.find((t) => !t.completed)?.id ?? '',
    start?: number,
  ) => {
    setError('');
    const task = tasks.find((t) => t.id === taskId);
    start ??= task?.plannedStart
      ? new Date(task.plannedStart).getTime()
      : task?.repeatDate
        ? new Date(`${task.repeatDate}T09:00:00`).getTime()
        : new Date(
            currentDate.getFullYear(),
            currentDate.getMonth(),
            currentDate.getDate(),
            9,
          ).getTime();
    setDraft({
      id: crypto.randomUUID(),
      taskId,
      title: task?.title || '',
      start,
      end:
        start +
        (task?.timing
          ? plannedTask(task).total * 1000
          : planner.preferences.blockMinutes * 60000),
      color: '',
    });
  };
  useEffect(() => {
    if (!scheduleRequest) return;
    if (tasks.some((t) => t.id === scheduleRequest.taskId))
      newBlock(
        scheduleRequest.taskId,
        +new Date(`${scheduleRequest.date}T09:00:00`),
      );
    onScheduleOpened?.();
  }, [scheduleRequest?.token]);
  const persist = (
    blocks: TimeBlock[],
    groupChange?: TaskGroupChange,
    habitTimeChange?: TimeBlock,
  ) => {
    const ok = update({ ...planner, blocks }, groupChange, habitTimeChange);
    if (!ok) setError('Không lưu được lịch. Dữ liệu nhập vẫn được giữ lại.');
    return ok;
  };
  const closeDraft = () => {
    setDraft(null);
    setDraftGroup(null);
    setChoosingScope(null);
    setError('');
  };
  const saveDraft = (scope?: TaskGroupChange['scope']) => {
    if (!draft || locked) return;
    if (
      !Number.isFinite(draft.start) ||
      !Number.isFinite(draft.end) ||
      draft.end <= draft.start
    ) {
      setError('Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    const group = draftGroup !== draftTask?.group ? draftGroup : null;
    const original = planner.blocks.find((b) => b.id === draft.id);
    const habit = habits.find((h) => h.id === original?.recurringHabitId);
    const habitTimeChange =
      original &&
      original.habitDate &&
      original.taskId === draft.taskId &&
      habit &&
      !habit.archived &&
      habit.deletedAt === undefined &&
      recurrenceState(habit) === 'active' &&
      (original.start !== draft.start || original.end !== draft.end);
    if (scope === 'all' && choosingScope === 'habit-time' && !habitTimeChange) {
      setError('Lịch lặp đã thay đổi. Kiểm tra lại giờ trước khi áp dụng.');
      return;
    }
    if (habitTimeChange && !scope) {
      setError('');
      setChoosingScope('habit-time');
      return;
    }
    if (group && draftTask?.repeatSeriesId && !scope) {
      setError('');
      setChoosingScope('task-group');
      return;
    }
    try {
      const edited = { ...draft, title: draftTask?.title ?? draft.title };
      const blocks = planner.blocks.some((b) => b.id === draft.id)
        ? planner.blocks.map((b) => (b.id === draft.id ? edited : b))
        : [...planner.blocks, edited];
      if (
        persist(
          blocks,
          group
            ? {
                taskId: draft.taskId,
                group,
                scope: habitTimeChange ? 'single' : (scope ?? 'single'),
              }
            : undefined,
          habitTimeChange && scope === 'all' ? original : undefined,
        )
      )
        closeDraft();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không lưu được lịch.');
    }
  };
  const drop = (e: React.DragEvent, day: Date) => {
    e.preventDefault();
    const blockId = e.dataTransfer.getData('application/lbd-block');
    const block = planner.blocks.find((b) => b.id === blockId);
    if (!block) return;
    const target = e.currentTarget.getBoundingClientRect();
    const minutes = Math.max(
      0,
      Math.min(1425, Math.floor((e.clientY - target.top) / 15) * 15),
    );
    const start = new Date(day);
    start.setMinutes(minutes);
    persist(
      planner.blocks.map((b) =>
        b.id === block.id
          ? { ...b, start: +start, end: +start + (b.end - b.start) }
          : b,
      ),
    );
  };
  return (
    <section className="calendar-screen" aria-label="Lịch công việc">
      {removal && (
        <CalendarRemoval
          blockId={removal.blockId}
          close={() => setRemoval(null)}
          done={() => {
            setRemoval(null);
            closeDraft();
          }}
        />
      )}
      <div className="calendar-main">
        <div className="calendar-toolbar">
          <div className="calendar-title">
            <h1>Lịch của bạn</h1>
            <p>
              {view === 'week'
                ? `${shortDate(first)} – ${shortDate(addDays(first, 6))}`
                : date.toLocaleDateString('vi-VN', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
              {hasOverlap && (
                <span
                  className="calendar-overlap"
                  role="status"
                  title="Có Time Block trùng giờ. Bấm nút sửa trên block để điều chỉnh."
                >
                  Trùng giờ
                </span>
              )}
            </p>
          </div>
          <div className="calendar-controls">
            <button
              className="button"
              aria-label="Khoảng trước"
              onClick={() => changeDate(-1)}
            >
              ←
            </button>
            <button
              className="button"
              onClick={() => setDate(dayStart(new Date()))}
            >
              Hôm nay
            </button>
            <button
              className="button"
              aria-label="Khoảng sau"
              onClick={() => changeDate(1)}
            >
              →
            </button>
            <select
              aria-label="Chế độ lịch"
              value={view}
              onChange={(e) => {
                if (view === 'week') setDate(currentDate);
                setView(e.target.value as typeof view);
              }}
            >
              <option value="day">Ngày</option>
              <option value="week">Tuần</option>
              <option value="month">Tháng</option>
            </select>
            <details
              className="calendar-options"
              onBlur={(e) => {
                if (
                  e.relatedTarget &&
                  !e.currentTarget.contains(e.relatedTarget)
                )
                  e.currentTarget.open = false;
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Escape' || !e.currentTarget.open) return;
                e.currentTarget.open = false;
                e.currentTarget.querySelector('summary')?.focus();
              }}
            >
              <summary
                className="button"
                aria-label="Tùy chọn lịch"
                title="Tùy chọn lịch"
              >
                <SlidersHorizontal size={16} aria-hidden="true" />
              </summary>
              <div className="calendar-options-panel">
                <label>
                  Chọn ngày
                  <input
                    type="date"
                    value={localDate(currentDate)}
                    onChange={(e) => {
                      if (validDate(e.target.value))
                        setDate(
                          dayStart(new Date(`${e.target.value}T12:00:00`)),
                        );
                    }}
                  />
                </label>
                <label>
                  Trạng thái Task
                  <select
                    aria-label="Trạng thái Task"
                    value={completion}
                    onChange={(e) => setCompletion(e.target.value)}
                  >
                    <option value="all">Tất cả</option>
                    <option value="pending">Chưa hoàn thành</option>
                    <option value="done">Đã hoàn thành</option>
                  </select>
                </label>
                <button
                  className="button cleanup-launch"
                  disabled={locked}
                  onClick={(e) => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    setRemoval({});
                  }}
                >
                  Dọn sạch lịch
                </button>
              </div>
            </details>
            <button
              className="button primary"
              disabled={locked || !tasks.length}
              onClick={() => newBlock()}
            >
              ＋ Time Block
            </button>
          </div>
        </div>
        {error && !draft && <p role="alert">{error}</p>}
        {!tasks.length && (
          <p className="empty-hint">
            Tạo công việc ở màn hình Task để bắt đầu lên lịch.
          </p>
        )}
        {view === 'month' ? (
          <div
            className="month-grid"
            role="region"
            aria-label="Lịch tháng"
            tabIndex={0}
          >
            {monthDays.map((d) => (
              <section
                key={+d}
                className={d.getMonth() !== date.getMonth() ? 'muted' : ''}
              >
                <button
                  className="month-date"
                  onClick={() => {
                    setDate(d);
                    setView('day');
                  }}
                >
                  {shortDate(d)}
                </button>
                {blocks
                  .filter((b) => b.start < +addDays(d, 1) && b.end > +d)
                  .map((b) => (
                    <button
                      className={`month-block ${isCompleted(b.taskId) ? 'task-completed' : ''}`}
                      key={b.id}
                      style={{
                        borderLeftColor: blockColor(b, tasks),
                        backgroundColor:
                          b.displayColor && !isCompleted(b.taskId)
                            ? `color-mix(in srgb, ${b.displayColor} 24%, var(--raised))`
                            : undefined,
                      }}
                      onClick={() => {
                        focusTask(b.taskId, b.id);
                      }}
                    >
                      {progressIndicator(b.taskId, false)}
                      <TimeBlockProgressStatus
                        task={tasksById.get(b.taskId)}
                        showCompletionLabel
                      />
                      {tasksById.get(b.taskId)?.title || b.title} ·{' '}
                      {new Date(b.start).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      –{' '}
                      {new Date(b.end).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </button>
                  ))}
              </section>
            ))}
          </div>
        ) : (
          <div
            className="calendar-scroll"
            role="region"
            aria-label="Bảng giờ"
            tabIndex={0}
            ref={scroll}
            onScroll={(e) => {
              scrollTop.current = e.currentTarget.scrollTop;
              week.onScroll(e.currentTarget);
            }}
          >
            <div
              className={`time-calendar ${view === 'day' ? 'single-day' : ''}`}
              style={{
                gridTemplateColumns: `${CALENDAR_HOUR_WIDTH}px ${view === 'day' ? 'minmax(0, 1fr)' : `repeat(${WEEK_SCROLL_DAYS}, var(--calendar-day-width, 100px))`}`,
              }}
            >
              <div className="day-heading hours-heading">Giờ</div>
              {days.map((d, i) => (
                <div
                  className={`day-heading ${+d === +dayStart(now) ? 'today' : ''}`}
                  key={+d}
                  style={{ gridColumn: firstDayColumn + i, gridRow: 1 }}
                >
                  {d.toLocaleDateString('vi-VN', { weekday: 'short' })}
                  <strong>{shortDate(d)}</strong>
                </div>
              ))}
              <div className="hours-axis">
                {Array.from({ length: 24 }, (_, h) => (
                  <div key={h}>{String(h).padStart(2, '0')}:00</div>
                ))}
              </div>
              {days.map((d, i) => (
                <div
                  key={+d}
                  className="day-column"
                  style={{ gridColumn: firstDayColumn + i, gridRow: 2 }}
                  aria-label={`Lịch ${shortDate(d)}`}
                  onPointerDown={(e) => selectionGesture.down(e, d)}
                  onClickCapture={selectionGesture.click}
                  data-selecting={
                    selectionGesture.selection?.day === +d || undefined
                  }
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => !locked && drop(e, d)}
                >
                  {Array.from({ length: 24 }, (_, h) => (
                    <button
                      key={h}
                      className="hour-slot"
                      aria-label={`Lên lịch ${shortDate(d)} ${h}:00`}
                      disabled={locked}
                      onClick={() => {
                        if (!tasks.length) return;
                        const start = new Date(d);
                        start.setHours(h);
                        newBlock(undefined, +start);
                      }}
                    />
                  ))}
                  {selectionGesture.selection?.day === +d && (
                    <div
                      className="calendar-selection"
                      role="status"
                      aria-label="Khoảng thời gian đang chọn"
                      style={{
                        top: selectionGesture.selection.start,
                        height:
                          selectionGesture.selection.end -
                          selectionGesture.selection.start,
                      }}
                    >
                      {clockLabel(selectionGesture.selection.start)}–
                      {clockLabel(selectionGesture.selection.end)}
                    </div>
                  )}
                  {localNowPosition(d, now) !== null && (
                    <div
                      className="calendar-now-line"
                      aria-hidden="true"
                      data-date={dateInput(+d).slice(0, 10)}
                      style={{ top: localNowPosition(d, now)! }}
                    >
                      <span />
                    </div>
                  )}
                  {layoutDay(blocks, d).map(
                    ({ block: b, top, height, lane, lanes }) => (
                      <div
                        key={b.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Time Block ${tasksById.get(b.taskId)?.title || b.title}`}
                        aria-description={
                          progressDescription(b.taskId) || undefined
                        }
                        title={[
                          progressDescription(b.taskId),
                          tasksById.get(b.taskId)?.title || b.title,
                          `${new Date(b.start).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} – ${new Date(b.end).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        className={`time-block${isCompleted(b.taskId) ? ' task-completed' : ''}${tasksById.get(b.taskId)?.checklist?.length ? ' has-checklist' : ''}${height < 52 ? ' compact-block' : ''}${height >= 72 ? ' tall-block' : ''}`}
                        style={{
                          top,
                          height,
                          width: `calc(${100 / lanes}% - 4px)`,
                          left: `calc(${(lane * 100) / lanes}% + 2px)`,
                          backgroundColor: isCompleted(b.taskId)
                            ? undefined
                            : blockColor(b, tasks),
                        }}
                        draggable={!locked && !resizing}
                        onDragStart={(e) =>
                          e.dataTransfer.setData('application/lbd-block', b.id)
                        }
                        onClick={() => {
                          focusTask(b.taskId, b.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            focusTask(b.taskId, b.id);
                          }
                        }}
                      >
                        {progressIndicator(b.taskId, true)}
                        <div className="time-block-body">
                          <button
                            className="edit-block"
                            aria-label={`Sửa lịch ${b.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDraft({ ...b });
                              setError('');
                            }}
                          >
                            ✎
                          </button>
                          <TimeBlockProgressStatus
                            task={tasksById.get(b.taskId)}
                          />
                          <span
                            className="priority-tag"
                            style={{
                              background: groups.find(
                                (g) => g.id === tasksById.get(b.taskId)?.group,
                              )?.color,
                            }}
                          >
                            {groups.find(
                              (g) => g.id === tasksById.get(b.taskId)?.group,
                            )?.name || 'Task đã xóa'}
                          </span>
                          <strong>
                            {tasksById.get(b.taskId)?.title || b.title}
                          </strong>
                          <small>
                            {new Date(b.start).toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            –{' '}
                            {new Date(b.end).toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </small>
                        </div>
                        <button
                          className="resize-handle"
                          aria-label={`Đổi thời lượng ${b.title}`}
                          disabled={locked}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            e.currentTarget.setPointerCapture(e.pointerId);
                            resize.current = {
                              id: b.id,
                              y: e.clientY,
                              end: b.end,
                              start: b.start,
                            };
                            setResizing(true);
                            setResizeEnd(b.end);
                          }}
                          onPointerMove={(e) => {
                            const r = resize.current;
                            if (r)
                              setResizeEnd(
                                Math.max(
                                  r.start + 900000,
                                  r.end +
                                    Math.round((e.clientY - r.y) / 15) * 900000,
                                ),
                              );
                          }}
                          onPointerUp={(e) => {
                            e.stopPropagation();
                            const r = resize.current;
                            if (r && resizeEnd)
                              persist(
                                planner.blocks.map((x) =>
                                  x.id === r.id ? { ...x, end: resizeEnd } : x,
                                ),
                              );
                            resize.current = null;
                            setResizeEnd(null);
                            setResizing(false);
                          }}
                          onPointerCancel={() => {
                            resize.current = null;
                            setResizeEnd(null);
                            setResizing(false);
                          }}
                        >
                          ═
                        </button>
                      </div>
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        {resizing && resizeEnd && (
          <p role="status">
            Kết thúc mới: {dateInput(resizeEnd).replace('T', ' ')}
          </p>
        )}
      </div>
      <ModalMotion backdrop>
        {draft && (
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="block-title"
            className="block-editor"
            onKeyDown={(e) => {
              if (e.key === 'Escape') closeDraft();
              if (e.key === 'Tab') {
                const els = e.currentTarget.querySelectorAll<HTMLElement>(
                  ':is(button, input, select):not(:disabled)',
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
            <h2 id="block-title">Time Block</h2>
            {(draft.end - draft.start) / 1000 < draftSeconds && (
              <p className="schedule-warning">
                Block ngắn hơn tổng Focus và nghỉ đã thiết lập. Gợi ý tăng giờ
                kết thúc để đủ {Math.ceil(draftSeconds / 60)} phút.
              </p>
            )}
            {draftTask?.notes && <p>{draftTask.notes}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!choosingScope) saveDraft();
              }}
            >
              <label>
                Task liên kết
                <select
                  autoFocus
                  value={draft.taskId}
                  required
                  onChange={(e) => {
                    setDraft({ ...draft, taskId: e.target.value });
                    setDraftGroup(null);
                    setChoosingScope(null);
                    setError('');
                  }}
                >
                  {!draftTask && (
                    <option value={draft.taskId}>
                      {draft.title || 'Chọn Task'} (đã xóa)
                    </option>
                  )}
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                      {t.repeatDate ? ` · ${t.repeatDate}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Bắt đầu
                <input
                  type="datetime-local"
                  required
                  value={
                    Number.isFinite(draft.start) ? dateInput(draft.start) : ''
                  }
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      start: new Date(e.target.value).getTime(),
                    })
                  }
                />
              </label>
              <label>
                Kết thúc
                <input
                  type="datetime-local"
                  required
                  value={Number.isFinite(draft.end) ? dateInput(draft.end) : ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      end: new Date(e.target.value).getTime(),
                    })
                  }
                />
              </label>
              {draftTask && (
                <fieldset className="block-priority" disabled={locked}>
                  <legend>Nhóm ưu tiên</legend>
                  <div className="block-priority-options">
                    {groups.map((g) => (
                      <label
                        key={g.id}
                        style={{ '--priority-color': g.color } as CSSProperties}
                      >
                        <input
                          type="radio"
                          name="time-block-priority"
                          value={g.id}
                          checked={chosenGroup === g.id}
                          onChange={() => {
                            setDraftGroup(
                              g.id === draftTask.group ? null : g.id,
                            );
                            setChoosingScope(null);
                            setError('');
                          }}
                        />
                        <span
                          className="block-priority-swatch"
                          aria-hidden="true"
                        />
                        <span>{g.name}</span>
                        {chosenGroup === g.id && (
                          <span
                            className="block-priority-check"
                            aria-hidden="true"
                          >
                            ✓
                          </span>
                        )}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <fieldset
                className="block-priority block-colors"
                disabled={locked}
              >
                <legend>Màu Time Block</legend>
                <div className="block-priority-options block-color-options">
                  {blockColors.map(({ label, value }) => (
                    <label
                      key={label}
                      style={
                        {
                          '--priority-color':
                            value ??
                            groups.find(
                              (g) => g.id === (chosenGroup ?? 'schedule'),
                            )!.color,
                        } as CSSProperties
                      }
                    >
                      <input
                        type="radio"
                        name="time-block-color"
                        checked={draft.displayColor === value}
                        onChange={() =>
                          setDraft({ ...draft, displayColor: value })
                        }
                      />
                      <span
                        className="block-priority-swatch"
                        aria-hidden="true"
                      />
                      <span>{label}</span>
                      {draft.displayColor === value && (
                        <span
                          className="block-priority-check"
                          aria-hidden="true"
                        >
                          ✓
                        </span>
                      )}
                    </label>
                  ))}
                </div>
              </fieldset>
              {error && !choosingScope && <p role="alert">{error}</p>}
              <div className="editor-actions">
                <button
                  className="button primary"
                  disabled={locked || !!choosingScope}
                >
                  Lưu Time Block
                </button>
                <button type="button" className="button" onClick={closeDraft}>
                  Đóng
                </button>
                {draftTask?.repeatSeriesId &&
                  !draftTask.habitId &&
                  planner.blocks.some(
                    (b) =>
                      b.id === draft.id &&
                      b.taskId === draft.taskId &&
                      !b.recurringHabitId,
                  ) && (
                    <button
                      className="button danger"
                      type="button"
                      disabled={locked}
                      onClick={() => setRemoval({ blockId: draft.id })}
                    >
                      Xóa Task lặp và lịch
                    </button>
                  )}
                {planner.blocks.some((b) => b.id === draft.id) && (
                  <button
                    type="button"
                    className="button"
                    disabled={locked}
                    onClick={() => {
                      if (
                        window.confirm('Xóa Time Block này?') &&
                        persist(planner.blocks.filter((b) => b.id !== draft.id))
                      )
                        closeDraft();
                    }}
                  >
                    Xóa Time Block
                  </button>
                )}
                <button
                  type="button"
                  className="button"
                  disabled={!draftTask}
                  onClick={() => {
                    focusTask(draft.taskId, draft.id);
                    closeDraft();
                  }}
                >
                  Mở Focus cho Task
                </button>
              </div>
              {choosingScope && (
                <TaskScopeChoice
                  name={
                    choosingScope === 'habit-time'
                      ? 'Phạm vi đổi giờ thói quen'
                      : 'Phạm vi chuyển nhóm Task lặp'
                  }
                  description={
                    choosingScope === 'habit-time'
                      ? 'Áp dụng giờ bắt đầu và thời lượng cho riêng lần này hoặc cả các lần sau theo lịch. Đổi ngày, màu và nhóm ưu tiên chỉ áp dụng cho Time Block đang mở.'
                      : 'Chọn phạm vi đổi nhóm ưu tiên. Khung giờ và màu riêng áp dụng cho Time Block đang mở.'
                  }
                  allLabel={
                    choosingScope === 'habit-time'
                      ? 'Áp dụng cho các lần sau'
                      : undefined
                  }
                  onSingle={() => saveDraft('single')}
                  onAll={() => saveDraft('all')}
                  onCancel={() => {
                    setChoosingScope(null);
                    setError('');
                  }}
                  error={error}
                  busy={locked}
                  autoFocus
                />
              )}
            </form>
          </section>
        )}
      </ModalMotion>
    </section>
  );
}
