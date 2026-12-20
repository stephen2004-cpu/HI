import { expect, it } from 'vitest';
import {
  collect,
  createFalcon,
  focusPay,
  buy,
  validFalcon,
  stage,
  estimate,
  type Activity,
} from './falcon';
import type { RecordEntry } from './engine';
const a: Activity = {
  tasks: [],
  habits: [],
  items: [],
  week: '2026-10-05',
  today: '2026-10-05',
  history: [],
};
const time = +new Date('2026-10-05T12:00:00');
const fresh = () => createFalcon('Mây', 1, a, time);
const session = (start: number, end: number, id = 'A'): RecordEntry => ({
  start,
  end,
  actualSeconds: (end - start) / 1000,
  seconds: (end - start) / 1000,
  status: 'completed',
  id,
  name: 'Study',
  type: 'Học tập',
});
it.each([
  [25, 25, 20],
  [60, 60, 48],
  [75, 72, 57],
  [120, 108, 84],
  [240, 156, 132],
  [300, 168, 144],
])('daily curve at %i minutes', (m, xp, coins) =>
  expect(focusPay(m * 60000)).toEqual({ xp, coins }),
);
it('credits partial minutes, avoids overlaps and replay, gives welcome once', () => {
  const history = [
    session(time + 2 * 60000, time + 25 * 60000, 'B'),
    session(time, time + 3 * 60000),
  ];
  const game = collect(fresh(), { ...a, history }, time + 25 * 60000);
  expect(game).toMatchObject({ xp: 50, coins: 70 });
  expect(collect(game, { ...a, history }, time + 26 * 60000)).toBe(game);
  expect(estimate(game, 1500, new Date(time + 25 * 60000))).toEqual({
    xp: 25,
    coins: 20,
  });
  expect(stage(game)).toBe(1);
  expect(buy(game, 6)).toBe(false);
  expect(buy(game, 0)).toBe(true);
  expect(validFalcon(game)).toBe(true);
  game.coins++;
  expect(validFalcon(game)).toBe(false);
});
it('skips pauses and breaks and resets the rate at local midnight', () => {
  const mid = +new Date('2026-10-06T00:00:00');
  const history: RecordEntry[] = [
    {
      ...session(mid - 4200000, mid + 300000),
      actualSeconds: 3900,
      activeSpans: [
        [mid - 4200000, mid - 600000],
        [mid, mid + 300000],
      ],
    },
    { ...session(time, time + 600000, 'B'), type: 'Nghỉ ngơi' },
  ];
  expect(collect(fresh(), { ...a, history }, mid + 300000)).toMatchObject({
    xp: 90,
    coins: 102,
  });
});
it('caps rewards per day and excludes existing work and work while disabled', () => {
  const tasks = Array.from({ length: 8 }, (_, i) => ({
    id: String(i),
    completed: true,
  })) as Activity['tasks'];
  const habits = tasks.map((t) => ({
    id: t.id,
    logs: { [a.today]: 'done' },
  })) as Activity['habits'];
  const input = { ...a, tasks, habits };
  const game = collect(fresh(), input, time);
  expect(game.xp).toBe(40);
  expect(collect(game, input, time + 86400000)).toBe(game);
  expect(collect(createFalcon('A', 1, input, time), input, time).xp).toBe(0);
  game.mode = 'Tắt';
  expect(
    collect(
      game,
      { ...input, history: [session(time, time + 600000)] },
      time + 600000,
    ),
  ).toBe(game);
});
it('credits each weekly milestone only once', () => {
  const items = Array.from({ length: 5 }, (_, i) => ({
    id: String(i),
    name: 'a',
    done: i < 4,
    light: false,
    star: i < 3,
  }));
  const game = collect(fresh(), { ...a, items }, time);
  expect(game.xp).toBe(50);
  expect(collect(game, { ...a, items }, time)).toBe(game);
});
