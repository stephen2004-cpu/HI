import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Download, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import {
  exportMaps,
  importMaps,
  mapTabScope,
  prepareAccountMaps,
  readMapTabs,
  updateMapTabs,
  type MapTabs,
} from '../lifeMapStorage';
import { downloadBackup } from '../workspaceStorage';
import LifeMapBoard from './LifeMapBoard';
import './lifeMap.css';

export default function LifeMap({
  scope,
  openDeck,
  focusReturn,
}: {
  scope: string;
  openDeck: (id: string) => boolean;
  focusReturn?: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const [maps, setMaps] = useState<MapTabs | null>(null);
  const [fullscreen, setFullscreen] = useState<'native' | 'expanded' | null>(
    null,
  );
  const [rename, setRename] = useState<{ id: string; title: string } | null>(
    null,
  );
  const [error, setError] = useState('');
  const [transfer, setTransfer] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState('');
  const importer = useRef<HTMLInputElement>(null);
  const closeExpanded = useCallback(() => setFullscreen(null), []);

  useEffect(() => {
    let active = true;
    void prepareAccountMaps(scope)
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Chưa đồng bộ bản đồ trên thiết bị.',
          );
      })
      .then(() => readMapTabs(scope))
      .then((data) => {
        if (active) setMaps(data);
      })
      .catch(() => {
        if (active) setError('Không mở được danh sách bản đồ.');
      });
    return () => {
      active = false;
    };
  }, [scope]);

  useEffect(() => {
    const changed = () =>
      setFullscreen((current) =>
        document.fullscreenElement === panel.current
          ? 'native'
          : current === 'native'
            ? null
            : current,
      );
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);

  const toggleFullscreen = async () => {
    if (fullscreen === 'native') {
      if (document.fullscreenElement)
        await document.exitFullscreen().catch(() => {});
    } else if (fullscreen === 'expanded') {
      closeExpanded();
    } else {
      try {
        if (panel.current?.requestFullscreen) {
          await panel.current.requestFullscreen();
          return;
        }
      } catch {
        // Fill the browser viewport when native fullscreen is unavailable.
      }
      setFullscreen('expanded');
    }
  };

  const saveTabs = async (
    change: (current: MapTabs) => MapTabs,
    added?: string,
  ) => {
    try {
      const next = await updateMapTabs(scope, change, added);
      setMaps(next);
      setError('');
      return next;
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Không lưu được thay đổi danh sách bản đồ.',
      );
      return null;
    }
  };

  const addTab = async () => {
    const id = crypto.randomUUID();
    const next = await saveTabs(
      (current) => ({
        active: id,
        tabs: [
          ...current.tabs,
          { id, title: `Bản đồ ${current.tabs.length + 1}` },
        ],
      }),
      id,
    );
    if (next) setRename(next.tabs.at(-1)!);
  };

  const saveName = async (draft: NonNullable<typeof rename>) => {
    setRename((current) => (current?.id === draft.id ? null : current));
    const title = draft.title.trim();
    if (title)
      await saveTabs((current) => ({
        ...current,
        tabs: current.tabs.map((tab) =>
          tab.id === draft.id ? { ...tab, title } : tab,
        ),
      }));
  };

  const active = maps?.tabs.find((tab) => tab.id === maps.active);
  const deleteTab = async () => {
    if (
      !active ||
      deleting ||
      !window.confirm(
        `Xóa bản đồ “${active.title}” và toàn bộ nội dung trong tab này?`,
      )
    )
      return;
    setDeleting(true);
    setNotice('');
    try {
      const next = await saveTabs((current) => {
        const index = current.tabs.findIndex((tab) => tab.id === active.id);
        if (index < 0) return current;
        const tabs = current.tabs.filter((tab) => tab.id !== active.id);
        return {
          tabs,
          active:
            current.active === active.id
              ? ((tabs[index] ?? tabs.at(-1))?.id ?? '')
              : current.active,
        };
      });
      if (next) setNotice('Đã xóa bản đồ.');
    } finally {
      setDeleting(false);
    }
  };
  const transferMaps = async (file?: File) => {
    if (transfer) return;
    setTransfer(true);
    setError('');
    setNotice('');
    try {
      if (file) {
        setMaps(await importMaps(scope, await file.text()));
        setNotice('Đã nhập bản đồ vào tài khoản.');
      } else {
        downloadBackup(await exportMaps(scope), 'lbd-life-map.json');
        setNotice('Đã xuất bản đồ.');
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Chưa chuyển được bản đồ.',
      );
    } finally {
      setTransfer(false);
    }
  };
  return (
    <section
      ref={panel}
      className="life-map"
      data-fullscreen={fullscreen ?? undefined}
      aria-label="Life Map"
    >
      <h1 className="life-map-title">Life Map</h1>
      {error && (
        <p role="alert" className="life-map-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="life-map-transfer-status">
          {notice}
        </p>
      )}
      {active ? (
        <LifeMapBoard
          key={active.id}
          scope={mapTabScope(scope, active.id)}
          tab={active.id}
          panel={panel}
          fullscreen={fullscreen}
          closeExpanded={closeExpanded}
          toggleFullscreen={toggleFullscreen}
          openDeck={openDeck}
          focusReturn={focusReturn}
        />
      ) : maps ? (
        <div className="life-map-empty">
          {focusReturn && <div className="life-map-toolbar">{focusReturn}</div>}
          <div>
            <p>Chưa có bản đồ.</p>
            <button
              type="button"
              className="button primary"
              disabled={deleting}
              onClick={() => void addTab()}
            >
              Tạo bản đồ
            </button>
          </div>
        </div>
      ) : (
        !error && <p role="status">Đang mở Life Map…</p>
      )}
      {maps && (
        <div className="life-map-tabs">
          <div
            className="life-map-tab-list"
            role="tablist"
            aria-label="Các bản đồ Life Map"
          >
            {maps.tabs.map((tab) =>
              rename?.id === tab.id ? (
                <input
                  key={tab.id}
                  autoFocus
                  maxLength={60}
                  aria-label="Tên bản đồ"
                  value={rename.title}
                  onFocus={(event) => event.target.select()}
                  onChange={(event) =>
                    setRename({ ...rename, title: event.target.value })
                  }
                  onBlur={() => void saveName(rename)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                    if (event.key === 'Escape') setRename(null);
                  }}
                />
              ) : (
                <button
                  key={tab.id}
                  id={`map-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={maps.active === tab.id}
                  aria-controls={
                    maps.active === tab.id ? 'life-map-board' : undefined
                  }
                  title={tab.title}
                  disabled={deleting}
                  onClick={() => {
                    if (maps.active !== tab.id)
                      void saveTabs((current) => ({
                        ...current,
                        active: tab.id,
                      }));
                  }}
                  onDoubleClick={() => setRename({ ...tab })}
                >
                  {tab.title}
                </button>
              ),
            )}
          </div>
          <button
            type="button"
            aria-label="Thêm bản đồ"
            title="Thêm bản đồ"
            disabled={deleting}
            onClick={() => void addTab()}
          >
            <Plus size={17} />
          </button>
          <button
            type="button"
            aria-label="Đổi tên bản đồ"
            title="Đổi tên bản đồ"
            disabled={!active || !!rename || deleting}
            onClick={() => active && setRename({ ...active })}
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            aria-label="Xóa bản đồ đang mở"
            title={active ? `Xóa bản đồ ${active.title}` : 'Xóa bản đồ đang mở'}
            disabled={!active || !!rename || deleting || transfer}
            onClick={() => void deleteTab()}
          >
            <Trash2 size={15} />
          </button>
          <button
            type="button"
            aria-label="Xuất bản đồ"
            title="Xuất bản đồ"
            disabled={transfer}
            onClick={() => void transferMaps()}
          >
            <Download size={15} />
          </button>
          {scope !== 'guest' && (
            <>
              <button
                type="button"
                aria-label="Nhập bản đồ"
                title="Nhập bản đồ"
                disabled={transfer}
                onClick={() => importer.current?.click()}
              >
                <Upload size={15} />
              </button>
              <input
                ref={importer}
                type="file"
                accept=".json,application/json"
                aria-label="Chọn tệp Life Map"
                hidden
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = '';
                  if (file) void transferMaps(file);
                }}
              />
            </>
          )}
        </div>
      )}
    </section>
  );
}
