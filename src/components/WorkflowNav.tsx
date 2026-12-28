import { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  CalendarRange,
  ListChecks,
  Timer,
  Network,
  Mic,
  Layers,
  Settings,
  ChevronDown,
  LayoutGrid,
  Repeat,
  Feather,
  Disc,
} from 'lucide-react';
import './workflow.css';
const main = [
  'Tuần của mình',
  'Lịch',
  'Task',
  'Focus',
  'Life Map',
  'Speak Lab',
  'Flashcard',
];
const tools = ['Thói quen', 'LBD Falcon', 'Vòng quay'];
export const screens = [...main, ...tools, 'Cài đặt'];
const icons = [
  CalendarRange,
  CalendarDays,
  ListChecks,
  Timer,
  Network,
  Mic,
  Layers,
  Repeat,
  Feather,
  Disc,
  Settings,
];
const labels: Record<string, string> = {
  'Life Map': 'Mind Map',
  'Speak Lab': 'Training',
  Flashcard: 'Spaced Repetition',
};
export const label = (id: string) => labels[id] ?? id;
export function resolveScreen(hash: string) {
  const name = decodeURI(hash.slice(1));
  // Preserve bookmarked reports without adding them to the menu.
  if(name==="Tổng quan") return name;
  return screens.find((s) => s === name || label(s) === name) ?? 'Lịch';
}
export function WorkflowNav({
  screen,
  menuOpen,
  navigate,
  pending,
}: {
  screen: string;
  menuOpen: boolean;
  navigate: (s: string) => void;
  pending?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(false), [screen, menuOpen]);
  useEffect(() => {
    if (!open) return;
    function close(e: PointerEvent) {
      if (!group.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  function item(s: string) {
    const Icon = icons[screens.indexOf(s)];
    return (
      <button
        key={s}
        aria-current={s === screen ? 'page' : undefined}
        onClick={() => {
          setOpen(false);
          navigate(s);
        }}
      >
        <Icon size={17} aria-hidden />
        {label(s)}
        {s === 'LBD Falcon' && pending && <span aria-hidden>•</span>}
      </button>
    );
  }
  return (
    <nav
      id="feature-navigation"
      data-open={menuOpen}
      className="app-nav"
      aria-label="Điều hướng chính"
    >
      {main.map(item)}
      <div
        className="workflow-tools"
        ref={group}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            e.stopPropagation();
            setOpen(false);
            group.current?.querySelector('button')?.focus();
          }
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
      >
        <button
          className={tools.includes(screen) ? 'selected-tool' : ''}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <LayoutGrid size={17} aria-hidden />
          <span>
            Chức năng phụ <ChevronDown size={13} aria-hidden />
          </span>
        </button>
        {open && <div className="workflow-list">{tools.map(item)}</div>}
      </div>
      {item('Cài đặt')}
    </nav>
  );
}
