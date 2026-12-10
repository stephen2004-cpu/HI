import { starterMap, type LifeMap } from './lifeMap';
import {
  compactMapImage,
  emptyMapBoard,
  lifeMapCloudBudget,
  omitMapTabs,
  validLifeMapLibrary,
  type LifeMapLibrary,
  type SyncedMap,
} from './lifeMapSync';
import { loadPlanner, savePlanner } from './planner';
import { workspaceUser } from './workspaceStorage';

const databaseName = 'lbd-life-map';
const historyLimit = 30;
export type MapHistory = {
  board: LifeMap;
  past: LifeMap[];
  future: LifeMap[];
  revision?: string;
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
      revision: value.revision,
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
  const raw = (await readRecord('boards', scope)) as
    LifeMap | MapHistory | undefined;
  const account = mapAccount(scope);
  return account
    ? currentMapHistory(
        raw,
        readAccountMaps(account.owner)?.maps.find(
          (map) => map.id === account.tab,
        ),
      )
    : storedHistory(raw);
}

export async function readMapImage(scope: string, id: string) {
  return (await readRecord('images', [scope, id])) as Blob | undefined;
}

export const mapTabScope = (scope: string, tab: string) =>
  tab === 'life' ? scope : JSON.stringify([scope, tab]);

function mapAccount(scope: string) {
  const [owner, tab] = mapLocation(scope);
  if (owner === 'guest') return null;
  if (workspaceUser() !== owner) throw Error('Tài khoản Life Map đã thay đổi.');
  return { owner, tab };
}

function mapLocation(scope: string): [string, string] {
  return scope.startsWith('[')
    ? (JSON.parse(scope) as [string, string])
    : [scope, 'life'];
}

function plannerFor(owner: string) {
  if (workspaceUser() !== owner) throw Error('Tài khoản Life Map đã thay đổi.');
  const planner = loadPlanner();
  if (planner.error) throw Error('Chưa mở được dữ liệu tài khoản Life Map.');
  return planner.data;
}

function readAccountMaps(owner: string) {
  const library = plannerFor(owner).preferences.lifeMap;
  if (library && !validLifeMapLibrary(library))
    throw Error('Dữ liệu Life Map trong tài khoản không hợp lệ.');
  return library;
}

function publishMaps(owner: string, lifeMap: LifeMapLibrary) {
  if (!validLifeMapLibrary(lifeMap))
    throw Error('Không đọc được nội dung bản đồ.');
  if (JSON.stringify(lifeMap).length > lifeMapCloudBudget)
    throw Error(
      'Life Map đã đến giới hạn đồng bộ ảnh. Bản đồ đã lưu vẫn được giữ.',
    );
  const planner = plannerFor(owner);
  if (
    !savePlanner({
      ...planner,
      preferences: { ...planner.preferences, lifeMap },
    })
  )
    throw Error('Chưa lưu được bản đồ vào tài khoản trên trình duyệt.');
  window.dispatchEvent(new Event('lbd-planner-updated'));
}

function currentMapHistory(
  raw: LifeMap | MapHistory | undefined,
  entry?: SyncedMap,
): MapHistory {
  const local = storedHistory(raw);
  if (!entry || entry.revision === local.revision) return local;
  return { board: entry.board, past: [], future: [], revision: entry.revision };
}

const defaultMaps = (): LifeMapLibrary => ({
  version: 1,
  maps: [{ ...initialTabs.tabs[0], revision: 'initial', board: starterMap }],
});
const readDeviceTabs = (scope: string) =>
  readRecord('boards', [scope, 'tabs']) as Promise<MapTabs | undefined>;

async function collectDeviceMaps(
  scope: string,
): Promise<LifeMapLibrary | undefined> {
  const savedTabs = await readDeviceTabs(scope);
  const root = await readRecord('boards', scope);
  if (!root && !savedTabs) return undefined;
  const maps = await Promise.all(
    (savedTabs ?? initialTabs).tabs.map(async (tab): Promise<SyncedMap> => {
      const key = mapTabScope(scope, tab.id);
      const raw = (await readRecord('boards', key)) as
        LifeMap | MapHistory | undefined;
      const { board, revision } = storedHistory(raw);
      return {
        ...tab,
        revision: revision ?? (raw ? crypto.randomUUID() : 'initial'),
        board: {
          ...board,
          nodes: await Promise.all(
            board.nodes.map(async (node) => {
              if (!node.image || node.syncedImage) return node;
              const file = await readMapImage(key, node.id);
              if (!file)
                throw Error(
                  'Không tìm thấy ảnh gốc trong bản đồ trên thiết bị.',
                );
              return { ...node, syncedImage: await compactMapImage(file) };
            }),
          ),
        },
      };
    }),
  );
  if (!maps.some((map) => map.id === 'life'))
    return omitMapTabs({ version: 1, maps: [...defaultMaps().maps, ...maps] }, [
      'life',
    ]);
  return { version: 1, maps };
}

const preparing = new Map<string, Promise<void>>();
export async function prepareAccountMaps(scope: string) {
  const account = mapAccount(scope);
  if (!account) return;
  let pending = preparing.get(account.owner);
  if (!pending) {
    const owner = account.owner;
    pending = liftDeviceMaps(owner).finally(() => preparing.delete(owner));
    preparing.set(owner, pending);
  }
  await pending;
}

async function liftDeviceMaps(owner: string) {
  const marker = [owner, 'account-sync-initialized'];
  if (await readRecord('boards', marker)) return;
  const local = await collectDeviceMaps(owner);
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('boards', 'readwrite');
    const boards = transaction.objectStore('boards');
    const request = boards.get(marker);
    request.onsuccess = () => {
      try {
        if (request.result) return;
        const cloud = readAccountMaps(owner);
        if (local) {
          if (!cloud) publishMaps(owner, local);
          else {
            const { maps, active } = appendMaps(
              cloud,
              local,
              'trên thiết bị',
              false,
            );
            if (active) publishMaps(owner, { ...cloud, maps });
          }
        }
        boards.put(true, marker);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    };
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
}

function appendMaps(
  saved: LifeMapLibrary,
  incoming: LifeMapLibrary,
  suffix: string,
  allowDeletedCopies: boolean,
) {
  const maps = [...saved.maps];
  let active = '';
  for (const map of incoming.maps) {
    const previouslyDeleted = saved.deletedMapIds?.includes(map.id);
    if (
      incoming.deletedMapIds?.includes(map.id) ||
      (previouslyDeleted && !allowDeletedCopies) ||
      maps.some((item) => item.revision === map.revision) ||
      (map.id === 'life' && map.revision === 'initial')
    )
      continue;
    const duplicate =
      previouslyDeleted || maps.some((item) => item.id === map.id);
    const id = duplicate ? crypto.randomUUID() : map.id;
    maps.push({
      ...map,
      id,
      title: duplicate ? `${map.title} (${suffix})` : map.title,
    });
    active = id;
  }
  return { maps, active };
}

export async function exportMaps(scope: string) {
  const account = mapAccount(scope);
  return (
    (account && readAccountMaps(account.owner)) ||
    (await collectDeviceMaps(scope)) ||
    defaultMaps()
  );
}

export async function importMaps(
  scope: string,
  file: string,
): Promise<MapTabs> {
  const account = mapAccount(scope);
  if (!account) throw Error('Đăng nhập để nhập bản đồ vào tài khoản.');
  const incoming: unknown = JSON.parse(file);
  if (!validLifeMapLibrary(incoming))
    throw Error('Không đọc được tệp Life Map.');
  await prepareAccountMaps(scope);
  const saved = readAccountMaps(account.owner) ?? defaultMaps();
  const { maps, active } = appendMaps(saved, incoming, 'bản nhập', true);
  if (active) publishMaps(account.owner, { ...saved, maps });
  return active
    ? updateMapTabs(scope, (current) => ({ ...current, active }))
    : readMapTabs(scope);
}

export async function readMapTabs(scope: string): Promise<MapTabs> {
  const local = await readDeviceTabs(scope);
  const account = mapAccount(scope);
  const library = account && readAccountMaps(account.owner);
  return library ? visibleTabs(library, local) : (local ?? initialTabs);
}

function visibleTabs(library: LifeMapLibrary, local?: MapTabs): MapTabs {
  const tabs = library.maps
    .filter(({ id }) => !library.deletedMapIds?.includes(id))
    .map(({ id, title }) => ({ id, title }));
  return {
    tabs,
    active: tabs.some((tab) => tab.id === local?.active)
      ? local!.active
      : (tabs.at(-1)?.id ?? ''),
  };
}

export async function updateMapTabs(
  scope: string,
  change: (current: MapTabs) => MapTabs,
  added?: string,
) {
  const account = mapAccount(scope);
  if (account) await prepareAccountMaps(scope);
  const db = await openDatabase();
  return new Promise<MapTabs>((resolve, reject) => {
    const transaction = db.transaction(['boards', 'images'], 'readwrite');
    const store = transaction.objectStore('boards');
    const key = [scope, 'tabs'];
    const request = store.get(key);
    let next: MapTabs;
    request.onsuccess = () => {
      try {
        const library =
          account && (readAccountMaps(account.owner) ?? defaultMaps());
        const current: MapTabs = library
          ? visibleTabs(library, request.result)
          : (request.result ?? initialTabs);
        next = change(current);
        const removed = current.tabs.filter(
          (tab) => !next.tabs.some((item) => item.id === tab.id),
        );
        if (
          account &&
          library &&
          (added ||
            removed.length ||
            next.tabs.some(
              (tab, index) => tab.title !== current.tabs[index]?.title,
            ))
        ) {
          const remaining = new Set(next.tabs.map((tab) => tab.id));
          const updated: LifeMapLibrary = {
            ...library,
            maps: library.maps.map((map) => ({
              ...map,
              title:
                next.tabs.find((tab) => tab.id === map.id)?.title ?? map.title,
            })),
          };
          if (added) {
            const tab = next.tabs.find((tab) => tab.id === added);
            if (tab && !updated.maps.some((map) => map.id === added))
              updated.maps.push({
                ...tab,
                revision: crypto.randomUUID(),
                board: emptyMapBoard(),
              });
          }
          const deleted = [
            ...new Set([
              ...(library.deletedMapIds ?? []),
              ...removed.map((tab) => tab.id),
            ]),
          ].filter((id) => !remaining.has(id));
          publishMaps(
            account.owner,
            deleted.length ? omitMapTabs(updated, deleted) : updated,
          );
        }
        for (const tab of removed) {
          const boardKey = mapTabScope(scope, tab.id);
          store.delete(boardKey);
          transaction
            .objectStore('images')
            .delete(IDBKeyRange.bound([boardKey], [boardKey, []]));
        }
        if (added) store.add(emptyMapBoard(), mapTabScope(scope, added));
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
  const account = mapAccount(scope);
  if (account) await prepareAccountMaps(scope);
  const encoded = new Map<string, string>();
  if (account) {
    for (const { id, file } of newImages)
      encoded.set(id, await compactMapImage(file));
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    // Read and write in one transaction so rapid changes and other tabs see the latest map.
    const transaction = db.transaction(['boards', 'images'], 'readwrite');
    const boards = transaction.objectStore('boards');
    const images = transaction.objectStore('images');
    const [owner, tab] = mapLocation(scope);
    const guestTabs = account ? null : boards.get([owner, 'tabs']);
    const request = boards.get(scope);
    let next: MapHistory;
    request.onsuccess = () => {
      try {
        const library =
          account && (readAccountMaps(account.owner) ?? defaultMaps());
        const entry =
          account && library
            ? library.maps.find((map) => map.id === account.tab)
            : undefined;
        if (
          (account &&
            (!entry || (library && library.deletedMapIds?.includes(tab)))) ||
          (guestTabs &&
            !(
              (guestTabs.result as MapTabs | undefined) ?? initialTabs
            ).tabs.some((item) => item.id === tab))
        )
          throw Error('Bản đồ này không còn trong danh sách.');
        const current = currentMapHistory(request.result, entry);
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
        if (account && library && entry) {
          const revision = crypto.randomUUID();
          const board = encoded.size
            ? {
                ...next.board,
                nodes: next.board.nodes.map((node) => {
                  const data = encoded.get(node.id);
                  return data ? { ...node, syncedImage: data } : node;
                }),
              }
            : next.board;
          next = { ...next, board, revision };
          publishMaps(account.owner, {
            ...library,
            maps: library.maps.map((map) =>
              map.id === entry.id ? { ...map, revision, board } : map,
            ),
          });
        }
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
