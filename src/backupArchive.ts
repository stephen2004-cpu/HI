// Separate from the transient sync journal. A completed recovery never removes backups.
export async function archiveRecord(
  id: string,
  key: string,
  raw?: string,
): Promise<string | undefined> {
  if (!key.startsWith('lbd-account:' + id + ':backup:'))
    throw Error('Sai tài khoản.');
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('lbd-account-backups', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('backups');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
  try {
    return await new Promise<string | undefined>((resolve, reject) => {
      const tx = db.transaction(
        'backups',
        raw === undefined ? 'readonly' : 'readwrite',
      );
      const store = tx.objectStore('backups');
      const request = store.get([id, key]);
      request.onsuccess = () => {
        if (raw !== undefined && request.result === undefined)
          store.add(raw, [id, key]);
      };
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? Error('Không lưu được bản sao.'));
    });
  } finally {
    db.close();
  }
}

export const archived = 'idb:backup-v1';
export function backupKeys(id: string) {
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('lbd-account:' + id + ':backup:')) keys.push(key);
    }
  } catch {
    return [];
  }
  return keys.sort().reverse();
}

export async function archiveBackups(id: string, unchanged: () => boolean) {
  let moved = false;
  for (const key of backupKeys(id)) {
    const raw = localStorage.getItem(key);
    if (!raw || raw.length <= archived.length || !raw.startsWith('{')) continue;
    if (!unchanged()) throw Error('Dữ liệu đã thay đổi trong khi phục hồi.');
    await archiveRecord(id, key, raw);
    // Read in a new transaction after commit. Never replace a changed or unverified copy.
    if ((await archiveRecord(id, key)) !== raw)
      throw Error('Bản sao lưu không khớp. Đã giữ bản gốc.');
    if (!unchanged() || localStorage.getItem(key) !== raw)
      throw Error('Dữ liệu đã thay đổi trong khi phục hồi.');
    localStorage.setItem(key, archived);
    moved = true;
  }
  return moved;
}
