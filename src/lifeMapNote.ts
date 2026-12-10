import { safeMapImage } from './lifeMap';

export type NoteAlignment = 'left' | 'center' | 'right' | 'justify';
type NoteRun =
  { text: string; bold?: true } | { image: string; width?: number };
export type NoteBlock = { align: NoteAlignment; runs: NoteRun[] };
export const noteAlignments: NoteAlignment[] = [
  'left',
  'center',
  'right',
  'justify',
];
export const mapNoteTextLimit = 4000;
const imageMinWidth = 48;
const imageMaxWidth = 4096;

export function fitMapNoteImageWidth(width: number, available = imageMaxWidth) {
  const max = Math.max(imageMinWidth, Math.min(available, imageMaxWidth));
  return Math.round(Math.min(max, Math.max(imageMinWidth, width)));
}

function validImageWidth(width: number | undefined) {
  return (
    width === undefined ||
    (Number.isInteger(width) &&
      width >= imageMinWidth &&
      width <= imageMaxWidth)
  );
}

function mapNoteText(blocks: NoteBlock[]) {
  return blocks
    .map((block) =>
      block.runs.map((run) => ('text' in run ? run.text : '')).join(''),
    )
    .join('\n');
}

export function validMapNote(content: unknown): content is NoteBlock[] {
  return (
    Array.isArray(content) &&
    content.every(
      (block: NoteBlock) =>
        block &&
        noteAlignments.includes(block.align) &&
        Array.isArray(block.runs) &&
        block.runs.every(
          (run) =>
            run &&
            typeof run === 'object' &&
            ('image' in run
              ? typeof run.image === 'string' &&
                run.image.length <= 90000 &&
                safeMapImage(run.image) &&
                validImageWidth(run.width)
              : typeof run.text === 'string' &&
                (run.bold === undefined || run.bold === true)),
        ),
    )
  );
}

export function writeMapNote(
  element: HTMLElement,
  note: string,
  content?: NoteBlock[],
) {
  const blocks =
    content && validMapNote(content) && mapNoteText(content) === note
      ? content
      : note.split('\n').map((text): NoteBlock => ({
          align: 'left',
          runs: text ? [{ text }] : [],
        }));
  if (!content && !note) return;
  element.replaceChildren(
    ...blocks.map((block) => {
      const line = document.createElement('div');
      line.style.textAlign = block.align;
      if (!block.runs.length) line.append(document.createElement('br'));
      for (const run of block.runs) {
        if ('image' in run) {
          const image = document.createElement('img');
          image.src = run.image;
          image.alt = 'Ảnh trong ghi chú';
          image.draggable = false;
          if (run.width !== undefined) image.width = run.width;
          line.append(image);
        } else if (run.bold) {
          const strong = document.createElement('strong');
          strong.textContent = run.text;
          line.append(strong);
        } else line.append(run.text);
      }
      return line;
    }),
  );
}

export function readMapNote(element: HTMLElement) {
  const blocks: NoteBlock[] = [];
  let runs: NoteRun[] = [];
  let alignment: NoteAlignment = 'left';
  function flush() {
    blocks.push({ align: alignment, runs });
    runs = [];
  }
  function visit(node: Node, inherited: NoteAlignment, bold: boolean) {
    alignment = inherited;
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? '').replaceAll('\u00a0', ' ');
      if (text) runs.push(bold ? { text, bold: true } : { text });
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName;
    if (tag === 'IMG') {
      const image = node.getAttribute('src');
      if (image && image.length <= 90000 && safeMapImage(image)) {
        const width = Number(node.getAttribute('width'));
        runs.push(validImageWidth(width) ? { image, width } : { image });
      }
      return;
    }
    if (tag === 'BR') {
      flush();
      return;
    }
    const wrap = tag === 'DIV' || tag === 'P';
    if (wrap && runs.length) flush();
    const value = node.style.textAlign || node.getAttribute('align');
    const align = noteAlignments.find((item) => item === value) ?? inherited;
    const strong =
      bold ||
      tag === 'B' ||
      tag === 'STRONG' ||
      /^(bold|[6-9]00)$/.test(node.style.fontWeight);
    const last = blocks.length;
    for (const child of node.childNodes) visit(child, align, strong);
    alignment = align;
    if (wrap && (runs.length || blocks.length === last)) flush();
  }
  const align =
    noteAlignments.find((item) => item === element.style.textAlign) ?? 'left';
  for (const child of element.childNodes) visit(child, align, false);
  if (runs.length) flush();
  const note = mapNoteText(blocks);
  const rich = blocks.some(
    (block) =>
      block.align !== 'left' ||
      block.runs.some((run) => 'image' in run || run.bold),
  );
  return { note, noteContent: rich ? blocks : undefined };
}
