import { useState, type CSSProperties } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Star,
  Check,
  X,
  Leaf as Sprout,
  Shuffle,
  Trash2,
  ChevronDown,
} from 'lucide-react';
import { addDays, weekStart, dateInput } from '../planner';
import type { Weeks, Branch, Leaf } from '../weekly';
import './weekly.css';
const palette = ['#a2e9cd', '#d6b7ff', '#ffc3a9', '#a6d5ff', '#f7cb71'];
const initial: Branch[] = ['Học tập', 'Dự án', 'Chăm sóc mình'].map(
  (name, i) => ({ id: String(i), name, items: [] }),
);
type Editor = { group?: Branch; item?: Leaf; branch: boolean };
export default function Weekly({
  weeks,
  first,
  save,
}: {
  weeks: Weeks;
  first: number;
  save: (key: string, g: Branch[]) => boolean;
}) {
  const [offset, move] = useState(0);
  const start = addDays(weekStart(new Date(), first), offset * 7);
  const key = dateInput(+start).slice(0, 10);
  const format = (d: Date) =>
    d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
  const groups = weeks[key] ?? initial;
  const all = groups.flatMap((g) => g.items),
    todo = all.filter((t) => !t.done),
    done = all.length - todo.length;
  const [editor, edit] = useState<Editor | null>(null);
  const [name, type] = useState(''),
    [light, setLight] = useState(false);
  const [closed, fold] = useState<string[]>([]);
  const [error, warn] = useState(false);
  const [choice, pick] = useState('');
  const [easy, rest] = useState(false);
  const candidates = todo.filter((t) => !easy || t.light);
  const chosen = candidates.find((t) => t.id === choice);
  function change(next: Branch[]) {
    const ok = save(key, next);
    warn(!ok);
    return ok;
  }
  function patch(g: Branch, items: Leaf[]) {
    return change(groups.map((b) => (b.id === g.id ? { ...g, items } : b)));
  }
  function open(branch: boolean, group?: Branch, item?: Leaf) {
    edit({ branch, group, item });
    type((branch ? group : item)?.name ?? '');
    setLight(item?.light ?? false);
  }
  function submit() {
    if (!editor || !name.trim()) return;
    const { group: g, item: t, branch } = editor;
    const title = name.trim();
    if (branch) {
      if (
        change(
          g
            ? groups.map((b) => (b.id === g.id ? { ...g, name: title } : b))
            : [...groups, { id: crypto.randomUUID(), name: title, items: [] }],
        )
      )
        edit(null);
    } else if (g) {
      const leaf = {
        id: t?.id ?? crypto.randomUUID(),
        name: title,
        light,
        star: t?.star,
        done: t?.done ?? false,
      };
      if (
        patch(
          g,
          t
            ? g.items.map((i) => (i.id === t.id ? leaf : i))
            : [...g.items, leaf],
        )
      ) {
        fold(closed.filter((id) => id !== g.id));
        edit(null);
      }
    }
  }
  function remove() {
    const g = editor?.group,
      t = editor?.item;
    if (
      !g ||
      !confirm(t ? 'Xóa việc này?' : 'Xóa nhánh và tất cả việc trong nhánh?')
    )
      return;
    if (
      t
        ? patch(
            g,
            g.items.filter((i) => i.id !== t.id),
          )
        : change(groups.filter((b) => b.id !== g.id))
    )
      edit(null);
  }
  function navigate(n: number) {
    move(n);
    fold([]);
    pick('');
    warn(false);
  }
  function suggest() {
    const pool = candidates.filter((t) => t.id !== choice);
    const t = pool[Math.floor(Math.random() * pool.length)] ?? candidates[0];
    if (t) {
      pick(t.id);
      fold([]);
    }
  }
  const message = !all.length
    ? 'Bấm + bên cạnh một nhánh để thêm việc đầu tiên.'
    : !todo.length
      ? 'Xong hết rồi! Dành chút thời gian cho mình nhé.'
      : !candidates.length
        ? 'Chưa có việc nhẹ. Bạn có thể nghỉ một chút.'
        : (chosen?.name ?? 'Hôm nay bạn muốn làm gì?');
  return (
    <section className="wm">
      <header>
        <div>
          <h1>Tuần của mình</h1>
          <p>Chọn việc theo sức, không cần xếp giờ.</p>
        </div>
        <div className="wm-date">
          <button aria-label="Tuần trước" onClick={() => navigate(offset - 1)}>
            <ChevronLeft />
          </button>
          <button title="Về tuần này" onClick={() => navigate(0)}>
            {format(start)} – {format(addDays(start, 6))} ·{' '}
            {start.getFullYear()}
          </button>
          <button aria-label="Tuần sau" onClick={() => navigate(offset + 1)}>
            <ChevronRight />
          </button>
        </div>
      </header>
      {error && !editor && (
        <p role="alert">Chưa lưu được. Hãy tải lại trang rồi thử lại.</p>
      )}
      <div className="wm-board">
        <div className="wm-root">
          <div
            className="wm-ring"
            style={{
              background:
                'conic-gradient(#359b76 ' +
                (done / (all.length || 1)) * 360 +
                'deg,#e5d8c4 0)',
            }}
          >
            <b>
              {done}/{all.length}
            </b>
          </div>
          <div>
            <strong>
              {offset === 0
                ? 'Tuần này'
                : offset === 1
                  ? 'Tuần sau'
                  : offset === -1
                    ? 'Tuần trước'
                    : 'Kế hoạch tuần'}
            </strong>
            <br />
            <span aria-live="polite">
              {all.length && !todo.length
                ? 'Đã hoàn thành'
                : 'Còn ' + todo.length + ' việc'}
            </span>
          </div>
          <Star fill="#ffcc58" color="#ab7122" />
        </div>
        <div className="wm-tree" key={key}>
          {groups.map((g, index) => (
            <div
              className="wm-arm"
              key={g.id}
              style={
                { '--ink': palette[index % palette.length] } as CSSProperties
              }
            >
              <div className="wm-group">
                <button
                  aria-expanded={!closed.includes(g.id)}
                  aria-label={'Thu mở ' + g.name}
                  onClick={() =>
                    fold(
                      closed.includes(g.id)
                        ? closed.filter((id) => id !== g.id)
                        : [...closed, g.id],
                    )
                  }
                >
                  <ChevronDown size={17} />
                </button>
                <button className="wm-name" onClick={() => open(true, g)}>
                  {g.name}
                </button>
                <small>
                  {g.items.filter((i) => i.done).length}/{g.items.length}
                </small>
                <button
                  className="wm-plus"
                  aria-label={'Thêm việc vào ' + g.name}
                  onClick={() => open(false, g)}
                >
                  <Plus size={20} />
                </button>
              </div>
              {!closed.includes(g.id) && (
                <div className="wm-leaves">
                  {g.items.map((t) => (
                    <div
                      key={t.id}
                      className={
                        'wm-leaf' +
                        (t.done ? ' finished' : '') +
                        (chosen?.id === t.id ? ' picked' : '')
                      }
                    >
                      <button
                        role="checkbox"
                        aria-checked={t.done}
                        aria-label={t.name}
                        onClick={() =>
                          patch(
                            g,
                            g.items.map((i) =>
                              i.id === t.id ? { ...t, done: !t.done } : i,
                            ),
                          )
                        }
                      >
                        <span>{t.done && <Check size={15} />}</span>
                      </button>
                      <button
                        className="wm-name"
                        onClick={() => open(false, g, t)}
                      >
                        {t.name}
                      </button>
                      <button
                        aria-label={'Mục tiêu chính · ' + t.name}
                        aria-pressed={!!t.star}
                        disabled={
                          !t.star && all.filter((i) => i.star).length >= 3
                        }
                        onClick={() =>
                          patch(
                            g,
                            g.items.map((i) =>
                              i.id === t.id ? { ...i, star: !i.star } : i,
                            ),
                          )
                        }
                      >
                        <Star size={16} fill={t.star ? '#ffcb66' : 'none'} />
                      </button>
                      {t.light && <Sprout size={16} aria-label="Việc nhẹ" />}
                    </div>
                  ))}
                  {!g.items.length && (
                    <button className="wm-empty" onClick={() => open(false, g)}>
                      + Thêm việc
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
        <button className="wm-new" onClick={() => open(true)}>
          <Plus size={17} />
          Thêm nhánh
        </button>
      </div>
      <div className="wm-bottom">
        <div>
          <small>{chosen ? 'GỢI Ý CHO BẠN' : 'NHỊP HÔM NAY'}</small>
          <p aria-live="polite">{message}</p>
        </div>
        <button
          aria-pressed={easy}
          onClick={() => {
            rest(!easy);
            pick('');
          }}
        >
          <Sprout size={16} />
          Chỉ việc nhẹ
        </button>
        <button
          className="wm-gold"
          disabled={!candidates.length}
          onClick={suggest}
        >
          <Shuffle size={16} />
          Chọn giúp mình
        </button>
      </div>
      <p className="wm-help">
        Bấm vào tên để sửa hoặc xóa. Bấm vào khoảng ngày để về tuần này.
      </p>
      {editor && (
        <dialog
          className="wm-modal"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => edit(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <header>
              <strong>
                {editor.branch
                  ? editor.group
                    ? 'Sửa nhánh'
                    : 'Thêm nhánh'
                  : editor.item
                    ? 'Sửa việc'
                    : 'Thêm việc · ' + editor.group?.name}
              </strong>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => edit(null)}
              >
                <X />
              </button>
            </header>
            <input
              ref={(el) => el?.focus()}
              aria-label="Tên"
              value={name}
              maxLength={140}
              onChange={(e) => type(e.target.value)}
              placeholder={
                editor.branch ? 'Tên nhánh' : 'Bạn muốn hoàn thành việc gì?'
              }
              required
            />
            {!editor.branch && (
              <label>
                <input
                  type="checkbox"
                  checked={light}
                  onChange={(e) => setLight(e.target.checked)}
                />
                Việc nhẹ, ít tốn sức
              </label>
            )}
            {error && (
              <p role="alert">
                Không lưu được. Kiểm tra dung lượng hoặc tải lại trang.
              </p>
            )}
            <footer>
              {(editor.branch ? editor.group : editor.item) && (
                <button type="button" onClick={remove}>
                  <Trash2 size={16} />
                  Xóa
                </button>
              )}
              <button disabled={!name.trim()} className="wm-gold">
                Lưu
              </button>
            </footer>
          </form>
        </dialog>
      )}
    </section>
  );
}
