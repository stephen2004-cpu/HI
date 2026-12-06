import { checklistContent, type ChecklistStep } from './checklist';
import { orderedRules } from './habitLimits';
import {
  HABIT_KEY,
  habitChecklist,
  habitOccurrence,
  loadHabits,
  localDate,
  saveHabits,
  validDate,
  type Habit,
} from './habits';
import {
  PLANNER_KEY,
  addDays,
  dateInput,
  loadPlanner,
  savePlanner,
  type Planner,
  type TimeBlock,
} from './planner';
import { TASK_KEY, checklistEdit, writeTaskStore, type Task } from './tasks';
import * as storage from './workspaceStorage';

function futureEditDate(habit: Habit, date: string, now: Date) {
  const today = localDate(now);
  const next = localDate(addDays(new Date(`${date}T12:00:00`), 1));
  const todayStarted =
    !!habit.logs[today] ||
    (habitOccurrence(habit, today)?.start ?? Infinity) <= +now;
  const from = todayStarted ? localDate(addDays(now, 1)) : today;
  return next > from ? next : from;
}

export function editHabitChecklist(
  habit: Habit,
  task: Task,
  steps: ChecklistStep[],
  tasks: Task[],
  protectedIds: Set<string>,
  now = new Date(),
) {
  if (
    task.habitId !== habit.id ||
    !task.habitDate ||
    !validDate(task.habitDate)
  )
    throw Error('Không tìm được ngày của thói quen. Chưa lưu Checklist.');
  const effectiveDate = futureEditDate(habit, task.habitDate, now);
  const template = steps.map((step) => ({ ...step, done: false }));
  return {
    habit: {
      ...habit,
      checklistRules: [
        ...(habit.checklistRules ?? []).filter(
          (r) => r.effectiveDate < effectiveDate,
        ),
        { effectiveDate, steps: template },
      ],
    },
    tasks: tasks.map((t) => {
      if (t.id === task.id) return { ...t, ...checklistEdit(t, steps) };
      if (
        t.habitId !== habit.id ||
        !t.habitDate ||
        t.habitDate < effectiveDate ||
        !validDate(t.habitDate) ||
        t.deletedAt !== undefined ||
        t.completed ||
        habit.logs[t.habitDate] ||
        protectedIds.has(t.id) ||
        t.checklist?.some((step) => step.done)
      )
        return t;
      const previous = habitChecklist(habit, t.habitDate);
      if (
        t.checklist &&
        (!previous ||
          checklistContent(t.checklist) !== checklistContent(previous))
      )
        return t;
      return { ...t, checklist: structuredClone(template) };
    }),
  };
}

export function editHabitTime(
  habit: Habit,
  original: TimeBlock,
  edited: TimeBlock,
  now = new Date(),
) {
  if (
    original.recurringHabitId !== habit.id ||
    !original.habitDate ||
    !validDate(original.habitDate) ||
    !habit.recurrence ||
    habit.recurrence.trackingOnly ||
    habit.recurrence.endedAt !== undefined ||
    habit.archived ||
    habit.deletedAt !== undefined
  )
    throw Error('Lịch lặp của thói quen đã thay đổi hoặc không còn hoạt động.');
  const minutes = (edited.end - edited.start) / 60000;
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
    throw Error('Thời lượng áp dụng cho các lần sau phải từ 1 đến 1.440 phút.');
  const time = dateInput(edited.start).slice(11);
  const today = localDate(now);
  let effectiveDate = futureEditDate(habit, original.habitDate, now);
  if (effectiveDate === today && +new Date(`${today}T${time}`) <= +now)
    effectiveDate = localDate(addDays(now, 1));
  const rules = orderedRules(habit.recurrence);
  const baseline = rules.filter((r) => r.effectiveDate <= effectiveDate).at(-1);
  if (!baseline)
    throw Error('Không tìm được lịch lặp tương ứng. Chưa đổi giờ.');
  const updated: Habit = {
    ...habit,
    minutes,
    recurrence: {
      ...habit.recurrence,
      rules: [
        ...rules.filter((r) => r.effectiveDate < effectiveDate),
        ...(baseline.effectiveDate === effectiveDate
          ? []
          : [
              {
                ...baseline,
                id: crypto.randomUUID(),
                effectiveDate,
                time,
                minutes,
              },
            ]),
        ...rules
          .filter((r) => r.effectiveDate >= effectiveDate)
          .map((r) => ({ ...r, time, minutes })),
      ],
    },
  };
  return { habit: updated, effectiveDate };
}

/** Save the occurrence and its shared settings together, restoring any earlier writes on failure. */
export function persistHabitEdit(
  habits: Habit[],
  { tasks, planner }: { tasks?: Task[]; planner?: Planner },
) {
  if (loadHabits().error || (planner && loadPlanner().error)) return false;
  const writes = [
    ...(tasks
      ? [
          {
            key: TASK_KEY,
            event: 'lbd-tasks-updated',
            save: () => writeTaskStore(tasks),
          },
        ]
      : []),
    ...(planner
      ? [
          {
            key: PLANNER_KEY,
            event: 'lbd-planner-updated',
            save: () => savePlanner(planner),
          },
        ]
      : []),
    {
      key: HABIT_KEY,
      event: 'lbd-habits-updated',
      save: () => saveHabits(habits),
    },
  ].map((write) => ({ ...write, before: storage.getItem(write.key) }));
  const saved = [];
  for (const write of writes) {
    if (!write.save()) {
      for (const prior of saved.reverse()) {
        try {
          const key = storage.scopedKey(prior.key);
          if (prior.before === null) localStorage.removeItem(key);
          else localStorage.setItem(key, prior.before);
          window.dispatchEvent(new Event(prior.event));
        } catch {
          // Continue restoring the other documents if one restoration fails.
        }
      }
      return false;
    }
    saved.push(write);
  }
  if (planner) window.dispatchEvent(new Event('lbd-planner-updated'));
  return true;
}
