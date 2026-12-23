import {
  mapBounds,
  nodeSize,
  type LifeMap,
  type MapPoint,
  type MapNode,
  type MapRect,
  type MapRegion,
} from './lifeMap';

export function regionAt(
  regions: MapRegion[],
  point: MapPoint,
  except?: string,
) {
  for (let i = regions.length - 1; i >= 0; i--) {
    const region = regions[i];
    if (
      region.id !== except &&
      point.x >= region.x &&
      point.x <= region.x + region.width &&
      point.y >= region.y &&
      point.y <= region.y + region.height
    )
      return region;
  }
  return undefined;
}

export function addMapRegion(
  board: LifeMap,
  id: string,
  rect: MapRect,
  nodeIds: string[],
  content: MapRect | undefined,
) {
  const regions = board.regions ?? [];
  const x = Math.floor(Math.min(rect.x, content ? content.x - 18 : rect.x));
  const y = Math.floor(Math.min(rect.y, content ? content.y - 54 : rect.y));
  const right = Math.max(
    rect.x + rect.width,
    content ? content.x + content.width + 18 : x + 160,
  );
  const bottom = Math.max(
    rect.y + rect.height,
    content ? content.y + content.height + 18 : y + 96,
  );
  const members = new Set(nodeIds);
  return {
    ...board,
    regions: [
      ...regions.map((region) => ({
        ...region,
        nodeIds: region.nodeIds.filter((node) => !members.has(node)),
      })),
      {
        id,
        title: `Vùng ${regions.length + 1}`,
        x,
        y,
        width: Math.ceil(right - x),
        height: Math.ceil(bottom - y),
        nodeIds,
      },
    ],
  };
}

export function assignMapRegions(
  board: LifeMap,
  nodeIds: Iterable<string>,
  layout?: (node: LifeMap['nodes'][number]) => MapRect,
) {
  if (!board.regions?.length) return board;
  const ids = new Set(nodeIds);
  const owners = new Map<string, MapRegion>();
  const kept = new Map(
    board.regions.map((region) => [
      region.id,
      region.nodeIds.filter((id) => {
        if (!ids.has(id)) return true;
        owners.set(id, region);
        return false;
      }),
    ]),
  );
  for (const node of board.nodes) {
    if (!ids.has(node.id)) continue;
    const { x, y, width, height } = layout
      ? layout(node)
      : { x: node.x, y: node.y, ...nodeSize(node) };
    const point = { x: x + width / 2, y: y + height / 2 };
    const previous = owners.get(node.id);
    const target =
      (previous && regionAt([previous], point)) ??
      regionAt(board.regions, point);
    if (target) kept.get(target.id)?.push(node.id);
  }
  return {
    ...board,
    regions: board.regions.map((region) => ({
      ...region,
      nodeIds: kept.get(region.id) ?? region.nodeIds,
    })),
  };
}

export function moveMapRegion(board: LifeMap, id: string, { x, y }: MapPoint) {
  if (!board.regions || (!x && !y)) return board;
  const region = board.regions.find((item) => item.id === id);
  if (!region) return board;
  const nodes = new Set(region.nodeIds);
  return {
    ...board,
    regions: board.regions.map((item) =>
      item.id === id ? { ...item, x: item.x + x, y: item.y + y } : item,
    ),
    nodes: board.nodes.map((node) =>
      nodes.has(node.id) ? { ...node, x: node.x + x, y: node.y + y } : node,
    ),
  };
}

export function removeMapRegion(board: LifeMap, id: string) {
  if (!board.regions?.some((region) => region.id === id)) return board;
  return {
    ...board,
    regions: board.regions.filter((region) => region.id !== id),
    regionLinks: board.regionLinks?.filter(
      ({ from, to }) => from !== id && to !== id,
    ),
  };
}

export function addMapRegionLink(board: LifeMap, from: string, to: string) {
  const links = board.regionLinks ?? [];
  if (
    from === to ||
    !board.regions?.some((region) => region.id === from) ||
    !board.regions.some((region) => region.id === to) ||
    links.some((link) => link.from === from && link.to === to)
  )
    return board;
  return { ...board, regionLinks: [...links, { from, to }] };
}

export function regionLinkPath(from: MapRegion, to: MapRegion) {
  const leftToRight = from.x + from.width <= to.x;
  const rightToLeft = to.x + to.width <= from.x;
  const ay = from.y + from.height / 2;
  const by = to.y + to.height / 2;
  if (leftToRight || rightToLeft) {
    const ax = leftToRight ? from.x + from.width : from.x;
    const bx = leftToRight ? to.x : to.x + to.width;
    const middle = (ax + bx) / 2;
    return `M ${ax} ${ay} C ${middle} ${ay}, ${middle} ${by}, ${bx} ${by}`;
  }
  const ax = from.x + from.width;
  const bx = to.x + to.width;
  const outside = Math.max(ax, bx) + 56;
  return `M ${ax} ${ay} C ${outside} ${ay}, ${outside} ${by}, ${bx} ${by}`;
}

export function growMapRegion(region: MapRegion, nodes: Map<string, MapNode>) {
  const members = region.nodeIds.flatMap((id) => nodes.get(id) ?? []);
  if (!members.length) return region;
  const content = mapBounds(members);
  const x = Math.min(region.x, content.x - 12);
  const y = Math.min(region.y, content.y - 46);
  const right = Math.max(
    region.x + region.width,
    content.x + content.width + 12,
  );
  const bottom = Math.max(
    region.y + region.height,
    content.y + content.height + 12,
  );
  return { ...region, x, y, width: right - x, height: bottom - y };
}

// Project the frame only. Keep the original rectangle and membership for expansion.
export function visibleMapRegions(
  regions: MapRegion[],
  nodes: Map<string, MapNode>,
) {
  return regions.flatMap((region) => {
    const members = region.nodeIds.flatMap((id) => nodes.get(id) ?? []);
    if (members.length === region.nodeIds.length) return [region];
    if (!members.length) return [];
    const box = mapBounds(members);
    return [
      {
        ...region,
        x: box.x - 18,
        y: box.y - 54,
        width: Math.max(160, box.width + 36),
        height: Math.max(96, box.height + 72),
      },
    ];
  });
}
