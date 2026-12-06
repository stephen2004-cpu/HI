import * as workspaceStorage from './workspaceStorage';
import { validChecklist, type ChecklistStep } from './checklist';
import { addDays, dayStart, weekStart } from './planner';
import {
  allowedByEnding,
  endingReached,
  orderedRules,
  type HabitEnding,
} from './habitLimits';
export type { HabitEnding } from './habitLimits';
export type HabitStatus = 'done' | 'rest';
export type Habit = {
  deletedAt?: number;
  deletedHistory?: boolean;
  resumeAfterArchive?: boolean;
  recurrence?: HabitRecurrence;
  checklistRules?: { effectiveDate: string; steps: ChecklistStep[] }[];
  id: string;
  name: string;
  category: string;
  days: number[];
  weeklyTarget: number;
  minutes: number;
  archived: boolean;
  logs: Record<string, HabitStatus>;
};
export const HABIT_KEY = 'lbd-focus-v2-habits';
export const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function validDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T12:00:00`);
  return Number.isFinite(+d) && localDate(d) === s;
}
export function habitChecklist(habit: Habit, date: string) {
  return habit.checklistRules
    ?.filter((rule) => rule.effectiveDate <= date)
    .at(-1)?.steps;
}
export function loadHabits(): { habits: Habit[]; error: boolean } {
  try {
    const raw = workspaceStorage.getItem(HABIT_KEY);
    if (raw === null) return { habits: [], error: false };
    const x = JSON.parse(raw);
    if (
      x.version !== 1 ||
      !Array.isArray(x.habits) ||
      !x.habits.every(validHabit) ||
      new Set(x.habits.map((h: Habit) => h.id)).size !== x.habits.length
    )
      throw Error();
    return { habits: x.habits, error: false };
  } catch {
    return { habits: [], error: true };
  }
}
export function saveHabits(habits: Habit[]) {
  try {
    workspaceStorage.setItem(HABIT_KEY, JSON.stringify({ version: 1, habits }));
    if (typeof window !== 'undefined')
      window.dispatchEvent(new Event('lbd-habits-updated'));
    return true;
  } catch {
    return false;
  }
}
export function cycleLog(h: Habit, date: string, today = new Date()): Habit {
  if (
    h.deletedAt !== undefined ||
    h.archived ||
    !validDate(date) ||
    date > localDate(today) ||
    (!h.logs[date] && !habitScheduledOn(h, date))
  )
    return h;
  const logs = { ...h.logs };
  if (!logs[date]) logs[date] = 'done';
  else if (logs[date] === 'done') logs[date] = 'rest';
  else delete logs[date];
  return { ...h, logs };
}
export function habitProgress(h: Habit, date: Date, today = new Date()) {
  const start = weekStart(date, 1),
    week = Array.from({ length: 7 }, (_, i) => localDate(addDays(start, i))),
    monthPrefix = localDate(date).slice(0, 7);
  const monthDays = Array.from(
    { length: new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() },
    (_, i) => new Date(date.getFullYear(), date.getMonth(), i + 1),
  );
  let streak = 0,
    previous = dayStart(today);
  if (!h.logs[localDate(previous)]) previous = addDays(previous, -1);
  const dates = Object.keys(h.logs).sort();
  const earliest = dates[0];
  while (earliest && localDate(previous) >= earliest) {
    const key = localDate(previous);
    if (h.logs[key] || habitScheduledOn(h, key)) {
      if (h.logs[key] === 'done') streak++;
      else if (h.logs[key] !== 'rest') break;
    }
    previous = addDays(previous, -1);
  }
  return {
    weekDone: week.filter((d) => h.logs[d] === 'done').length,
    monthDone: Object.entries(h.logs).filter(
      ([d, s]) => d.startsWith(monthPrefix) && s === 'done',
    ).length,
    monthScheduled: monthDays.filter((d) => habitScheduledOn(h, localDate(d)))
      .length,
    streak,
  };
}

export type HabitRule = {
  ending?: HabitEnding;
  id: string;
  effectiveDate: string;
  startDate: string;
  time: string;
  days: number[];
  minutes: number;
};
export type HabitRecurrence = {
  trackingOnly?: boolean;
  rules: HabitRule[];
  pauses: { from: number; to?: number }[];
  endedAt?: number;
};
export function validRecurrence(r: HabitRecurrence) {
  return (
    !!r &&
    (r.trackingOnly === undefined || typeof r.trackingOnly === 'boolean') &&
    Array.isArray(r.rules) &&
    r.rules.length > 0 &&
    r.rules.every(
      (x) =>
        x &&
        typeof x.id === 'string' &&
        validDate(x.effectiveDate) &&
        validDate(x.startDate) &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time) &&
        Array.isArray(x.days) &&
        x.days.length > 0 &&
        new Set(x.days).size === x.days.length &&
        x.days.every((n) => Number.isInteger(n) && n >= 0 && n <= 6) &&
        Number.isInteger(x.minutes) &&
        x.minutes >= 1 &&
        x.minutes <= 1440 &&
        (x.ending === undefined ||
          (x.ending &&
            (x.ending.type === 'count'
              ? Number.isSafeInteger(x.ending.count) && x.ending.count > 0
              : x.ending.type === 'date' &&
                validDate(x.ending.date) &&
                x.ending.date >= x.startDate))),
    ) &&
    Array.isArray(r.pauses) &&
    r.pauses.every(
      (p) =>
        p &&
        Number.isFinite(p.from) &&
        p.from >= 0 &&
        (p.to === undefined || (Number.isFinite(p.to) && p.to >= p.from)),
    ) &&
    (r.endedAt === undefined || (Number.isFinite(r.endedAt) && r.endedAt >= 0))
  );
}
export function recurrenceState(
  h: Habit,
  now = new Date(),
): 'off' | 'active' | 'paused' | 'ended' {
  return !h.recurrence
    ? 'off'
    : h.recurrence.endedAt !== undefined || endingReached(h.recurrence, now)
      ? 'ended'
      : h.recurrence.trackingOnly
        ? 'off'
        : h.recurrence.pauses.some((p) => p.to === undefined)
          ? 'paused'
          : 'active';
}
export function setHabitSchedule(
  h: Habit,
  startDate: string,
  time: string,
  now = new Date(),
  ending?: HabitEnding,
): Habit {
  if (h.recurrence?.endedAt !== undefined) return h;
  const r = h.recurrence ?? { rules: [], pauses: [] };
  const last = r.rules.at(-1);
  if (
    last &&
    last.startDate === startDate &&
    last.time === time &&
    last.minutes === h.minutes &&
    JSON.stringify([...last.days].sort()) ===
      JSON.stringify([...h.days].sort()) &&
    JSON.stringify(last.ending) === JSON.stringify(ending)
  )
    return h;
  const today = localDate(now);
  const alreadyStarted =
    +new Date(`${today}T${time}:00`) <= +now ||
    (habitOccurrence(h, today)?.start ?? Infinity) <= +now ||
    !!h.logs?.[today];
  const rule: HabitRule = {
    id: crypto.randomUUID(),
    effectiveDate: r.rules.length
      ? localDate(alreadyStarted ? addDays(now, 1) : now)
      : startDate,
    startDate,
    time,
    days: [...h.days],
    minutes: h.minutes,
    ...(ending ? { ending } : {}),
  };
  return { ...h, recurrence: { ...r, rules: [...r.rules, rule] } };
}
export function pauseHabit(h: Habit, now = Date.now()): Habit {
  if (recurrenceState(h, new Date(now)) !== 'active') return h;
  return {
    ...h,
    recurrence: {
      ...h.recurrence!,
      pauses: [...h.recurrence!.pauses, { from: now }],
    },
  };
}
export function resumeHabit(h: Habit, now = Date.now()): Habit {
  if (recurrenceState(h, new Date(now)) !== 'paused') return h;
  return {
    ...h,
    recurrence: {
      ...h.recurrence!,
      pauses: h.recurrence!.pauses.map((p) =>
        p.to === undefined ? { ...p, to: Math.max(p.from, now) } : p,
      ),
    },
  };
}
export function endHabit(h: Habit, now = Date.now()): Habit {
  if (!h.recurrence || h.recurrence.endedAt !== undefined) return h;
  return { ...h, recurrence: { ...h.recurrence, endedAt: now } };
}
export function habitOccurrence(h: Habit, date: string) {
  if (h.deletedAt !== undefined || !h.recurrence || !validDate(date))
    return undefined;
  const rule = orderedRules(h.recurrence)
    .reverse()
    .find((r) => r.effectiveDate <= date);
  if (
    !rule ||
    date < rule.startDate ||
    !rule.days.includes(new Date(`${date}T12:00:00`).getDay()) ||
    !allowedByEnding(h.recurrence, date)
  )
    return undefined;
  const start = new Date(`${date}T${rule.time}:00`).getTime();
  if (
    (h.recurrence.endedAt !== undefined && start >= h.recurrence.endedAt) ||
    h.recurrence.pauses.some(
      (p) => start >= p.from && (p.to === undefined || start < p.to),
    )
  )
    return undefined;
  return {
    start,
    end: start + rule.minutes * 60000,
    minutes: rule.minutes,
    ruleId: rule.id,
  };
}

// Keep existing logs editable; untouched dates follow their effective historical rule.
export function habitScheduledOn(h: Habit, date: string) {
  if (!validDate(date)) return false;
  return h.recurrence
    ? !!habitOccurrence(h, date)
    : h.days.includes(new Date(`${date}T12:00:00`).getDay());
}

export function archiveHabit(h: Habit, now = Date.now()): Habit {
  if (h.deletedAt !== undefined) return h;
  return {
    ...pauseHabit(h, now),
    archived: true,
    resumeAfterArchive: recurrenceState(h, new Date(now)) === 'active',
  };
}
export function restoreHabit(h: Habit, now = Date.now()): Habit {
  if (h.deletedAt !== undefined) return h;
  return {
    ...(h.resumeAfterArchive ? resumeHabit(h, now) : h),
    archived: false,
    resumeAfterArchive: undefined,
  };
}

export function validHabit(h: Habit) {
  return (
    h &&
    typeof h.id === 'string' &&
    h.id &&
    typeof h.name === 'string' &&
    h.name.trim() &&
    typeof h.category === 'string' &&
    Array.isArray(h.days) &&
    h.days.length > 0 &&
    new Set(h.days).size === h.days.length &&
    h.days.every((n) => Number.isInteger(n) && n >= 0 && n <= 6) &&
    Number.isInteger(h.weeklyTarget) &&
    h.weeklyTarget >= 1 &&
    h.weeklyTarget <= h.days.length &&
    Number.isInteger(h.minutes) &&
    h.minutes >= 1 &&
    h.minutes <= 1440 &&
    typeof h.archived === 'boolean' &&
    (h.deletedAt === undefined ||
      (Number.isSafeInteger(h.deletedAt) && h.deletedAt > 0)) &&
    (h.deletedHistory === undefined || typeof h.deletedHistory === 'boolean') &&
    (h.resumeAfterArchive === undefined ||
      typeof h.resumeAfterArchive === 'boolean') &&
    (h.recurrence === undefined || validRecurrence(h.recurrence)) &&
    (h.checklistRules === undefined ||
      (Array.isArray(h.checklistRules) &&
        h.checklistRules.every(
          (rule, index, rules) =>
            !!rule &&
            validDate(rule.effectiveDate) &&
            (!index || rules[index - 1].effectiveDate < rule.effectiveDate) &&
            validChecklist(rule.steps) &&
            rule.steps.every((step) => !step.done),
        ))) &&
    h.logs &&
    typeof h.logs === 'object' &&
    !Array.isArray(h.logs) &&
    Object.entries(h.logs).every(
      ([d, s]) => validDate(d) && ['done', 'rest'].includes(s),
    )
  );
}

// Tombstones are intentionally retained for sync/import protection, never as an active habit.
export function deleteHabit(
  h: Habit,
  eraseHistory = false,
  now = Date.now(),
): Habit {
  if (h.deletedAt !== undefined) return h;
  return {
    ...endHabit(h, now),
    archived: true,
    deletedAt: now,
    deletedHistory: eraseHistory,
    logs: eraseHistory ? {} : { ...h.logs },
    resumeAfterArchive: false,
  };
}
export function mergeHabitDeletions(local: Habit[], remote: Habit[]): Habit[] {
  const deleted = new Map(
    remote.filter((h) => h.deletedAt !== undefined).map((h) => [h.id, h]),
  );
  return [
    ...local.map((h) => deleted.get(h.id) ?? h),
    ...[...deleted.values()].filter((h) => !local.some((x) => x.id === h.id)),
  ];
}
