import { starterMap, type LifeMap } from './lifeMap';

const databaseName = 'lbd-life-map';
const historyLimit = 30;
export type MapHistory = {
  board: LifeMap;
  past: LifeMap[];
  future: LifeMap[];
};
export type MapTabs = {
  active: string;
  tabs: { id: string; title: string }[];
};
const initialTabs: MapTabs = {
  active: 'life',
  tabs: [{ id: 'life', title: 'Cuộc sống' }],
};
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

function storedHistory(value: LifeMap | MapHistory | undefined): MapHistory {
  if (value && 'board' in value)
    return {
      board: storedBoard(value.board),
      past: value.past.map(storedBoard),
      future: value.future.map(storedBoard),
    };
  return { board: storedBoard(value), past: [], future: [] };
}

function imageIds(history: MapHistory) {
  return new Set(
    [history.board, ...history.past, ...history.future].flatMap((board) =>
      board.nodes.filter((node) => node.image).map((node) => node.id),
    ),
  );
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
  return storedHistory(
    (await readRecord('boards', scope)) as LifeMap | MapHistory | undefined,
  );
}

export async function readMapImage(scope: string, id: string) {
  return (await readRecord('images', [scope, id])) as Blob | undefined;
}

export const mapTabScope = (scope: string, tab: string) =>
  tab === 'life' ? scope : JSON.stringify([scope, tab]);

export async function readMapTabs(scope: string): Promise<MapTabs> {
  return (
    ((await readRecord('boards', [scope, 'tabs'])) as MapTabs | undefined) ??
    initialTabs
  );
}

export async function updateMapTabs(
  scope: string,
  change: (current: MapTabs) => MapTabs,
  added?: string,
) {
  const db = await openDatabase();
  return new Promise<MapTabs>((resolve, reject) => {
    const transaction = db.transaction('boards', 'readwrite');
    const store = transaction.objectStore('boards');
    const key = [scope, 'tabs'];
    const request = store.get(key);
    let next: MapTabs;
    request.onsuccess = () => {
      try {
        next = change(request.result ?? initialTabs);
        if (added)
          store.add(
            { version: 1, nodes: [], links: [] },
            mapTabScope(scope, added),
          );
        store.put(next, key);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
    transaction.oncomplete = () => resolve(next);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function updateLifeMap(
  scope: string,
  update: 'undo' | 'redo' | ((current: LifeMap) => LifeMap),
  newImages: { id: string; file: Blob }[] = [],
): Promise<MapHistory> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    // Read and write in one transaction so rapid changes and other tabs see the latest map.
    const transaction = db.transaction(['boards', 'images'], 'readwrite');
    const boards = transaction.objectStore('boards');
    const images = transaction.objectStore('images');
    const request = boards.get(scope);
    let next: MapHistory;
    request.onsuccess = () => {
      try {
        const current = storedHistory(request.result);
        const { board, past, future } = current;
        next = current;
        if (update === 'undo') {
          const previous = past.at(-1);
          if (previous)
            next = {
              board: previous,
              past: past.slice(0, -1),
              future: [...future, board],
            };
        } else if (update === 'redo') {
          const following = future.at(-1);
          if (following)
            next = {
              board: following,
              past: [...past, board],
              future: future.slice(0, -1),
            };
        } else {
          const edited = update(board);
          if (edited !== board)
            next = {
              board: edited,
              past: [...past, board].slice(-historyLimit),
              future: [],
            };
        }
        if (next === current) return;
        // One blob can be shared by multiple history entries, including deleted images.
        const remaining = imageIds(next);
        for (const id of imageIds(current))
          if (!remaining.has(id)) images.delete([scope, id]);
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
