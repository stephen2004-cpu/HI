import { expect, it } from 'vitest';
import {
  changeMapParent,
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

import { visibleMapRegions } from './lifeMapRegions';
it('hides descendant frames, fits mixed frames and restores original geometry', () => {
  const root = node('root');
  const child = node('child', 'root');
  const frame = {
    id: 'r',
    title: 'Chapter',
    x: -200,
    y: -200,
    width: 1200,
    height: 900,
    nodeIds: ['child'],
  };
  const mixed = { ...frame, id: 'm', nodeIds: ['root', 'child'] };
  const blank = { ...frame, id: 'b', nodeIds: [] };
  const visible = new Map([[root.id, root]]);
  expect(visibleMapRegions([frame, blank], visible)).toEqual([blank]);
  expect(visibleMapRegions([mixed], visible)[0].width).toBeLessThan(1200);
  visible.set(child.id, child);
  expect(visibleMapRegions([mixed], visible)[0]).toBe(mixed);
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
