import { expect, it } from 'vitest';
import { moveLeaf, validWeeks, type Branch } from './weekly';
import { CHECKLIST_BUCKET } from './checklist';
const item = {
  id: 'a',
  name: 'Buổi Gym 1',
  done: true,
  light: true,
  star: true,
  documents: [
    {
      id: 'file',
      name: 'Bài tập',
      file: {
        bucket: CHECKLIST_BUCKET,
        path: '01234567-1234-1234-1234-012345678901/01234567-1234-1234-1234-012345678902',
        size: 100,
        mime: 'application/pdf',
        name: 'Gym.pdf',
      },
    },
  ],
} as const;
const groups: Branch[] = [
  {
    id: 'gym',
    name: 'Gym',
    items: [
      { ...item, documents: [...item.documents] },
      { id: 'b', name: 'Gym 2', done: false, light: false },
    ],
  },
  { id: 'personal', name: 'Cá nhân', items: [] },
];
it('moves intact files and flags without mutating existing groups', () => {
  const reordered = moveLeaf(groups, 'a', 'b');
  expect(reordered[0].items[1]).toEqual(item);
  const moved = moveLeaf(reordered, 'a', 'branch:personal');
  expect(moved[1].items).toEqual([item]);
  expect(groups[0].items[0]).toEqual(item);
  expect(validWeeks({ '2026-10-05': JSON.parse(JSON.stringify(moved)) })).toBe(
    true,
  );
  expect(moveLeaf(groups, 'a', 'missing')).toBe(groups);
});
it('rejects unsafe or duplicated weekly documents', () => {
  const test = (documents: unknown[]) =>
    validWeeks({
      '2026-10-05': [{ ...groups[0], items: [{ ...item, documents }] }],
    });
  expect(test([...item.documents, ...item.documents])).toBe(false);
  expect(test([{ id: 'x', name: 'Link', url: 'javascript:void(0)' }])).toBe(
    false,
  );
});

import { deadlineState } from './weekly';
it('switches urgency at seven days, 24h and expiry and stops on completion', () => {
  const at = (deadline: number, done = false) =>
    deadlineState({ deadline, done }, 0);
  expect([
    at(604800001),
    at(604800000),
    at(86400001),
    at(86400000),
    at(1),
    at(0),
    at(-1),
    at(-1, true),
  ]).toEqual(['safe', 'soon', 'soon', 'urgent', 'urgent', 'late', 'late', '']);
});
