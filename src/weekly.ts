import { validStepDocument, type StepDocument } from './checklist';
export type Leaf = {
  id: string;
  name: string;
  done: boolean;
  light: boolean;
  star?: boolean;
  deadline?: number;
  documents?: StepDocument[];
};
export type Branch = { id: string; name: string; items: Leaf[] };
export type Weeks = Record<string, Branch[]>;
export function validWeeks(value: unknown): value is Weeks {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const named = (x: Branch | Leaf) =>
    x &&
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    !!x.name.trim();
  return Object.entries(value).every(
    ([date, groups]) =>
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Array.isArray(groups) &&
      groups.every(
        (g: Branch) =>
          named(g) &&
          Array.isArray(g.items) &&
          g.items.every(
            (t) =>
              named(t) &&
              (t.documents === undefined ||
                (Array.isArray(t.documents) &&
                  t.documents.every(validStepDocument) &&
                  new Set(t.documents.map((d) => d.id)).size ===
                    t.documents.length)) &&
              (t.deadline === undefined ||
                (Number.isSafeInteger(t.deadline) &&
                  Number.isFinite(new Date(t.deadline).getTime()))) &&
              (t.star === undefined || typeof t.star === 'boolean') &&
              typeof t.done === 'boolean' &&
              typeof t.light === 'boolean',
          ),
      ),
  );
}

export function moveLeaf(groups: Branch[], id: string, target: string) {
  const from = groups.find((g) => g.items.some((t) => t.id === id));
  const to = groups.find(
    (g) => 'branch:' + g.id === target || g.items.some((t) => t.id === target),
  );
  if (!from || !to || id === target) return groups;
  const item = from.items.find((t) => t.id === id)!;
  const index = to.items.findIndex((t) => t.id === target);
  return groups.map((g) => {
    if (g !== from && g !== to) return g;
    const items = g.items.filter((t) => t.id !== id);
    if (g === to) items.splice(index < 0 ? items.length : index, 0, item);
    return { ...g, items };
  });
}

export function deadlineState(t: Pick<Leaf, 'deadline' | 'done'>, now: number) {
  if (t.deadline === undefined || t.done) return '';
  const remaining = t.deadline - now;
  const day = 86400000;
  return remaining <= 0
    ? 'late'
    : remaining <= day
      ? 'urgent'
      : remaining <= 7 * day
        ? 'soon'
        : 'safe';
}
