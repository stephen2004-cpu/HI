import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  Eye,
  Folder,
  ImagePlus,
  Layers3,
  ListChecks,
  Map as MapIcon,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { uid } from '../engine';
import {
  flashDay,
  flashDayAfter,
  flashImage,
  flashImageBudget,
  flashImagesSize,
  flashQueue,
  flashSchedule,
  ratings,
  type FlashCard,
  type FlashDeck,
  type FlashLibrary,
  type FlashSide,
  type Rating,
} from '../flashcards';
import {
  defaultFlashReviewTime,
  linkFlashLifeMap,
} from '../flashcardIntegrations';
import { readMapTabs, type MapTabs } from '../lifeMapStorage';
import './flashcards.css';

type Props = {
  library: FlashLibrary;
  scope: string;
  request?: { id: string };
  update: (change: (value: FlashLibrary) => FlashLibrary) => boolean;
  schedule: (deck: FlashDeck, time: string, minutes: number) => void;
  habit: (deck: FlashDeck, time: string, minutes: number) => void;
};
const blank = (): FlashSide => ({ text: '' });
const shortDate = (day: string) => day.split('-').slice(1).reverse().join('/');
const displayDate = (time: number) =>
  new Date(time).toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
const rateInfo = Object.fromEntries(
  ratings.map((rating) => [rating.id, rating.label]),
);

function Side({ side, name }: { side: FlashSide; name: string }) {
  return (
    <div className="flash-side">
      {side.text
        .split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g)
        .map((part, index) =>
          part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
            <strong key={index}>{part.slice(2, -2)}</strong>
          ) : part.startsWith('*') && part.endsWith('*') && part.length > 2 ? (
            <em key={index}>{part.slice(1, -1)}</em>
          ) : part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
            <code key={index}>{part.slice(1, -1)}</code>
          ) : (
            part
          ),
        )}
      {side.image && <img src={side.image} alt={`Hình minh họa ${name}`} />}
    </div>
  );
}

function SideEditor({
  name,
  side,
  change,
  error,
  setWorking,
}: {
  name: string;
  side: FlashSide;
  change: (side: FlashSide) => void;
  error: (error: string) => void;
  setWorking: (busy: boolean) => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(side);
  latest.current = side;
  function format(mark: string) {
    const field = input.current!;
    const { selectionStart: from, selectionEnd: to } = field;
    change({
      ...side,
      text:
        side.text.slice(0, from) +
        mark +
        side.text.slice(from, to) +
        mark +
        side.text.slice(to),
    });
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(from + mark.length, to + mark.length);
    });
  }
  async function attach(file: File) {
    setWorking(true);
    try {
      const image = await flashImage(file);
      change({ ...latest.current, image });
    } catch {
      error('Không đọc được ảnh. Hãy thử PNG, JPEG hoặc WebP nhỏ hơn.');
    } finally {
      setWorking(false);
    }
  }
  return (
    <section className="flash-card flash-side-editor" aria-label={name}>
      <h3>{name}</h3>
      <div className="flash-format">
        <button
          aria-label={`In đậm ${name}`}
          type="button"
          onClick={() => format('**')}
        >
          <strong>B</strong>
        </button>
        <button
          aria-label={`In nghiêng ${name}`}
          type="button"
          onClick={() => format('*')}
        >
          <em>I</em>
        </button>
        <button
          aria-label={`Mã ${name}`}
          type="button"
          onClick={() => format('`')}
        >
          &lt;/&gt;
        </button>
        <label className="flash-file" title={`Thêm ảnh ${name}`}>
          <ImagePlus size={17} />
          <input
            type="file"
            accept="image/*"
            aria-label={`Thêm ảnh ${name}`}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void attach(file);
            }}
          />
        </label>
      </div>
      <textarea
        aria-label={name}
        ref={input}
        value={side.text}
        maxLength={10000}
        onChange={(event) => change({ ...side, text: event.target.value })}
        onPaste={(event) => {
          const file = [...event.clipboardData.files].find((item) =>
            item.type.startsWith('image/'),
          );
          if (file) {
            event.preventDefault();
            void attach(file);
          }
        }}
      />
      {side.image && (
        <div className="flash-image-thumb">
          <img src={side.image} alt={`Ảnh ${name}`} />
          <button
            type="button"
            onClick={() => change({ ...side, image: undefined })}
          >
            Gỡ ảnh
          </button>
        </div>
      )}
    </section>
  );
}

export default function Flashcards({
  library,
  scope,
  request,
  update,
  schedule,
  habit,
}: Props) {
  const [selected, setSelected] = useState(request?.id ?? '');
  const [mixed, setMixed] = useState(false);
  const [limit, setLimit] = useState('10');
  const [custom, setCustom] = useState('');
  const [checked, setChecked] = useState<string[]>([]);
  const [moving, setMoving] = useState(false);
  const [target, setTarget] = useState('');
  function clearSelection() {
    setChecked([]);
    setMoving(false);
    setTarget('');
  }
  useEffect(() => {
    clearSelection();
    if (selected) setMixed(false);
  }, [selected]);
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'dashboard' | 'history'>('dashboard');
  const [deckEdit, setDeckEdit] = useState<FlashDeck>();
  const [editor, setEditor] = useState<FlashCard>();
  const [previewBack, setPreviewBack] = useState(false);
  const [working, setWorking] = useState(0);
  const [queue, setQueue] = useState<{
    ids: string[];
    index: number;
    title: string;
  }>();
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState('');
  const [action, setAction] = useState<'map' | 'calendar' | 'habit'>();
  const [mapTabs, setMapTabs] = useState<MapTabs>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [chart, setChart] = useState<'status' | 'forecast'>('status');
  const [today, setToday] = useState(flashDay);
  useEffect(() => {
    const checkDate = () => setToday(flashDay());
    window.addEventListener('focus', checkDate);
    const timer = window.setInterval(checkDate, 30000);
    return () => {
      window.removeEventListener('focus', checkDate);
      window.clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (request) {
      setSelected(request.id);
      setCategory('');
      setMode('dashboard');
    }
  }, [request]);
  const deck = library.decks.find((item) => item.id === selected);
  const decks = library.decks
    .filter((item) => !category || item.category === category)
    .sort((a, b) => b.updated - a.updated);
  const deckCards = library.cards.filter((card) => card.deckId === selected);
  const scopedCards = deck ? deckCards : library.cards;
  const reviews = deck
    ? library.reviews.filter((r) => r.deckId === deck.id)
    : library.reviews;
  const week = flashDayAfter(today, 7);
  const groups = [
    { label: 'Mới', cards: scopedCards.filter((c) => !c.plan) },
    {
      label: 'Cần ôn',
      cards: scopedCards.filter((c) => c.plan && c.plan.due <= today),
    },
    {
      label: '≤ 7 ngày',
      cards: scopedCards.filter(
        (c) => c.plan && c.plan.due > today && c.plan.due <= week,
      ),
    },
    {
      label: '> 7 ngày',
      cards: scopedCards.filter((c) => c.plan && c.plan.due > week),
    },
  ];
  const newCards = groups[0].cards.length,
    due = groups[1].cards.length;
  const scopeRef = useRef<HTMLDivElement>(null);
  function changeScope(id: string) {
    setSelected(id);
    setMixed(false);
    setMode('dashboard');
    setQuery('');
    setAction(undefined);
    setNotice('');
    setChart('status');
    requestAnimationFrame(() =>
      scopeRef.current?.scrollIntoView({ block: 'nearest' }),
    );
  }
  const pool = deck
    ? deckCards
    : mixed
      ? library.cards
      : flashQueue(library.cards, today);
  const amount = Number(limit === 'custom' ? custom : limit);
  const capped = (size: number) =>
    limit === 'all'
      ? size
      : Number.isSafeInteger(amount) && amount > 0
        ? Math.min(amount, size)
        : 0;
  const count = capped(pool.length);
  const chosen = deckCards.filter((c) => checked.includes(c.id));
  function moveCards() {
    if (!target || target === selected || !chosen.length || !labels.has(target))
      return;
    const ids = new Set(chosen.map((c) => c.id));
    if (
      save((fresh) =>
        fresh.decks.some((d) => d.id === target)
          ? {
              ...fresh,
              cards: fresh.cards.map((c) =>
                c.deckId === selected && ids.has(c.id)
                  ? { ...c, deckId: target }
                  : c,
              ),
            }
          : fresh,
      )
    ) {
      setNotice('Đã chuyển ' + ids.size + ' thẻ sang ' + labels.get(target));
      clearSelection();
    }
  }
  const active = queue
    ? library.cards.find(
        (card) =>
          card.id === queue.ids[queue.index] &&
          (!deck || card.deckId === deck.id),
      )
    : undefined;
  const dayRatings = reviews.filter(
    (item) => flashDay(new Date(item.time)) === today,
  );
  const labels = new Map(library.decks.map((item) => [item.id, item.name]));
  const buckets =
    chart === 'status'
      ? groups
      : Array.from({ length: 7 }, (_, i) => {
          const day = flashDayAfter(today, i);
          return {
            label: i === 0 ? 'Hôm nay' : shortDate(day),
            cards: scopedCards.filter(
              (c) =>
                c.plan && (i === 0 ? c.plan.due <= day : c.plan.due === day),
            ),
          };
        });
  const maximum = Math.max(1, ...buckets.map((b) => b.cards.length));
  const save = (change: (value: FlashLibrary) => FlashLibrary) => {
    setError('');
    if (update(change)) return true;
    setError('Chưa lưu được dữ liệu Flashcard. Hãy thử lại.');
    return false;
  };
  function start(bucket?: (typeof buckets)[number]) {
    const title = bucket
      ? bucket.label + ' · ' + (deck?.name ?? 'Tất cả Deck')
      : (deck?.name ?? (mixed ? 'Ôn chung tất cả Deck' : 'Theo lịch'));
    const cards = [...(bucket?.cards ?? pool)];
    if (bucket || deck || mixed) {
      for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
      }
      if (deck)
        cards.sort(
          (a, b) =>
            Number(!!a.plan && a.plan.due > today) -
            Number(!!b.plan && b.plan.due > today),
        );
    }
    const ids = cards.slice(0, capped(cards.length)).map((c) => c.id);
    if (!ids.length) return;
    setError('');
    setReveal(false);
    setQueue({ ids, title, index: 0 });
  }
  function rate(rating: Rating) {
    if (!active || !queue || !reveal) return;
    const time = Date.now(),
      day = flashDay(new Date(time));
    if (
      save((fresh) => {
        const actual = fresh.cards.find((card) => card.id === active.id);
        if (!actual || (actual.plan && actual.plan.due > day)) return fresh;
        const plan = flashSchedule(rating, day, actual.plan);
        return {
          ...fresh,
          cards: fresh.cards.map((card) =>
            card.id === actual.id ? { ...card, plan } : card,
          ),
          reviews: [
            ...fresh.reviews,
            {
              id: uid(),
              cardId: actual.id,
              deckId: actual.deckId,
              time,
              rating,
              plan,
            },
          ],
        };
      })
    ) {
      setReveal(false);
      setQueue({ ...queue, index: queue.index + 1 });
    }
  }
  function editCard(card?: FlashCard) {
    if (!deck || working) return;
    setError('');
    setPreviewBack(false);
    setEditor(
      card ?? { id: uid(), deckId: deck.id, front: blank(), back: blank() },
    );
  }
  function saveCard(event: FormEvent) {
    event.preventDefault();
    if (!editor || working) return;
    const card = {
      ...editor,
      front: { ...editor.front, text: editor.front.text.trim() },
      back: { ...editor.back, text: editor.back.text.trim() },
    };
    if (
      (!card.front.text && !card.front.image) ||
      (!card.back.text && !card.back.image)
    ) {
      setError('Nhập nội dung hoặc thêm ảnh cho cả hai mặt thẻ.');
      return;
    }
    if (
      flashImagesSize({
        ...library,
        cards: [...library.cards.filter((item) => item.id !== card.id), card],
      }) > flashImageBudget
    ) {
      setError(
        'Đã đầy dung lượng ảnh đồng bộ cho Flashcard. Hãy gỡ bớt ảnh trước khi lưu.',
      );
      return;
    }
    if (
      save((fresh) => {
        const previous = fresh.cards.find((item) => item.id === card.id);
        return {
          ...fresh,
          decks: fresh.decks.map((item) =>
            item.id === card.deckId ? { ...item, updated: Date.now() } : item,
          ),
          cards: previous
            ? fresh.cards.map((item) =>
                item.id === card.id ? { ...card, plan: item.plan } : item,
              )
            : [...fresh.cards, card],
        };
      })
    ) {
      setEditor(undefined);
      setQuery('');
      setNotice('Đã lưu thẻ trên thiết bị.');
      if (scope !== 'guest') window.dispatchEvent(new Event('lbd-card-saved'));
    }
  }
  async function beginAction(next: typeof action) {
    setError('');
    setNotice('');
    setAction(next);
    if (next === 'map') {
      setMapTabs(undefined);
      try {
        setMapTabs(await readMapTabs(scope));
      } catch {
        setError('Chưa đọc được các bản đồ Life Map.');
      }
    }
  }
  async function connect(event: FormEvent<HTMLFormElement>, target: FlashDeck) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const minutes = Number(values.get('minutes'));
      if (action === 'calendar')
        schedule(target, String(values.get('when')), minutes);
      if (action === 'habit')
        habit(target, String(values.get('when')), minutes);
      if (action === 'map') {
        await linkFlashLifeMap(scope, String(values.get('map')), target);
        setNotice('Đã gắn Deck vào Life Map. Nhấp đúp nút Deck để mở.');
      }
      setAction(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa lưu được liên kết.');
    } finally {
      setBusy(false);
    }
  }

  if (queue)
    return (
      <section
        className="flash-lab flash-study"
        data-workspace-editing={queue.index < queue.ids.length || undefined}
        aria-label="Phiên ôn Flashcard"
      >
        <header className="flash-heading">
          <button className="flash-button" onClick={() => setQueue(undefined)}>
            <ArrowLeft size={17} /> Thoát
          </button>
          <h1>Ôn tập · {queue.title}</h1>
          <span>
            {Math.min(queue.index + 1, queue.ids.length)} / {queue.ids.length}
          </span>
        </header>
        <progress
          aria-label="Tiến độ phiên ôn"
          value={queue.index}
          max={queue.ids.length}
        />
        {error && (
          <p role="alert" className="flash-error">
            {error}
          </p>
        )}
        {active ? (
          <>
            <div
              className="flash-paper flash-study-card"
              key={`${active.id}:${reveal}`}
              data-face={reveal ? 'back' : 'front'}
            >
              <small>{reveal ? 'ĐÁP ÁN' : 'MẶT TRƯỚC'}</small>
              <Side side={active.front} name="mặt trước" />
              {reveal && (
                <>
                  <hr />
                  <Side side={active.back} name="đáp án" />
                </>
              )}
            </div>
            {!reveal && (
              <button
                className="flash-button flash-reveal"
                onClick={() => setReveal(true)}
              >
                <Eye size={18} /> Xem đáp án
              </button>
            )}
            {active.plan && active.plan.due > today ? (
              <button
                className="flash-button flash-gold"
                disabled={!reveal}
                onClick={() => {
                  setReveal(false);
                  setQueue({ ...queue, index: queue.index + 1 });
                }}
              >
                Tiếp tục · Giữ lịch ôn {shortDate(active.plan.due)}
              </button>
            ) : (
              <div className="flash-ratings">
                {ratings.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-rating={item.id}
                    disabled={!reveal}
                    onClick={() => rate(item.id)}
                  >
                    <strong>{item.label}</strong>
                    <small>
                      {flashSchedule(item.id, today, active.plan).interval} ngày
                    </small>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="flash-card flash-finish">
            <ListChecks size={32} />
            <h2>
              {queue.index >= queue.ids.length
                ? 'Đã hết thẻ trong lượt ôn'
                : 'Thẻ này không còn trong Deck'}
            </h2>
            <button
              className="flash-button flash-gold"
              onClick={() =>
                queue.index >= queue.ids.length
                  ? setQueue(undefined)
                  : setQueue({ ...queue, index: queue.index + 1 })
              }
            >
              {queue.index >= queue.ids.length
                ? 'Về Dashboard'
                : 'Thẻ tiếp theo'}
            </button>
          </div>
        )}
      </section>
    );

  if (editor)
    return (
      <section className="flash-lab" aria-label="Trình sửa thẻ">
        <form onSubmit={saveCard} data-workspace-editing="true">
          <header className="flash-heading">
            <button
              className="flash-button"
              type="button"
              disabled={!!working}
              onClick={() => {
                setError('');
                setEditor(undefined);
              }}
            >
              <ArrowLeft size={17} /> Quay lại
            </button>
            <h1>
              {library.cards.some((card) => card.id === editor.id)
                ? 'Chỉnh sửa thẻ'
                : 'Tạo Flashcard'}
            </h1>
            <button className="flash-button flash-gold" disabled={!!working}>
              Lưu thẻ
            </button>
          </header>
          {error && (
            <p className="flash-error" role="alert">
              {error}
            </p>
          )}
          <div className="flash-editor-grid">
            <aside className="flash-card flash-editor-list">
              <h3>
                <Folder size={16} /> {deck?.name}
              </h3>
              {deckCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  disabled={!!working}
                  aria-current={card.id === editor.id ? 'true' : undefined}
                  onClick={() => editCard(card)}
                >
                  {card.front.text || 'Thẻ hình ảnh'}
                </button>
              ))}
              <button
                type="button"
                className="flash-button"
                disabled={!!working}
                onClick={() => editCard()}
              >
                <Plus size={16} /> Thêm thẻ
              </button>
            </aside>
            <div className="flash-editor-sides">
              {(['front', 'back'] as const).map((key) => (
                <SideEditor
                  key={`${editor.id}:${key}`}
                  name={
                    key === 'front' ? 'Front (Mặt trước)' : 'Back (Mặt sau)'
                  }
                  side={editor[key]}
                  change={(side) =>
                    setEditor((current) =>
                      current?.id === editor.id
                        ? { ...current, [key]: side }
                        : current,
                    )
                  }
                  error={setError}
                  setWorking={(next) =>
                    setWorking((current) => current + (next ? 1 : -1))
                  }
                />
              ))}
            </div>
            <aside className="flash-card flash-preview">
              <h3>Xem trước</h3>
              <div className="flash-paper">
                <small>{previewBack ? 'Mặt sau' : 'Mặt trước'}</small>
                <Side
                  side={editor[previewBack ? 'back' : 'front']}
                  name={previewBack ? 'mặt sau' : 'mặt trước'}
                />
              </div>
              <button
                className="flash-button"
                type="button"
                onClick={() => setPreviewBack(!previewBack)}
              >
                <RotateCcw size={16} />{' '}
                {previewBack ? 'Xem mặt trước' : 'Xem mặt sau'}
              </button>
            </aside>
          </div>
        </form>
      </section>
    );

  return (
    <section className="flash-lab" aria-labelledby="flash-title">
      <header className="flash-heading">
        <div>
          <h1 id="flash-title">
            <Layers3 /> Flashcard
          </h1>
          <p>Học thông minh với Spaced Repetition</p>
        </div>
        <button
          className="flash-button flash-gold"
          onClick={() => {
            setDeckEdit({
              id: uid(),
              name: '',
              category: '',
              updated: Date.now(),
            });
            setError('');
          }}
        >
          <Plus size={18} /> Tạo Deck
        </button>
      </header>
      <nav className="flash-subnav" aria-label="Các mục Flashcard">
        <button
          aria-current={mode === 'dashboard' ? 'page' : undefined}
          onClick={() => setMode('dashboard')}
        >
          Tổng quan
        </button>
        <button
          aria-current={mode === 'history' ? 'page' : undefined}
          onClick={() => setMode('history')}
        >
          Lịch sử ôn
        </button>
      </nav>
      <div ref={scopeRef} className="flash-actions flash-scope">
        {deck && (
          <button className="flash-button" onClick={() => changeScope('')}>
            <ArrowLeft size={16} />
            Quay lại tổng quan
          </button>
        )}
        <strong>
          {deck ? 'Deck · ' + deck.name : 'Tổng quan · Tất cả Deck'}
        </strong>
      </div>
      {notice && (
        <p role="status" className="flash-notice">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="flash-error">
          {error}
        </p>
      )}
      {deckEdit && (
        <form
          data-workspace-editing="true"
          className="flash-card flash-inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!deckEdit.name.trim()) {
              setError('Nhập tên Deck.');
              return;
            }
            const item = {
              ...deckEdit,
              name: deckEdit.name.trim(),
              category: deckEdit.category.trim(),
              updated: Date.now(),
            };
            if (
              save((fresh) => ({
                ...fresh,
                decks: [
                  ...fresh.decks.filter((old) => old.id !== item.id),
                  item,
                ],
              }))
            ) {
              setSelected(item.id);
              setCategory('');
              setMode('dashboard');
              setDeckEdit(undefined);
              setNotice('Đã lưu Deck.');
            }
          }}
        >
          <label>
            Tên Deck
            <input
              required
              maxLength={120}
              autoFocus
              value={deckEdit.name}
              onChange={(event) =>
                setDeckEdit({ ...deckEdit, name: event.target.value })
              }
            />
          </label>
          <label>
            Chủ đề
            <input
              maxLength={80}
              list="flash-categories"
              value={deckEdit.category}
              onChange={(event) =>
                setDeckEdit({ ...deckEdit, category: event.target.value })
              }
            />
          </label>
          <button className="flash-button flash-gold">Lưu Deck</button>
          <button
            className="flash-button"
            type="button"
            onClick={() => setDeckEdit(undefined)}
          >
            Hủy
          </button>
        </form>
      )}
      <datalist id="flash-categories">
        {[...new Set(library.decks.map((d) => d.category).filter(Boolean))].map(
          (item) => (
            <option value={item} key={item} />
          ),
        )}
      </datalist>
      {mode === 'history' ? (
        <section className="flash-card flash-history">
          <h2>Lịch sử ôn tập</h2>
          {!reviews.length && <p>Chưa có lần ôn nào.</p>}
          {[...reviews]
            .sort((a, b) => b.time - a.time)
            .map((review) => (
              <article key={review.id}>
                <div>
                  <strong>{labels.get(review.deckId) ?? 'Deck đã xóa'}</strong>
                  <small>{displayDate(review.time)}</small>
                </div>
                <span>{rateInfo[review.rating]}</span>
                <span>
                  Ôn lại {shortDate(review.plan.due)} · {review.plan.interval}{' '}
                  ngày
                </span>
              </article>
            ))}
        </section>
      ) : (
        <>
          <div className="flash-dashboard">
            <section className="flash-card flash-count">
              <h2>Đến hạn hôm nay</h2>
              <strong>
                {due}
                <small> / {scopedCards.length} thẻ</small>
              </strong>
              <p>{newCards} thẻ mới</p>
            </section>
            <section className="flash-card" aria-label="Biểu đồ lịch ôn">
              <div className="flash-chart-tabs">
                <button
                  aria-pressed={chart === 'status'}
                  onClick={() => setChart('status')}
                >
                  Phân bổ thẻ
                </button>
                <button
                  aria-pressed={chart === 'forecast'}
                  onClick={() => setChart('forecast')}
                >
                  7 ngày tới
                </button>
              </div>
              <small>
                {limit === 'custom' && !capped(1)
                  ? 'Nhập số thẻ hợp lệ bên dưới'
                  : 'Bấm vào cột để học · ' +
                    (limit === 'all' ? 'Tất cả' : amount + ' thẻ/lượt')}
              </small>
              <div className="flash-chart" role="list">
                {buckets.map((bucket, index) => (
                  <div
                    key={bucket.label}
                    role="listitem"
                    style={
                      {
                        '--bar': `${(bucket.cards.length / maximum) * 69}px`,
                        '--bar-color': [
                          '#b19bd6',
                          '#ef9876',
                          '#f4c365',
                          '#83aece',
                          '#a2c089',
                        ][index % 5],
                      } as React.CSSProperties
                    }
                  >
                    <button
                      type="button"
                      disabled={!capped(bucket.cards.length)}
                      aria-label={
                        bucket.label + ' · ' + bucket.cards.length + ' thẻ'
                      }
                      onClick={() => start(bucket)}
                    >
                      <strong>{bucket.cards.length}</strong>
                      <i aria-hidden="true" />
                      <small>{bucket.label}</small>
                    </button>
                  </div>
                ))}
              </div>
            </section>
            <section className="flash-card flash-progress">
              <h2>
                <CalendarDays size={17} /> Tiến độ học
              </h2>
              <p>
                <strong>
                  {scopedCards.length - newCards}/{scopedCards.length}
                </strong>{' '}
                thẻ đã học
              </p>
              <progress
                value={scopedCards.length - newCards}
                max={Math.max(1, scopedCards.length)}
                aria-label="Tỉ lệ thẻ đã học"
              />
              <p>
                <strong>{dayRatings.length}</strong> lần ôn hôm nay
              </p>
            </section>
          </div>
          <section className="flash-card flash-decks">
            {!deck && (
              <>
                <div className="flash-section-head">
                  <h2>Deck của tôi ({library.decks.length})</h2>
                  <select
                    aria-label="Lọc theo chủ đề"
                    value={category}
                    onChange={(event) => {
                      setCategory(event.target.value);
                      setSelected('');
                      setAction(undefined);
                    }}
                  >
                    <option value="">Mọi chủ đề</option>
                    {[
                      ...new Set(
                        library.decks.map((d) => d.category).filter(Boolean),
                      ),
                    ]
                      .sort()
                      .map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                  </select>
                </div>
                {!decks.length && (
                  <p className="flash-empty">
                    Tạo Deck để thêm thẻ và bắt đầu ôn tập.
                  </p>
                )}
                <div className="flash-deck-grid">
                  {decks.map((item) => {
                    const cards = library.cards.filter(
                      (card) => card.deckId === item.id,
                    );
                    return (
                      <button
                        className="flash-deck"
                        key={item.id}
                        aria-pressed={selected === item.id}
                        onClick={() => {
                          changeScope(item.id);
                        }}
                      >
                        <span>
                          <Folder size={19} /> <strong>{item.name}</strong>
                          <ChevronRight size={15} />
                        </span>
                        <small>
                          {item.category && `${item.category} · `}
                          {cards.length} thẻ ·{' '}
                          {
                            cards.filter(
                              (card) => card.plan && card.plan.due <= today,
                            ).length
                          }{' '}
                          cần ôn
                        </small>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            <div className="flash-actions session-options">
              <button
                className={
                  'flash-button ' + (mixed && !deck ? 'flash-gold' : '')
                }
                onClick={() => {
                  setSelected('');
                  setMixed(true);
                  setCategory('');
                }}
              >
                <Layers3 size={17} /> Ôn chung tất cả Deck
              </button>
              <button
                className="flash-button"
                onClick={() => {
                  setSelected('');
                  setMixed(false);
                  setCategory('');
                }}
              >
                Ôn theo lịch
              </button>
            </div>
            <div className="flash-actions session-options">
              <strong>
                {deck
                  ? 'Ôn riêng · ' + deck.name
                  : mixed
                    ? 'Ngẫu nhiên từ tất cả Deck'
                    : 'Thẻ mới và đến hạn'}
              </strong>
              <span>Số thẻ mỗi lượt</span>
              {['10', '20', 'custom', 'all'].map((v) => (
                <button
                  key={v}
                  aria-pressed={limit === v}
                  className={
                    'flash-button ' + (limit === v ? 'flash-gold' : '')
                  }
                  onClick={() => setLimit(v)}
                >
                  {v === 'custom'
                    ? 'Tùy chỉnh'
                    : v === 'all'
                      ? 'Tất cả'
                      : v + ' thẻ'}
                </button>
              ))}
              {limit === 'custom' && (
                <input
                  type="number"
                  min="1"
                  step="1"
                  aria-label="Số thẻ tùy chỉnh"
                  placeholder="Nhập số"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                />
              )}
              <button
                className="flash-button flash-gold"
                disabled={!count}
                onClick={() => start()}
              >
                <Play size={17} /> Bắt đầu ôn tập ({count} thẻ)
              </button>
            </div>
          </section>
          {deck && (
            <section className="flash-card flash-list">
              <div className="flash-section-head">
                <h2>
                  <Folder size={20} /> {deck.name}
                </h2>
                <button
                  className="flash-button flash-gold"
                  onClick={() => editCard()}
                >
                  <Plus size={17} /> Thêm thẻ
                </button>
              </div>
              <div className="flash-actions flash-deck-tools">
                <label className="flash-search">
                  <Search size={16} />
                  <input
                    placeholder="Tìm kiếm thẻ…"
                    aria-label="Tìm kiếm thẻ"
                    value={query}
                    onChange={(event) => {
                      clearSelection();
                      setQuery(event.target.value);
                    }}
                  />
                </label>
                <button
                  className="flash-button"
                  onClick={() => setDeckEdit(deck)}
                >
                  <Pencil size={15} /> Sửa Deck
                </button>
                <button
                  className="flash-button"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Xóa Deck “${deck.name}” và các thẻ trong Deck? Lịch sử ôn được giữ.`,
                      ) &&
                      save((fresh) => ({
                        ...fresh,
                        decks: fresh.decks.filter(
                          (item) => item.id !== deck.id,
                        ),
                        cards: fresh.cards.filter(
                          (card) => card.deckId !== deck.id,
                        ),
                      }))
                    )
                      setSelected('');
                  }}
                >
                  <Trash2 size={15} /> Xóa Deck
                </button>
                <button
                  className="flash-button"
                  onClick={() => void beginAction('map')}
                >
                  <MapIcon size={15} /> Gắn Life Map
                </button>
                <button
                  className="flash-button"
                  onClick={() => void beginAction('calendar')}
                >
                  <CalendarDays size={15} /> Lên lịch ôn
                </button>
                <button
                  className="flash-button"
                  onClick={() => void beginAction('habit')}
                >
                  <ListChecks size={15} /> Tạo Habit
                </button>
              </div>
              {action && (
                <form
                  data-workspace-editing="true"
                  className="flash-inline-form"
                  key={action}
                  onSubmit={(e) => void connect(e, deck)}
                >
                  {action === 'map' ? (
                    <label>
                      Bản đồ
                      <select
                        name="map"
                        defaultValue={mapTabs?.active}
                        disabled={!mapTabs?.tabs.length}
                        key={mapTabs?.active}
                        required
                      >
                        {mapTabs?.tabs.length === 0 && (
                          <option value="">Chưa có bản đồ</option>
                        )}
                        {mapTabs?.tabs.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <>
                      <label>
                        {action === 'calendar'
                          ? 'Ngày giờ ôn'
                          : 'Giờ ôn mỗi ngày'}
                        <input
                          name="when"
                          type={
                            action === 'calendar' ? 'datetime-local' : 'time'
                          }
                          required
                          defaultValue={
                            action === 'calendar'
                              ? defaultFlashReviewTime()
                              : '19:00'
                          }
                        />
                      </label>
                      <label>
                        Thời lượng (phút)
                        <input
                          name="minutes"
                          type="number"
                          min="1"
                          max="180"
                          defaultValue="15"
                          required
                        />
                      </label>
                    </>
                  )}
                  <button
                    className="flash-button flash-gold"
                    disabled={
                      busy || (action === 'map' && !mapTabs?.tabs.length)
                    }
                  >
                    {action === 'map'
                      ? 'Gắn Deck'
                      : action === 'calendar'
                        ? 'Lưu lịch ôn'
                        : 'Lưu Habit'}
                  </button>
                  <button
                    className="flash-button"
                    type="button"
                    disabled={busy}
                    onClick={() => setAction(undefined)}
                  >
                    Hủy
                  </button>
                </form>
              )}
              {chosen.length > 0 && (
                <div className="flash-actions session-options">
                  <strong>Đã chọn {chosen.length} thẻ</strong>
                  {moving ? (
                    <>
                      <select
                        aria-label="Deck đích"
                        value={target}
                        onChange={(e) => setTarget(e.target.value)}
                      >
                        <option value="">Chọn Deck đích</option>
                        {library.decks
                          .filter((d) => d.id !== selected)
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                      </select>
                      <small>Giữ nguyên lịch sử và lịch ôn</small>
                      <button
                        className="flash-button flash-gold"
                        disabled={!target || !labels.has(target)}
                        onClick={moveCards}
                      >
                        Xác nhận chuyển
                      </button>
                    </>
                  ) : library.decks.length > 1 ? (
                    <button
                      className="flash-button"
                      onClick={() => setMoving(true)}
                    >
                      Chuyển Deck
                    </button>
                  ) : (
                    <span>Hãy tạo thêm Deck để chuyển thẻ.</span>
                  )}
                  <button className="flash-button" onClick={clearSelection}>
                    Hủy
                  </button>
                </div>
              )}
              {deckCards.length > 0 ? (
                <table className="flash-table">
                  <thead>
                    <tr>
                      <th>Mặt trước</th>
                      <th>Mặt sau</th>
                      <th>Trạng thái</th>
                      <th>
                        <span>Thao tác</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {deckCards
                      .filter((card) =>
                        `${card.front.text} ${card.back.text}`
                          .toLocaleLowerCase('vi')
                          .includes(query.trim().toLocaleLowerCase('vi')),
                      )
                      .map((card) => (
                        <tr key={card.id}>
                          <td>
                            <input
                              className="move-check"
                              type="checkbox"
                              aria-label={
                                'Chọn thẻ ' + (card.front.text || 'hình ảnh')
                              }
                              checked={checked.includes(card.id)}
                              onChange={(e) => {
                                setMoving(false);
                                setChecked(
                                  e.target.checked
                                    ? [...checked, card.id]
                                    : checked.filter((id) => id !== card.id),
                                );
                              }}
                            />
                            {card.front.text || 'Hình ảnh'}
                          </td>
                          <td>{card.back.text || 'Hình ảnh'}</td>
                          <td>
                            <span
                              className="flash-pill"
                              data-state={
                                !card.plan
                                  ? 'new'
                                  : card.plan.due <= today
                                    ? 'due'
                                    : 'scheduled'
                              }
                            >
                              {!card.plan
                                ? 'Mới'
                                : card.plan.due <= today
                                  ? 'Cần ôn'
                                  : shortDate(card.plan.due)}
                            </span>
                          </td>
                          <td>
                            <button
                              className="flash-button"
                              aria-label={`Sửa thẻ ${card.front.text || 'hình ảnh'}`}
                              onClick={() => editCard(card)}
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              className="flash-button"
                              aria-label={`Xóa thẻ ${card.front.text || 'hình ảnh'}`}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    'Xóa thẻ này? Lịch sử ôn được giữ.',
                                  )
                                )
                                  save((fresh) => ({
                                    ...fresh,
                                    cards: fresh.cards.filter(
                                      (item) => item.id !== card.id,
                                    ),
                                  }));
                              }}
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              ) : (
                <p className="flash-empty">Deck này chưa có thẻ.</p>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
