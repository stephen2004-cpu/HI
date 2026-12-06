import { expect, test, type Page } from '@playwright/test';
import type { Workspace } from '../src/workspace';
import {
  habitScopeFixture,
  now,
  name,
  selectedDate,
  laterDate,
  protectedDate,
  privateDate,
} from './habit-scope-fixture';

async function setup(page: Page) {
  await page.clock.setSystemTime(now);
  await page.goto('/#Lịch');
  const workspace = habitScopeFixture();
  await page.evaluate((data) => {
    for (const [key, value] of Object.entries(data))
      localStorage.setItem(`lbd-focus-v2-${key}`, JSON.stringify(value));
  }, workspace);
  await page.reload();
  await page.getByLabel('Chế độ lịch').selectOption('day');
  await expect(
    page.getByRole('button', { name: `Time Block ${name}`, exact: true }),
  ).toBeVisible();
}

const records = (page: Page) =>
  page.evaluate(() => ({
    habits: JSON.parse(localStorage.getItem('lbd-focus-v2-habits')!),
    tasks: JSON.parse(localStorage.getItem('lbd-focus-v2-tasks')!),
    planner: JSON.parse(localStorage.getItem('lbd-focus-v2-planner')!),
    timer: localStorage.getItem('lbd-focus-v2-timer'),
  })) as Promise<
    Pick<Workspace, 'habits' | 'tasks' | 'planner'> & { timer: string | null }
  >;

test('Calendar asks before saving one habit block or sharing its hour with later occurrences', async ({
  page,
}) => {
  test.slow();
  await setup(page);
  const edit = page.getByRole('button', {
    name: `Sửa lịch ${name}`,
    exact: true,
  });
  const dialog = page.getByRole('dialog');
  const choice = dialog.getByRole('group', {
    name: 'Phạm vi đổi giờ thói quen',
  });
  const block = (data: Awaited<ReturnType<typeof records>>, date: string) =>
    data.planner.blocks.find((b) => b.habitDate === date)!;
  const stage = async (start: string, end: string) => {
    await edit.click();
    await dialog
      .getByLabel('Bắt đầu', { exact: true })
      .fill(`${selectedDate}T${start}`);
    await dialog
      .getByLabel('Kết thúc', { exact: true })
      .fill(`${selectedDate}T${end}`);
    await dialog
      .getByRole('button', { name: 'Lưu Time Block', exact: true })
      .click();
    await expect(choice).toBeVisible();
  };
  const original = await records(page);
  await stage('10:00', '10:45');
  expect(await records(page)).toEqual(original);
  await choice.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(choice).toBeHidden();
  await dialog
    .getByRole('button', { name: 'Lưu Time Block', exact: true })
    .click();
  await choice
    .getByRole('button', { name: 'Chỉ lần này', exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  const single = await records(page);
  expect(block(single, selectedDate)).toMatchObject({
    start: +new Date(`${selectedDate}T10:00`),
    habitOverride: true,
  });
  expect(block(single, laterDate)).toEqual(block(original, laterDate));
  expect(single.habits).toEqual(original.habits);

  await stage('11:00', '11:55');
  await page.evaluate(() => {
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'lbd-focus-v2-habits') {
        Storage.prototype.setItem = originalSet;
        throw new DOMException('test quota', 'QuotaExceededError');
      }
      originalSet.call(this, key, value);
    };
  });
  const apply = choice.getByRole('button', {
    name: 'Áp dụng cho các lần sau',
    exact: true,
  });
  await apply.click();
  await expect(choice.getByRole('alert')).toContainText('Không lưu được lịch');
  expect(await records(page)).toEqual(single);
  await apply.click();
  await expect(dialog).toHaveCount(0);
  const shared = await records(page);
  expect(block(shared, selectedDate).start).toBe(
    +new Date(`${selectedDate}T11:00`),
  );
  expect(block(shared, laterDate)).toMatchObject({
    start: +new Date(`${laterDate}T11:00`),
    end: +new Date(`${laterDate}T11:55`),
  });
  expect(block(shared, protectedDate)).toEqual(block(original, protectedDate));
  expect(block(shared, privateDate)).toEqual(block(original, privateDate));
  expect(shared.habits.habits[0].logs).toEqual(original.habits.habits[0].logs);
  expect(shared.timer).toBe(original.timer);
  await page.reload();
  await expect(
    page
      .getByRole('button', { name: `Time Block ${name}`, exact: true })
      .filter({ hasText: '11:00 – 11:55' })
      .first(),
  ).toBeVisible();
});

test('Focus shares habit Checklist content with future dates while keeping private progress', async ({
  page,
}) => {
  test.slow();
  await setup(page);
  await page
    .getByRole('button', { name: `Time Block ${name}`, exact: true })
    .click();
  const choice = page.getByRole('group', { name: 'Phạm vi lưu Checklist' });
  const first = page.getByLabel('Nội dung bước 1', { exact: true });
  const second = page.getByLabel('Nội dung bước 2', { exact: true });
  const task = (data: Awaited<ReturnType<typeof records>>, date: string) =>
    data.tasks.tasks.find((t) => t.habitDate === date)!;

  const original = await records(page);
  await first.fill('Chuẩn bị riêng');
  await expect(choice).toBeVisible();
  expect(await records(page)).toEqual(original);
  await choice
    .getByRole('button', { name: 'Chỉ lần này', exact: true })
    .click();
  const single = await records(page);
  expect(task(single, selectedDate).checklist?.[0].text).toBe('Chuẩn bị riêng');
  expect(task(single, laterDate)).toEqual(task(original, laterDate));
  expect(single.habits).toEqual(original.habits);

  await page.getByLabel('Hoàn thành bước 1', { exact: true }).check();
  await expect(choice).toBeHidden();
  await second.fill('Nói theo dàn ý');
  await choice
    .getByRole('button', { name: 'Áp dụng cho các lần sau', exact: true })
    .click();
  await expect(choice).toBeHidden();
  const shared = await records(page);
  expect(task(shared, selectedDate).checklist?.[0].done).toBe(true);
  expect(task(shared, laterDate).checklist).toEqual([
    { id: 'a', text: 'Chuẩn bị riêng', done: false },
    { id: 'b', text: 'Nói theo dàn ý', done: false },
  ]);
  expect(task(shared, protectedDate)).toEqual(task(original, protectedDate));
  expect(task(shared, privateDate)).toEqual(task(original, privateDate));
  expect(shared.planner).toEqual(original.planner);
  expect(shared.habits.habits[0].logs).toEqual(original.habits.habits[0].logs);
  await page.reload();
  await expect(second).toHaveValue('Nói theo dàn ý');
  await expect(
    page.getByLabel('Hoàn thành bước 1', { exact: true }),
  ).toBeChecked();
});
