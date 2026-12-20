import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDroppable,
  rectIntersection,
  closestCenter,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { ReactNode } from 'react';
import { deadlineState, moveLeaf } from '../weekly';
import StepMaterials from './StepMaterials';
import { GripVertical, Paperclip } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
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
function SortableLeaf({
  item,
  className,
  children,
}: {
  item: Leaf;
  className: string;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({ id: item.id });
  return (
    <div
      ref={setNodeRef}
      className={
        className + (isDragging ? ' wm-dragging' : isOver ? ' wm-over' : '')
      }
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        className="wm-grip"
        aria-label={'Di chuyển ' + item.name}
      >
        <GripVertical size={17} />
      </button>
      {children}
    </div>
  );
}
function BranchTarget({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'branch:' + id });
  return (
    <div ref={setNodeRef} className={'wm-group' + (isOver ? ' wm-over' : '')}>
      {children}
    </div>
  );
}
export default function Weekly({
  weeks,
  first,
  save,
}: {
  weeks: Weeks;
  first: number;
  save: (key: string, g: Branch[]) => boolean;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const [deadline, setDeadline] = useState('');
  const [, tick] = useState(0);
  useEffect(() => {
    let timer: number;
    function refresh() {
      clearTimeout(timer);
      tick((t) => t + 1);
      timer = window.setTimeout(refresh, 60000 - (Date.now() % 60000));
    }
    timer = window.setTimeout(refresh, 60000 - (Date.now() % 60000));
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const now = Date.now();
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
    setDeadline(item?.deadline === undefined ? '' : dateInput(item.deadline));
  }
  const currentGroup = groups.find((g) => g.id === editor?.group?.id);
  const currentItem = currentGroup?.items.find(
    (t) => t.id === editor?.item?.id,
  );
  function submit() {
    if (!editor || !name.trim()) return;
    const { branch } = editor;
    const g = currentGroup,
      t = currentItem;
    if ((editor.group && !g) || (editor.item && !t)) {
      warn(true);
      return;
    }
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
        ...t,
        id: t?.id ?? crypto.randomUUID(),
        name: title,
        light,
        deadline: deadline ? new Date(deadline).getTime() : undefined,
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
    const g = currentGroup,
      t = currentItem;
    if (editor?.item && !t) return;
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
        <DndContext
          sensors={sensors}
          collisionDetection={(args) =>
            args.pointerCoordinates
              ? rectIntersection(args)
              : closestCenter(args)
          }
          onDragEnd={({ active, over }) => {
            if (!over) return;
            const next = moveLeaf(groups, String(active.id), String(over.id));
            if (next !== groups && change(next))
              fold(closed.filter((id) => 'branch:' + id !== over.id));
          }}
        >
          <div className="wm-tree" key={key}>
            {groups.map((g, index) => (
              <div
                className="wm-arm"
                key={g.id}
                style={
                  { '--ink': palette[index % palette.length] } as CSSProperties
                }
              >
                <BranchTarget id={g.id}>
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
                </BranchTarget>
                {!closed.includes(g.id) && (
                  <div className="wm-leaves">
                    <SortableContext
                      items={g.items}
                      strategy={verticalListSortingStrategy}
                    >
                      {g.items.map((t) => (
                        <SortableLeaf
                          item={t}
                          key={t.id}
                          className={
                            'wm-leaf due-' +
                            deadlineState(t, now) +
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
                            <span className="wm-task-title">
                              {t.name}
                              {t.deadline !== undefined && (
                                <time
                                  dateTime={new Date(t.deadline).toISOString()}
                                >
                                  {t.done
                                    ? 'Đã xong'
                                    : (
                                        {
                                          late: 'Quá hạn',
                                          urgent: 'Sắp hết hạn',
                                          soon: 'Còn ≤ 7 ngày',
                                          safe: 'Hạn',
                                        } as Record<string, string>
                                      )[deadlineState(t, now)]}{' '}
                                  ·{' '}
                                  {new Date(t.deadline).toLocaleDateString(
                                    'vi-VN',
                                    {
                                      day: '2-digit',
                                      month: '2-digit',
                                      year: 'numeric',
                                    },
                                  )}{' '}
                                  · {dateInput(t.deadline).slice(11)}
                                </time>
                              )}
                            </span>
                            {!!t.documents?.length && (
                              <Paperclip
                                size={14}
                                aria-label={
                                  t.documents.length + ' mục đính kèm'
                                }
                              />
                            )}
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
                            <Star
                              size={16}
                              fill={t.star ? '#ffcb66' : 'none'}
                            />
                          </button>
                          {t.light && (
                            <Sprout size={16} aria-label="Việc nhẹ" />
                          )}
                        </SortableLeaf>
                      ))}
                    </SortableContext>
                    {!g.items.length && (
                      <button
                        className="wm-empty"
                        onClick={() => open(false, g)}
                      >
                        + Thêm việc
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </DndContext>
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
        Kéo ⋮⋮ để sắp xếp hoặc thả lên tên nhánh để chuyển việc. Bấm tên việc để
        sửa và lưu tài liệu. Bấm vào khoảng ngày để về tuần này.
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
              autoFocus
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
              <div className="wm-due-edit">
                <label>
                  Hạn chót (tùy chọn)
                  <input
                    type="datetime-local"
                    aria-label="Hạn chót"
                    value={deadline}
                    min="0001-01-01T00:00"
                    max="9999-12-31T23:59"
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </label>
                {deadline && (
                  <button type="button" onClick={() => setDeadline('')}>
                    Bỏ hạn
                  </button>
                )}
              </div>
            )}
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
          {currentItem && currentGroup && (
            <section className="wm-materials">
              <StepMaterials
                inline
                savedTask
                key={currentItem.id}
                documents={currentItem.documents ?? []}
                update={(transform) =>
                  patch(
                    currentGroup,
                    currentGroup.items.map((t) =>
                      t.id === currentItem.id
                        ? { ...t, documents: transform(t.documents ?? []) }
                        : t,
                    ),
                  )
                }
              />
            </section>
          )}
        </dialog>
      )}
    </section>
  );
}
