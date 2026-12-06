import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type { Task } from './tasks';

export function useCalendarCelebrations(tasks: Task[]) {
  const previous = useRef(tasks);
  const [pendingCompletions, setPendingCompletions] = useState<string[]>([]);
  useEffect(() => {
    const before = new Map(
      previous.current.map((task) => [task.id, task.completed]),
    );
    previous.current = tasks;
    const completed = new Set(
      tasks.filter((task) => task.completed).map((task) => task.id),
    );
    const newCompletions = [...completed].filter(
      (id) => before.get(id) === false,
    );
    setPendingCompletions((pending) => {
      const remaining = pending.filter((id) => completed.has(id));
      return !newCompletions.length && remaining.length === pending.length
        ? pending
        : [...remaining, ...newCompletions];
    });
  }, [tasks]);
  const acknowledgeCompletion = useCallback(
    (taskId: string) =>
      setPendingCompletions((pending) => pending.filter((id) => id !== taskId)),
    [],
  );
  return { pendingCompletions, acknowledgeCompletion };
}

export function usePageMotion(
  main: RefObject<HTMLElement | null>,
  screen: string,
) {
  const previous = useRef(screen);
  useLayoutEffect(() => {
    if (previous.current === screen) return;
    previous.current = screen;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches || !Element.prototype.animate) return;

    const sections = main.current?.querySelectorAll(
      ':scope > :is(.task-board, .habit-tracker, .focus-unfinished, .focus-workspace, .insights, .planner-settings), :scope > .calendar-screen > .calendar-main',
    );
    // Keep Calendar geometry and the dialog layer outside the page movement.
    const animations = Array.from(sections ?? [], (section) =>
      section.animate([{ opacity: 0.86 }, { opacity: 1 }], {
        id: 'lbd-page-enter',
        duration: 180,
        easing: 'ease-out',
      }),
    );
    const cancel = () => animations.forEach((animation) => animation.cancel());
    preference.addEventListener('change', cancel);
    return () => {
      cancel();
      preference.removeEventListener('change', cancel);
    };
  }, [main, screen]);
}

/** Presentation only: no application state, storage, timers, sound or API access. */
export default function InterfaceFeedback() {
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const animations = new Set<Animation>();
    const frames = new Set<number>();
    const taskFeedback = new WeakMap<HTMLInputElement, Animation>();
    let dragged: HTMLElement | null = null;
    let destination: HTMLElement | null = null;
    const nextFrame = (work: () => void) => {
      const id = requestAnimationFrame(() => {
        frames.delete(id);
        work();
      });
      frames.add(id);
    };
    const animate = (
      element: Element | null,
      keyframes: Keyframe[],
      duration = 180,
    ) => {
      if (!element?.isConnected || preference.matches || !element.animate)
        return;
      const animation = element.animate(keyframes, {
        duration,
        easing: 'cubic-bezier(.2,.8,.2,1)',
      });
      animations.add(animation);
      void animation.finished.then(
        () => animations.delete(animation),
        () => animations.delete(animation),
      );
      return animation;
    };
    const preferenceChanged = () => {
      if (preference.matches)
        for (const animation of animations) animation.cancel();
    };
    const changed = (event: Event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== 'checkbox')
        return;
      taskFeedback.get(input)?.cancel();
      taskFeedback.delete(input);
      // Only a user action can start completion feedback, never a restored record.
      if (!input.checked) return;
      nextFrame(() => {
        // Controlled inputs have settled by this frame. A rejected save does not celebrate.
        if (!input.isConnected || !input.checked) return;
        if (input.closest('.checklist-row'))
          animate(
            input,
            [
              { transform: 'scale(.85)' },
              { transform: 'scale(1.12)', offset: 0.6 },
              { transform: 'scale(1)' },
            ],
            200,
          );
        if (!input.closest('.task-card.task-done') || taskFeedback.has(input))
          return;
        const checkbox = input.closest('.task-checkbox');
        const animation = animate(
          checkbox,
          [
            { boxShadow: '0 0 0 0 #d5ac6490' },
            {
              boxShadow: '0 0 0 3px #d5ac6470, 0 0 10px #d5ac644d',
              offset: 0.35,
            },
            { boxShadow: '0 0 0 6px #d5ac6400, 0 0 14px #d5ac6400' },
          ],
          230,
        );
        if (animation) {
          taskFeedback.set(input, animation);
          const clear = () => {
            if (taskFeedback.get(input) === animation)
              taskFeedback.delete(input);
          };
          void animation.finished.then(clear, clear);
        }
      });
    };
    const habitClicked = (event: MouseEvent) => {
      const cell =
        event.target instanceof Element
          ? event.target.closest('.habit-cell')
          : null;
      if (
        !cell ||
        cell.classList.contains('done') ||
        cell.hasAttribute('disabled')
      )
        return;
      const streak = cell
        .closest('tr')
        ?.querySelector<HTMLElement>('.habit-streak');
      const before = Number(streak?.dataset.streak);
      nextFrame(() => {
        if (!cell.classList.contains('done')) return;
        animate(
          cell.querySelector('svg'),
          [
            { transform: 'scale(.6)', opacity: 0.3 },
            { transform: 'scale(1.12)', opacity: 1, offset: 0.7 },
            { transform: 'scale(1)', opacity: 1 },
          ],
          200,
        );
        if (!streak || !(Number(streak.dataset.streak) > before)) return;
        animate(
          streak.querySelector('[data-head]'),
          [
            { scale: '0.8' },
            { scale: '1.2', boxShadow: '0 0 12px #ffc04d', offset: 0.38 },
            { scale: '1' },
          ],
          520,
        );
        animate(
          streak.querySelector('.habit-streak-rays'),
          [
            { opacity: 0, transform: 'translateY(3px) scale(.65)' },
            { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.32 },
            { opacity: 0, transform: 'translateY(-3px) scale(1.15)' },
          ],
          620,
        );
      });
    };
    const clearDestination = () => {
      if (destination) {
        delete destination.dataset.uiDropTarget;
        destination.style.removeProperty('--ui-drop-y');
      }
      destination = null;
    };
    const endDrag = () => {
      if (dragged) delete dragged.dataset.uiDragSource;
      dragged = null;
      clearDestination();
    };
    const startDrag = (event: DragEvent) => {
      endDrag();
      const source =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('.time-block,.task-card')
          : null;
      if (source?.getAttribute('draggable') === 'true') {
        dragged = source;
        dragged.dataset.uiDragSource = '';
      }
    };
    const over = (event: DragEvent) => {
      if (!dragged) return;
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('.day-column,.quadrant')
          : null;
      if (target !== destination) {
        clearDestination();
        destination = target;
        if (destination) destination.dataset.uiDropTarget = '';
      }
      if (destination?.classList.contains('day-column')) {
        destination.style.setProperty(
          '--ui-drop-y',
          `${event.clientY - destination.getBoundingClientRect().top}px`,
        );
      }
    };
    const left = (event: DragEvent) => {
      if (
        destination &&
        event.target instanceof Node &&
        destination.contains(event.target) &&
        (!(event.relatedTarget instanceof Node) ||
          !destination.contains(event.relatedTarget))
      )
        clearDestination();
    };
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') endDrag();
    };
    preference.addEventListener('change', preferenceChanged);
    document.addEventListener('change', changed, true);
    document.addEventListener('click', habitClicked, true);
    document.addEventListener('dragstart', startDrag, true);
    document.addEventListener('dragover', over, true);
    document.addEventListener('dragleave', left, true);
    document.addEventListener('drop', endDrag, true);
    document.addEventListener('dragend', endDrag, true);
    document.addEventListener('keydown', keyDown, true);
    window.addEventListener('blur', endDrag);
    return () => {
      for (const id of frames) cancelAnimationFrame(id);
      for (const animation of animations) animation.cancel();
      endDrag();
      preference.removeEventListener('change', preferenceChanged);
      document.removeEventListener('change', changed, true);
      document.removeEventListener('click', habitClicked, true);
      document.removeEventListener('dragstart', startDrag, true);
      document.removeEventListener('dragover', over, true);
      document.removeEventListener('dragleave', left, true);
      document.removeEventListener('drop', endDrag, true);
      document.removeEventListener('dragend', endDrag, true);
      document.removeEventListener('keydown', keyDown, true);
      window.removeEventListener('blur', endDrag);
    };
  }, []);
  return null;
}
