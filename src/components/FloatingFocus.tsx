import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { EllipsisVertical, Pause, Play, X } from 'lucide-react';
import './floatingFocus.css';

type FloatingWindow = {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
};
const key = 'lbd-floating-focus-v1';
const defaults = { x: 1, y: 0.22, compact: false, opacity: 100 };
type Options = typeof defaults;
function readOptions(): Options {
  try {
    const p = JSON.parse(localStorage.getItem(key) || 'null');
    if (
      p &&
      [p.x, p.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1) &&
      typeof p.compact === 'boolean' &&
      [60, 80, 100].includes(p.opacity)
    )
      return p;
  } catch {
    /* Optional device preference */
  }
  if (window.innerWidth <= 800) {
    // Start beside the navigation label, even when Focus starts on a scrolled page.
    return { ...defaults, y: Math.min(1, 72 / Math.max(1, innerHeight - 68)) };
  }
  return defaults;
}
type Props = {
  clock: string;
  progress: number;
  paused: boolean;
  toggle: () => void;
  hide: () => void;
  goBack: () => void;
};
export default function FloatingFocus({
  clock,
  progress,
  paused,
  toggle,
  hide,
  goBack,
}: Props) {
  const pip = (window as Window & { documentPictureInPicture?: FloatingWindow })
    .documentPictureInPicture;
  const [mini, setMini] = useState<Window | null>(null);
  const [failed, setFailed] = useState(false);
  const alive = useRef(true);
  const child = useRef<Window | null>(null);
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      child.current?.close();
    };
  }, []);
  async function detach() {
    if (!pip) return;
    try {
      const win = await pip.requestWindow({ width: 225, height: 88 });
      if (!alive.current) {
        win.close();
        return;
      }
      child.current = win;
      win.document.title = 'Focus';
      const css = win.document.createElement('style');
      css.textContent = `
        body {margin:0;background:#171513;color:#ffe6ad;display:grid;place-items:center;height:100dvh}
        button {display:flex;align-items:center;gap:10px;border:none;background:transparent;color:inherit;font:600 min(16vw,44vh) system-ui;font-variant-numeric:tabular-nums;cursor:pointer}
        span {display:grid;place-items:center;width:1em;height:1em;border-radius:100%;padding:4px}
        svg {background:#171513;border-radius:100%;padding:.25em;width:.5em;height:.5em}
      `;
      win.document.head.append(css);
      win.addEventListener(
        'pagehide',
        () => {
          if (child.current === win) {
            child.current = null;
            if (alive.current) setMini(null);
          }
        },
        { once: true },
      );
      setMini(win);
      setFailed(false);
      setOpen(false);
    } catch {
      setFailed(true);
    }
  }
  const [options, setOptions] = useState(readOptions);
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<Element>(document.body);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<
    | {
        id: number;
        x: number;
        y: number;
        left: number;
        top: number;
        moved: boolean;
      }
    | undefined
  >(undefined);
  const suppress = useRef(false);
  const position = useRef({ x: options.x, y: options.y });
  const bounds = useRef({ left: 0, top: 0, w: 0, h: 0 });
  function save(patch: Partial<Options>) {
    const next = { ...options, ...patch, ...position.current };
    setOptions(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Keep in memory if storage is full. */
    }
  }
  function place(x: number, y: number) {
    const b = bounds.current,
      el = root.current;
    if (!el) return;
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    position.current = { x: clamp(x), y: clamp(y) };
    el.style.left = Math.round(b.left + b.w * position.current.x) + 'px';
    el.style.top = Math.round(b.top + b.h * position.current.y) + 'px';
    el.dataset.up = String(position.current.y > 0.5);
    el.dataset.right = String(position.current.x > 0.5);
  }
  useLayoutEffect(() => {
    const dialogs: Element[] = [];
    const syncHost = () => {
      const visible = Array.from(document.querySelectorAll('dialog[open]'));
      for (const el of visible) if (!dialogs.includes(el)) dialogs.push(el);
      for (let i = dialogs.length - 1; i >= 0; i--)
        if (!visible.includes(dialogs[i])) dialogs.splice(i, 1);
      setHost(dialogs.at(-1) ?? document.fullscreenElement ?? document.body);
    };
    const observer = new MutationObserver(syncHost);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open'],
    });
    document.addEventListener('fullscreenchange', syncHost);
    syncHost();
    return () => {
      observer.disconnect();
      document.removeEventListener('fullscreenchange', syncHost);
    };
  }, []);
  useLayoutEffect(() => {
    const el = root.current!;
    // A manual popover escapes clipping and transformed ancestors in fullscreen and dialogs.
    if (typeof el.showPopover === 'function') {
      el.setAttribute('popover', 'manual');
      try {
        el.showPopover();
      } catch {
        el.removeAttribute('popover');
      }
    }
    const v = window.visualViewport;
    const resize = () => {
      const pad = 10;
      bounds.current = {
        left: (v?.offsetLeft ?? 0) + pad,
        top: (v?.offsetTop ?? 0) + pad,
        w: Math.max(0, (v?.width ?? innerWidth) - el.offsetWidth - 2 * pad),
        h: Math.max(0, (v?.height ?? innerHeight) - el.offsetHeight - 2 * pad),
      };
      place(position.current.x, position.current.y);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    v?.addEventListener('resize', resize);
    v?.addEventListener('scroll', resize);
    window.addEventListener('resize', resize);
    return () => {
      observer.disconnect();
      v?.removeEventListener('resize', resize);
      v?.removeEventListener('scroll', resize);
      window.removeEventListener('resize', resize);
    };
  }, [host]);
  useLayoutEffect(() => {
    if (!open) return;
    function outside(e: globalThis.PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open]);
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    const box = root.current!.getBoundingClientRect();
    suppress.current = false;
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: box.left,
      top: box.top,
      moved: false,
    };
    (e.target as Element).closest('button')?.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = suppress.current = true;
    setOpen(false);
    const b = bounds.current;
    place(
      (d.left + dx - b.left) / Math.max(1, b.w),
      (d.top + dy - b.top) / Math.max(1, b.h),
    );
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== e.pointerId) return;
    if (drag.current.moved) save({});
    drag.current = undefined;
  }
  return (
    <>
      {mini &&
        createPortal(
          <button
            type="button"
            onClick={toggle}
            aria-label={paused ? 'Tiếp tục Focus' : 'Tạm dừng Focus'}
          >
            <span
              style={{
                background:
                  'conic-gradient(#ffda87 ' + progress + '%, #574732 0)',
              }}
            >
              {paused ? (
                <Play fill="currentColor" />
              ) : (
                <Pause fill="currentColor" />
              )}
            </span>
            {clock}
          </button>,
          mini.document.body,
        )}
      {createPortal(
        <div
          ref={root}
          className="float-focus"
          role="group"
          aria-label="Đồng hồ Focus nổi"
          data-compact={options.compact}
          style={{ opacity: open ? 1 : options.opacity / 100 }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && open) {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
            }
          }}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div
            className="ff-pill"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onClickCapture={(e) => {
              if (suppress.current && e.detail !== 0) {
                e.preventDefault();
                e.stopPropagation();
                suppress.current = false;
              }
            }}
          >
            <button
              type="button"
              aria-label={paused ? 'Tiếp tục Focus' : 'Tạm dừng Focus'}
              onClick={toggle}
            >
              <span
                className="ff-ring"
                style={{
                  background:
                    'conic-gradient(#ffda87 ' + progress + '%, #574732 0)',
                }}
              >
                {paused ? (
                  <Play size={13} fill="currentColor" />
                ) : (
                  <Pause size={13} fill="currentColor" />
                )}
              </span>
            </button>
            <button
              type="button"
              className="ff-time"
              title="Kéo để di chuyển · Nhấn để về Focus"
              aria-label={'Quay lại Focus · ' + clock}
              onClick={() => {
                setOpen(false);
                goBack();
              }}
            >
              {clock}
            </button>
            <button
              type="button"
              aria-label="Tùy chọn đồng hồ nổi"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {open ? <X size={16} /> : <EllipsisVertical size={17} />}
            </button>
          </div>
          {open && (
            <div className="ff-menu">
              <button
                type="button"
                onClick={() => save({ compact: !options.compact })}
              >
                {options.compact ? 'Kích thước thường' : 'Thu nhỏ'}
              </button>
              <button
                type="button"
                onClick={() =>
                  save({
                    opacity:
                      options.opacity === 60 ? 100 : options.opacity - 20,
                  })
                }
              >
                Độ rõ · {options.opacity}%
              </button>
              {pip && (
                <button
                  type="button"
                  onClick={() => (mini ? mini.close() : void detach())}
                >
                  {mini ? 'Đóng cửa sổ nổi' : 'Mở cửa sổ nổi'}
                </button>
              )}
              {failed && (
                <small role="status">
                  Trình duyệt chưa cho phép mở cửa sổ nổi.
                </small>
              )}
              <button type="button" onClick={hide}>
                Ẩn đồng hồ nổi
              </button>
            </div>
          )}
        </div>,
        host,
      )}
    </>
  );
}
