import { addMapRegion, assignMapRegions } from './lifeMapRegions';
import { expect, it } from 'vitest';
import {
  changeMapParent,
  mapBranchVisibility,
  mapHeadingLevels,
  setMapRoot,
  visibleMapNodes,
  type LifeMap,
  type MapNode,
} from './lifeMap';

function node(id: string, parent?: string): MapNode {
  return { id, parent, x: 0, y: 0, title: id, note: '', color: 'blue' };
}

it.each([
  ['photo', 'step'],
  ['step', 'photo'],
])('collapses and restores an image linked from %s to %s', (from, to) => {
  const chapter = node('chapter');
  const photo = { ...node('photo'), image: { width: 120, height: 90 } };
  const other = node('other');
  const board: LifeMap = {
    version: 1,
    nodes: [
      chapter,
      node('logic', 'chapter'),
      node('step', 'logic'),
      photo,
      node('caption', 'photo'),
      other,
      { ...photo, id: 'standalone' },
    ],
    links: [{ from, to }],
  };
  chapter.collapsed = true;
  const ids = () => visibleMapNodes(board).map((n) => n.id);
  expect(ids()).toEqual(['chapter', 'other', 'standalone']);
  chapter.collapsed = false;
  expect(visibleMapNodes(board)).toEqual(board.nodes);
  board.links.push({ from: 'other', to: 'photo' });
  chapter.collapsed = true;
  expect(ids()).toContain('photo');
  other.collapsed = true;
  expect(ids()).not.toContain('photo');
});

it('keeps Logic bài and Chapter 2 visible when Chapter 1 closes', () => {
  const board = setMapRoot(
    {
      version: 1,
      nodes: [
        node('Chapter 1'),
        node('Logic bài', 'Chapter 1'),
        node('Chapter 2', 'Logic bài'),
        node('1.4', 'Chapter 1'),
        node('detail', '1.4'),
      ],
      links: [],
    },
    'Logic bài',
  );
  const [chapter, root] = board.nodes;
  const ids = () => visibleMapNodes(board).map((n) => n.id);
  chapter.collapsed = true;
  expect(ids()).toEqual(['Chapter 1', 'Logic bài', 'Chapter 2']);
  root.collapsed = true;
  expect(ids()).toEqual(['Logic bài']);
  root.collapsed = false;
  expect(ids()).toEqual(['Chapter 1', 'Logic bài', 'Chapter 2']);
  chapter.collapsed = false;
  expect(visibleMapNodes(board)).toEqual(board.nodes);
});

it('moves a branch, opens the new parent and rejects cycles', () => {
  const board: LifeMap = {
    version: 1,
    nodes: [
      node('root'),
      node('one', 'root'),
      { ...node('two', 'root'), collapsed: true },
      node('item', 'one'),
      node('detail', 'item'),
    ],
    links: [{ from: 'two', to: 'item' }],
  };
  const moved = changeMapParent(board, 'item', 'two');
  expect(moved.links).toEqual([]);
  expect(visibleMapNodes(moved)).toHaveLength(5);
  expect(changeMapParent(moved, 'two', 'detail')).toBe(moved);
  expect(changeMapParent(moved, 'two', 'two')).toBe(moved);
  moved.nodes[2].collapsed = true;
  expect(visibleMapNodes(moved).map((n) => n.id)).toEqual([
    'root',
    'one',
    'two',
  ]);
  expect(visibleMapNodes(changeMapParent(moved, 'item'))).toHaveLength(5);
});

it('updates all four headings after rerooting and moving a branch', () => {
  const board = setMapRoot(
    {
      version: 1,
      nodes: [
        node('logic', 'chapter'),
        node('chapter'),
        node('section', 'chapter'),
        node('detail', 'section'),
      ],
      links: [],
    },
    'logic',
  );
  const depths = (map: LifeMap) => {
    const levels = mapHeadingLevels(map.nodes);
    return map.nodes.map((n) => levels.get(n.id));
  };
  expect(depths(board)).toEqual([1, 2, 3, 4]);
  expect(depths(changeMapParent(board, 'section', 'logic'))).toEqual([
    1, 2, 2, 3,
  ]);
});

it('follows branch membership across nested collapse, shared regions and reparenting', () => {
  const a = node('a');
  const b = node('b');
  const child = node('child', 'a');
  const leaf = node('leaf', 'child');
  const photo = { ...node('photo'), image: { width: 90, height: 60 } };
  let board: LifeMap = {
    version: 1,
    nodes: [a, b, child, leaf, photo, node('other', 'b')],
    links: [{ from: 'photo', to: 'leaf' }],
    regionLinks: [{ from: 'deep', to: 'mixed' }],
  };
  const rect = { x: 400, y: 500, width: 300, height: 240 };
  for (const [id, members] of Object.entries({
    mixed: ['child', 'other'],
    deep: ['leaf'],
    images: ['photo'],
    empty: [],
  })) board = addMapRegion(board, id, rect, members, undefined);

  const original = structuredClone(board);
  const view = () => mapBranchVisibility(board);
  const ids = () => [...view().regionIds];
  child.collapsed = true;
  a.collapsed = true;
  expect(ids()).toEqual(['mixed', 'empty']);
  expect(view().regionLinks).toEqual([]);
  b.collapsed = true;
  expect(ids()).toEqual(['empty']);
  delete a.collapsed;
  expect(ids()).toEqual(['mixed', 'empty']);
  delete child.collapsed;
  delete b.collapsed;
  expect(view().regions).toEqual(original.regions);
  expect(view().regionLinks).toEqual(original.regionLinks);
  expect(board).toEqual(original);

  leaf.parent = 'b';
  b.collapsed = true;
  expect(ids()).toEqual(['mixed', 'empty']);
  board.links.push({ from: 'a', to: 'photo' });
  expect(ids()).toEqual(['mixed', 'images', 'empty']);
});

it('does not drop visible nodes into a hidden region', () => {
  const board = addMapRegion({
    version: 1,
    nodes: [{ ...node('a'), collapsed: true }, node('child', 'a'), node('b')],
    links: [],
  }, 'hidden', { x: 0, y: 0, width: 200, height: 100 }, ['child'], undefined);
  expect(assignMapRegions(board, ['b']).regions).toEqual(board.regions);
});
