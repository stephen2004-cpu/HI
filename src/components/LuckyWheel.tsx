import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react';
import {
  Disc3,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  nextWheelAngle,
  pickWheelIndex,
  wheelWinnerAngle,
  type Wheel,
  type WheelLibrary,
} from '../luckyWheel';
import './luckyWheel.css';

const palette = [
  '#304c36',
  '#966023',
  '#752e40',
  '#334661',
  '#583652',
  '#69411f',
];
const spinTime = 2900;
type Change = (library: WheelLibrary) => WheelLibrary;

export default function LuckyWheel({
  library,
  update,
}: {
  library: WheelLibrary;
  update: (change: Change) => boolean;
}) {
  const [selected, setSelected] = useState('');
  const [menu, setMenu] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [motion, setMotion] = useState<{
    id: string;
    angle: number;
    spinning: boolean;
  }>();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const wheel =
    library.wheels.find((item) => item.id === selected) ?? library.wheels[0];
  const winnerIndex =
    wheel?.entries.findIndex((entry) => entry.id === wheel.winner) ?? -1;
  const winner = wheel?.entries[winnerIndex];
  const spinning = !!motion && motion.id === wheel?.id && motion.spinning;
  const rotation =
    motion?.id === wheel?.id
      ? (motion?.angle ?? 0)
      : winner && wheel
        ? wheelWinnerAngle(wheel.entries.length, winnerIndex)
        : 0;

  function save(change: Change) {
    setError('');
    if (update(change)) return true;
    setError('Chưa lưu được vòng quay. Hãy thử lại.');
    return false;
  }
  function choose(id: string) {
    setSelected(id);
    setName('');
    setMenu('');
    setRenaming(false);
    setError('');
  }
  function create() {
    const id = crypto.randomUUID();
    if (
      save((current) => ({
        ...current,
        wheels: [
          ...current.wheels,
          { id, title: `Vòng quay ${current.wheels.length + 1}`, entries: [] },
        ],
      }))
    ) {
      choose(id);
      setTitle(`Vòng quay ${library.wheels.length + 1}`);
      setRenaming(true);
    }
  }
  function changeWheel(target: Wheel, change: (item: Wheel) => Wheel) {
    return save((current) => ({
      ...current,
      wheels: current.wheels.map((item) =>
        item.id === target.id ? change(item) : item,
      ),
    }));
  }
  function addName(event: FormEvent) {
    event.preventDefault();
    const value = name.trim();
    if (!wheel || !value || spinning) return;
    const entry = { id: crypto.randomUUID(), name: value };
    if (
      changeWheel(wheel, (item) => ({
        ...item,
        entries: [...item.entries, entry],
        winner: undefined,
      }))
    ) {
      setName('');
      setMotion(undefined);
    }
  }
  function removeWheel(target: Wheel) {
    if (
      !window.confirm(
        `Xóa vòng quay “${target.title}” và danh sách tên của tab này?`,
      )
    )
      return;
    if (
      save((current) => ({
        ...current,
        wheels: current.wheels.filter((item) => item.id !== target.id),
        deletedIds: [...new Set([...(current.deletedIds ?? []), target.id])],
      }))
    )
      choose(wheel?.id === target.id ? '' : (wheel?.id ?? ''));
  }
  function spin() {
    if (!wheel?.entries.length || spinning) return;
    const index = pickWheelIndex(wheel.entries.length);
    const entrant = wheel.entries[index];
    const angle = nextWheelAngle(rotation, wheel.entries.length, index);
    if (
      !changeWheel(wheel, (item) =>
        item.entries.some((entry) => entry.id === entrant.id)
          ? { ...item, winner: entrant.id }
          : item,
      )
    )
      return;
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)')
      .matches;
    setMotion({ id: wheel.id, angle, spinning: animate });
    if (animate)
      timer.current = window.setTimeout(() => {
        setMotion({ id: wheel.id, angle, spinning: false });
      }, spinTime);
  }

  const count = wheel?.entries.length ?? 0;
  const sectors = wheel?.entries.map(
    (_, i) =>
      `${palette[i % palette.length]} ${(i * 360) / count}deg ${((i + 1) * 360) / count}deg`,
  );

  return (
    <section
      className="lucky-wheel"
      aria-labelledby="wheel-title"
      data-workspace-editing={spinning || renaming || undefined}
    >
      <header>
        <h1 id="wheel-title">Vòng quay may mắn</h1>
      </header>
      {error && (
        <p className="wheel-error" role="alert">
          {error}
        </p>
      )}
      {wheel ? (
        <div className="wheel-layout">
          <div className="wheel-stage">
            <div className="wheel-disc" aria-hidden="true">
              <div
                className="wheel-face"
                data-spinning={spinning || undefined}
                style={
                  {
                    '--wheel-turn': `${rotation}deg`,
                    '--wheel-duration': `${spinTime}ms`,
                    background: sectors?.length
                      ? `conic-gradient(${sectors.join(',')})`
                      : undefined,
                  } as CSSProperties
                }
              >
                {wheel.entries.map((entry, index) => {
                  const angle = ((index + 0.5) * Math.PI * 2) / count;
                  return (
                    <span
                      key={entry.id}
                      className="wheel-name"
                      title={entry.name}
                      style={{
                        left: `${50 + Math.sin(angle) * 31}%`,
                        top: `${50 - Math.cos(angle) * 31}%`,
                        maxWidth:
                          count <= 6 ? '28%' : count < 15 ? '20%' : '12%',
                        fontSize:
                          count > 16
                            ? '0.62em'
                            : count > 9
                              ? '0.8em'
                              : undefined,
                      }}
                    >
                      {entry.name}
                    </span>
                  );
                })}
              </div>
              <div className="wheel-hub" />
              <div className="wheel-pointer" />
            </div>
            <button
              type="button"
              className="wheel-primary"
              onClick={spin}
              disabled={!count || spinning}
            >
              <Play size={17} /> {spinning ? 'Đang quay…' : 'Quay ngay'}
            </button>
            <div className="wheel-result" role="status" aria-live="polite">
              {winner && !spinning && (
                <>
                  Kết quả <strong>{winner.name}</strong>
                </>
              )}
            </div>
          </div>
          <section
            className="wheel-entries"
            aria-labelledby="wheel-entries-title"
          >
            <h2 id="wheel-entries-title">Danh sách tên</h2>
            <form onSubmit={addName}>
              <input
                aria-label="Nhập tên"
                placeholder="Nhập tên…"
                value={name}
                maxLength={120}
                disabled={spinning}
                onChange={(event) => setName(event.target.value)}
              />
              <button
                className="wheel-primary"
                disabled={!name.trim() || spinning}
              >
                Thêm
              </button>
            </form>
            {count ? (
              <ul>
                {wheel.entries.map((entry, index) => (
                  <li key={entry.id}>
                    <span
                      aria-hidden="true"
                      className="wheel-dot"
                      style={{ background: palette[index % palette.length] }}
                    />
                    <span>{entry.name}</span>
                    <button
                      type="button"
                      aria-label={`Xóa tên ${entry.name}`}
                      title="Xóa tên"
                      disabled={spinning}
                      onClick={() => {
                        if (
                          changeWheel(wheel, (item) => ({
                            ...item,
                            entries: item.entries.filter(
                              (candidate) => candidate.id !== entry.id,
                            ),
                            winner: undefined,
                          }))
                        )
                          setMotion(undefined);
                      }}
                    >
                      <Trash2 size={17} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Nhập tên để bắt đầu quay.</p>
            )}
          </section>
        </div>
      ) : (
        <div className="wheel-empty">
          <Disc3 size={38} aria-hidden="true" />
          <p>Chưa có vòng quay.</p>
          <button className="wheel-primary" type="button" onClick={create}>
            <Plus size={17} /> Tạo vòng quay
          </button>
        </div>
      )}
      {renaming && wheel && (
        <form
          className="wheel-rename"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              title.trim() &&
              changeWheel(wheel, (item) => ({ ...item, title: title.trim() }))
            )
              setRenaming(false);
          }}
        >
          <label>
            Tên vòng quay
            <input
              autoFocus
              value={title}
              maxLength={60}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <button className="wheel-primary" disabled={!title.trim()}>
            Lưu tên
          </button>
          <button
            type="button"
            className="wheel-button"
            onClick={() => setRenaming(false)}
          >
            Hủy
          </button>
        </form>
      )}
      <div
        className="wheel-tabs"
        onKeyDown={(event) => {
          if (event.key === 'Escape') setMenu('');
        }}
      >
        <div
          className="wheel-tab-list"
          role="tablist"
          aria-label="Các vòng quay"
        >
          {library.wheels.map((tab) => (
            <div
              className="wheel-tab"
              key={tab.id}
              data-selected={tab.id === wheel?.id || undefined}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab.id === wheel?.id}
                disabled={spinning}
                onClick={() => choose(tab.id)}
                title={tab.title}
              >
                {tab.title}
              </button>
              <button
                type="button"
                className="wheel-more"
                aria-label={`Tùy chọn ${tab.title}`}
                aria-expanded={menu === tab.id}
                disabled={spinning}
                onClick={(event) => {
                  if (menu === tab.id) {
                    setMenu('');
                    return;
                  }
                  const box = event.currentTarget.getBoundingClientRect();
                  const bar =
                    event.currentTarget.closest<HTMLElement>('.wheel-tabs');
                  if (bar) {
                    const bounds = bar.getBoundingClientRect();
                    bar.style.setProperty(
                      '--menu-start',
                      `${Math.min(Math.max(8, box.left - bounds.left - 65), bounds.width - 165)}px`,
                    );
                  }
                  setMenu(tab.id);
                }}
              >
                <MoreHorizontal size={16} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="wheel-button"
          aria-label="Thêm vòng quay"
          title="Thêm vòng quay"
          disabled={spinning}
          onClick={create}
        >
          <Plus size={18} />
        </button>
        {library.wheels
          .filter((tab) => tab.id === menu)
          .map((target) => (
            <div className="wheel-tab-menu" key={target.id}>
              <button
                type="button"
                onClick={() => {
                  choose(target.id);
                  setTitle(target.title);
                  setRenaming(true);
                }}
              >
                <Pencil size={15} /> Đổi tên
              </button>
              <button type="button" onClick={() => removeWheel(target)}>
                <Trash2 size={15} /> Xóa vòng quay
              </button>
            </div>
          ))}
      </div>
    </section>
  );
}
