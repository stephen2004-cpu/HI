import { archiveRecord, archived } from './backupArchive';
import { journal } from './syncJournal';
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
    get length() { return data.size; },
    key: (i: number) => [...data.keys()][i] ?? null,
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
const accountBackup = 'lbd-account:a:backup:123:unique';
it('resumes a blocked iPhone planner write and preserves the backup and other accounts', async () => {
  const w = emptyWorkspace();
  Object.assign(w.planner.preferences, { notes: 'ọ'.repeat(1000000) });
  const raw = JSON.stringify(w);
  await journal('a', 'idb:iphone', 'put', raw);
  data.set(key, 'idb:iphone');
  data.set(accountBackup, raw);
  data.set('lbd-account:b:backup:123', 'untouched');
  data.set('lbd-account:a:lbd-focus-v2-planner', 'x'.repeat(700000));
  limit = 1800000;
  await recoverIncoming('a');
  expect(data.get(accountBackup)).toBe(archived);
  expect(await archiveRecord('a', accountBackup)).toBe(raw);
  expect(data.get('lbd-account:b:backup:123')).toBe('untouched');
  expect(hasCachedWorkspace('a')).toBe(true);
  expect(readWorkspace('a')).toEqual(w);
  expect(data.has(key)).toBe(false);
});
it('leaves both copies and recovery token intact on archive mismatch', async () => {
  const raw = JSON.stringify(incoming);
  await journal('a', 'idb:iphone', 'put', raw);
  data.set(key, 'idb:iphone');
  data.set(accountBackup, raw);
  await archiveRecord('a', accountBackup, 'different');
  limit = raw.length + 150;
  await expect(recoverIncoming('a')).rejects.toThrow('không khớp');
  expect(data.get(accountBackup)).toBe(raw);
  expect(await archiveRecord('a', accountBackup)).toBe('different');
  expect(data.get(key)).toBe('idb:iphone');
  expect(await journal('a', 'idb:iphone', 'read')).toBe(raw);
});
