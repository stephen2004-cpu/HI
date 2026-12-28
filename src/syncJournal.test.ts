import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import {
  emptyWorkspace,
  readWorkspace,
  receiveWorkspace,
  recoverIncoming,
  hasCachedWorkspace,
} from './workspace';
const key = 'lbd-account:a:incoming';
const data = new Map<string, string>();
const incoming = emptyWorkspace();
incoming.timer.settings.name = 'iPhone';
let limit = 0;
beforeEach(() => {
  data.clear();
  data.set('personal', 'untouched');
  limit = JSON.stringify(incoming).length + 300;
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    removeItem: (k: string) => data.delete(k),
    setItem: (k: string, v: string) => {
      const copy = new Map(data).set(k, v);
      if ([...copy].reduce((n, [a, b]) => n + a.length + b.length, 0) > limit)
        throw new DOMException('limit', 'QuotaExceededError');
      data.set(k, v);
    },
  });
});
afterEach(() => vi.unstubAllGlobals());
it('fits one copy when Safari rejects a second copy', async () => {
  await receiveWorkspace('a', incoming, () => true);
  expect(hasCachedWorkspace('a')).toBe(true);
  expect(readWorkspace('a')).toEqual(incoming);
  expect(data.has(key)).toBe(false);
  expect(data.get('personal')).toBe('untouched');
});
it('recovers legacy incoming and retries a failed final write from IndexedDB', async () => {
  data.set(key, JSON.stringify(incoming));
  limit = 180;
  await expect(recoverIncoming('a')).rejects.toMatchObject({
    name: 'QuotaExceededError',
  });
  expect(data.get(key)).toMatch(/^idb:/);
  expect(hasCachedWorkspace('a')).toBe(false);
  limit = 100000;
  await recoverIncoming('a');
  expect(readWorkspace('a')).toEqual(incoming);
  expect(data.has(key)).toBe(false);
});
it('keeps newer edits when the account changes during staging', async () => {
  const operation = receiveWorkspace('a', incoming, () => true);
  data.set('lbd-account:a:sync', '{"revision":5,"dirty":true}');
  await expect(operation).rejects.toThrow('thay đổi');
  expect(data.get('lbd-account:a:sync')).toContain('true');
});
