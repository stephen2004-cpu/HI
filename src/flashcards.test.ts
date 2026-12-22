import { expect, it } from 'vitest';
import {
  emptyFlashcards,
  flashDayAfter,
  flashQueue,
  flashSchedule,
  validFlashcards,
  type FlashCard,
} from './flashcards';

const day = '2026-12-09';
it('uses distinct fixed intervals on the first review and later reviews', () => {
  const cases = [
    ['again', 1, '2026-12-10'],
    ['hard', 2, '2026-12-11'],
    ['good', 4, '2026-12-13'],
    ['easy', 7, '2026-12-16'],
  ] as const;
  const oldPlan = { ease: 2.6, interval: 30, repetitions: 5, due: day };
  for (const [rating, interval, due] of cases) {
    expect(flashSchedule(rating, day)).toMatchObject({ interval, due });
    expect(flashSchedule(rating, day, oldPlan)).toMatchObject({ interval, due });
  }
});
it('shortens the interval when forgotten and preserves compatible review metadata', () => {
  const first = flashSchedule('easy', '2026-12-23');
  expect(first).toEqual({ ease: 2.6, interval: 7, repetitions: 1, due: '2026-12-30' });
  const forgotten = flashSchedule('again', first.due, first);
  expect(forgotten).toEqual({ ease: 2.06, interval: 1, repetitions: 0, due: '2026-12-31' });
  expect(flashSchedule('easy', forgotten.due, forgotten).due).toBe('2027-01-07');
  expect(flashSchedule('again', day, { ...first, ease: 1.3 }).ease).toBe(1.3);
});
it('orders overdue before new and excludes future dates across a calendar change', () => {
  const newCard: FlashCard = {
    id: 'new',
    deckId: 'deck',
    front: { text: 'Q' },
    back: { text: 'A' },
  };
  const future = { ...newCard, id: 'future', plan: flashSchedule('good', day) };
  expect(flashQueue([newCard, future], day).map((card) => card.id)).toEqual([
    'new',
  ]);
  expect(
    flashQueue([newCard, future], future.plan.due).map((card) => card.id),
  ).toEqual(['future', 'new']);
  expect(flashDayAfter('2026-03-08', 1)).toBe('2026-03-09');
  expect(flashDayAfter('2028-02-28', 1)).toBe('2028-02-29');
  const base = {
    ...emptyFlashcards,
    decks: [{ id: 'deck', name: 'Deck', category: '', updated: 1 }],
  };
  expect(validFlashcards({ ...base, cards: [future] })).toBe(true);
  expect(
    validFlashcards({
      ...base,
      cards: [{ ...future, plan: { ...future.plan, due: '2026-02-30' } }],
    }),
  ).toBe(false);
});
