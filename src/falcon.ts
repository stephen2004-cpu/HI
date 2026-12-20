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
  const n = Math.floor(ms / 300000);
  const a = Math.min(n, 12),
    b = Math.min(12, n - a),
    c = Math.min(24, n - a - b),
    d = n - a - b - c;
  return { xp: 5 * a + 4 * b + 2 * c + d, coins: 4 * a + 3 * b + 2 * c + d };
}
function events(a: Activity) {
  const ids = a.tasks
    .filter((t) => t.completed && !t.deletedAt && !t.habitId)
    .map((t) => 't:' + t.id);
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
export function collect(state: Falcon, a: Activity, now: number) {
  if (state.mode === 'Tắt') return state;
  const known = new Set([...state.ignore, ...state.log.map((e) => e.id)]);
  const f = { ...state, log: [...state.log] };
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  for (const id of events(a)) {
    if (known.has(id)) continue;
    known.add(id);
    const k = id[0],
      week = k === 's' || k === 'w';
    const count = f.log.filter(
      (e) => e.at >= +today && e.id.startsWith(k + ':'),
    ).length;
    if (!week && count >= (k === 't' ? 5 : 3)) {
      f.ignore = [...f.ignore, id];
      continue;
    }
    transaction(
      f,
      k === 's'
        ? 'Ba mục tiêu'
        : k === 'w'
          ? '80% kế hoạch'
          : k === 't'
            ? 'Task'
            : 'Thói quen',
      week ? 50 : 5,
      week ? 25 : 5,
      id,
      now,
    );
  }
  for (const h of [...a.history].reverse()) {
    const id = 'f:' + h.id;
    if (
      known.has(id) ||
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
    let xp = 0,
      coins = 0,
      added = 0;
    const date = new Date(valid[0][0]);
    date.setHours(0, 0, 0, 0);
    while (+date < h.end) {
      const left = +date,
        right = date.setDate(date.getDate() + 1);
      const old = duration(f.ranges, left, right),
        current = duration(merged, left, right);
      const before = focusPay(old),
        after = focusPay(current);
      xp += after.xp - before.xp;
      coins += after.coins - before.coins;
      added += current - old;
    }
    f.ranges = merged;
    transaction(
      f,
      'Focus · ' + Math.floor(added / 60000) + ' phút',
      coins,
      xp,
      id,
      now,
    );
    if (added >= 600000 && !known.has('welcome')) {
      transaction(f, 'Phiên đầu đủ 10 phút', 0, 25, 'welcome', now);
      known.add('welcome');
    }
  }
  return f.log.length === state.log.length && f.ignore === state.ignore
    ? state
    : f;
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

export function estimate(f: Falcon, seconds: number, now = new Date()) {
  const from = new Date(now);
  from.setHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  const used = duration(f.ranges, +from, +now);
  const ms = seconds * 1000;
  const before = focusPay(used),
    after = focusPay(used + Math.min(ms, +to - +now)),
    tomorrow = focusPay(Math.max(0, ms - (+to - +now)));
  const extra =
    seconds >= 600 && !f.log.some((e) => e.id === 'welcome') ? 25 : 0;
  return {
    xp: after.xp - before.xp + tomorrow.xp + extra,
    coins: after.coins - before.coins + tomorrow.coins,
  };
}
