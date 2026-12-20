import type { RecordEntry } from './engine';
import type { Task } from './tasks';
import type { Habit } from './habits';
import type { Leaf } from './weekly';

export const stages = [
  'Quả trứng',
  'Chào đời',
  'Chim non',
  'Tập bay',
  'Trưởng thành',
  'Kết đôi',
  'Xây tổ',
  'Đón con',
];
export const thresholds = [0, 50, 250, 600, 1200, 1800, 2400, 3000];
export const modes = ['Nhẹ nhàng', 'Đầy đủ', 'Yên tĩnh', 'Tắt'] as const;
export const goods = [
  ['Cá nhỏ', 5, '🐟'],
  ['Bữa ăn đặc biệt', 20, '🍱'],
  ['Bữa ăn gia đình', 50, '🍽️'],
  ['Khăn vàng', 80, '🧣'],
  ['Kính phi công', 150, '🕶️'],
  ['Tai nghe Focus', 250, '🎧'],
  ['Vương miện', 800, '👑'],
  ['Tổ lông vũ', 150, '🪶'],
  ['Tổ hoa anh đào', 400, '🌸'],
  ['Tổ hoàng gia', 1000, '🏰'],
  ['Rừng hoa anh đào', 1500, '🌸'],
  ['Đảo trên mây', 3000, '☁️'],
] as const;
export const unlock = [1, 2, 7, 1, 3, 2, 4, 1, 3, 5, 4, 5];
type Span = [number, number];
type Entry = {
  id: string;
  at: number;
  label: string;
  xp: number;
  coins: number;
  bird: string;
  liveMs?: number;
};
type Family = {
  name: string;
  color: number;
  partner?: string;
  mate?: number;
  nest?: boolean;
  children?: string[];
  born?: number;
};
export type Falcon = {
  mode: (typeof modes)[number];
  since: number;
  coins: number;
  xp: number;
  total: number;
  family: Family[];
  log: Entry[];
  ignore: string[];
  owned: number[];
  gear: number[];
  ranges: Span[];
  minuteRemainder?: number;
  seen: number;
};
export type Activity = {
  tasks: Task[];
  habits: Habit[];
  history: RecordEntry[];
  week: string;
  items: Leaf[];
  today: string;
};
export function validFalcon(v: unknown): v is Falcon {
  const f = v as Falcon;
  return (
    !!f &&
    modes.includes(f.mode) &&
    (f.minuteRemainder === undefined ||
      (Number.isFinite(f.minuteRemainder) &&
        f.minuteRemainder >= 0 &&
        f.minuteRemainder < 60000)) &&
    [f.since, f.coins, f.xp, f.total, f.seen].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) &&
    Array.isArray(f.family) &&
    f.family.length > 0 &&
    f.family.every(
      (b) =>
        b &&
        typeof b.name === 'string' &&
        [0, 1, 2].includes(b.color) &&
        (b.partner === undefined || typeof b.partner === 'string') &&
        (b.children === undefined ||
          (Array.isArray(b.children) &&
            b.children.every((n: unknown) => typeof n === 'string'))),
    ) &&
    Array.isArray(f.log) &&
    f.log.every(
      (e) =>
        e &&
        (e.liveMs === undefined ||
          (Number.isFinite(e.liveMs) && e.liveMs >= 0)) &&
        typeof e.id === 'string' &&
        typeof e.bird === 'string' &&
        typeof e.label === 'string' &&
        [e.at, e.coins, e.xp].every(Number.isSafeInteger),
    ) &&
    new Set(f.log.map((e) => e.id)).size === f.log.length &&
    f.log.reduce((total, e) => total + e.coins, 0) === f.coins &&
    f.log.reduce((total, e) => total + e.xp, 0) === f.total &&
    Array.isArray(f.ignore) &&
    f.ignore.every((i) => typeof i === 'string') &&
    [f.owned, f.gear].every(
      (a) =>
        Array.isArray(a) && a.every((i) => Number.isInteger(i) && !!goods[i]),
    ) &&
    Array.isArray(f.ranges) &&
    f.ranges.every(
      (r) => Array.isArray(r) && r.length === 2 && r.every(Number.isFinite),
    )
  );
}
export function stage(f: Falcon) {
  const b = f.family.at(-1)!;
  return Math.min(
    thresholds.filter((n) => n <= f.xp).length - 1,
    !b.partner ? 4 : !b.nest ? 5 : !b.children ? 6 : 7,
  );
}
export function focusPay(ms: number) {
  const coins = Math.floor(ms / 60000);
  return { xp: coins * 2, coins };
}
function steps(a: Activity) {
  return a.tasks.flatMap((t) =>
    t.deletedAt
      ? []
      : (t.checklist ?? [])
          .filter((step) => step.done)
          .map((step) => 'c:' + JSON.stringify([t.id, step.id])),
  );
}
function events(a: Activity) {
  const ids = [
    ...steps(a),
    ...a.tasks
      .filter((t) => t.completed && !t.deletedAt && !t.habitId)
      .map((t) => 't:' + t.id),
  ];
  for (const h of a.habits)
    if (h.logs[a.today] === 'done') ids.push('h:' + a.today + ':' + h.id);
  if (
    a.items.length >= 5 &&
    a.items.filter((i) => i.done).length >= a.items.length * 0.8
  )
    ids.push('w:' + a.week);
  const stars = a.items.filter((i) => i.star);
  if (stars.length === 3 && stars.every((i) => i.done)) ids.push('s:' + a.week);
  return ids;
}
export function createFalcon(
  name: string,
  color: number,
  a: Activity,
  now: number,
): Falcon {
  return {
    minuteRemainder: 0,
    mode: 'Nhẹ nhàng',
    since: now,
    coins: 50,
    xp: 0,
    total: 0,
    family: [{ name, color }],
    log: [
      {
        id: 'start',
        at: now,
        label: 'Nhận trứng',
        bird: name,
        xp: 0,
        coins: 50,
      },
    ],
    ignore: events(a),
    owned: [],
    gear: [],
    ranges: [],
    seen: 0,
  };
}
export function transaction(
  f: Falcon,
  label: string,
  coins = 0,
  xp = 0,
  id = crypto.randomUUID() as string,
  at = Date.now(),
) {
  f.coins += coins;
  f.xp += xp;
  f.total += xp;
  f.log.unshift({ id, label, coins, xp, at, bird: f.family.at(-1)!.name });
}
function union(spans: Span[]) {
  const result: Span[] = [];
  for (const [a, b] of spans.sort((a, b) => a[0] - b[0])) {
    const last = result.at(-1);
    if (last && last[1] >= a) last[1] = Math.max(last[1], b);
    else if (b > a) result.push([a, b]);
  }
  return result;
}
function duration(spans: Span[], from: number, to: number) {
  return spans.reduce(
    (n, [l, r]) => n + Math.max(0, Math.min(to, r) - Math.max(from, l)),
    0,
  );
}
export function collect(
  state: Falcon,
  a: Activity,
  now: number,
  live?: RecordEntry,
) {
  if (state.mode === 'Tắt') return state;
  // Upgrade once without paying retroactively for old checklist ticks or recalculating balances.
  const upgrade = state.minuteRemainder === undefined;
  const f = {
    ...state,
    minuteRemainder: state.minuteRemainder ?? 0,
    ignore: upgrade ? [...state.ignore, ...steps(a)] : state.ignore,
    log: [...state.log],
  };
  const known = new Set([...f.ignore, ...state.log.map((e) => e.id)]);
  let changed = upgrade;
  for (const id of events(a)) {
    if (known.has(id)) continue;
    known.add(id);
    const k = id[0],
      week = k === 's' || k === 'w';
    const base = k === 'c' ? 1 : 5;
    transaction(
      f,
      k === 'c'
        ? 'Bước công việc'
        : k === 's'
          ? 'Ba mục tiêu'
          : k === 'w'
            ? '80% kế hoạch'
            : k === 't'
              ? 'Task'
              : 'Thói quen',
      week ? 50 : base,
      week ? 25 : base,
      id,
      now,
    );
  }
  const records = [...a.history].reverse();
  if (live) records.push(live);
  const pending = new Map(
    f.log.filter((e) => e.liveMs !== undefined).map((e) => [e.id, e]),
  );
  for (const h of records) {
    const id = 'f:' + h.id;
    if (
      (known.has(id) && !pending.has(id)) ||
      h.type === 'Nghỉ ngơi' ||
      !h.actualSeconds ||
      h.end <= f.since ||
      h.end > now
    )
      continue;
    const start = Math.max(h.start, h.end - h.actualSeconds * 1000, f.since);
    const spans: Span[] =
      Array.isArray(h.activeSpans) &&
      h.activeSpans.length &&
      h.activeSpans.every(
        (s) => Array.isArray(s) && s.length === 2 && s.every(Number.isFinite),
      )
        ? h.activeSpans.map(([l, r]) => [
            Math.max(l, f.since, h.start),
            Math.min(r, h.end),
          ])
        : [[start, h.end]];
    const valid = union(spans);
    if (!valid.length || duration(valid, 0, now) > h.actualSeconds * 1000 + 1)
      continue;
    known.add(id);
    const merged = union([...f.ranges, ...valid]);
    const added = duration(merged, 0, now) - duration(f.ranges, 0, now);
    const previous = pending.get(id);
    const cumulative = (previous?.liveMs ?? 0) + added;
    const ms = f.minuteRemainder + added;
    const { xp, coins } = focusPay(ms);
    const welcome = cumulative >= 600000 && !known.has('welcome');
    // Save only paid minutes while running. Closing the session commits its remaining seconds.
    if (h === live && !coins && !welcome) continue;
    f.ranges = merged;
    f.minuteRemainder = ms % 60000;
    const label = 'Focus · ' + Math.floor(cumulative / 60000) + ' phút';
    if (previous) {
      f.coins += coins;
      f.xp += xp;
      f.total += xp;
      f.log[f.log.indexOf(previous)] = {
        ...previous,
        label,
        coins: previous.coins + coins,
        xp: previous.xp + xp,
        liveMs: h === live ? cumulative : undefined,
      };
      pending.delete(id);
      changed = true;
    } else {
      transaction(f, label, coins, xp, id, now);
      if (h === live) f.log[0].liveMs = cumulative;
    }
    if (welcome) {
      transaction(f, 'Phiên đầu đủ 10 phút', 0, 25, 'welcome', now);
      known.add('welcome');
    }
  }
  return !changed && f.log.length === state.log.length ? state : f;
}
export function enable(f: Falcon, a: Activity) {
  f.since = Date.now();
  f.ignore = [...new Set([...f.ignore, ...events(a)])];
  f.mode = modes[0];
}
export function buy(f: Falcon, i: number) {
  const item = goods[i];
  if (!item || stage(f) < unlock[i]) return false;
  if (!f.owned.includes(i)) {
    if (f.coins < item[1]) return false;
    transaction(f, item[0], -item[1]);
    if (i < 3) return true;
    f.owned.push(i);
  }
  const slot = (v: number) => (v < 7 ? 0 : v < 10 ? 1 : 2);
  f.gear = f.gear.includes(i)
    ? f.gear.filter((v) => v !== i)
    : [...f.gear.filter((v) => slot(v) !== slot(i)), i];
  return true;
}

export function estimate(f: Falcon, seconds: number) {
  const pay = focusPay((f.minuteRemainder ?? 0) + seconds * 1000);
  const extra =
    seconds >= 600 && !f.log.some((e) => e.id === 'welcome') ? 25 : 0;
  return { ...pay, xp: pay.xp + extra };
}
