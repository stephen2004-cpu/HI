import type { Workspace } from './workspace';
import type { Task } from './tasks';

export function cleanupCalendar(w: Workspace, at = Date.now()) {
  const all = w.tasks.tasks;
  const isHabit = (t: Task) => !!t.habitId || t.id.startsWith('habit:');
  const keep = new Set(all.filter(isHabit).map((t) => t.id));
  const blocks = w.planner.blocks.filter(
    (b) =>
      b.recurringHabitId ||
      b.id.startsWith('habit-block:') ||
      b.taskId.startsWith('habit:') ||
      keep.has(b.taskId),
  );
  for (const b of blocks) keep.add(b.taskId);
  // Preserve existing deletion records. New repeat markers prevent recreation on other devices.
  const tasks: Task[] = [];
  let removed = 0,
    series = 0;
  for (const t of all) {
    if (keep.has(t.id) || t.deletedAt !== undefined) {
      tasks.push(t);
      continue;
    }
    if (t.repeat) series++;
    else removed++;
    if (t.repeat || t.repeatSeriesId) {
      const dead = { ...t, deletedAt: at };
      delete dead.checklist;
      delete dead.completedByChecklist;
      if (dead.repeat)
        dead.repeat = {
          rules: dead.repeat.rules.map((r) => {
            const template = { ...r.template };
            delete template.checklist;
            return { ...r, template };
          }),
        };
      tasks.push(dead);
    }
  }
  return {
    tasks: tasks.sort((a, b) => Number(!!b.repeat) - Number(!!a.repeat)),
    planner: { ...w.planner, blocks },
    removed,
    series,
    removedBlocks: w.planner.blocks.length - blocks.length,
  };
}
