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
  [1, 2, 1],
  [5, 10, 5],
  [25, 50, 25],
  [60, 120, 60],
  [120, 240, 120],
  [480, 960, 480],
])('flat rate at %i minutes', (m, xp, coins) =>
  expect(focusPay(m * 60000)).toEqual({ xp, coins }),
);
it('credits partial minutes, avoids overlaps and replay, gives welcome once', () => {
  const history = [
    session(time + 2 * 60000, time + 25 * 60000, 'B'),
    session(time, time + 3 * 60000),
  ];
  const game = collect(fresh(), { ...a, history }, time + 25 * 60000);
  expect(game).toMatchObject({ xp: 75, coins: 75 });
  expect(collect(game, { ...a, history }, time + 26 * 60000)).toBe(game);
  expect(estimate(game, 1500)).toEqual({
    xp: 50,
    coins: 25,
  });
  expect(stage(game)).toBe(1);
  expect(buy(game, 6)).toBe(false);
  expect(buy(game, 0)).toBe(true);
  expect(validFalcon(game)).toBe(true);
  game.coins++;
  expect(validFalcon(game)).toBe(false);
});
it('skips pauses and breaks and keeps a fixed rate across midnight', () => {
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
    xp: 155,
    coins: 115,
  });
});
it('pays every task and habit and excludes existing work and work while disabled', () => {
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
  expect(game.xp).toBe(80);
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

it('pays six steps plus their task once and preserves old balances', () => {
  const tasks = [
    {
      id: 'report',
      completed: true,
      checklist: Array.from({ length: 6 }, (_, i) => ({
        id: String(i),
        done: true,
      })),
    },
  ] as Activity['tasks'];
  const done = { ...a, tasks };
  const g = collect(fresh(), done, time);
  expect(g).toMatchObject({ xp: 11, coins: 61 });
  expect(collect(collect(g, a, time), done, time)).toBe(g);
  const old = fresh();
  delete old.minuteRemainder;
  const migrated = collect(
    old,
    { ...a, tasks: tasks.map((t) => ({ ...t, completed: false })) },
    time,
  );
  expect(migrated).toMatchObject({ xp: 0, coins: 50 });
  expect(collect(migrated, done, time).xp).toBe(5);
});
it('credits running minutes once, carries seconds through reload and closes without duplication', () => {
  const part = (s: number) => session(time, time + s * 1000);
  let g = collect(fresh(), a, time + 61000, part(61));
  expect(g).toMatchObject({ coins: 51, xp: 2 });
  g = collect(JSON.parse(JSON.stringify(g)), a, time + 600000, part(600));
  expect(g).toMatchObject({ coins: 60, xp: 45 });
  g = collect(g, { ...a, history: [part(630)] }, time + 630000);
  expect(g).toMatchObject({ coins: 60, xp: 45, minuteRemainder: 30000 });
  const second = session(time + 700000, time + 730000, 'B');
  expect(estimate(g, 30)).toEqual({ xp: 2, coins: 1 });
  const final = collect(
    g,
    { ...a, history: [second, part(630)] },
    time + 730000,
  );
  expect(final).toMatchObject({ xp: 47, coins: 61 });
  expect(validFalcon(final)).toBe(true);
});
