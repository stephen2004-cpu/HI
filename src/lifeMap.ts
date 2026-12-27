import type { NoteBlock } from './lifeMapNote';

export type MapPoint = { x: number; y: number };
export type MapImageSize = { width: number; height: number };
export type MapRect = MapPoint & MapImageSize;
export type MapColor = 'gold' | 'green' | 'blue' | 'rose' | 'neutral';
export type MapIcon =
  'flag' | 'book' | 'briefcase' | 'heart' | 'coins' | 'people';
export type MapNode = MapPoint & {
  id: string;
  title: string;
  note: string;
  noteContent?: NoteBlock[];
  flashDeckId?: string;
  color: MapColor;
  icon?: MapIcon;
  parent?: string;
  collapsed?: boolean;
  textSize?: MapImageSize;
  image?: MapImageSize;
  syncedImage?: string;
};
export type MapLink = { from: string; to: string };
export type MapRegion = MapRect & {
  id: string;
  title: string;
  nodeIds: string[];
};
export type LifeMap = {
  version: 1;
  nodes: MapNode[];
  links: MapLink[];
  regions?: MapRegion[];
  regionLinks?: MapLink[];
};
export type MapCamera = MapPoint & { zoom: number };
export type MapNodeEdit = Pick<
  MapNode,
  'title' | 'note' | 'noteContent' | 'color'
>;

export const safeMapImage = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(value);

export const starterMap: LifeMap = {
  version: 1,
  nodes: [
    {
      id: 'life',
      title: 'Cuộc sống của tôi',
      note: '',
      icon: 'flag',
      color: 'gold',
      x: -110,
      y: -32,
    },
    {
      id: 'learn',
      parent: 'life',
      title: 'Kiến thức',
      note: '',
      icon: 'book',
      color: 'neutral',
      x: -330,
      y: -158,
    },
    {
      id: 'work',
      parent: 'life',
      title: 'Sự nghiệp',
      note: '',
      icon: 'briefcase',
      color: 'neutral',
      x: 170,
      y: -158,
    },
    {
      id: 'health',
      parent: 'life',
      title: 'Sức khỏe',
      note: '',
      icon: 'heart',
      color: 'neutral',
      x: -330,
      y: 67,
    },
    {
      id: 'money',
      parent: 'life',
      title: 'Tài chính',
      note: '',
      icon: 'coins',
      color: 'neutral',
      x: 170,
      y: 67,
    },
    {
      id: 'people',
      parent: 'life',
      title: 'Giao tiếp',
      note: '',
      icon: 'people',
      color: 'neutral',
      x: -80,
      y: 153,
    },
    {
      id: 'thinking',
      parent: 'learn',
      title: 'Tư duy',
      note: '',
      color: 'neutral',
      x: -524,
      y: -220,
    },
    {
      id: 'skills',
      parent: 'learn',
      title: 'Kỹ năng',
      note: '',
      color: 'neutral',
      x: -524,
      y: -104,
    },
    {
      id: 'project',
      parent: 'work',
      title: 'Dự án',
      note: '',
      color: 'neutral',
      x: 382,
      y: -208,
    },
    {
      id: 'build',
      parent: 'work',
      title: 'Xây ứng dụng',
      note: '',
      color: 'neutral',
      x: 382,
      y: -101,
    },
  ],
  links: [],
};

export function nodeSize(node: MapNode) {
  if (node.image)
    return { width: node.image.width, height: node.image.height + 38 };
  if (node.textSize) return node.textSize;
  if (node.icon === 'flag') return { width: 220, height: 64 };
  return { width: node.icon ? 176 : 154, height: 52 };
}

export function resizeMapText(size: MapImageSize, dx: number, dy: number) {
  return {
    width: Math.round(Math.max(128, Math.min(4096, size.width + dx))),
    height: Math.round(Math.max(46, Math.min(4096, size.height + dy))),
  };
}

export function scaleMapImage({ width, height }: MapImageSize, factor: number) {
  const min = Math.max(72 / width, 42 / height);
  const max = 8192 / Math.max(width, height);
  const scale = Math.min(max, Math.max(min, factor));
  return { width: width * scale, height: height * scale };
}

export function mapBranchVisibility(board: LifeMap) {
  const byId = new Map(board.nodes.map((node) => [node.id, node]));
  const children = new Map<string, string[]>();
  const remaining = new Map<string, number>();
  function attach(parent: string, child: string) {
    const list = children.get(parent) ?? [];
    list.push(child);
    children.set(parent, list);
    remaining.set(child, (remaining.get(child) ?? 0) + 1);
  }

  for (const node of board.nodes)
    if (node.parent) attach(node.parent, node.id);

  // Pasted images can be linked in either direction. An explicit parent wins.
  for (const link of board.links) {
    const from = byId.get(link.from);
    const to = byId.get(link.to);
    if (!from || !to) continue;
    if (from.image && !from.parent && !to.image) attach(to.id, from.id);
    if (to.image && !to.parent && !from.image) attach(from.id, to.id);
  }

  const hidden = new Set<string>();
  const closed = new Set(board.nodes.filter((n) => n.collapsed).map((n) => n.id));
  for (const id of closed) {
    for (const child of children.get(id) ?? []) {
      // Keep a shared image visible while another branch still shows it.
      const count = remaining.get(child)! - 1;
      remaining.set(child, count);
      if (count === 0) {
        hidden.add(child);
        closed.add(child);
      }
    }
  }
  // Membership follows the current parent graph, including shared images.
  // Empty drawing regions are independent of branch visibility.
  const regions = (board.regions ?? []).filter(
    ({ nodeIds }) =>
      !nodeIds.length || nodeIds.some((id) => byId.has(id) && !hidden.has(id)),
  );
  const regionIds = new Set(regions.map(({ id }) => id));
  return {
    regions,
    regionIds,
    regionLinks: board.regionLinks?.filter(
      ({ from, to }) => regionIds.has(from) && regionIds.has(to),
    ),
    visible: board.nodes.filter((node) => !hidden.has(node.id)),
    parents: new Set(children.keys()),
  };
}

export function visibleMapNodes(board: LifeMap) {
  return mapBranchVisibility(board).visible;
}

export function addMapLink(board: LifeMap, from: string, to: string) {
  if (
    from === to ||
    !board.nodes.some((node) => node.id === from) ||
    !board.nodes.some((node) => node.id === to) ||
    board.nodes.some(
      (node) =>
        (node.id === from && node.parent === to) ||
        (node.id === to && node.parent === from),
    ) ||
    board.links.some(
      (link) =>
        (link.from === from && link.to === to) ||
        (link.from === to && link.to === from),
    )
  )
    return board;
  return { ...board, links: [...board.links, { from, to }] };
}

export function sameMapLink(a: MapLink | null, b: MapLink) {
  return a?.from === b.from && a.to === b.to;
}

export function removeMapLink(board: LifeMap, link: MapLink) {
  const links = board.links.filter((item) => !sameMapLink(item, link));
  if (links.length !== board.links.length) return { ...board, links };
  const regionLinks = board.regionLinks?.filter(
    (item) => !sameMapLink(item, link),
  );
  return regionLinks?.length === board.regionLinks?.length
    ? board
    : { ...board, regionLinks };
}

export function removeMapNodes(board: LifeMap, ids: string[]) {
  const selection = new Set(ids);
  const removed = new Map(
    board.nodes
      .filter((node) => selection.has(node.id))
      .map((node) => [node.id, node]),
  );
  if (!removed.size) return board;
  return {
    ...board,
    nodes: board.nodes
      .filter((node) => !removed.has(node.id))
      .map((node) => {
        let parent = node.parent;
        while (parent && removed.has(parent))
          parent = removed.get(parent)?.parent;
        return parent === node.parent ? node : { ...node, parent };
      }),
    links: board.links.filter(
      (link) => !removed.has(link.from) && !removed.has(link.to),
    ),
    ...(board.regions && {
      regions: board.regions.map((region) => ({
        ...region,
        nodeIds: region.nodeIds.filter((id) => !removed.has(id)),
      })),
    }),
  };
}

function nodeGap(a: MapNode, b: MapNode) {
  const as = nodeSize(a),
    bs = nodeSize(b);
  return Math.hypot(
    Math.max(0, a.x - b.x - bs.width, b.x - a.x - as.width),
    Math.max(0, a.y - b.y - bs.height, b.y - a.y - as.height),
  );
}

export function nearbyMapNode(
  board: LifeMap,
  moving: MapNode,
  candidates: MapNode[],
  point: MapPoint,
  zoom: number,
) {
  const linked = new Set(
    board.links.flatMap(({ from, to }) =>
      from === moving.id ? [to] : to === moving.id ? [from] : [],
    ),
  );
  const limit = Math.min(56, 24 / zoom);
  let closest: MapNode | undefined,
    score = Infinity;
  for (const node of candidates) {
    if (
      node.id === moving.id ||
      node.parent === moving.id ||
      moving.parent === node.id ||
      linked.has(node.id)
    )
      continue;
    const gap = nodeGap(moving, node);
    if (gap > limit) continue;
    const { width, height } = nodeSize(node);
    const distance = Math.hypot(
      point.x - node.x - width / 2,
      point.y - node.y - height / 2,
    );
    const rank = gap * 2 + distance;
    if (rank < score) {
      closest = node;
      score = rank;
    }
  }
  return closest;
}

export function snapMapNode(
  node: MapNode,
  position: MapPoint,
  target: MapNode,
) {
  if (nodeGap({ ...node, ...position }, target) > 0) return position;
  const a = nodeSize(node),
    b = nodeSize(target);
  const dx = position.x + a.width / 2 - target.x - b.width / 2;
  const dy = position.y + a.height / 2 - target.y - b.height / 2;
  const gap = 18;
  if (
    Math.abs(dx) / (a.width + b.width) >=
    Math.abs(dy) / (a.height + b.height)
  )
    return {
      ...position,
      x: dx >= 0 ? target.x + b.width + gap : target.x - a.width - gap,
    };
  return {
    ...position,
    y: dy >= 0 ? target.y + b.height + gap : target.y - a.height - gap,
  };
}

export function mapBounds(nodes: MapNode[], regions: MapRect[] = []) {
  if (!nodes.length && !regions.length)
    return { x: -160, y: -100, width: 320, height: 200 };
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const { x, y, width, height } of [
    ...nodes.map((node) => ({ x: node.x, y: node.y, ...nodeSize(node) })),
    ...regions,
  ]) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + width);
    bottom = Math.max(bottom, y + height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function zoomMap(camera: MapCamera, point: MapPoint, factor: number) {
  const zoom = Math.max(0.22, Math.min(2.6, camera.zoom * factor));
  const ratio = zoom / camera.zoom;
  return {
    x: point.x - (point.x - camera.x) * ratio,
    y: point.y - (point.y - camera.y) * ratio,
    zoom,
  };
}

export function decodeMapImage(file: Blob): Promise<MapImageSize> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(
        284 / image.naturalWidth,
        246 / image.naturalHeight,
      );
      resolve({
        width: Math.max(110, Math.round(image.naturalWidth * scale)),
        height: Math.max(80, Math.round(image.naturalHeight * scale)),
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(Error('Trình duyệt không đọc được định dạng ảnh này.'));
    };
    image.src = url;
  });
}

export function clipboardMapImages(data: DataTransfer) {
  const files = [...data.files].filter((file) =>
    file.type.startsWith('image/'),
  );
  if (files.length) return files;
  return [...data.items].flatMap((item) => {
    const file = item.type.startsWith('image/') ? item.getAsFile() : null;
    return file ? [file] : [];
  });
}

// Reverse only the path to the old root, preserving every side branch.
export function setMapRoot(board: LifeMap, id: string): LifeMap {
  const nodes = new Map(board.nodes.map((node) => [node.id, node]));
  let current = nodes.get(id);
  if (!current?.parent || current.image) return board;
  const parents = new Map<string, string | undefined>();
  let parent: string | undefined;
  while (current && !parents.has(current.id)) {
    parents.set(current.id, parent);
    parent = current.id;
    current = current.parent ? nodes.get(current.parent) : undefined;
  }
  return {
    ...board,
    nodes: board.nodes.map((node) =>
      parents.has(node.id)
        ? { ...node, parent: parents.get(node.id), collapsed: false }
        : node,
    ),
  };
}

export function mapParentOptions(nodes: MapNode[], id: string) {
  const children = new Map<string, string[]>();
  for (const node of nodes) {
    if (!node.parent) continue;
    if (!children.has(node.parent)) children.set(node.parent, []);
    children.get(node.parent)!.push(node.id);
  }
  const excluded = new Set([id]);
  for (const key of excluded)
    for (const child of children.get(key) ?? []) excluded.add(child);
  return nodes.filter((node) => !node.image && !excluded.has(node.id));
}

export function changeMapParent(board: LifeMap, id: string, parent?: string): LifeMap {
  const child = board.nodes.find((node) => node.id === id);
  if (!child || child.parent === parent) return board;
  if (parent && !mapParentOptions(visibleMapNodes(board), id).some((n) => n.id === parent))
    return board;
  return {
    ...board,
    nodes: board.nodes.map((node) => {
      if (node.id === id) return { ...node, parent };
      if (node.id === parent) return { ...node, collapsed: false };
      return node;
    }),
    links: board.links.filter(({ from, to }) =>
      !(from === id && to === parent || from === parent && to === id)),
  };
}

// Derive headings from the tree so undo and branch moves update descendants too.
export function mapHeadingLevels(nodes: MapNode[]) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const levels = new Map<string, number>();
  for (const node of nodes) {
    const path = new Set<string>();
    let cursor: MapNode | undefined = node;
    while (cursor && !levels.has(cursor.id) && !path.has(cursor.id)) {
      path.add(cursor.id);
      cursor = cursor.parent ? byId.get(cursor.parent) : undefined;
    }
    let depth = cursor ? levels.get(cursor.id) ?? 0 : 0;
    for (const id of [...path].reverse()) levels.set(id, ++depth);
  }
  return levels;
}
