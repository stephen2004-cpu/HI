import { it, expect } from 'vitest';
import { seriesFixture } from '../e2e/task-series-fixture';
import { cleanupCalendar } from './calendarCleanup';
import { validWorkspace } from './workspace';
import { generateTaskRange, visibleTaskInstances } from './taskRecurrence';
it('clears standalone and recurring tasks, flash review blocks, checklists and preserves other documents', () => {
  const { workspace: w } = seriesFixture(true);
  w.planner.preferences.flashcards = { version:1, decks: [], cards: [], reviews: [] };
  w.tasks.tasks.push({
    id: 'flash-review:d:2026-12-28',
    title: 'Ôn',
    notes: '',
    color: '',
    group: 'do',
    completed: true,
    flashDeckId: 'd',
  });
  w.planner.blocks.push({
    ...w.planner.blocks[0],
    id: 'flash-block:1',
    taskId: 'flash-review:d:2026-12-28',
  });
  const before = structuredClone(w);
  const { tasks, planner } = cleanupCalendar(w);
  expect(w).toEqual(before);
  expect(planner.preferences).toEqual(before.planner.preferences);
  expect(planner.blocks).toHaveLength(0);
  expect(tasks.every((t) => t.deletedAt && !t.checklist)).toBe(true);
  expect(
    visibleTaskInstances(
      generateTaskRange(tasks, new Date(2026, 10, 14), new Date(2026, 10, 30)),
    ),
  ).toHaveLength(0);
  expect(validWorkspace({ ...w, planner, tasks: { version: 1, tasks } })).toBe(
    true,
  );
});
