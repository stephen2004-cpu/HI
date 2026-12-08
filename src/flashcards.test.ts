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
it('uses the SM-2 quality formula, previous ease factor and one-day lapse', () => {
  const first = flashSchedule('hard', day);
  expect(first).toEqual({
    ease: 2.36,
    interval: 1,
    repetitions: 1,
    due: '2026-12-10',
  });
  const second = flashSchedule('easy', first.due, first);
  expect(second).toEqual({
    ease: 2.46,
    interval: 6,
    repetitions: 2,
    due: '2026-12-16',
  });
  const third = flashSchedule('good', second.due, second);
  expect(third).toEqual({
    ease: 2.46,
    interval: 15,
    repetitions: 3,
    due: '2026-12-31',
  });
  expect(flashSchedule('again', third.due, third)).toEqual({
    ease: 1.92,
    interval: 1,
    repetitions: 0,
    due: '2027-01-01',
  });
  expect(flashSchedule('again', day, { ...first, ease: 1.3 }).ease).toBe(1.3);
  expect(flashSchedule('good', day, { ...second, ease: 1.4 }).interval).toBe(9);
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
