export type MapPoint = { x: number; y: number };
export type MapColor = 'gold' | 'green' | 'blue' | 'rose' | 'neutral';
export type MapIcon =
  'flag' | 'book' | 'briefcase' | 'heart' | 'coins' | 'people';
export type MapNode = MapPoint & {
  id: string;
  title: string;
  note: string;
  color: MapColor;
  icon?: MapIcon;
  parent?: string;
  collapsed?: boolean;
  image?: { width: number; height: number };
};
export type MapLink = { from: string; to: string };
export type LifeMap = { version: 1; nodes: MapNode[]; links: MapLink[] };
export type MapCamera = MapPoint & { zoom: number };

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
  if (node.icon === 'flag') return { width: 220, height: 64 };
  return { width: node.icon ? 176 : 154, height: 52 };
}

export function visibleMapNodes(board: LifeMap) {
  const byId = new Map(board.nodes.map((node) => [node.id, node]));
  return board.nodes.filter((node) => {
    for (let parent = node.parent; parent; parent = byId.get(parent)?.parent)
      if (byId.get(parent)?.collapsed) return false;
    return true;
  });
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

export function removeMapNode(board: LifeMap, id: string) {
  const removed = board.nodes.find((node) => node.id === id);
  if (!removed) return board;
  return {
    ...board,
    nodes: board.nodes
      .filter((node) => node.id !== id)
      .map((node) =>
        node.parent === id ? { ...node, parent: removed.parent } : node,
      ),
    links: board.links.filter((link) => link.from !== id && link.to !== id),
  };
}

export function mapBounds(nodes: MapNode[]) {
  if (!nodes.length) return { x: -160, y: -100, width: 320, height: 200 };
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const node of nodes) {
    const { width, height } = nodeSize(node);
    left = Math.min(left, node.x);
    top = Math.min(top, node.y);
    right = Math.max(right, node.x + width);
    bottom = Math.max(bottom, node.y + height);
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

export function decodeMapImage(
  file: Blob,
): Promise<{ width: number; height: number }> {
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
