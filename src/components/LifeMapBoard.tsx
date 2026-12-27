import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type ReactNode,
} from 'react';
import {
  Focus,
  Hand,
  ImagePlus,
  Link2,
  Layers3,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  Pencil,
  Plus,
  Redo2,
  SquareDashed,
  Trash2,
  Unlink2,
  Undo2,
} from 'lucide-react';
import {
  addMapLink,
  clipboardMapImages,
  decodeMapImage,
  mapBounds,
  nearbyMapNode,
  nodeSize,
  removeMapLink,
  removeMapNodes,
  resizeMapText,
  sameMapLink,
  scaleMapImage,
  snapMapNode,
  mapBranchVisibility,
  setMapRoot,
  changeMapParent,
  mapParentOptions,
  mapHeadingLevels,
  zoomMap,
  type LifeMap as MapData,
  type MapCamera,
  type MapImageSize,
  type MapLink,
  type MapNode,
  type MapPoint,
  type MapRect,
  type MapRegion,
} from '../lifeMap';
import {
  addMapRegion,
  addMapRegionLink,
  assignMapRegions,
  growMapRegion,
  moveMapRegion,
  regionAt,
  regionLinkPath,
  removeMapRegion,
} from '../lifeMapRegions';
import { readLifeMap, updateLifeMap, type MapHistory } from '../lifeMapStorage';
import {
  LifeMapCard,
  LifeMapDraftCard,
  LifeMapInspector,
  LifeMapLinks,
} from './LifeMapCards';
import {
  LifeMapRegionCard,
  LifeMapRegionInspector,
  type RegionSide,
} from './LifeMapRegions';

type Gesture = {
  pointer: number;
  start: MapPoint;
  camera: MapCamera;
  node?: MapNode;
  nodes: MapNode[];
  selection: string[];
  box: boolean;
  create: boolean;
  extend: boolean;
  moved: boolean;
  nodeResize?: MapImageSize;
  region?: MapRegion;
  port?: RegionSide;
  targetRegion?: string;
  regionBox?: { rect: MapRect; nodes: MapNode[] };
  delta?: MapPoint;
};
type NodeMovement = {
  id: string;
  points: Map<string, MapPoint>;
  target?: string;
};
const noRegions: MapRegion[] = [];

function findImageSource(html: string) {
  if (!/<img[\s>]/i.test(html)) return '';
  // The template stays inert. Only a copied image URL is used.
  const template = document.createElement('template');
  template.innerHTML = html;
  const source =
    template.content.querySelector('img')?.getAttribute('src') ?? '';
  return /^(data:image\/|https:\/\/)/i.test(source) ? source : '';
}

export default function LifeMapBoard({
  scope,
  panel,
  tab,
  fullscreen,
  closeExpanded,
  toggleFullscreen,
  openDeck,
  focusReturn,
}: {
  scope: string;
  panel: RefObject<HTMLElement | null>;
  tab: string;
  fullscreen: 'native' | 'expanded' | null;
  closeExpanded: () => void;
  toggleFullscreen: () => Promise<void>;
  openDeck: (id: string) => boolean;
  focusReturn?: ReactNode;
}) {
  const [history, setHistory] = useState<MapHistory | null>(null);
  const board = history?.board ?? null;
  const [camera, setCamera] = useState<MapCamera>({ x: 0, y: 0, zoom: 1 });
  const [selected, setSelected] = useState<string[]>([]);
  const [linkSelection, setLinkSelection] = useState<MapLink | null>(null);
  const [editing, setEditing] = useState('');
  const [draft, setDraft] = useState<MapNode | null>(null);
  const [mode, setMode] = useState<'select' | 'pan' | 'link' | 'region'>(
    'select',
  );
  const [moving, setMoving] = useState<NodeMovement | null>(null);
  const [resizing, setResizing] = useState<{
    id: string;
    size: MapImageSize;
  } | null>(null);
  const [heights, setHeights] = useState(() => new Map<string, number>());
  const [selectionBox, setSelectionBox] = useState<MapRect | null>(null);
  const [selectedRegion, setSelectedRegion] = useState('');
  const [editingRegion, setEditingRegion] = useState('');
  const [regionSource, setRegionSource] = useState('');
  const [regionMovement, setRegionMovement] = useState<{
    id: string;
    delta: MapPoint;
  } | null>(null);
  const [regionPreview, setRegionPreview] = useState<{
    path: string;
    target?: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [imageImports, setImageImports] = useState(0);
  const importing = imageImports > 0;
  const viewport = useRef<HTMLDivElement>(null);
  const minimap = useRef<SVGSVGElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const gesture = useRef<Gesture | null>(null);
  const latestMovement = useRef<NodeMovement | null>(null);
  const skipClick = useRef(false);
  const mouse = useRef<MapPoint | null>(null);
  const mounted = useRef(false);
  const fitted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    let active = true;
    void readLifeMap(scope)
      .then((data) => {
        if (active) setHistory(data);
      })
      .catch(() => {
        if (active) setError('Không mở được Life Map trong trình duyệt này.');
      });
    return () => {
      active = false;
      mounted.current = false;
    };
  }, [scope]);

  const branches = board ? mapBranchVisibility(board) : null;
  const visible = branches?.visible ?? [];
  const sized = resizing
    ? visible.map((node) =>
        node.id === resizing.id
          ? node.image
            ? { ...node, image: resizing.size }
            : { ...node, textSize: resizing.size }
          : node,
      )
    : visible;
  const measure = useCallback((id: string, height: number) => {
    setHeights((previous) =>
      previous.get(id) === height
        ? previous
        : new Map(previous).set(id, height),
    );
  }, []);
  const geometry = (node: MapNode): MapNode => {
    const size = nodeSize(node);
    const height = heights.get(node.id);
    return node.image || !height || height <= size.height
      ? node
      : { ...node, textSize: { ...size, height } };
  };
  const snapTarget = visible.find((node) => node.id === moving?.target);
  const regions = branches?.regions ?? noRegions;
  const alternateRegions = new Set(
    board?.regions?.filter((_, index) => index % 2 === 1).map((r) => r.id),
  );
  const draggingRegion = regions.find(
    (region) => region.id === regionMovement?.id,
  );
  const movingMembers = new Set(draggingRegion?.nodeIds);
  const painted = sized.map((node) => {
    const point = moving?.points.get(node.id);
    if (regionMovement && movingMembers.has(node.id))
      return {
        ...node,
        x: node.x + regionMovement.delta.x,
        y: node.y + regionMovement.delta.y,
      };
    return point
      ? {
          ...node,
          ...(snapTarget
            ? snapMapNode(geometry(node), point, geometry(snapTarget))
            : point),
        }
      : node;
  });
  const paintedLayout = painted.map(geometry);
  // A node being moved individually should not drag its region boundary along.
  const fixedMembers = new Map(
    (moving ? sized.map(geometry) : paintedLayout).map((node) => [
      node.id,
      node,
    ]),
  );
  const paintedRegions = regions.map((region) =>
    growMapRegion(
      regionMovement?.id === region.id
        ? {
            ...region,
            x: region.x + regionMovement.delta.x,
            y: region.y + regionMovement.delta.y,
          }
        : region,
      fixedMembers,
    ),
  );
  const bounds = mapBounds(paintedLayout, paintedRegions);
  const selectedNode =
    selected.length === 1
      ? visible.find((node) => node.id === selected[0])
      : undefined;
  const [pendingHeading, setPendingHeading] = useState<{node: MapNode; level: number}>();
  const levels = mapHeadingLevels(visible);
  const headingNode = selectedNode?.image ? undefined : selectedNode;
  const level = headingNode && levels.get(headingNode.id);
  const requested = pendingHeading && pendingHeading.node === headingNode
    ? pendingHeading.level : undefined;
  const parents = selectedNode ? mapParentOptions(visible, selectedNode.id) : [];
  const candidates = (depth: number) =>
    parents.filter((node) => levels.get(node.id) === depth - 1);
  const chooseParent = (parent?: string) => {
    setPendingHeading(undefined);
    if (selectedNode)
      void commit((map) => changeMapParent(map, selectedNode.id, parent));
  };
  const editingNode = visible.find((node) => node.id === editing);
  const regionToEdit = regions.find((region) => region.id === editingRegion);
  const activeRegion = regions.find((region) => region.id === selectedRegion);
  const selectedLink = [
    ...(board?.links ?? []),
    ...(branches?.regionLinks ?? []),
  ].find((link) => sameMapLink(linkSelection, link));

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 2700);
    return () => clearTimeout(timeout);
  }, [notice]);

  const commit = useCallback(
    async (
      update: 'undo' | 'redo' | ((current: MapData) => MapData),
      images?: { id: string; file: Blob }[],
    ) => {
      try {
        const next = await updateLifeMap(scope, update, images);
        if (mounted.current) {
          setHistory(next);
          const { visible, regionIds } = mapBranchVisibility(next.board);
          const shown = new Set(visible.map((node) => node.id));
          setSelected((current) => current.filter((id) => shown.has(id)));
          setEditing((current) => (shown.has(current) ? current : ''));
          const keepRegion = (id: string) => (regionIds.has(id) ? id : '');
          setSelectedRegion(keepRegion);
          setEditingRegion(keepRegion);
          setRegionSource(keepRegion);
          setLinkSelection((link) =>
            link &&
            ((shown.has(link.from) && shown.has(link.to)) ||
              (regionIds.has(link.from) && regionIds.has(link.to)))
              ? link
              : null,
          );
          setError('');
          if (typeof update === 'string') setNotice('');
        }
        return true;
      } catch (cause) {
        if (mounted.current)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Không lưu được Life Map. Hãy kiểm tra dung lượng trình duyệt rồi thử lại.',
          );
        return false;
      }
    },
    [scope],
  );

  const remove = useCallback(
    async (ids: string[]) => {
      if (
        !ids.length ||
        !(await commit((current) => removeMapNodes(current, ids)))
      )
        return;
      setNotice(`Đã xóa ${ids.length} mục. Dùng Hoàn tác để khôi phục.`);
    },
    [commit],
  );

  const unlink = useCallback(
    async (link: MapLink) => {
      if (!(await commit((current) => removeMapLink(current, link)))) return;
      setLinkSelection((current) =>
        sameMapLink(current, link) ? null : current,
      );
      setNotice('Đã gỡ liên kết. Dùng Hoàn tác để khôi phục.');
    },
    [commit],
  );

  const removeRegion = useCallback(
    async (id: string) => {
      if (await commit((current) => removeMapRegion(current, id))) {
        setSelectedRegion('');
        setEditingRegion('');
        setRegionSource('');
        setNotice('Đã xóa khung vùng. Các ý vẫn được giữ.');
      }
    },
    [commit],
  );

  useEffect(() => {
    if (!board) return;
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.closest(
          'input, textarea, select, [contenteditable], [role="dialog"], .account-panel',
        ) ||
          (target !== document.body && !panel.current?.contains(target)))
      )
        return;
      if (event.key === 'Escape') {
        if (gesture.current) {
          event.preventDefault();
          gesture.current = null;
          latestMovement.current = null;
          skipClick.current = true;
          setResizing(null);
          setMoving(null);
          setRegionMovement(null);
          setRegionPreview(null);
          setSelectionBox(null);
          return;
        }
        if (fullscreen === 'expanded') closeExpanded();
        setEditing('');
        setDraft(null);
        setSelected([]);
        setSelectedRegion('');
        setEditingRegion('');
        setRegionSource('');
        setLinkSelection(null);
        setMode('select');
        return;
      }
      if (gesture.current) return;
      const key = event.key.toLowerCase();
      if (
        !event.altKey &&
        (event.metaKey || event.ctrlKey) &&
        (key === 'z' || key === 'y')
      ) {
        event.preventDefault();
        void commit(event.shiftKey || key === 'y' ? 'redo' : 'undo');
      } else if (
        (selectedLink || activeRegion || selected.length) &&
        !event.repeat &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        (key === 'delete' || key === 'backspace')
      ) {
        event.preventDefault();
        if (selectedLink) void unlink(selectedLink);
        else if (activeRegion) void removeRegion(activeRegion.id);
        else void remove(selected);
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [
    !!board,
    fullscreen,
    closeExpanded,
    selected,
    selectedLink,
    activeRegion,
    commit,
    remove,
    unlink,
    removeRegion,
    panel,
  ]);

  const fit = (onOpen = false) => {
    if (!viewport.current) return;
    const { clientWidth: width, clientHeight: height } = viewport.current;
    const zoom = Math.max(
      onOpen && width <= 520 ? 0.64 : 0.22,
      Math.min(1.1, (width - 48) / bounds.width, (height - 64) / bounds.height),
    );
    setCamera({
      zoom,
      x: width / 2 - (bounds.x + bounds.width / 2) * zoom,
      y: height / 2 - (bounds.y + bounds.height / 2) * zoom,
    });
  };
  useLayoutEffect(() => {
    if (!board || fitted.current) return;
    fitted.current = true;
    fit(true);
  }, [board]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    let width = element.clientWidth,
      height = element.clientHeight;
    const resize = new ResizeObserver(() => {
      const dx = (element.clientWidth - width) / 2;
      const dy = (element.clientHeight - height) / 2;
      width = element.clientWidth;
      height = element.clientHeight;
      if (fitted.current && (dx || dy))
        setCamera((view) => ({ ...view, x: view.x + dx, y: view.y + dy }));
    });
    resize.observe(element);
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (gesture.current) return;
      const rect = element.getBoundingClientRect();
      const delta = event.deltaMode === 1 ? 16 : 1;
      setCamera((current) =>
        event.ctrlKey || event.metaKey
          ? zoomMap(
              current,
              { x: event.clientX - rect.left, y: event.clientY - rect.top },
              Math.exp((-event.deltaY * delta) / 280),
            )
          : {
              ...current,
              x: current.x - event.deltaX * delta,
              y: current.y - event.deltaY * delta,
            },
      );
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      resize.disconnect();
      element.removeEventListener('wheel', wheel);
    };
  }, []);

  const insertImages = useCallback(
    async (files: Blob[], source = '') => {
      const element = viewport.current;
      if (!element) return;
      const point = mouse.current ?? {
        x: element.clientWidth / 2,
        y: element.clientHeight / 2,
      };
      const view = cameraRef.current;
      const world = {
        x: (point.x - view.x) / view.zoom,
        y: (point.y - view.y) / view.zoom,
      };
      setImageImports((count) => count + 1);
      setError('');
      try {
        if (!files.length && source) {
          const response = await fetch(source, {
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            signal: AbortSignal.timeout(8000),
          });
          if (!response.ok) throw Error();
          files = [await response.blob()];
        }
        const results = await Promise.allSettled(
          files.map(async (file) => ({
            file,
            id: crypto.randomUUID(),
            size: await decodeMapImage(file),
          })),
        );
        if (!mounted.current) return;
        const images = results.flatMap((result) =>
          result.status === 'fulfilled' ? [result.value] : [],
        );
        if (!images.length) throw Error();
        const nodes: MapNode[] = images.map(({ file, id, size }, index) => ({
          id,
          image: size,
          title:
            file instanceof File ? file.name.slice(0, 100) || 'Ảnh' : 'Ảnh',
          note: '',
          color: 'neutral',
          x: Math.round(world.x - size.width / 2 + index * 26),
          y: Math.round(world.y - (size.height + 38) / 2 + index * 26),
        }));
        if (
          await commit(
            (current) =>
              assignMapRegions(
                { ...current, nodes: [...current.nodes, ...nodes] },
                nodes.map((node) => node.id),
              ),
            images,
          )
        ) {
          setLinkSelection(null);
          setSelectedRegion('');
          setEditingRegion('');
          setRegionSource('');
          setSelected([nodes.at(-1)!.id]);
          setMode('select');
          setNotice(`Đã thêm ${nodes.length} ảnh.`);
          if (images.length < results.length)
            setError('Một số ảnh có định dạng trình duyệt không đọc được.');
        }
      } catch {
        if (mounted.current)
          setError(
            'Không đọc được ảnh đã sao chép. Hãy thử chọn tệp ảnh trên máy.',
          );
      } finally {
        if (mounted.current) setImageImports((count) => count - 1);
      }
    },
    [commit],
  );

  useEffect(() => {
    if (!board) return;
    const paste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || !event.clipboardData) return;
      const files = clipboardMapImages(event.clipboardData);
      const textField =
        event.target instanceof HTMLElement &&
        event.target.closest('input, textarea, [contenteditable="true"]');
      const source =
        files.length || textField
          ? ''
          : findImageSource(event.clipboardData.getData('text/html'));
      if (!files.length && !source) return;
      event.preventDefault();
      void insertImages(files, source);
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, [!!board, insertImages]);

  const addNode = async (parent?: MapNode) => {
    const element = viewport.current;
    if (!board || !element) return;
    const id = crypto.randomUUID();
    const centre = {
      x: (element.clientWidth / 2 - camera.x) / camera.zoom,
      y: (element.clientHeight / 2 - camera.y) / camera.zoom,
    };
    const ok = await commit((current) => {
      const origin = current.nodes.find((node) => node.id === parent?.id);
      const siblings = origin
        ? current.nodes.filter((node) => node.parent === origin.id)
        : [];
      const node: MapNode = origin
        ? {
            id,
            parent: origin.id,
            title: 'Nhánh mới',
            note: '',
            color: 'neutral',
            x:
              origin.x < 0
                ? origin.x - 201
                : origin.x + nodeSize(origin).width + 47,
            y: origin.y + siblings.length * 70,
          }
        : {
            id,
            title: 'Nút mới',
            note: '',
            color: 'neutral',
            x: centre.x - 77,
            y: centre.y + 56,
          };
      return assignMapRegions(
        {
          ...current,
          nodes: [
            ...current.nodes.map((item) =>
              item.id === origin?.id && item.collapsed
                ? { ...item, collapsed: false }
                : item,
            ),
            node,
          ],
        },
        [id],
      );
    });
    if (ok) {
      setLinkSelection(null);
      setSelectedRegion('');
      setEditingRegion('');
      setRegionSource('');
      setSelected([id]);
      setEditing(id);
      setMode('select');
    }
  };

  const edit = (node: MapNode) => {
    setLinkSelection(null);
    setSelectedRegion('');
    setEditingRegion('');
    setRegionSource('');
    setSelected([node.id]);
    setEditing(node.id);
  };

  const startDraft = (point: MapPoint, parent?: MapNode) => {
    setEditing('');
    setDraft({
      id: crypto.randomUUID(),
      x: Math.round(point.x - 77),
      y: Math.round(point.y - 26),
      parent: parent?.id,
      title: '',
      note: '',
      color: 'neutral',
    });
  };

  const saveDraft = async (node: MapNode, title: string) => {
    const saved = await commit((current) => {
      const parent = current.nodes.find((item) => item.id === node.parent);
      return assignMapRegions(
        {
          ...current,
          nodes: [
            ...current.nodes.map((item) =>
              item.id === parent?.id && item.collapsed
                ? { ...item, collapsed: false }
                : item,
            ),
            { ...node, title, parent: parent?.id },
          ],
        },
        [node.id],
      );
    });
    if (saved) {
      setDraft((current) => (current?.id === node.id ? null : current));
      setSelected([node.id]);
    }
    return saved;
  };
  const patchNode = (id: string, patch: Partial<MapNode>) =>
    commit((current) => {
      const node = current.nodes.find((item) => item.id === id);
      const keys = Object.keys(patch) as (keyof MapNode)[];
      if (!node || keys.every((key) => node[key] === patch[key]))
        return current;
      return {
        ...current,
        nodes: current.nodes.map((item) =>
          item.id === id ? { ...item, ...patch } : item,
        ),
      };
    });
  const resizeImage = (
    id: string,
    adjust: (size: MapImageSize) => MapImageSize,
  ) =>
    commit((current) => {
      const node = current.nodes.find((item) => item.id === id);
      if (!node?.image) return current;
      const image = adjust(node.image);
      if (
        node.image.width === image.width &&
        node.image.height === image.height
      )
        return current;
      return {
        ...current,
        nodes: current.nodes.map((item) =>
          item.id === id ? { ...item, image } : item,
        ),
      };
    });
  const connect = async (from: string, to: string) => {
    const ok = await commit((current) => addMapLink(current, from, to));
    if (ok) {
      setMode('select');
      setSelected([from]);
    }
  };
  const select = (node: MapNode, keyboard: boolean, extend: boolean) => {
    if (mode === 'region' || (!keyboard && skipClick.current)) return;
    if (mode === 'link' && selectedNode && selectedNode.id !== node.id) {
      void connect(selectedNode.id, node.id);
      return;
    }
    setLinkSelection(null);
    setSelectedRegion('');
    setEditingRegion('');
    setRegionSource('');
    setSelected((current) =>
      extend && mode === 'select'
        ? current.includes(node.id)
          ? current.filter((id) => id !== node.id)
          : [...current, node.id]
        : [node.id],
    );
    setEditing('');
  };

  const selectRegion = (id: string) => {
    setSelectedRegion(id);
    setSelected([]);
    setLinkSelection(null);
    setEditing('');
    setEditingRegion('');
    setNotice('');
  };

  const connectRegions = async (from: string, to: string) => {
    if (await commit((current) => addMapRegionLink(current, from, to))) {
      selectRegion(from);
      setRegionSource('');
      setNotice('Đã nối hai vùng.');
    }
  };

  const begin = (
    event: ReactPointerEvent<HTMLElement>,
    node?: MapNode,
    resize = false,
    regionAction?: { region: MapRegion; port?: RegionSide },
  ) => {
    if (!board || gesture.current || event.button !== 0 || !event.isPrimary)
      return;
    if (!node && !regionAction && (event.target as Element).closest('button'))
      return;
    setLinkSelection(null);
    skipClick.current = false;
    if (node && mode === 'link') return;
    const movingNode = mode === 'pan' || mode === 'region' ? undefined : node;
    const region = mode === 'select' ? regionAction?.region : undefined;
    const drawRegion = mode === 'region';
    if (mode === 'select' && !node && !region) {
      setSelectedRegion('');
      setEditingRegion('');
      setRegionSource('');
    }
    gesture.current = {
      pointer: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      camera,
      node: movingNode,
      nodes: movingNode
        ? selected.includes(movingNode.id)
          ? visible.filter((item) => selected.includes(item.id))
          : [movingNode]
        : [],
      selection: selected,
      box:
        drawRegion ||
        (!node &&
          !region &&
          mode === 'select' &&
          event.pointerType !== 'touch'),
      create: !node && !region && mode === 'select',
      extend: event.shiftKey || event.metaKey || event.ctrlKey,
      moved: false,
      nodeResize:
        resize && movingNode
          ? (movingNode.image ?? nodeSize(movingNode))
          : undefined,
      region,
      port: region ? regionAction?.port : undefined,
    };
    if (!node) viewport.current?.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    const viewportBounds = event.currentTarget.getBoundingClientRect();
    mouse.current = {
      x: event.clientX - viewportBounds.left,
      y: event.clientY - viewportBounds.top,
    };
    const action = gesture.current;
    if (!action || action.pointer !== event.pointerId) return;
    const dx = event.clientX - action.start.x,
      dy = event.clientY - action.start.y;
    if (!action.moved && Math.hypot(dx, dy) < 5) return;
    if (!action.moved) setEditing('');
    action.moved = true;
    const view = action.camera;
    if (action.nodeResize && action.node) {
      const node = action.node;
      if (node.image) {
        const { width, height } = node.image;
        const delta =
          (dx * width + dy * height) / (view.zoom * (width ** 2 + height ** 2));
        action.nodeResize = scaleMapImage(node.image, 1 + delta);
      } else {
        action.nodeResize = resizeMapText(
          nodeSize(node),
          dx / view.zoom,
          dy / view.zoom,
        );
      }
      setResizing({ id: node.id, size: action.nodeResize });
      return;
    }
    if (action.region) {
      if (action.port) {
        const end = {
          x: (mouse.current.x - view.x) / view.zoom,
          y: (mouse.current.y - view.y) / view.zoom,
        };
        const from = action.region;
        const target = regionAt(paintedRegions, end, from.id);
        action.targetRegion = target?.id;
        const ax = action.port === 'left' ? from.x : from.x + from.width;
        const ay = from.y + from.height / 2;
        const bend =
          ax +
          (action.port === 'left' ? -1 : 1) *
            Math.max(24, Math.abs(end.x - ax) / 2);
        setRegionPreview({
          target: target?.id,
          path: target
            ? regionLinkPath(from, target)
            : `M ${ax} ${ay} C ${bend} ${ay}, ${end.x} ${end.y}, ${end.x} ${end.y}`,
        });
      } else {
        action.delta = {
          x: Math.round(dx / view.zoom),
          y: Math.round(dy / view.zoom),
        };
        setRegionMovement({ id: action.region.id, delta: action.delta });
      }
      return;
    }
    if (action.box) {
      const x = action.start.x - viewportBounds.left,
        y = action.start.y - viewportBounds.top;
      const endX = Math.max(0, Math.min(viewportBounds.width, mouse.current.x));
      const endY = Math.max(
        0,
        Math.min(viewportBounds.height, mouse.current.y),
      );
      const box = {
        x: Math.min(x, endX),
        y: Math.min(y, endY),
        width: Math.abs(x - endX),
        height: Math.abs(y - endY),
      };
      setSelectionBox(box);
      const hits = visible.map(geometry).filter((node) => {
        const { width, height } = nodeSize(node);
        const left = node.x * view.zoom + view.x,
          top = node.y * view.zoom + view.y;
        return (
          left < box.x + box.width &&
          left + width * view.zoom > box.x &&
          top < box.y + box.height &&
          top + height * view.zoom > box.y
        );
      });
      if (mode === 'region')
        action.regionBox = {
          rect: {
            x: (box.x - view.x) / view.zoom,
            y: (box.y - view.y) / view.zoom,
            width: box.width / view.zoom,
            height: box.height / view.zoom,
          },
          nodes: hits,
        };
      setSelected([
        ...new Set([
          ...(action.extend ? action.selection : []),
          ...hits.map((node) => node.id),
        ]),
      ]);
      return;
    }
    if (!action.node) {
      setCamera({ ...view, x: view.x + dx, y: view.y + dy });
      return;
    }
    const points = new Map(
      action.nodes.map((node) => [
        node.id,
        { x: node.x + dx / view.zoom, y: node.y + dy / view.zoom },
      ]),
    );
    const x = (mouse.current.x - view.x) / view.zoom;
    const y = (mouse.current.y - view.y) / view.zoom;
    const target =
      points.size === 1 && board
        ? nearbyMapNode(
            board,
            { ...geometry(action.node), ...points.get(action.node.id)! },
            visible.map(geometry),
            { x, y },
            view.zoom,
          )
        : undefined;
    const next = { id: action.node.id, points, target: target?.id };
    latestMovement.current = next;
    setMoving(next);
  };
  const finish = (
    event: ReactPointerEvent<HTMLDivElement>,
    cancelled = false,
  ) => {
    const action = gesture.current;
    if (!action || action.pointer !== event.pointerId) return;
    gesture.current = null;
    skipClick.current = action.moved;
    if (action.nodeResize && action.node) {
      const size = action.nodeResize;
      if (cancelled || !action.moved) setResizing(null);
      else {
        const node = action.node;
        const saved = node.image
          ? resizeImage(node.id, () => size)
          : patchNode(node.id, { textSize: size });
        void saved.finally(() => {
          setResizing((current) => (current?.size === size ? null : current));
        });
      }
      return;
    }
    const movement = latestMovement.current;
    latestMovement.current = null;
    setMoving(null);
    setSelectionBox(null);
    setRegionMovement(null);
    setRegionPreview(null);
    if (cancelled) {
      if (action.box) setSelected(action.selection);
      return;
    }
    if (action.region) {
      if (action.port && action.targetRegion) {
        void connectRegions(action.region.id, action.targetRegion);
      } else if (!action.port && action.delta) {
        const { id } = action.region;
        const delta = action.delta;
        selectRegion(id);
        void commit((current) => moveMapRegion(current, id, delta));
      }
      return;
    }
    if (action.regionBox) {
      const { rect, nodes } = action.regionBox;
      if (
        rect.width * action.camera.zoom < 12 ||
        rect.height * action.camera.zoom < 12
      ) {
        setSelected(action.selection);
        return;
      }
      const id = crypto.randomUUID();
      const picked = new Set(nodes.map((node) => node.id));
      void commit((current) => {
        const members = current.nodes
          .filter((node) => picked.has(node.id))
          .map(geometry);
        return addMapRegion(
          current,
          id,
          rect,
          members.map((node) => node.id),
          members.length ? mapBounds(members) : undefined,
        );
      }).then((saved) => {
        if (!saved) return;
        setMode('select');
        selectRegion(id);
        setEditingRegion(id);
      });
      return;
    }
    if (action.create && !action.moved && !action.extend) {
      const rect = event.currentTarget.getBoundingClientRect();
      startDraft(
        {
          x:
            (action.start.x - rect.left - action.camera.x) / action.camera.zoom,
          y: (action.start.y - rect.top - action.camera.y) / action.camera.zoom,
        },
        selectedNode,
      );
      return;
    }
    if (!movement) return;
    setSelected([...movement.points.keys()]);
    void commit((current) => {
      const target = current.nodes.find((node) => node.id === movement.target);
      const repositioned = {
        ...current,
        nodes: current.nodes.map((node) => {
          const point = movement.points.get(node.id);
          if (!point) return node;
          const position = target
            ? snapMapNode(geometry(node), point, geometry(target))
            : point;
          return {
            ...node,
            x: Math.round(position.x),
            y: Math.round(position.y),
          };
        }),
      };
      const assigned = assignMapRegions(
        repositioned,
        movement.points.keys(),
        (node) => ({ x: node.x, y: node.y, ...nodeSize(geometry(node)) }),
      );
      return target ? addMapLink(assigned, movement.id, target.id) : assigned;
    });
  };

  const changeZoom = (factor: number) => {
    const element = viewport.current;
    if (element)
      setCamera((view) =>
        zoomMap(
          view,
          { x: element.clientWidth / 2, y: element.clientHeight / 2 },
          factor,
        ),
      );
  };

  return (
    <div
      id="life-map-board"
      className="life-map-content"
      role="tabpanel"
      aria-labelledby={`map-tab-${tab}`}
    >
      {error && (
        <p className="life-map-error" role="alert">
          {error}
        </p>
      )}
      <div className="life-map-frame">
        <div className="life-map-toolbar" aria-label="Công cụ Life Map">
          <div className="life-map-tools">
            {focusReturn}
            <button
              aria-pressed={mode === 'select'}
              aria-label="Chọn và kéo nút"
              title="Bấm vùng trống để tạo nút. Kéo trên vùng trống để chọn nhiều mục."
              onClick={() => setMode('select')}
            >
              <MousePointer2 size={17} />
            </button>
            <button
              aria-pressed={mode === 'pan'}
              aria-label="Kéo bản đồ"
              title="Kéo bản đồ"
              onClick={() => {
                setLinkSelection(null);
                setMode(mode === 'pan' ? 'select' : 'pan');
              }}
            >
              <Hand size={17} />
            </button>
            <button disabled={!board} onClick={() => void addNode()}>
              <Plus size={17} /> Thêm nút
            </button>
            <button
              aria-pressed={mode === 'region'}
              disabled={!board}
              title="Kéo để vẽ một khung nhóm trên bản đồ"
              onClick={() => {
                setSelected([]);
                setSelectedRegion('');
                setEditing('');
                setEditingRegion('');
                setLinkSelection(null);
                setRegionSource('');
                setNotice('');
                setMode(mode === 'region' ? 'select' : 'region');
              }}
            >
              <SquareDashed size={17} /> Tạo vùng
            </button>
            <button
              aria-pressed={mode === 'link'}
              disabled={!board}
              onClick={() => {
                setLinkSelection(null);
                setMode(mode === 'link' ? 'select' : 'link');
              }}
            >
              <Link2 size={17} /> Liên kết
            </button>
            <label className="life-map-parent">
              Phân cấp
              <select
                aria-label="Cấp Heading"
                title="Chọn một ô chữ. Heading 1 đặt ô làm gốc. Các cấp sau cần ô cha ở cấp liền trước."
                disabled={!headingNode}
                value={requested ?? level ?? ''}
                onChange={(event) => {
                  if (!headingNode) return;
                  const depth = Number(event.target.value);
                  setPendingHeading(undefined);
                  if (depth === level) return;
                  if (depth === 1) {
                    void commit((map) => setMapRoot(map, headingNode.id));
                    return;
                  }
                  const options = candidates(depth);
                  if (options.length === 1) chooseParent(options[0].id);
                  else setPendingHeading({ node: headingNode, level: depth });
                }}
              >
                <option disabled value="">Heading 1–4</option>
                {level && level > 4 && <option disabled value={level}>Cấp {level}</option>}
                {[1, 2, 3, 4].map((depth) => (
                  <option key={depth} value={depth}
                    disabled={depth > 1 && !candidates(depth).length}>
                    Heading {depth}{depth === 1 ? ' · Đặt làm gốc' : ''}
                  </option>
                ))}
              </select>
            </label>
            {selectedNode && (
              <label className="life-map-parent">
                Ô cha
                <select
                  aria-label="Chọn ô cha"
                  value={requested ? '' : selectedNode.parent ?? ''}
                  onChange={(event) => chooseParent(event.target.value || undefined)}
                >
                  {requested ? (
                    <option disabled value="">Chọn ô H{requested - 1}…</option>
                  ) : (
                    <option value="">Không có ô cha</option>
                  )}
                  {(requested ? candidates(requested) : parents).map((node) => (
                    <option key={node.id} value={node.id}>
                      H{levels.get(node.id)} · {node.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              disabled={!selectedLink}
              title="Chọn mũi tên nét đứt để gỡ liên kết (Delete)"
              onClick={() => selectedLink && void unlink(selectedLink)}
            >
              <Unlink2 size={17} /> Gỡ liên kết
            </button>
            <button
              disabled={!selectedNode && !activeRegion}
              aria-label={activeRegion ? 'Sửa vùng đã chọn' : 'Sửa nút đã chọn'}
              title={activeRegion ? 'Sửa vùng đã chọn' : 'Sửa nút đã chọn'}
              onClick={() => {
                if (activeRegion) setEditingRegion(activeRegion.id);
                else if (selectedNode) edit(selectedNode);
              }}
            >
              <Pencil size={16} />
            </button>
            {selectedNode?.flashDeckId && (
              <button onClick={() => openDeck(selectedNode.flashDeckId!)}>
                <Layers3 size={16} /> Mở Deck
              </button>
            )}
          </div>
          <div className="life-map-tools">
            <button
              disabled={!history?.past.length}
              aria-label="Hoàn tác"
              title="Hoàn tác (⌘Z / Ctrl+Z)"
              onClick={() => void commit('undo')}
            >
              <Undo2 size={17} />
            </button>
            <button
              disabled={!history?.future.length}
              aria-label="Làm lại"
              title="Làm lại (⌘⇧Z / Ctrl+Shift+Z)"
              onClick={() => void commit('redo')}
            >
              <Redo2 size={17} />
            </button>
            <button
              disabled={!selected.length && !activeRegion && !selectedLink}
              aria-label="Xóa mục đã chọn"
              title="Xóa mục đã chọn (Delete)"
              onClick={() => {
                if (selectedLink) void unlink(selectedLink);
                else if (activeRegion) void removeRegion(activeRegion.id);
                else void remove(selected);
              }}
            >
              <Trash2 size={16} />
            </button>
            <button
              className="life-map-add-image"
              title="Thêm ảnh hoặc dán ảnh bằng ⌘V / Ctrl+V"
              disabled={!board || importing}
              onClick={() => filePicker.current?.click()}
            >
              <ImagePlus size={17} /> Thêm ảnh
            </button>
            <button
              aria-label={
                fullscreen ? 'Thoát toàn màn hình' : 'Mở toàn màn hình'
              }
              title={fullscreen ? 'Thoát toàn màn hình' : 'Mở toàn màn hình'}
              onClick={() => void toggleFullscreen()}
            >
              {fullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
          </div>
          <input
            ref={filePicker}
            type="file"
            aria-label="Chọn tệp ảnh"
            accept="image/*"
            multiple
            hidden
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = '';
              if (files.length) void insertImages(files);
            }}
          />
        </div>
        <div className="life-map-stage">
          <div
            ref={viewport}
            className="life-map-viewport"
            data-mode={mode}
            role="region"
            aria-label="Bản đồ cuộc sống"
            tabIndex={0}
            style={
              {
                backgroundSize: `${Math.max(8, 24 * camera.zoom)}px ${Math.max(8, 24 * camera.zoom)}px`,
                backgroundPosition: `${camera.x}px ${camera.y}px`,
                '--map-inverse-zoom': 1 / camera.zoom,
              } as CSSProperties
            }
            onPointerDown={(event) => begin(event)}
            onPointerMove={move}
            onPointerUp={finish}
            onPointerCancel={(event) => finish(event, true)}
            onLostPointerCapture={(event) => finish(event, true)}
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes('Files'))
                event.preventDefault();
            }}
            onDrop={(event) => {
              if (!event.dataTransfer.types.includes('Files')) return;
              event.preventDefault();
              const rect = event.currentTarget.getBoundingClientRect();
              mouse.current = {
                x: event.clientX - rect.left,
                y: event.clientY - rect.top,
              };
              const files = clipboardMapImages(event.dataTransfer);
              if (files.length) void insertImages(files);
              else setError('Hãy thả một tệp ảnh vào Life Map.');
            }}
          >
            <div
              className="life-map-world"
              style={{
                transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`,
              }}
            >
              {paintedRegions.map((region) => (
                <LifeMapRegionCard
                  key={region.id}
                  region={region}
                  alternate={alternateRegions.has(region.id)}
                  selected={
                    selectedRegion === region.id || regionSource === region.id
                  }
                  target={regionPreview?.target === region.id}
                  onDrag={(event) => {
                    event.stopPropagation();
                    begin(event, undefined, false, { region });
                  }}
                  onSelect={(keyboard) => {
                    if (mode !== 'select' || (!keyboard && skipClick.current))
                      return;
                    if (regionSource && regionSource !== region.id)
                      void connectRegions(regionSource, region.id);
                    else selectRegion(region.id);
                  }}
                  onEdit={() => {
                    if (mode === 'select') setEditingRegion(region.id);
                  }}
                  onLinkStart={(event, port) => {
                    event.stopPropagation();
                    begin(event, undefined, false, { region, port });
                  }}
                  onLink={(keyboard) => {
                    if (mode !== 'select' || (!keyboard && skipClick.current))
                      return;
                    if (regionSource && regionSource !== region.id)
                      void connectRegions(regionSource, region.id);
                    else {
                      selectRegion(region.id);
                      setRegionSource(
                        regionSource === region.id ? '' : region.id,
                      );
                    }
                  }}
                />
              ))}
              {board && (
                <LifeMapLinks
                  nodes={draft ? [...paintedLayout, draft] : paintedLayout}
                  links={board.links}
                  regions={paintedRegions}
                  regionLinks={branches?.regionLinks}
                  regionPreview={regionPreview?.path}
                  selected={selectedLink}
                  onSelect={
                    mode === 'select' && !draft
                      ? (link) => {
                          if (gesture.current) return;
                          setLinkSelection(link);
                          setSelected([]);
                          setSelectedRegion('');
                          setEditingRegion('');
                          setRegionSource('');
                          setEditing('');
                          setNotice('');
                        }
                      : undefined
                  }
                  preview={
                    moving?.target
                      ? { from: moving.id, to: moving.target }
                      : undefined
                  }
                />
              )}
              {painted.map((node) => (
                <LifeMapCard
                  key={node.id}
                  node={node}
                  scope={scope}
                  onMeasure={measure}
                  selected={
                    selected.includes(node.id) || !!moving?.points.has(node.id)
                  }
                  linkTarget={moving?.target === node.id}
                  hasChildren={!!branches?.parents.has(node.id)}
                  onPointerDown={(event) => {
                    event.stopPropagation();
                    begin(event, node);
                  }}
                  onResizeStart={
                    mode === 'select' && selectedNode?.id === node.id
                      ? (event) => {
                          event.stopPropagation();
                          begin(event, node, true);
                        }
                      : undefined
                  }
                  onResizeKey={(key) => {
                    if (gesture.current) return;
                    if (node.image) {
                      const grow = key === 'ArrowRight' || key === 'ArrowDown';
                      void resizeImage(node.id, (size) =>
                        scaleMapImage(size, grow ? 1.1 : 1 / 1.1),
                      );
                    } else {
                      const dx =
                        key === 'ArrowRight'
                          ? 16
                          : key === 'ArrowLeft'
                            ? -16
                            : 0;
                      const dy =
                        key === 'ArrowDown' ? 12 : key === 'ArrowUp' ? -12 : 0;
                      void patchNode(node.id, {
                        textSize: resizeMapText(nodeSize(node), dx, dy),
                      });
                    }
                  }}
                  onSelect={(keyboard, extend) =>
                    select(node, keyboard, extend)
                  }
                  onEdit={() => {
                    if (mode !== 'select') return;
                    if (node.flashDeckId) openDeck(node.flashDeckId);
                    else edit(node);
                  }}
                  onAdd={() => void addNode(node)}
                  onCollapse={() =>
                    void patchNode(node.id, { collapsed: !node.collapsed })
                  }
                />
              ))}
              {draft && (
                <LifeMapDraftCard
                  key={draft.id}
                  node={draft}
                  save={(title) => saveDraft(draft, title)}
                  close={() =>
                    setDraft((current) =>
                      current?.id === draft.id ? null : current,
                    )
                  }
                />
              )}
            </div>
            {selectionBox && (
              <div
                aria-hidden="true"
                className="life-map-selection"
                data-region={mode === 'region' || undefined}
                style={{
                  left: selectionBox.x,
                  top: selectionBox.y,
                  width: selectionBox.width,
                  height: selectionBox.height,
                }}
              />
            )}
          </div>
          <div className="life-map-status" role="status">
            {importing
              ? 'Đang thêm ảnh…'
              : mode === 'region'
                ? 'Kéo để vẽ khung quanh các ý cần gom.'
                : regionSource
                  ? 'Chọn chấm ở viền vùng thứ hai để nối.'
                  : mode === 'link'
                    ? selectedNode
                      ? 'Chọn nút cần nối.'
                      : 'Chọn nút bắt đầu.'
                    : !board && !error
                      ? 'Đang mở Life Map…'
                      : selectedLink
                        ? 'Đã chọn mũi tên. Bấm Gỡ liên kết hoặc nhấn Delete.'
                        : notice ||
                          (selected.length > 1
                            ? `Đã chọn ${selected.length} mục`
                            : '')}
          </div>
          {board && (
            <button
              className="life-map-minimap"
              aria-label="Di chuyển theo bản đồ thu nhỏ"
              onClick={(event) => {
                const svg = minimap.current;
                const matrix = svg?.getScreenCTM();
                const element = viewport.current;
                if (!svg || !matrix || !element) return;
                if (event.detail === 0) {
                  fit();
                  return;
                }
                const point = new DOMPoint(
                  event.clientX,
                  event.clientY,
                ).matrixTransform(matrix.inverse());
                setCamera((view) => ({
                  ...view,
                  x: element.clientWidth / 2 - point.x * view.zoom,
                  y: element.clientHeight / 2 - point.y * view.zoom,
                }));
              }}
            >
              <svg
                ref={minimap}
                viewBox={`${bounds.x - 30} ${bounds.y - 30} ${bounds.width + 60} ${bounds.height + 60}`}
                aria-hidden="true"
              >
                {paintedRegions.map(({ id, x, y, width, height }) => (
                  <rect
                    key={id}
                    x={x}
                    y={y}
                    width={width}
                    height={height}
                    rx="8"
                    fill="#d3ac6720"
                    stroke="#d3ac67"
                    strokeWidth="8"
                  />
                ))}
                {paintedLayout.map((node) => (
                  <rect
                    key={node.id}
                    x={node.x}
                    y={node.y}
                    {...nodeSize(node)}
                    rx="10"
                    fill={
                      selected.includes(node.id) || node.color === 'gold'
                        ? '#d3ac67'
                        : '#56564f'
                    }
                  />
                ))}
              </svg>
            </button>
          )}
          <div className="life-map-zoom" aria-label="Thu phóng bản đồ">
            <button
              aria-label="Thu nhỏ"
              title="Thu nhỏ"
              onClick={() => changeZoom(1 / 1.2)}
            >
              <Minus size={17} />
            </button>
            <output>{Math.round(camera.zoom * 100)}%</output>
            <button
              aria-label="Phóng to"
              title="Phóng to"
              onClick={() => changeZoom(1.2)}
            >
              <Plus size={17} />
            </button>
            <button
              aria-label="Vừa màn hình"
              title="Vừa màn hình"
              onClick={() => fit()}
            >
              <Focus size={17} />
            </button>
          </div>
          {editingNode && (
            <LifeMapInspector
              key={editingNode.id}
              node={editingNode}
              close={() => setEditing('')}
              save={(patch) => patchNode(editingNode.id, patch)}
              remove={() => void remove([editingNode.id])}
            />
          )}
          {regionToEdit && (
            <LifeMapRegionInspector
              key={regionToEdit.id}
              region={regionToEdit}
              close={() => setEditingRegion('')}
              save={(title) =>
                commit((current) => {
                  if (
                    !current.regions?.some(
                      (region) =>
                        region.id === regionToEdit.id && region.title !== title,
                    )
                  )
                    return current;
                  return {
                    ...current,
                    regions: current.regions.map((region) =>
                      region.id === regionToEdit.id
                        ? { ...region, title }
                        : region,
                    ),
                  };
                })
              }
              remove={() => void removeRegion(regionToEdit.id)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
