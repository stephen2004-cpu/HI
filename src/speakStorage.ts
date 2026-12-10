import {
  speakDefaults,
  speakTopics,
  type SpeakData,
  type SpeakOutline,
  type SpeakSession,
} from './speakLab';

let opened: Promise<IDBDatabase> | undefined;
function open() {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('lbd-speak-lab', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('labs');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    opened = undefined;
    throw error;
  });
  return opened;
}
const initial = (): SpeakData => ({
  topics: [...speakTopics],
  settings: { ...speakDefaults },
  history: [],
});

async function readRecord<T>(key: IDBValidKey, fallback: () => T) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const request = db.transaction('labs').objectStore('labs').get(key);
    request.onsuccess = () => resolve(request.result ?? fallback());
    request.onerror = () => reject(request.error);
  });
}

async function updateRecord<T>(
  key: IDBValidKey,
  fallback: () => T,
  change: (data: T) => T,
) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('labs', 'readwrite');
    const store = tx.objectStore('labs');
    const request = store.get(key);
    let next: T;
    request.onsuccess = () => {
      try {
        next = change(request.result ?? fallback());
        store.put(next, key);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => resolve(next);
    tx.onabort = () => reject(tx.error);
  });
}

export const readSpeakData = (scope: string) => readRecord(scope, initial);
export const updateSpeakData = (
  scope: string,
  change: (data: SpeakData) => SpeakData,
) => updateRecord(scope, initial, change);

const outlineKey = (scope: string, topic: string) => [
  scope,
  'practice-outline',
  topic,
];
const emptyOutline = (): SpeakOutline => ({});

export const readSpeakOutline = (scope: string, topic: string) =>
  readRecord(outlineKey(scope, topic), emptyOutline);

export const saveSpeakOutline = (
  scope: string,
  topic: string,
  fields: SpeakOutline,
) =>
  updateRecord(outlineKey(scope, topic), emptyOutline, (current) => ({
    ...current,
    ...fields,
  }));

export async function seedSpeakOutline(scope: string, topic: string) {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('labs', 'readwrite');
    const store = tx.objectStore('labs');
    const draft = store.get(outlineKey(scope, ''));
    const key = outlineKey(scope, topic);
    const current = store.get(key);
    current.onsuccess = () => {
      if (
        current.result === undefined &&
        Object.values(draft.result ?? {}).some(
          (value) => typeof value === 'string' && value.trim(),
        )
      )
        store.put(draft.result, key);
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

export function saveSpeakSession(
  data: SpeakData,
  session: SpeakSession,
): SpeakData {
  return {
    ...data,
    history: [
      session,
      ...data.history.filter((item) => item.id !== session.id),
    ].sort((a, b) => b.time - a.time),
  };
}
