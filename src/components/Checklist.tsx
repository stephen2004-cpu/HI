import { RewardContext } from './Celebration';
import { useContext } from 'react';
import { useRef, useState, useEffect } from 'react';
import {
  ChevronRight,
  ChevronDown,
  CircleCheck,
  Ellipsis,
  ListTodo,
  GripVertical,
  Trash2,
  Plus,
} from 'lucide-react';
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { checklistEdit, type Task } from '../tasks';
import {
  checklistProgress,
  reorderChecklist,
  type ChecklistStep,
  type StepDocument,
} from '../checklist';
import { arrayMove } from '@dnd-kit/sortable';
import './groups.css';
import StepMaterials from './StepMaterials';
type ChecklistTask = Omit<Task, 'id'> & { id?: string };
function Step({
  step,
  index,
  reduced,
  patch,
  remove,
  documents,
  savedTask,
  draftOnly,
  move,
}: {
  step: ChecklistStep;
  index: number;
  reduced: boolean;
  savedTask: boolean;
  draftOnly: boolean;
  move: (delta: number) => void;
  patch: (patch: Partial<ChecklistStep>) => void;
  remove: () => void;
  documents: (update: (docs: StepDocument[]) => StepDocument[]) => boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: step.id,
    transition: reduced ? null : { duration: 180, easing: 'ease' },
  });
  return (
    <div
      ref={setNodeRef}
      className={`checklist-step ${isDragging ? 'checklist-dragging' : ''}`}
      data-step-id={step.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="checklist-row">
        <button
          type="button"
          className="checklist-grip"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          onTouchStartCapture={(e) =>
            e.currentTarget.focus({ preventScroll: true })
          }
          aria-label={`Kéo sắp xếp bước ${index + 1}`}
          onKeyDownCapture={(e) => {
            if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
              e.preventDefault();
              e.stopPropagation();
              move(e.key === 'ArrowUp' ? -1 : 1);
            }
          }}
          title="Kéo để sắp xếp. Bàn phím: Alt + mũi tên lên/xuống; hoặc Space, mũi tên, Space. Esc để hủy."
        >
          <GripVertical size={17} aria-hidden="true" />
        </button>
        <input
          type="checkbox"
          aria-label={`Hoàn thành bước ${index + 1}`}
          checked={step.done}
          onChange={(e) => patch({ done: e.target.checked })}
        />
        <input
          aria-label={`Nội dung bước ${index + 1}`}
          value={step.text}
          maxLength={500}
          onChange={(e) => patch({ text: e.target.value })}
        />
        <button
          type="button"
          aria-label={`Xóa bước ${index + 1}`}
          onClick={remove}
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>
      <StepMaterials
        documents={step.documents ?? []}
        update={documents}
        savedTask={savedTask}
        draftOnly={draftOnly}
      />
    </div>
  );
}
type Group = NonNullable<ChecklistStep['group']>;
function Heading({
  id,
  name,
  closed,
  count,
  total,
  toggle,
  action,
}: {
  id: string;
  name: string;
  closed: boolean;
  count: number;
  total: number;
  toggle: () => void;
  action: (kind: string) => void;
}) {
  const { setNodeRef, attributes, listeners, isOver } = useSortable({ id });
  const [menu, setMenu] = useState(false);
  return (
    <div
      ref={setNodeRef}
      className={'work-heading' + (isOver ? ' targeted' : '')}
    >
      <button
        type="button"
        className="checklist-grip"
        aria-label={'Kéo đầu việc ' + name}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={15} />
      </button>
      <button
        type="button"
        className="work-title"
        aria-expanded={!closed}
        onClick={toggle}
      >
        {closed ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
        <strong>{name}</strong>
        {count === total && <CircleCheck color="#97d88c" size={18} />}
        <small>
          {count}/{total}
        </small>
      </button>
      <div
        className="work-actions"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setMenu(false);
        }}
      >
        <button
          type="button"
          aria-label={'Tùy chọn ' + name}
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          <Ellipsis size={19} />
        </button>
        {menu && (
          <div>
            {['Đổi tên', 'Nhân bản', 'Xóa đầu việc'].map((label) => (
              <button
                type="button"
                key={label}
                onClick={() => {
                  setMenu(false);
                  action(label);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
export default function Checklist({
  task,
  change,
  draftOnly = false,
}: {
  task: ChecklistTask;
  draftOnly?: boolean;
  change: (patch: Partial<Task>, persist?: boolean) => boolean | void;
}) {
  const celebrate = useContext(RewardContext);
  const steps = task.checklist ?? [];
  const { done, total } = checklistProgress(steps);
  const latest = useRef({ steps, change, task });
  latest.current = { steps, change, task };
  const [error, setError] = useState('');
  const [moveNotice, setMoveNotice] = useState('');
  const [reduced, setReduced] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      scrollBehavior: 'auto',
    }),
  );
  const save = (next: ChecklistStep[], persist = false) => {
    const ok =
      latest.current.change(
        checklistEdit(latest.current.task, next),
        persist,
      ) !== false;
    setError(
      ok
        ? ''
        : 'Không lưu được Checklist. Thứ tự và nội dung trước đó vẫn được giữ.',
    );
    return ok;
  };
  const updateStep = (
    id: string,
    update: (s: ChecklistStep) => ChecklistStep,
    persist = false,
  ) => {
    if (!latest.current.steps.some((s) => s.id === id)) return false;
    return save(
      latest.current.steps.map((s) => (s.id === id ? update(s) : s)),
      persist,
    );
  };
  const groups = Array.from(new Set(steps.map((s) => s.group?.id ?? ''))).map(
    (id) => {
      const items = steps.filter((s) => (s.group?.id ?? '') === id);
      return {
        id,
        items,
        name: items[0].group?.name ?? 'Chưa phân loại',
        key: 'group:' + id,
      };
    },
  );
  const storageKey = 'lbd:collapsed:' + task.id;
  const [hidden, setHidden] = useState<string[]>([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      setHidden(task.id && Array.isArray(saved) ? saved : []);
    } catch {
      setHidden([]);
    }
  }, [storageKey]);
  function collapse(ids: string[]) {
    setHidden(ids);
    if (task.id)
      try {
        localStorage.setItem(storageKey, JSON.stringify(ids));
      } catch {}
  }
  const anyOpen = groups.some((g) => !hidden.includes(g.id));
  const add = (group?: Group) => {
    const at = steps.map((s) => s.group?.id).lastIndexOf(group?.id);
    const next = [...steps];
    next.splice(at < 0 ? steps.length : at + 1, 0, {
      id: crypto.randomUUID(),
      text: '',
      done: false,
      group,
    });
    save(next);
  };
  function named(name = '') {
    const value = window.prompt('Tên đầu việc', name)?.trim().slice(0, 120);
    return value || null;
  }
  function move(from: string, to: string) {
    const source = groups.find(
      (g) => g.key === from || g.items.some((s) => s.id === from),
    );
    const target = groups.find(
      (g) => g.key === to || g.items.some((s) => s.id === to),
    );
    if (!source || !target) return;
    if (source.key === from) {
      if (source !== target)
        save(
          arrayMove(
            groups,
            groups.indexOf(source),
            groups.indexOf(target),
          ).flatMap((g) => g.items),
          true,
        );
    } else if (source === target) {
      return save(
        reorderChecklist(
          steps,
          from,
          to === target.key ? target.items[0].id : to,
        ),
        true,
      );
    } else {
      const item = steps.find((s) => s.id === from)!;
      const next = steps.filter((s) => s !== item);
      next.splice(
        to === target.key
          ? next.indexOf(target.items.at(-1)!) + 1
          : next.findIndex((s) => s.id === to),
        0,
        { ...item, group: target.items[0].group },
      );
      if (!save(next, true)) return false;
      collapse(hidden.filter((id) => id !== target.id));
      return true;
    }
  }
  return (
    <fieldset className="checklist">
      <legend>
        <span className="checklist-title">
          <span className="workspace-icon">
            <ListTodo size={20} />
          </span>
          Đầu việc
        </span>
      </legend>
      <div className="work-tools">
        <button
          type="button"
          onClick={() => {
            const name = named();
            if (name) add({ id: crypto.randomUUID(), name });
          }}
        >
          <Plus size={16} /> Thêm đầu việc
        </button>
        {groups.length > 0 && (
          <button
            type="button"
            onClick={() => collapse(anyOpen ? groups.map((g) => g.id) : [])}
          >
            {anyOpen ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}
          </button>
        )}
      </div>
      <div className="checklist-progress">
        <span>
          {done}/{total} hoàn thành
        </span>
        <progress
          aria-label="Tiến độ checklist"
          value={done}
          max={total || 1}
        />
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              'Nhấn Space hoặc Enter để nhấc bước. Dùng mũi tên lên xuống để di chuyển. Nhấn Space hoặc Enter để lưu; Escape để hủy. Hoặc dùng Alt cộng mũi tên lên/xuống để chuyển một vị trí và lưu ngay.',
          },
          announcements: {
            onDragStart: () => 'Đã nhấc bước. Dùng mũi tên để đổi vị trí.',
            onDragOver: ({ over }) =>
              over
                ? `Vị trí ${latest.current.steps.findIndex((s) => s.id === over.id) + 1}.`
                : 'Ngoài danh sách.',
            onDragEnd: ({ over }) =>
              over
                ? 'Đã thả bước; kiểm tra thông báo nếu lưu thất bại.'
                : 'Đã hủy sắp xếp.',
            onDragCancel: () => 'Đã hủy; giữ nguyên thứ tự.',
          },
        }}
        onDragEnd={({ active, over }) => {
          if (over && active.id !== over.id)
            move(String(active.id), String(over.id));
        }}
      >
        <SortableContext items={groups.map((g) => g.key)}>
          {groups.map((g) => {
            const closed = hidden.includes(g.id);
            const group = g.items[0].group;
            return (
              <section
                className={'work-group' + (closed ? '' : ' expanded')}
                key={g.key}
              >
                <Heading
                  {...{
                    id: g.key,
                    name: g.name,
                    closed,
                    count: checklistProgress(g.items).done,
                    total: g.items.length,
                  }}
                  toggle={() =>
                    collapse(
                      closed
                        ? hidden.filter((id) => id !== g.id)
                        : [...hidden, g.id],
                    )
                  }
                  action={(kind) => {
                    if (kind === 'Xóa đầu việc') {
                      if (
                        confirm(
                          'Xóa “' +
                            g.name +
                            '” và toàn bộ ' +
                            g.items.length +
                            ' bước bên trong?',
                        )
                      )
                        save(steps.filter((s) => !g.items.includes(s)));
                    } else if (kind === 'Nhân bản') {
                      const copy = {
                        id: crypto.randomUUID(),
                        name: g.name + ' (bản sao)',
                      };
                      save([
                        ...steps,
                        ...g.items.map((s) => ({
                          ...s,
                          id: crypto.randomUUID(),
                          group: copy,
                          done: false,
                          documents: s.documents?.map((d) => ({
                            ...d,
                            id: crypto.randomUUID(),
                          })),
                        })),
                      ]);
                    } else {
                      const name = named(g.name);
                      if (name) {
                        const renamed = {
                          id: g.id || crypto.randomUUID(),
                          name,
                        };
                        save(
                          steps.map((s) =>
                            g.items.includes(s) ? { ...s, group: renamed } : s,
                          ),
                        );
                      }
                    }
                  }}
                />
                <div hidden={closed} className="work-body">
                  <SortableContext
                    items={closed ? [] : g.items.map((s) => s.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {g.items.map((step) => {
                      const index = steps.indexOf(step);
                      return (
                        <Step
                          key={step.id}
                          step={step}
                          index={index}
                          reduced={reduced}
                          savedTask={!!task.id}
                          draftOnly={draftOnly}
                          move={(delta) => {
                            const index = latest.current.steps.findIndex(
                              (s) => s.id === step.id,
                            );
                            const next = latest.current.steps[index + delta];
                            if (next && move(step.id, next.id)) {
                              setMoveNotice(
                                `Đã chuyển bước sang vị trí ${index + delta + 1}.`,
                              );
                            }
                          }}
                          patch={(patch) => {
                            const saved = updateStep(step.id, (s) => ({
                              ...s,
                              ...patch,
                            }));
                            if (saved && patch.done && !step.done) {
                              celebrate({
                                id: crypto.randomUUID(),
                                step: done + 1,
                                total,
                              });
                            }
                          }}
                          remove={() => {
                            if (
                              !group ||
                              g.items.length > 1 ||
                              confirm(
                                'Xóa bước cuối cùng sẽ xóa cả đầu việc “' +
                                  g.name +
                                  '”. Tiếp tục?',
                              )
                            )
                              save(
                                latest.current.steps.filter(
                                  (s) => s.id !== step.id,
                                ),
                              );
                          }}
                          documents={(update) =>
                            updateStep(
                              step.id,
                              (s) => ({
                                ...s,
                                documents: update(s.documents ?? []),
                              }),
                              true,
                            )
                          }
                        />
                      );
                    })}
                  </SortableContext>
                  <button
                    type="button"
                    className="work-add"
                    onClick={() => add(group)}
                  >
                    <Plus size={16} />
                    Thêm bước
                  </button>
                </div>
              </section>
            );
          })}
        </SortableContext>
      </DndContext>
      {error && <p role="alert">{error}</p>}
      <span className="checklist-sr-status" role="status">
        {moveNotice}
      </span>
      {!steps.length && (
        <button type="button" className="button outline" onClick={() => add()}>
          <Plus size={16} />
          Thêm bước
        </button>
      )}
    </fieldset>
  );
}
