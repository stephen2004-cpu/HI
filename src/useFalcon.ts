import { useEffect, useState } from 'react';
import { collect, stage, validFalcon, type Falcon } from './falcon';
import { loadPlanner, weekStart, type Planner } from './planner';
import { localDate, type Habit } from './habits';
import type { Task } from './tasks';
import {
  record,
  remaining,
  current,
  type Run,
  type RecordEntry,
} from './engine';

export function useFalcon(
  planner: Planner,
  save: (p: Planner) => boolean,
  tasks: Task[],
  habits: Habit[],
  history: RecordEntry[],
  run: Run | null,
) {
  const running = !!run;
  const game = planner.preferences.falcon;
  const elapsed =
    game &&
    game.mode !== 'Tắt' &&
    run?.measured &&
    run.focusRunId &&
    current(run).kind === 'study'
      ? current(run).seconds * 1000 - remaining(run, Date.now())
      : 0;
  const paidMs =
    run && elapsed > 0
      ? (game?.log.find(
          (e) =>
            e.liveMs !== undefined &&
            e.id ===
              'f:' + run.focusRunId + ':' + run.index + ':' + run.started,
        )?.liveMs ?? 0)
      : 0;
  const minute = Math.floor(
    (elapsed - paidMs + (game?.minuteRemainder ?? 0)) / 60000,
  );
  const welcomeReady = elapsed >= 600000;

  const now = new Date(),
    today = localDate(now),
    week = localDate(weekStart(now, planner.preferences.weekStart));
  const groups = planner.preferences.weeks?.[week];
  const activity = {
    tasks,
    habits,
    history,
    today,
    week,
    items: groups?.flatMap((g) => g.items) ?? [],
  };
  const [toast, show] = useState('');
  const [error, setError] = useState(false);
  function write(next: Falcon) {
    const latest = loadPlanner();
    const ok =
      !latest.error &&
      validFalcon(next) &&
      JSON.stringify(latest.data.preferences.falcon) === JSON.stringify(game) &&
      save({
        ...latest.data,
        preferences: { ...latest.data.preferences, falcon: next },
      });
    setError(!ok);
    return ok;
  }
  useEffect(() => {
    if (!game || game.mode === 'Tắt') return;
    const at = Date.now();
    const live =
      run && elapsed > 0
        ? record(
            run,
            Math.min(at, run.status === 'paused' ? at : run.deadline),
            'stopped',
          )
        : undefined;
    const next = collect(game, activity, at, live);
    if (
      next !== game &&
      write(next) &&
      !running &&
      game.mode !== 'Yên tĩnh' &&
      next.total > game.total
    ) {
      show(
        '+' +
          (next.total - game.total) +
          ' EXP  ·  +' +
          (next.coins - game.coins) +
          ' xu',
      );
    }
  }, [
    game,
    tasks,
    habits,
    history,
    today,
    week,
    groups,
    minute,
    welcomeReady,
    run?.status,
    run?.started,
  ]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => show(''), 1500);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  return {
    game,
    write,
    activity,
    error,
    toast: running ? '' : toast,
    pending: game && stage(game) > game.seen,
  };
}
