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
} from '../lifeMap';
import { readMapImage } from '../lifeMapStorage';
import { safeMapImage } from '../lifeMapSync';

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
  onResizeKey: (factor: number) => void;
  onSelect: (keyboard: boolean, extend: boolean) => void;
  onEdit: () => void;
  onAdd: () => void;
  onCollapse: () => void;
}) {
  const Icon = node.icon ? icons[node.icon] : null;
  return (
    <div
      className="life-map-node"
      data-node-id={node.id}
      data-color={node.color}
      data-image={node.image ? '' : undefined}
      data-selected={selected ? '' : undefined}
      data-link-target={linkTarget ? '' : undefined}
      style={{ left: node.x, top: node.y, ...nodeSize(node) }}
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
          className="life-map-image-resize"
          aria-label={`Đổi kích thước ảnh ${node.title}`}
          title="Kéo để đổi kích thước ảnh, hoặc dùng phím mũi tên"
          onPointerDown={onResizeStart}
          onKeyDown={(event) => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            const key = event.key;
            if (!key.startsWith('Arrow')) return;
            event.preventDefault();
            onResizeKey(
              key === 'ArrowRight' || key === 'ArrowDown' ? 1.1 : 1 / 1.1,
            );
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
  selected,
  onSelect,
}: {
  nodes: MapNode[];
  links: MapLink[];
  preview?: MapLink;
  selected?: MapLink;
  onSelect?: (link: MapLink) => void;
}) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const edges = [
    ...nodes.flatMap((node) =>
      node.parent ? [{ from: node.parent, to: node.id, cross: false }] : [],
    ),
    ...links.map((link) => ({ ...link, cross: true })),
    ...(preview ? [{ ...preview, cross: true }] : []),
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
      {edges.map((link, index) => {
        const { from, to, cross } = link;
        const a = byId.get(from),
          b = byId.get(to);
        if (!a || !b) return null;
        const as = nodeSize(a),
          bs = nodeSize(b);
        let ax = a.x + as.width / 2,
          ay = a.y + as.height / 2;
        let bx = b.x + bs.width / 2,
          by = b.y + bs.height / 2;
        const snapping = !!preview && index === edges.length - 1;
        const curve = snapping ? 14 : 0;
        let path: string;
        if (Math.abs(bx - ax) >= Math.abs(by - ay)) {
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
                    ? 'life-map-cross-link'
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
  save: (patch: Pick<MapNode, 'title' | 'note' | 'color'>) => Promise<boolean>;
  remove: () => void;
}) {
  const [title, setTitle] = useState(node.title);
  const [note, setNote] = useState(node.note);
  const [color, setColor] = useState(node.color);
  const [saving, setSaving] = useState(false);
  return (
    <aside
      className="life-map-inspector"
      aria-label="Chỉnh sửa nút"
      data-workspace-editing="true"
    >
      <header>
        <h2>Chỉnh sửa nút</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Đóng chỉnh sửa"
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (saving || !title.trim()) return;
          setSaving(true);
          if (await save({ title: title.trim(), note, color })) close();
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
        <label>
          Ghi chú
          <textarea
            aria-label="Ghi chú"
            value={note}
            maxLength={4000}
            rows={4}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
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
          <button className="button primary" disabled={saving}>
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
