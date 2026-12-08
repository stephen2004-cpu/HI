import {
  speakDefaults,
  speakTopics,
  type SpeakData,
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

export async function readSpeakData(scope: string) {
  const db = await open();
  return new Promise<SpeakData>((resolve, reject) => {
    const request = db.transaction('labs').objectStore('labs').get(scope);
    request.onsuccess = () => resolve(request.result ?? initial());
    request.onerror = () => reject(request.error);
  });
}

export async function updateSpeakData(
  scope: string,
  change: (data: SpeakData) => SpeakData,
) {
  const db = await open();
  return new Promise<SpeakData>((resolve, reject) => {
    const tx = db.transaction('labs', 'readwrite');
    const store = tx.objectStore('labs');
    const request = store.get(scope);
    let next: SpeakData;
    request.onsuccess = () => {
      try {
        next = change(request.result ?? initial());
        store.put(next, scope);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => resolve(next);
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
