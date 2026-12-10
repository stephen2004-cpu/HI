export type WheelEntry = { id: string; name: string };
export type Wheel = {
  id: string;
  title: string;
  entries: WheelEntry[];
  winner?: string;
};
export type WheelLibrary = {
  version: 1;
  wheels: Wheel[];
  deletedIds?: string[];
};

export const emptyWheels: WheelLibrary = { version: 1, wheels: [] };

export function retainWheelTabDeletions(
  local?: WheelLibrary,
  remote?: WheelLibrary,
) {
  const incoming = remote?.deletedIds?.filter(
    (id) => !local?.deletedIds?.includes(id),
  );
  if (!incoming?.length) return local;
  const deletedIds = [...(local?.deletedIds ?? []), ...incoming];
  return {
    version: 1 as const,
    deletedIds,
    wheels: (local?.wheels ?? []).filter(
      (wheel) => !deletedIds.includes(wheel.id),
    ),
  };
}
const unique = (items: { id: string }[]) =>
  new Set(items.map((item) => item.id)).size === items.length;
const named = (value: unknown) =>
  typeof value === 'string' && value.trim() !== '';

export function validWheelLibrary(value: unknown): value is WheelLibrary {
  const library = value as WheelLibrary | undefined;
  return (
    !!library &&
    library.version === 1 &&
    Array.isArray(library.wheels) &&
    (library.deletedIds === undefined ||
      (Array.isArray(library.deletedIds) && library.deletedIds.every(named))) &&
    library.wheels.every(
      (wheel) =>
        !!wheel &&
        named(wheel.id) &&
        named(wheel.title) &&
        !library.deletedIds?.includes(wheel.id) &&
        Array.isArray(wheel.entries) &&
        wheel.entries.every(
          (entry) => !!entry && named(entry.id) && named(entry.name),
        ) &&
        unique(wheel.entries) &&
        (wheel.winner === undefined ||
          wheel.entries.some((entry) => entry.id === wheel.winner)),
    ) &&
    unique(library.wheels)
  );
}

export function pickWheelIndex(
  count: number,
  sample = () => crypto.getRandomValues(new Uint32Array(1))[0],
) {
  const range = 2 ** 32;
  if (!Number.isInteger(count) || count < 1 || count >= range)
    throw Error('Cần ít nhất một tên để quay.');
  const limit = range - (range % count);
  let value = sample();
  while (value >= limit) value = sample();
  return value % count;
}

export const wheelWinnerAngle = (count: number, index: number) =>
  (-(index + 0.5) * 360) / count;
export function nextWheelAngle(start: number, count: number, index: number) {
  const delta = wheelWinnerAngle(count, index) - start;
  return start + 4 * 360 + (((delta % 360) + 360) % 360);
}
