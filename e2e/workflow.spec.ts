import { seriesFixture } from './task-series-fixture';
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
test('workflow menu and calendar cleanup require a matching backup and preserve habits', async ({
  page,
  isMobile,
}) => {
  test.setTimeout(90000);
  await page.goto('/#Lịch');
  await page.evaluate(() => {
    const task = {
      id: 'test',
      title: 'Đọc sách',
      notes: '',
      color: '',
      completed: true,
      group: 'do',
    };
    const habit = {
      ...task,
      id: 'habit:h:2026-01-01',
      habitId: 'h',
      title: 'Habit',
    };
    const block = {
      id: 'block',
      taskId: 'test',
      title: 'Đọc sách',
      color: '',
      start: 1767247200000,
      end: 1767250800000,
    };
    localStorage.setItem(
      'lbd-focus-v2-tasks',
      JSON.stringify({ version: 1, tasks: [habit, task] }),
    );
    localStorage.setItem(
      'lbd-focus-v2-planner',
      JSON.stringify({
        version: 1,
        preferences: { weekStart: 1, blockMinutes: 60 },
        blocks: [
          block,
          {
            ...block,
            id: 'habit-block:h:2026-01-01',
            recurringHabitId: 'h',
            taskId: habit.id,
          },
        ],
      }),
    );
  });
  await page.reload();
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  if (isMobile) await button('Mở menu').click();
  const nav = page.locator('#feature-navigation');
  await expect(nav.getByRole('button')).toHaveText([
    'Tuần của mình',
    'Lịch',
    'Task',
    'Focus',
    'Mind Map',
    'Training',
    'Spaced Repetition',
    'Chức năng phụ',
    'Cài đặt',
  ]);
  await button('Chức năng phụ').click();
  await expect(nav.getByText('Thói quen')).toBeVisible();
  await button('Chức năng phụ').click();
  if (isMobile) await button('Đóng menu').click();
  await page.getByLabel('Tùy chọn lịch').click();
  await button('Dọn sạch lịch').click();
  const confirm = button('Xác nhận dọn sạch');
  await expect(confirm).toBeDisabled();
  const input = page.locator('.calendar-removal input');
  await input.setInputFiles({
    name: 'wrong.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  });
  await expect(page.locator('.calendar-removal [role=alert]')).toBeVisible();
  await expect(confirm).toBeDisabled();
  const downloading = page.waitForEvent('download');
  await button('1. Tải bản sao lưu JSON').click();
  const file = await downloading;
  const raw = await readFile(await file.path());
  expect(JSON.parse(raw.toString()).data.tasks.tasks.length).toBe(2);
  await input.setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: raw,
  });
  await confirm.click();
  await expect(confirm).toHaveCount(0);
  await page.reload();
  const left = await page.evaluate(() => [
    JSON.parse(localStorage.getItem('lbd-focus-v2-tasks')!).tasks.map(
      (t: { id: string }) => t.id,
    ),
    JSON.parse(localStorage.getItem('lbd-focus-v2-planner')!).blocks.map(
      (b: { id: string }) => b.id,
    ),
  ]);
  expect(left).toEqual([['habit:h:2026-01-01'], ['habit-block:h:2026-01-01']]);
});

for (const [choice, expected] of [
  ['Chỉ lần này', ['2026-11-14', '2026-11-16', '2026-11-17', '2026-11-18']],
  ['Lần này và các lần sau', ['2026-11-14']],
  ['Toàn bộ chuỗi lặp', []],
] as const)
  test(
    'Calendar preserves Focus records when removing ' + choice,
    async ({ page }) => {
      test.setTimeout(60000);
      await page.clock.setSystemTime(new Date(2026, 10, 15, 6));
      const { workspace } = seriesFixture();
      await page.addInitScript((w) => {
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        for (const [k, v] of Object.entries(w))
          localStorage.setItem('lbd-focus-v2-' + k, JSON.stringify(v));
      }, workspace);
      await page.goto('/#Lịch');
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              JSON.parse(localStorage.getItem('lbd-focus-v2-timer')!).snapshot
                .history,
          ),
        )
        .toEqual(workspace.timer.snapshot.history);
      await page.getByLabel('Chế độ lịch').selectOption('day');
      await page.getByRole('button', { name: 'Sửa lịch Ăn sáng' }).click();
      await page.getByText('Xóa Task lặp và lịch', { exact: true }).click();
      const modal = page.locator('.calendar-removal');
      await expect(modal.getByText('Chỉ lần này')).toBeVisible();
      await expect(modal.getByText('Toàn bộ chuỗi lặp')).toBeVisible();
      await modal.getByText(choice).click();
      await modal.getByText('Xác nhận xóa', { exact: true }).click();
      await expect(modal).toHaveCount(0);
      await page.reload();
      const left = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('lbd-focus-v2-tasks')!)
          .tasks.filter((t: any) => !t.deletedAt && t.repeatSeriesId)
          .map((t: any) => t.repeatDate),
      );
      expect(left.sort()).toEqual(expected);
      expect(
        await page.evaluate(
          () =>
            JSON.parse(localStorage.getItem('lbd-focus-v2-timer')!).snapshot
              .history,
        ),
      ).toEqual(workspace.timer.snapshot.history);
    },
  );
