import type { Page } from '@playwright/test';
import type { RecordEntry } from '../src/engine';

export function savedHistory(page: Page): Promise<RecordEntry[]> {
  return page.evaluate(() => {
    const saved = localStorage.getItem('lbd-focus-v2-timer');
    return saved ? JSON.parse(saved).snapshot.history : [];
  });
}
