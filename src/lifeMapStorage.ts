import { starterMap, type LifeMap } from './lifeMap';

const databaseName = 'lbd-life-map';
let opened: Promise<IDBDatabase> | undefined;

function openDatabase() {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('boards');
      request.result.createObjectStore('images');
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        opened = undefined;
      };
      resolve(database);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    opened = undefined;
    throw error;
  });
  return opened;
}

function storedBoard(value: LifeMap | undefined) {
  if (!value) return starterMap;
  if (
    value.version !== 1 ||
    !Array.isArray(value.nodes) ||
    !Array.isArray(value.links)
  )
    throw Error('Dữ liệu Life Map không đọc được.');
  return value;
}

async function readRecord(store: string, key: IDBValidKey) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function readLifeMap(scope: string) {
  return storedBoard(
    (await readRecord('boards', scope)) as LifeMap | undefined,
  );
}

export async function readMapImage(scope: string, id: string) {
  return (await readRecord('images', [scope, id])) as Blob | undefined;
}

export async function updateLifeMap(
  scope: string,
  update: (current: LifeMap) => LifeMap,
  newImages: { id: string; file: Blob }[] = [],
): Promise<LifeMap> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    // Read and write in one transaction so rapid changes and other tabs see the latest map.
    const transaction = db.transaction(['boards', 'images'], 'readwrite');
    const boards = transaction.objectStore('boards');
    const images = transaction.objectStore('images');
    const request = boards.get(scope);
    let next: LifeMap;
    request.onsuccess = () => {
      try {
        const current = storedBoard(request.result);
        next = update(current);
        if (next === current) return;
        const remaining = new Set(next.nodes.map((node) => node.id));
        for (const node of current.nodes)
          if (node.image && !remaining.has(node.id))
            images.delete([scope, node.id]);
        for (const { id, file } of newImages) images.put(file, [scope, id]);
        boards.put(next, scope);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
    transaction.oncomplete = () => resolve(next);
    transaction.onabort = () => reject(transaction.error);
  });
}
