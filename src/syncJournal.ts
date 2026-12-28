// Only temporary sync records live here. Backups and Life Map files are separate.
export async function journal(
  id: string,
  token: string,
  action: 'read' | 'put' | 'finish',
  raw?: string,
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('lbd-sync-journal', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('incoming');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
  try {
    return await new Promise<string | undefined>((resolve, reject) => {
      const tx = db.transaction(
        'incoming',
        action === 'read' ? 'readonly' : 'readwrite',
      );
      const store = tx.objectStore('incoming');
      const key = [id, token];
      const request =
        action === 'read'
          ? store.get(key)
          : action === 'put'
            ? store.add(raw, key)
            : store.delete(key);
      tx.oncomplete = () =>
        resolve(action === 'read' ? request.result : undefined);
      tx.onabort = () =>
        reject(tx.error ?? request.error ?? new Error('Journal aborted'));
    });
  } finally {
    db.close();
  }
}
