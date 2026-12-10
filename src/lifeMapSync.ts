import {
  safeMapImage,
  starterMap,
  type LifeMap,
  type MapNode,
} from './lifeMap';
import { validMapNote } from './lifeMapNote';
export { safeMapImage } from './lifeMap';

export type SyncedMap = {
  id: string;
  title: string;
  revision: string;
  board: LifeMap;
};
export type LifeMapLibrary = {
  version: 1;
  maps: SyncedMap[];
  deletedMapIds?: string[];
};
export const emptyMapBoard = (): LifeMap => ({
  version: 1,
  nodes: [],
  links: [],
});
export const lifeMapCloudBudget = 1300000;
const imageLimit = 90000;
const colors = new Set(['gold', 'green', 'blue', 'rose', 'neutral']);
const icons = new Set([
  'flag',
  'book',
  'briefcase',
  'heart',
  'coins',
  'people',
]);
const unique = (items: { id: string }[]) =>
  new Set(items.map((item) => item.id)).size === items.length;
const text = (value: unknown): value is string => typeof value === 'string';

export function validLifeMapLibrary(value: unknown): value is LifeMapLibrary {
  const library = value as LifeMapLibrary | undefined;
  return (
    !!library &&
    library.version === 1 &&
    Array.isArray(library.maps) &&
    library.maps.some((map) => map?.id === 'life') &&
    (library.deletedMapIds === undefined ||
      (Array.isArray(library.deletedMapIds) &&
        library.deletedMapIds.every(text))) &&
    library.maps.every((map) => {
      const board = map?.board;
      if (
        !text(map?.id) ||
        !map.id ||
        !text(map.title) ||
        !text(map.revision) ||
        board?.version !== 1 ||
        !Array.isArray(board.nodes) ||
        !Array.isArray(board.links) ||
        !board.nodes.every(validNode) ||
        !unique(board.nodes)
      )
        return false;
      const nodes = new Map(board.nodes.map((node) => [node.id, node]));
      const regions = new Set<string>();
      const members = new Set<string>();
      if (board.regions !== undefined && !Array.isArray(board.regions))
        return false;
      for (const region of board.regions ?? []) {
        if (
          !region ||
          !text(region.id) ||
          !region.id ||
          regions.has(region.id) ||
          nodes.has(region.id) ||
          !text(region.title) ||
          !Number.isFinite(region.x) ||
          !Number.isFinite(region.y) ||
          !validSize(region) ||
          !Array.isArray(region.nodeIds)
        )
          return false;
        regions.add(region.id);
        for (const id of region.nodeIds) {
          // Older editors may remove a node without updating the optional group fields.
          if (!text(id) || members.has(id)) return false;
          members.add(id);
        }
      }
      if (
        board.regionLinks !== undefined &&
        (!Array.isArray(board.regionLinks) ||
          !board.regionLinks.every(
            (link) =>
              link &&
              regions.has(link.from) &&
              regions.has(link.to) &&
              link.from !== link.to,
          ))
      )
        return false;
      return (
        board.nodes.every((node) => {
          const visited = new Set([node.id]);
          for (
            let parent = node.parent;
            parent;
            parent = nodes.get(parent)?.parent
          ) {
            if (visited.has(parent) || !nodes.has(parent)) return false;
            visited.add(parent);
          }
          return true;
        }) &&
        board.links.every(
          (link) =>
            link &&
            nodes.has(link.from) &&
            nodes.has(link.to) &&
            link.from !== link.to,
        )
      );
    }) &&
    unique(library.maps)
  );
}

/** Retain an empty default record for readers released before tab deletion. */
export function omitMapTabs(
  library: LifeMapLibrary,
  deletedMapIds: string[],
): LifeMapLibrary {
  return {
    ...library,
    deletedMapIds,
    maps: library.maps.flatMap((map) =>
      !deletedMapIds.includes(map.id)
        ? [map]
        : map.id === 'life'
          ? [{ ...map, revision: 'initial', board: emptyMapBoard() }]
          : [],
    ),
  };
}

export function retainLifeMapTabDeletions(
  local?: LifeMapLibrary,
  remote?: LifeMapLibrary,
) {
  const incoming = remote?.deletedMapIds?.filter(
    (id) => !local?.deletedMapIds?.includes(id),
  );
  if (!incoming?.length) return local;
  return omitMapTabs(
    local ?? {
      version: 1,
      maps: [
        {
          id: 'life',
          title: 'Cuộc sống',
          revision: 'initial',
          board: starterMap,
        },
      ],
    },
    [...(local?.deletedMapIds ?? []), ...incoming],
  );
}

function validNode(node: MapNode) {
  return (
    !!node &&
    text(node.id) &&
    !!node.id &&
    text(node.title) &&
    text(node.note) &&
    (node.noteContent === undefined || validMapNote(node.noteContent)) &&
    Number.isFinite(node.x) &&
    Number.isFinite(node.y) &&
    colors.has(node.color) &&
    (node.icon === undefined || icons.has(node.icon)) &&
    (node.parent === undefined || text(node.parent)) &&
    (node.collapsed === undefined || typeof node.collapsed === 'boolean') &&
    (node.flashDeckId === undefined || text(node.flashDeckId)) &&
    (node.textSize === undefined ||
      (!node.image && validSize(node.textSize))) &&
    (!node.image || validSize(node.image)) &&
    (node.syncedImage === undefined ||
      (!!node.image && safeMapImage(node.syncedImage)))
  );
}

function validSize(size: { width: number; height: number }) {
  return (
    !!size &&
    Number.isFinite(size.width) &&
    size.width > 0 &&
    Number.isFinite(size.height) &&
    size.height > 0
  );
}

export async function compactMapImage(file: Blob) {
  if (
    file.size <= imageLimit * 0.7 &&
    /^image\/(png|jpeg|webp|gif)$/.test(file.type)
  ) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    let scale = Math.min(
      1,
      1280 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    for (let attempt = 0; attempt < 7; attempt++, scale *= 0.7) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas
        .getContext('2d')!
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL('image/webp', 0.8);
      if (encoded.length <= imageLimit && safeMapImage(encoded)) return encoded;
    }
    throw Error('Ảnh quá lớn để đồng bộ.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
