import { plannedTask, type Task } from '../tasks';
import type { Snapshot } from '../engine';
import { duration } from '../engine';
import type { Planner } from '../planner';
import { assessment, totals } from '../performance';
type Props = {
  tasks: Task[];
  planner: Planner;
  snapshot: Snapshot;
  go: (s: string) => void;
  focusTask: (id: string, blockId?: string) => void;
};
export default function Insights({
  tasks,
  planner,
  snapshot,
  go,
  focusTask,
}: Props) {
  const { history } = snapshot;
  const { blocks } = planner;
  const ids = [
    ...new Set([
      ...tasks.map((t) => t.id),
      ...blocks.map((b) => b.taskId),
      ...history.flatMap((h) => (h.taskId ? [h.taskId] : [])),
    ]),
  ];
  const actual = (id: string) => totals(history.filter((h) => h.taskId === id));
  const plan = (id: string) =>
    actual(id).planned ??
    (tasks.some((t) => t.id === id)
      ? plannedTask(tasks.find((t) => t.id === id)).focus
      : undefined);
  const done = (id: string) => !!tasks.find((t) => t.id === id)?.completed;
  const sum = totals(history),
    overruns = ids.filter(
      (id) => assessment(plan(id), actual(id).actual, done(id)).delta! > 0,
    ),
    onTime = ids.filter(
      (id) =>
        done(id) &&
        actual(id).actual !== undefined &&
        plan(id)! >= actual(id).actual!,
    );
  const upcoming = [...planner.blocks]
    .filter((b) => b.end > Date.now())
    .sort((a, b) => a.start - b.start);
  const hero =
    tasks.find((t) => t.id === snapshot.run?.taskId) ||
    tasks.find((t) => t.id === upcoming[0]?.taskId && !t.completed) ||
    tasks.find((t) => !t.completed && t.group === 'do') ||
    tasks.find((t) => !t.completed);
  return (
    <section className="insights">
      <div className="eyebrow">
        HOÀN THÀNH ĐIỀU QUAN TRỌNG TRONG THỜI GIAN BẠN ĐẶT RA
      </div>
      <h1>Tổng quan</h1>
      {hero && (
        <article className="dashboard-hero">
          <span>Điều quan trọng tiếp theo</span>
          <h2>{hero.title}</h2>
          <p>Planned Focus: {duration(plannedTask(hero).focus)}</p>
          <p>Expected Output: {hero.expectedOutput || 'Chưa thiết lập'}</p>
          <button
            className="button primary"
            onClick={() =>
              focusTask(hero.id, upcoming.find((b) => b.taskId === hero.id)?.id)
            }
          >
            Bắt đầu hoàn thành
          </button>
        </article>
      )}
      <div className="metric-grid">
        <article>
          <span>Task chưa hoàn thành / đã hoàn thành</span>
          <strong>
            {tasks.filter((t) => !t.completed).length} /{' '}
            {tasks.filter((t) => t.completed).length}
          </strong>
        </article>
        <article>
          <span>Planned Calendar Duration</span>
          <strong>
            {duration(blocks.reduce((n, b) => n + (b.end - b.start) / 1000, 0))}
          </strong>
        </article>
        <article>
          <span>Actual Focus Time đã lưu</span>
          <strong>
            {sum.actual === undefined
              ? 'Chưa có dữ liệu'
              : duration(sum.actual)}
          </strong>
        </article>
        <article>
          <span>Task vượt kế hoạch / hoàn thành trong kế hoạch</span>
          <strong>
            {overruns.length} / {onTime.length}
          </strong>
        </article>
        <article>
          <span>Actual Break Time</span>
          <strong>
            {sum.rest === undefined ? 'Chưa có dữ liệu' : duration(sum.rest)}
          </strong>
        </article>
        <article>
          <span>Tổng thời gian vượt</span>
          <strong>
            {duration(
              overruns.reduce(
                (n, id) =>
                  n + Math.max(0, (actual(id).actual ?? 0) - (plan(id) ?? 0)),
                0,
              ),
            )}
          </strong>
        </article>
      </div>
      <h2>Công việc sắp đến giờ</h2>
      {upcoming.slice(0, 8).map((b) => (
        <p key={b.id}>
          <button
            className="button outline"
            onClick={() => focusTask(b.taskId, b.id)}
          >
            {new Date(b.start).toLocaleString('vi-VN')} ·{' '}
            {tasks.find((t) => t.id === b.taskId)?.title || b.title}
          </button>
        </p>
      ))}
      <button className="button" onClick={() => go('Lịch')}>
        Mở lịch
      </button>{' '}
      <button className="button" onClick={() => go('Focus')}>
        Mở Focus
      </button>
    </section>
  );
}
