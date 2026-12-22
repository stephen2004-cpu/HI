import { expect, it } from 'vitest';
import { visibleMapNodes, type LifeMap, type MapNode } from './lifeMap';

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
