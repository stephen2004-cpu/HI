export type Leaf = {
  id: string;
  name: string;
  done: boolean;
  light: boolean;
  star?: boolean;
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
              (t.star === undefined || typeof t.star === 'boolean') &&
              typeof t.done === 'boolean' &&
              typeof t.light === 'boolean',
          ),
      ),
  );
}
