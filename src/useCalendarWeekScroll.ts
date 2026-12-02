import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { addDays, weekStart } from './planner';

export const CALENDAR_HOUR_WIDTH = 52;
const DAYS_PER_WEEK = 7;
const BUFFER_DAYS = 2 * DAYS_PER_WEEK;
export const WEEK_SCROLL_DAYS = BUFFER_DAYS * 2 + DAYS_PER_WEEK;
const MIN_DAY_WIDTH = 100;

type WeekViewport = {
  date: Date;
  firstWeekday: number;
  start: number;
  first: number;
  renderFrom: number;
  renderUntil: number;
};

function centeredViewport(date: Date, firstWeekday: number): WeekViewport {
  return {
    date,
    firstWeekday,
    start: +addDays(weekStart(date, firstWeekday), -BUFFER_DAYS),
    first: BUFFER_DAYS,
    renderFrom: BUFFER_DAYS,
    renderUntil: BUFFER_DAYS + DAYS_PER_WEEK,
  };
}

export default function useCalendarWeekScroll(
  scroll: RefObject<HTMLDivElement | null>,
  enabled: boolean,
  date: Date,
  firstWeekday: number,
) {
  const [viewport, setViewport] = useState(() =>
    centeredViewport(date, firstWeekday),
  );
  const track = useRef({
    date,
    firstWeekday,
    start: viewport.start,
    left: BUFFER_DAYS,
    width: 0,
  });
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const measure = useCallback((element: HTMLDivElement) => {
    const { date, firstWeekday, start, width } = track.current;
    if (!width) return;
    const left = element.scrollLeft / width;
    track.current.left = left;
    // Allow for fractional column widths and browser rounding of scrollLeft.
    const tolerance = 1 / width;
    const first = Math.max(
      0,
      Math.min(WEEK_SCROLL_DAYS - 1, Math.floor(left + tolerance)),
    );
    const right = left + (element.clientWidth - CALENDAR_HOUR_WIDTH) / width;
    const renderFrom = Math.floor(first / DAYS_PER_WEEK) * DAYS_PER_WEEK;
    const renderUntil = Math.max(
      renderFrom + DAYS_PER_WEEK,
      Math.min(
        WEEK_SCROLL_DAYS,
        Math.ceil((right - tolerance) / DAYS_PER_WEEK) * DAYS_PER_WEEK,
      ),
    );
    setViewport((previous) =>
      previous.date === date &&
      previous.firstWeekday === firstWeekday &&
      previous.start === start &&
      previous.first === first &&
      previous.renderFrom === renderFrom &&
      previous.renderUntil === renderUntil
        ? previous
        : { date, firstWeekday, start, first, renderFrom, renderUntil },
    );
  }, []);

  useLayoutEffect(() => {
    const element = scroll.current;
    if (!enabled || !element) return;
    track.current = {
      date,
      firstWeekday,
      start: centeredViewport(date, firstWeekday).start,
      left: BUFFER_DAYS,
      width: 0,
    };

    const size = () => {
      const width = Math.max(
        MIN_DAY_WIDTH,
        (element.clientWidth - CALENDAR_HOUR_WIDTH) / DAYS_PER_WEEK,
      );
      if (track.current.width !== width)
        element.style.setProperty('--calendar-day-width', `${width}px`);
      track.current.width = width;
      element.scrollLeft = track.current.left * width;
      measure(element);
    };
    // A new scrolling element also needs its column width after returning from Month.
    size();
    const observer = new ResizeObserver(size);
    observer.observe(element);
    return () => {
      observer.disconnect();
      clearTimeout(settleTimer.current);
    };
  }, [date, enabled, firstWeekday, measure, scroll]);

  const onScroll = (element: HTMLDivElement) => {
    const { width, left } = track.current;
    if (!enabled || !width || Math.abs(element.scrollLeft - left * width) < 0.5)
      return;
    measure(element);
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      const current = track.current;
      const week = Math.floor(
        (current.left + 1 / current.width) / DAYS_PER_WEEK,
      );
      const shift = week * DAYS_PER_WEEK - BUFFER_DAYS;
      if (!shift) return;
      // Move the finite track under the same dates after native momentum stops.
      current.start = +addDays(new Date(current.start), shift);
      element.scrollLeft = (current.left - shift) * current.width;
      flushSync(() => measure(element));
    }, 160);
  };

  const visible =
    viewport.date === date && viewport.firstWeekday === firstWeekday
      ? viewport
      : centeredViewport(date, firstWeekday);
  return { ...visible, onScroll };
}
