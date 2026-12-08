import { flashDay, type FlashDeck } from './flashcards';
import { loadHabits, saveHabits, setHabitSchedule, type Habit } from './habits';
import { mapTabScope, updateLifeMap } from './lifeMapStorage';
import { mapBounds } from './lifeMap';
import { dateInput, loadPlanner } from './planner';
import { persistTaskCalendar } from './taskScheduling';
import { readTaskStore, type Task } from './tasks';

export function scheduleFlashReview(
  deck: FlashDeck,
  time: string,
  minutes: number,
) {
  const start = +new Date(time);
  if (
    !Number.isFinite(start) ||
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > 180
  )
    throw Error('Chọn ngày giờ và thời lượng ôn hợp lệ.');
  const date = flashDay(new Date(start));
  const id = `flash-review:${deck.id}:${date}`;
  const stored = readTaskStore(),
    planner = loadPlanner();
  if (stored.error || planner.error)
    throw Error('Không đọc được dữ liệu Lịch hoặc Task.');
  const old = stored.tasks.find((task) => task.id === id);
  if (old?.deletedAt !== undefined)
    throw Error('Lần ôn ngày này đã bị xóa. Hãy chọn một ngày khác.');
  const task: Task = {
    id,
    completed: false,
    group: 'schedule',
    notes: '',
    color: '',
    ...old,
    title: `Ôn ${deck.name}`,
    flashDeckId: deck.id,
    timing: {
      mode: 'timer',
      focusCount: 1,
      breakMinutes: 0,
      focusMinutes: minutes,
    },
  };
  const blockId = `flash-block:${id}`;
  const blocks = planner.data.blocks.filter((b) => b.id !== blockId);
  const existing = planner.data.blocks.find((b) => b.id === blockId);
  if (
    !persistTaskCalendar(
      [...stored.tasks.filter((item) => item.id !== id), task],
      {
        ...planner.data,
        blocks: [
          ...blocks,
          {
            ...existing,
            id: blockId,
            taskId: id,
            title: task.title,
            start,
            end: start + minutes * 60000,
            color: existing?.color ?? '',
          },
        ],
      },
    )
  )
    throw Error('Chưa lưu được lịch ôn.');
  return date;
}

export function createFlashHabit(
  deck: FlashDeck,
  time: string,
  minutes: number,
) {
  const { habits, error } = loadHabits();
  if (error) throw Error('Không đọc được danh sách thói quen.');
  const id = `flash-habit:${deck.id}`;
  const existing = habits.find((habit) => habit.id === id);
  if (existing?.deletedAt !== undefined)
    throw Error('Thói quen ôn Deck này đã được xóa.');
  if (existing) return false;
  if (
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > 180
  )
    throw Error('Chọn giờ và thời lượng hợp lệ.');
  const habit: Habit = {
    id,
    name: `Ôn ${deck.name}`,
    category: 'Học tập',
    days: [0, 1, 2, 3, 4, 5, 6],
    weeklyTarget: 7,
    minutes,
    archived: false,
    logs: {},
  };
  const scheduled = setHabitSchedule(habit, flashDay(), time);
  if (
    !saveHabits([
      ...habits,
      {
        ...scheduled,
        recurrence: { ...scheduled.recurrence!, trackingOnly: true },
      },
    ])
  )
    throw Error('Chưa lưu được thói quen ôn.');
  return true;
}

export async function linkFlashLifeMap(
  scope: string,
  tab: string,
  deck: FlashDeck,
) {
  const id = `flash-deck:${deck.id}`;
  await updateLifeMap(mapTabScope(scope, tab), (current) => {
    const old = current.nodes.find((node) => node.id === id);
    if (old)
      return old.title === deck.name
        ? current
        : {
            ...current,
            nodes: current.nodes.map((node) =>
              node.id === id ? { ...node, title: deck.name } : node,
            ),
          };
    const bounds = mapBounds(current.nodes);
    return {
      ...current,
      nodes: [
        ...current.nodes,
        {
          id,
          flashDeckId: deck.id,
          title: deck.name,
          note: 'Nhấp đúp để mở Deck ôn tập.',
          color: 'gold',
          icon: 'book',
          x: bounds.x + bounds.width / 2 - 88,
          y: bounds.y + bounds.height + 64,
        },
      ],
    };
  });
}

export const defaultFlashReviewTime = () => dateInput(Date.now() + 3600000);
