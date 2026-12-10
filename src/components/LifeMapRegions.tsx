import { useState, type PointerEvent } from 'react';
import { Grip, Trash2, X } from 'lucide-react';
import type { MapRegion } from '../lifeMap';

export type RegionSide = 'left' | 'right';

export function LifeMapRegionCard({
  region,
  selected,
  target,
  alternate,
  onDrag,
  onSelect,
  onEdit,
  onLinkStart,
  onLink,
}: {
  region: MapRegion;
  selected: boolean;
  target: boolean;
  alternate: boolean;
  onDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  onSelect: (keyboard: boolean) => void;
  onEdit: () => void;
  onLinkStart: (
    event: PointerEvent<HTMLButtonElement>,
    side: RegionSide,
  ) => void;
  onLink: (keyboard: boolean) => void;
}) {
  return (
    <div
      className="life-map-region"
      data-region-id={region.id}
      data-selected={selected || undefined}
      data-target={target || undefined}
      data-alternate={alternate || undefined}
      style={{
        left: region.x,
        top: region.y,
        width: region.width,
        height: region.height,
      }}
    >
      <button
        type="button"
        className="life-map-region-title"
        aria-label={`Vùng ${region.title}`}
        aria-pressed={selected}
        title="Kéo để di chuyển cả vùng. Bấm đúp để đổi tên."
        onPointerDown={onDrag}
        onClick={(event) => onSelect(event.detail === 0)}
        onDoubleClick={onEdit}
      >
        <Grip size={17} aria-hidden="true" />
        <span>{region.title}</span>
      </button>
      {(['left', 'right'] as const).map((side) => (
        <button
          key={side}
          type="button"
          className="life-map-region-port"
          data-side={side}
          aria-label={`Nối vùng ${region.title} từ ${side === 'left' ? 'trái' : 'phải'}`}
          title="Kéo hoặc bấm để nối hai vùng"
          onPointerDown={(event) => onLinkStart(event, side)}
          onClick={(event) => onLink(event.detail === 0)}
        />
      ))}
    </div>
  );
}

export function LifeMapRegionInspector({
  region,
  close,
  save,
  remove,
}: {
  region: MapRegion;
  close: () => void;
  save: (title: string) => Promise<boolean>;
  remove: () => void;
}) {
  const [title, setTitle] = useState(region.title);
  const [saving, setSaving] = useState(false);
  return (
    <aside
      className="life-map-inspector"
      aria-label="Chỉnh sửa vùng"
      data-workspace-editing="true"
    >
      <header>
        <h2>Chỉnh sửa vùng</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Đóng chỉnh sửa vùng"
          onClick={close}
        >
          <X size={16} />
        </button>
      </header>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (!title.trim() || saving) return;
          setSaving(true);
          if (await save(title.trim())) close();
          else setSaving(false);
        }}
      >
        <label>
          Tên vùng
          <input
            autoFocus
            required
            maxLength={60}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation();
                close();
              }
            }}
          />
        </label>
        <footer>
          <button className="button primary" disabled={saving || !title.trim()}>
            Lưu vùng
          </button>
          <button
            className="icon-button"
            type="button"
            aria-label="Xóa khung vùng"
            title="Xóa khung, giữ các ý"
            disabled={saving}
            onClick={remove}
          >
            <Trash2 size={17} />
          </button>
        </footer>
      </form>
    </aside>
  );
}
