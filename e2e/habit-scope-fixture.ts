import { setHabitSchedule } from '../src/habits';
import { generateHabitRange } from '../src/recurrence';
import { emptyWorkspace } from '../src/workspace';

export const now = new Date(2026, 9, 26, 8);
export const name = 'Luyện giao tiếp';
export const selectedDate = '2026-10-26';
export const laterDate = '2026-10-27';
export const protectedDate = '2026-10-28';
export const privateDate = '2026-10-29';

export function habitScopeFixture() {
  const workspace = emptyWorkspace();
  const habit = setHabitSchedule(
    {
      id: 'speaking',
      name,
      category: 'Học tập',
      days: [0, 1, 2, 3, 4, 5, 6],
      weeklyTarget: 7,
      minutes: 30,
      archived: false,
      logs: { '2026-10-25': 'done' },
    },
    '2026-10-25',
    '09:00',
    now,
    { type: 'date', date: '2026-12-01' },
  );
  workspace.habits.habits = [habit];
  const generated = generateHabitRange(
    [habit],
    workspace.planner,
    [],
    new Date(2026, 9, 25),
    new Date(2026, 10, 2),
    new Set(),
    +now,
  );
  workspace.tasks.tasks = generated.tasks.map((t) => {
    if (t.habitDate === selectedDate)
      return {
        ...t,
        checklist: [
          { id: 'a', text: 'Chọn chủ đề', done: false },
          { id: 'b', text: 'Nói thử', done: false },
        ],
      };
    if (t.habitDate === protectedDate) return { ...t, completed: true };
    if (t.habitDate === privateDate)
      return {
        ...t,
        checklist: [{ id: 'private', text: 'Bước riêng', done: false }],
      };
    return t;
  });
  workspace.planner = {
    ...generated.planner,
    blocks: generated.planner.blocks.map((b) =>
      b.habitDate === privateDate ? { ...b, habitOverride: true } : b,
    ),
  };
  return workspace;
}
