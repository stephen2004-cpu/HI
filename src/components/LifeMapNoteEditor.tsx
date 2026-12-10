import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  ImagePlus,
} from 'lucide-react';
import { clipboardMapImages, type MapNode } from '../lifeMap';
import { writeMapNote } from '../lifeMapNote';
import { compactMapImage } from '../lifeMapSync';
import LifeMapNoteImageHandle from './LifeMapNoteImageHandle';

const tools = [
  { command: 'bold', label: 'In đậm', Icon: Bold },
  { command: 'justifyLeft', label: 'Canh trái', Icon: AlignLeft },
  { command: 'justifyCenter', label: 'Canh giữa', Icon: AlignCenter },
  { command: 'justifyRight', label: 'Canh phải', Icon: AlignRight },
  { command: 'justifyFull', label: 'Canh đều', Icon: AlignJustify },
];

export default function LifeMapNoteEditor({
  node,
  editor,
  busy,
  onBusy,
}: {
  node: MapNode;
  editor: RefObject<HTMLDivElement | null>;
  busy: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const [initial] = useState(() => ({
    note: node.note,
    content: node.noteContent,
  }));
  const [error, setError] = useState('');
  const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(
    null,
  );
  const frame = useRef<HTMLDivElement>(null);
  const caret = useRef<Range | null>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const importing = useRef(false);

  useLayoutEffect(() => {
    if (editor.current)
      writeMapNote(editor.current, initial.note, initial.content);
  }, [editor, initial]);

  function rememberCaret() {
    const selection = window.getSelection();
    if (
      selection?.rangeCount &&
      editor.current?.contains(selection.getRangeAt(0).commonAncestorContainer)
    )
      caret.current = selection.getRangeAt(0).cloneRange();
  }

  function apply(command: string, value?: string) {
    const element = editor.current;
    const selection = window.getSelection();
    if (!element || !selection) return;
    element.focus({ preventScroll: true });
    const saved = caret.current;
    const range =
      saved && element.contains(saved.commonAncestorContainer)
        ? saved
        : document.createRange();
    if (range !== saved) {
      range.selectNodeContents(element);
      range.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(range);
    document.execCommand(command, false, value);
    rememberCaret();
  }

  async function addImages(files: File[]) {
    if (!files.length || importing.current) return;
    importing.current = true;
    onBusy(true);
    setError('');
    try {
      const results = await Promise.allSettled(
        files.map((file) => compactMapImage(file)),
      );
      if (!editor.current) return;
      for (const result of results) {
        if (result.status === 'fulfilled') {
          apply('insertImage', result.value);
          const image = [...editor.current.querySelectorAll('img')].find(
            (item) => item.src === result.value && !item.alt,
          );
          if (image) {
            image.alt = 'Ảnh trong ghi chú';
            image.draggable = false;
            setSelectedImage(image);
          }
        }
      }
      if (results.some((result) => result.status === 'rejected'))
        setError('Có ảnh không đọc được hoặc vượt dung lượng.');
    } finally {
      importing.current = false;
      if (editor.current) onBusy(false);
    }
  }

  return (
    <div className="life-map-note">
      <span id="life-map-note-label">Ghi chú</span>
      <div
        className="life-map-note-tools"
        role="group"
        aria-label="Định dạng ghi chú"
      >
        {tools.map(({ command, label, Icon }) => (
          <button
            type="button"
            key={command}
            title={label}
            aria-label={label}
            disabled={busy}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              rememberCaret();
              apply(command);
            }}
          >
            <Icon size={17} />
          </button>
        ))}
        <button
          type="button"
          title="Chèn ảnh vào ghi chú"
          aria-label="Chèn ảnh vào ghi chú"
          disabled={busy}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            rememberCaret();
            filePicker.current?.click();
          }}
        >
          <ImagePlus size={17} />
        </button>
        <input
          ref={filePicker}
          type="file"
          accept="image/*"
          hidden
          aria-label="Chọn ảnh ghi chú"
          multiple
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            void addImages(files);
          }}
        />
      </div>
      <div className="life-map-note-frame" ref={frame}>
        <div
          ref={editor}
          className="life-map-note-editor"
          role="textbox"
          aria-multiline="true"
          aria-labelledby="life-map-note-label"
          contentEditable
          suppressContentEditableWarning
          onBlur={rememberCaret}
          onMouseUp={rememberCaret}
          onKeyUp={rememberCaret}
          onClick={(event) =>
            setSelectedImage(
              event.target instanceof HTMLImageElement ? event.target : null,
            )
          }
          onPaste={(event) => {
            event.preventDefault();
            event.stopPropagation();
            rememberCaret();
            const files = clipboardMapImages(event.clipboardData);
            if (files.length) void addImages(files);
            else if (!busy)
              apply('insertText', event.clipboardData.getData('text/plain'));
          }}
          onDragOver={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();
            rememberCaret();
            void addImages(clipboardMapImages(event.dataTransfer));
          }}
        />
        {selectedImage && (
          <LifeMapNoteImageHandle
            image={selectedImage}
            frame={frame}
            editor={editor}
          />
        )}
      </div>
      {busy && <span role="status">Đang thêm ảnh vào ghi chú…</span>}
      {error && (
        <span className="life-map-note-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
