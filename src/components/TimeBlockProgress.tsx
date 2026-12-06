import { Check } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { checklistProgress } from '../checklist';
import type { Task } from '../tasks';

export default function TimeBlockProgress({
  task,
  pending,
  acknowledge,
  showBadge,
}: {
  task: Task;
  pending: boolean;
  acknowledge: (taskId: string) => void;
  showBadge: boolean;
}) {
  const { done, total } = checklistProgress(task.checklist);
  const percent = task.completed ? 100 : (done / Math.max(1, total)) * 100;
  const svg = useRef<SVGSVGElement>(null);
  const [outline, setOutline] = useState('');
  const [celebrating, setCelebrating] = useState(false);

  useLayoutEffect(() => {
    const element = svg.current!;
    const measure = (width: number, height: number) => {
      if (width < 4 || height < 4) return;
      const edge = 2,
        right = width - edge,
        bottom = height - edge,
        radius = Math.max(0, Math.min(7, width / 2 - edge, height / 2 - edge)),
        topCenter = width / 2;
      // The inset outline starts halfway along the top edge and runs clockwise.
      setOutline(
        `M ${topCenter} ${edge} H ${right - radius} Q ${right} ${edge} ${right} ${edge + radius} V ${bottom - radius} Q ${right} ${bottom} ${right - radius} ${bottom} H ${edge + radius} Q ${edge} ${bottom} ${edge} ${bottom - radius} V ${edge + radius} Q ${edge} ${edge} ${edge + radius} ${edge} Z`,
      );
    };
    const bounds = element.getBoundingClientRect();
    measure(bounds.width, bounds.height);
    const observer = new ResizeObserver(([entry]) =>
      measure(entry.contentRect.width, entry.contentRect.height),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!pending || !task.completed) return;
    const block = svg.current!.parentElement!;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        setCelebrating(true);
      acknowledge(task.id);
    });
    observer.observe(block);
    return () => observer.disconnect();
  }, [task.id, task.completed, pending, acknowledge]);

  useEffect(() => {
    if (!celebrating) return;
    const finish = setTimeout(() => setCelebrating(false), 800);
    return () => clearTimeout(finish);
  }, [celebrating]);

  return (
    <>
      <svg
        ref={svg}
        className="block-progress-outline"
        aria-hidden="true"
        data-progress={percent}
      >
        <path d={outline} className="block-progress-track" />
        <path
          d={outline}
          pathLength={100}
          strokeDasharray="100 100"
          strokeDashoffset={100 - percent}
          className="block-progress-fill"
        />
      </svg>
      {showBadge && task.completed && (
        <span
          className={`block-completion-badge${celebrating ? ' is-celebrating' : ''}`}
          aria-hidden="true"
        >
          <span className="block-completion-percent">100%</span>
          <span className="block-completion-rays left" />
          <span className="block-completion-rays right" />
          <span className="block-completion-check">
            <Check strokeWidth={3} />
          </span>
        </span>
      )}
      {celebrating && task.completed && (
        <span className="block-completion-effect" aria-hidden="true">
          <span className="block-completion-sweep" />
        </span>
      )}
    </>
  );
}

export function TimeBlockProgressStatus({
  task,
  showCompletionLabel = false,
}: {
  task?: Task;
  showCompletionLabel?: boolean;
}) {
  const { done, total } = checklistProgress(task?.checklist);
  const showCompleted = showCompletionLabel && task?.completed;
  if (!total && !showCompleted) return null;
  return (
    <span className="block-progress-status">
      {showCompleted && (
        <span className="block-completed-label">
          <span aria-hidden="true">✓</span> Đã hoàn thành
        </span>
      )}
      {total > 0 && (
        <span className="block-step-progress">
          {done}/{total} bước
        </span>
      )}
    </span>
  );
}
