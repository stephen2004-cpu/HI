import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import {
  BookOpen,
  Briefcase,
  Coins,
  Flag,
  Heart,
  ImageOff,
  Maximize2,
  Minimize2,
  Minus,
  MoveDiagonal2,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  nodeSize,
  sameMapLink,
  type MapColor,
  type MapLink,
  type MapNode,
  type MapNodeEdit,
  type MapRegion,
} from '../lifeMap';
import { regionLinkPath } from '../lifeMapRegions';
import { readMapImage } from '../lifeMapStorage';
import { safeMapImage } from '../lifeMapSync';
import { mapNoteTextLimit, readMapNote } from '../lifeMapNote';
import LifeMapNoteEditor from './LifeMapNoteEditor';

const icons = {
  flag: Flag,
  book: BookOpen,
  briefcase: Briefcase,
  heart: Heart,
  coins: Coins,
  people: Users,
};
const colors: { id: MapColor; name: string }[] = [
  { id: 'neutral', name: 'Trung tính' },
  { id: 'gold', name: 'Vàng' },
  { id: 'green', name: 'Xanh lá' },
  { id: 'blue', name: 'Xanh dương' },
  { id: 'rose', name: 'Hồng' },
];

function MapImage({ scope, node }: { scope: string; node: MapNode }) {
  const [url, setUrl] = useState('');
  const [missing, setMissing] = useState(false);
  const fallback = safeMapImage(node.syncedImage) ? node.syncedImage : '';
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    void readMapImage(scope, node.id)
      .then((file) => {
        if (!active) return;
        if (!file) {
          if (!fallback) setMissing(true);
          return;
        }
        objectUrl = URL.createObjectURL(file);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active && !fallback) setMissing(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [scope, node.id, fallback]);
  return (
    <span className="life-map-media" style={{ height: node.image!.height }}>
      {(url || fallback) && !missing && (
        <img
          alt=""
          src={url || fallback}
          draggable={false}
          onError={() => setMissing(true)}
        />
      )}
      {missing && (
        <span>
          <ImageOff size={19} /> Ảnh không mở được
        </span>
      )}
    </span>
  );
}

export function LifeMapCard({
  node,
  scope,
  selected,
  linkTarget,
  hasChildren,
  onPointerDown,
  onResizeStart,
  onResizeKey,
  onMeasure,
  onSelect,
  onEdit,
  onAdd,
  onCollapse,
}: {
  node: MapNode;
  scope: string;
  selected: boolean;
  linkTarget: boolean;
  hasChildren: boolean;
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  onResizeStart?: (event: PointerEvent<HTMLButtonElement>) => void;
  onResizeKey: (key: string) => void;
  onMeasure: (id: string, height: number) => void;
  onSelect: (keyboard: boolean, extend: boolean) => void;
  onEdit: () => void;
  onAdd: () => void;
  onCollapse: () => void;
}) {
  const Icon = node.icon ? icons[node.icon] : null;
  const card = useRef<HTMLDivElement>(null);
  const { width, height } = nodeSize(node);
  const isImage = !!node.image;
  useEffect(() => {
    const element = card.current;
    if (!element || isImage) return;
    const observer = new ResizeObserver(() =>
      onMeasure(node.id, element.offsetHeight),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [isImage, node.id, onMeasure]);
  return (
    <div
      ref={card}
      className="life-map-node"
      data-node-id={node.id}
      data-color={node.color}
      data-image={node.image ? '' : undefined}
      data-selected={selected ? '' : undefined}
      data-link-target={linkTarget ? '' : undefined}
      style={{
        left: node.x,
        top: node.y,
        width,
        height: isImage ? height : undefined,
        minHeight: isImage ? undefined : height,
      }}
    >
      <button
        type="button"
        className="life-map-node-main"
        aria-label={node.title}
        aria-pressed={selected}
        onPointerDown={onPointerDown}
        onClick={(event) =>
          onSelect(
            event.detail === 0,
            event.shiftKey || event.metaKey || event.ctrlKey,
          )
        }
        onDoubleClick={onEdit}
      >
        {node.image && <MapImage scope={scope} node={node} />}
        <span className="life-map-node-title">
          {Icon && <Icon size={node.icon === 'flag' ? 23 : 17} />}
          <span>{node.title}</span>
        </span>
      </button>
      <div className="life-map-node-actions">
        {hasChildren && (
          <button
            type="button"
            aria-label={`${node.collapsed ? 'Mở' : 'Thu gọn'} nhánh ${node.title}`}
            aria-expanded={!node.collapsed}
            onClick={onCollapse}
          >
            {node.collapsed ? <Plus size={13} /> : <Minus size={13} />}
          </button>
        )}
        <button
          type="button"
          aria-label={`Thêm nhánh vào ${node.title}`}
          onClick={onAdd}
        >
          <Plus size={13} />
        </button>
      </div>
      {onResizeStart && (
        <button
          type="button"
          className={isImage ? 'life-map-image-resize' : 'life-map-node-resize'}
          aria-label={`Đổi kích thước ${isImage ? 'ảnh' : 'ô chữ'} ${node.title}`}
          title="Kéo để đổi kích thước hoặc dùng phím mũi tên"
          onPointerDown={onResizeStart}
          onKeyDown={(event) => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            const key = event.key;
            if (!key.startsWith('Arrow')) return;
            event.preventDefault();
            onResizeKey(key);
          }}
        >
          <MoveDiagonal2 size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function LifeMapLinks({
  nodes,
  links,
  preview,
  regions = [],
  regionLinks = [],
  regionPreview,
  selected,
  onSelect,
}: {
  nodes: MapNode[];
  links: MapLink[];
  preview?: MapLink;
  regions?: MapRegion[];
  regionLinks?: MapLink[];
  regionPreview?: string;
  selected?: MapLink;
  onSelect?: (link: MapLink) => void;
}) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const regionsById = new Map(regions.map((region) => [region.id, region]));
  const edges = [
    ...nodes.flatMap((node) =>
      node.parent
        ? [{ from: node.parent, to: node.id, cross: false, kind: 'node' }]
        : [],
    ),
    ...links.map((link) => ({ ...link, cross: true, kind: 'node' })),
    ...regionLinks.map((link) => ({ ...link, cross: true, kind: 'region' })),
    ...(preview ? [{ ...preview, cross: true, kind: 'preview' }] : []),
  ];
  return (
    <svg
      className="life-map-links"
      width="1"
      height="1"
      role="group"
      aria-label="Các liên kết trên bản đồ"
    >
      <defs>
        <marker
          id="life-map-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 Z" />
        </marker>
      </defs>
      {regionPreview && (
        <path
          className="life-map-snap-preview"
          d={regionPreview}
          markerEnd="url(#life-map-arrow)"
        />
      )}
      {edges.map((link) => {
        const { from, to, cross, kind } = link;
        const a = byId.get(from) ?? regionsById.get(from),
          b = byId.get(to) ?? regionsById.get(to);
        if (!a || !b) return null;
        const as = 'nodeIds' in a ? a : nodeSize(a),
          bs = 'nodeIds' in b ? b : nodeSize(b);
        let ax = a.x + as.width / 2,
          ay = a.y + as.height / 2;
        let bx = b.x + bs.width / 2,
          by = b.y + bs.height / 2;
        const snapping = kind === 'preview';
        const curve = snapping ? 14 : 0;
        let path: string;
        if ('nodeIds' in a && 'nodeIds' in b) {
          path = regionLinkPath(a, b);
        } else if (Math.abs(bx - ax) >= Math.abs(by - ay)) {
          const direction = Math.sign(bx - ax);
          ax += (direction * as.width) / 2;
          bx -= (direction * bs.width) / 2;
          const mx = (ax + bx) / 2;
          path = `M ${ax} ${ay} C ${mx} ${ay - curve}, ${mx} ${by - curve}, ${bx} ${by}`;
        } else {
          const direction = Math.sign(by - ay);
          ay += (direction * as.height) / 2;
          by -= (direction * bs.height) / 2;
          const my = (ay + by) / 2;
          path = `M ${ax} ${ay} C ${ax + curve} ${my}, ${bx + curve} ${my}, ${bx} ${by}`;
        }
        const active =
          cross && !snapping && sameMapLink(selected ?? null, link);
        return (
          <Fragment key={JSON.stringify([from, to])}>
            <path
              aria-hidden="true"
              data-selected={active || undefined}
              d={path}
              className={
                snapping
                  ? 'life-map-snap-preview'
                  : cross
                    ? `life-map-cross-link${kind === 'region' ? ' life-map-region-link' : ''}`
                    : undefined
              }
              markerEnd={cross ? 'url(#life-map-arrow)' : undefined}
            />
            {cross && !snapping && onSelect && (
              <path
                className="life-map-link-hit"
                d={path}
                role="button"
                tabIndex={0}
                aria-label={`Liên kết ${a.title} đến ${b.title}`}
                aria-pressed={active}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => onSelect({ from, to })}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  onSelect({ from, to });
                }}
              />
            )}
          </Fragment>
        );
      })}
    </svg>
  );
}

export function LifeMapDraftCard({
  node,
  save,
  close,
}: {
  node: MapNode;
  save: (title: string) => Promise<boolean>;
  close: () => void;
}) {
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const finish = async () => {
    if (savingRef.current) return;
    if (!title.trim()) {
      close();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    if (!(await save(title.trim()))) {
      savingRef.current = false;
      setSaving(false);
    }
  };
  return (
    <form
      className="life-map-node life-map-node-draft"
      style={{ left: node.x, top: node.y, ...nodeSize(node) }}
      onPointerDown={(event) => event.stopPropagation()}
      onSubmit={(event) => {
        event.preventDefault();
        void finish();
      }}
    >
      <input
        autoFocus
        aria-label="Tên nút mới"
        maxLength={100}
        placeholder={node.parent ? 'Tên nhánh' : 'Tên nút'}
        readOnly={saving}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onBlur={() => void finish()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            close();
          }
        }}
      />
    </form>
  );
}

export function LifeMapInspector({
  node,
  close,
  save,
  remove,
}: {
  node: MapNode;
  close: () => void;
  save: (patch: MapNodeEdit) => Promise<boolean>;
  remove: () => void;
}) {
  const [title, setTitle] = useState(node.title);
  const [color, setColor] = useState(node.color);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [size, setSize] = useState<'compact' | 'normal' | 'wide'>('normal');
  const [noteError, setNoteError] = useState('');
  const editor = useRef<HTMLDivElement>(null);
  return (
    <aside
      className="life-map-inspector life-map-node-inspector"
      data-size={size}
      aria-label="Chỉnh sửa nút"
      data-workspace-editing="true"
    >
      <header>
        <h2>Chỉnh sửa nút</h2>
        <div className="life-map-inspector-actions">
          <button
            type="button"
            className="icon-button"
            aria-label="Thu nhỏ khung chỉnh sửa"
            title="Thu nhỏ khung chỉnh sửa"
            aria-pressed={size === 'compact'}
            onClick={() => setSize(size === 'compact' ? 'normal' : 'compact')}
          >
            <Minimize2 size={17} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Mở rộng khung chỉnh sửa"
            title="Mở rộng khung chỉnh sửa"
            aria-pressed={size === 'wide'}
            onClick={() => setSize(size === 'wide' ? 'normal' : 'wide')}
          >
            <Maximize2 size={17} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Đóng chỉnh sửa"
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>
      </header>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (saving || importing || !title.trim() || !editor.current) return;
          const note = readMapNote(editor.current);
          if (note.note.length > mapNoteTextLimit) {
            setNoteError(`Ghi chú tối đa ${mapNoteTextLimit} ký tự.`);
            return;
          }
          setNoteError('');
          setSaving(true);
          if (await save({ title: title.trim(), color, ...note })) close();
          else setSaving(false);
        }}
      >
        <label>
          Tên nút
          <input
            value={title}
            required
            maxLength={100}
            autoFocus
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <LifeMapNoteEditor
          node={node}
          editor={editor}
          busy={importing}
          onBusy={setImporting}
        />
        {noteError && (
          <span className="life-map-note-error" role="alert">
            {noteError}
          </span>
        )}
        <fieldset>
          <legend>Màu nút</legend>
          {colors.map(({ id, name }) => (
            <label className="life-map-color" key={id} data-color={id}>
              <input
                type="radio"
                name="life-map-color"
                aria-label={name}
                checked={color === id}
                onChange={() => setColor(id)}
              />
              <span aria-hidden="true" />
            </label>
          ))}
        </fieldset>
        <footer>
          <button className="button primary" disabled={saving || importing}>
            Lưu nút
          </button>
          <button
            className="icon-button"
            type="button"
            aria-label="Xóa nút"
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
