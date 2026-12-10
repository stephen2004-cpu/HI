import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { MoveDiagonal2 } from 'lucide-react';
import { fitMapNoteImageWidth } from '../lifeMapNote';

export default function LifeMapNoteImageHandle({
  image,
  editor,
  frame,
}: {
  image: HTMLImageElement;
  editor: RefObject<HTMLDivElement | null>;
  frame: RefObject<HTMLDivElement | null>;
}) {
  const [position, setPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const drag = useRef<{
    pointer: number;
    x: number;
    y: number;
    width: number;
    height: number;
    original: string | null;
  } | null>(null);

  useLayoutEffect(() => {
    const box = frame.current;
    const field = editor.current;
    if (!box || !field) return;
    function place() {
      if (!box || !field || !field.contains(image)) {
        setPosition(null);
        return;
      }
      const bounds = box.getBoundingClientRect();
      const view = field.getBoundingClientRect();
      const rect = image.getBoundingClientRect();
      if (!rect.width || rect.bottom <= view.top || rect.top >= view.bottom) {
        setPosition(null);
        return;
      }
      const left =
        Math.max(
          view.left + 13,
          Math.min(rect.right, view.left + field.clientWidth) - 10,
        ) - bounds.left;
      const top =
        Math.max(view.top + 13, Math.min(rect.bottom, view.bottom) - 10) -
        bounds.top;
      setPosition((current) =>
        current?.left === left && current.top === top ? current : { left, top },
      );
    }
    image.dataset.resizeSelected = 'true';
    const resize = new ResizeObserver(place);
    resize.observe(field);
    resize.observe(image);
    const mutation = new MutationObserver(place);
    mutation.observe(field, { childList: true, subtree: true });
    field.addEventListener('scroll', place);
    place();
    return () => {
      delete image.dataset.resizeSelected;
      resize.disconnect();
      mutation.disconnect();
      field.removeEventListener('scroll', place);
    };
  }, [editor, frame, image]);

  function resizeWidth(width: number) {
    const field = editor.current;
    if (!field?.contains(image)) return;
    const style = getComputedStyle(field);
    const available =
      field.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight);
    image.width = fitMapNoteImageWidth(width, available);
  }

  function cancel() {
    if (!drag.current) return;
    const { original } = drag.current;
    if (original === null) image.removeAttribute('width');
    else image.setAttribute('width', original);
    drag.current = null;
  }

  if (!position) return null;
  return (
    <button
      type="button"
      className="life-map-note-image-handle"
      style={position}
      aria-label="Đổi kích thước ảnh trong ghi chú"
      title="Kéo góc hoặc dùng phím mũi tên để đổi kích thước"
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        const { width, height } = image.getBoundingClientRect();
        if (!width || !height) return;
        drag.current = {
          pointer: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          width,
          height,
          original: image.getAttribute('width'),
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || start.pointer !== event.pointerId) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        const factor =
          1 +
          (dx * start.width + dy * start.height) /
            (start.width ** 2 + start.height ** 2);
        resizeWidth(start.width * factor);
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && drag.current) {
          event.stopPropagation();
          cancel();
          return;
        }
        if (
          !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
            event.key,
          )
        )
          return;
        event.preventDefault();
        const direction =
          event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
        resizeWidth(image.getBoundingClientRect().width + direction * 16);
      }}
    >
      <MoveDiagonal2 size={15} aria-hidden="true" />
    </button>
  );
}
