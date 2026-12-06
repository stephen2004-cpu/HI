import { test, expect, type Page } from '@playwright/test';
import { seriesFixture } from './task-series-fixture';
const card = (p: Page, date: string) =>
  p
    .locator('.task-card')
    .filter({ has: p.locator('.task-repeat-badge', { hasText: date }) });
async function setup(p: Page) {
  await p.clock.setSystemTime(new Date(2026, 10, 14, 6));
  await p.goto('/#Task');
  const { workspace } = seriesFixture();
  await p.evaluate((w) => {
    for (const [key, value] of Object.entries(w))
      localStorage.setItem(`lbd-focus-v2-${key}`, JSON.stringify(value));
  }, workspace);
  await p.reload();
  await p.getByRole('button', { name: 'Tháng', exact: true }).click();
  await expect(p.locator('.task-repeat-badge')).toHaveCount(5);
}
const raw = (p: Page) =>
  p.evaluate(() => ({
    tasks: JSON.parse(localStorage.getItem('lbd-focus-v2-tasks')!).tasks,
    planner: JSON.parse(localStorage.getItem('lbd-focus-v2-planner')!),
    timer: localStorage.getItem('lbd-focus-v2-timer'),
  }));
test('scope prompt defers mutations; all-series metadata edits preserve private progress and future behavior', async ({
  page,
}, info) => {
  await setup(page);
  const before = await raw(page);
  await card(page, '2026-11-14')
    .getByRole('button', { name: 'Sửa', exact: true })
    .click();
  await page.getByLabel('Tên công việc', { exact: true }).fill('Bữa sáng');
  await page.getByRole('button', { name: 'Lưu Task', exact: true }).click();
  const choice = page.getByRole('group', { name: 'Phạm vi lưu Task lặp' });
  await expect(choice).toBeVisible();
  expect(await raw(page)).toEqual(before);
  await choice.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(page.getByLabel('Tên công việc', { exact: true })).toHaveValue(
    'Bữa sáng',
  );
  expect(await raw(page)).toEqual(before);
  await page.getByRole('button', { name: 'Lưu Task', exact: true }).click();
  if (info.project.name === 'mobile') {
    await choice.scrollIntoViewIfNeeded();
    await page.screenshot({ path: '/tmp/lbd-task-series-scope-mobile.png' });
  }
  await choice
    .getByRole('button', { name: 'Toàn bộ chuỗi lặp', exact: true })
    .click();
  const after = await raw(page);
  const repeats = after.tasks.filter((t: any) => t.repeatSeriesId);
  expect(repeats).toHaveLength(5);
  expect(repeats.every((t: any) => t.title === 'Bữa sáng')).toBe(true);
  expect(repeats.find((t: any) => t.repeatDate === '2026-11-15')).toMatchObject(
    {
      completed: true,
      notes: 'Ghi chú riêng',
      checklist: [{ id: 'step', text: 'Chuẩn bị', done: true }],
    },
  );
  expect(after.timer).toEqual(before.timer);
  expect(after.tasks.find((t: any) => t.id === 'independent')).toEqual(
    before.tasks.find((t: any) => t.id === 'independent'),
  );
  expect(after.planner.blocks.map(({ title: _title, ...b }: any) => b)).toEqual(
    before.planner.blocks.map(({ title: _title, ...b }: any) => b),
  );
  expect(
    after.planner.blocks
      .filter((b: any) => b.taskId !== repeats.find((t: any) => t.completed).id)
      .every((b: any) => b.title === 'Bữa sáng'),
  ).toBe(true);
  await card(page, '2026-11-14')
    .getByLabel('Nhóm của Bữa sáng')
    .selectOption('schedule');
  const group = page.getByRole('group', {
    name: 'Phạm vi chuyển nhóm Task lặp',
  });
  expect(
    (await raw(page)).tasks.find((t: any) => t.id === 'breakfast').group,
  ).toBe('eliminate');
  await group
    .getByRole('button', { name: 'Toàn bộ chuỗi lặp', exact: true })
    .click();
  expect(
    (await raw(page)).tasks
      .filter((t: any) => t.repeatSeriesId)
      .every((t: any) => t.group === 'schedule'),
  ).toBe(true);
  await page.reload();
  await page.getByRole('button', { name: 'Tháng', exact: true }).click();
  await expect(page.locator('.task-repeat-badge')).toHaveCount(5);
  await expect(card(page, '2026-11-15').getByRole('checkbox')).toBeChecked();
});

test('Calendar priority changes can apply to one occurrence or the whole series', async ({
  page,
}) => {
  await setup(page);
  await page.goto('/#Lịch');
  await page.getByLabel('Chế độ lịch').selectOption('day');
  const edit = page.getByRole('button', {
    name: 'Sửa lịch Ăn sáng',
    exact: true,
  });
  const dialog = page.getByRole('dialog');
  const priority = dialog.getByRole('group', { name: 'Nhóm ưu tiên' });
  const scope = dialog.getByRole('group', {
    name: 'Phạm vi chuyển nhóm Task lặp',
  });
  const save = dialog.getByRole('button', {
    name: 'Lưu Time Block',
    exact: true,
  });
  const before = await raw(page);
  await edit.click();
  await expect(priority.getByRole('radio', { name: 'Loại bỏ' })).toBeChecked();
  await priority.getByText('Ủy quyền', { exact: true }).click();
  await save.click();
  await expect(scope).toBeVisible();
  expect(await raw(page)).toEqual(before);
  await scope.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(priority.getByRole('radio', { name: 'Ủy quyền' })).toBeChecked();
  await save.click();
  await scope.getByRole('button', { name: 'Chỉ lần này', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const once = await raw(page);
  expect(
    once.tasks.filter((t: any) => t.group === 'delegate').map((t: any) => t.id),
  ).toEqual(['breakfast']);

  await edit.click();
  await priority.getByText('Lên lịch', { exact: true }).click();
  await save.click();
  await scope
    .getByRole('button', { name: 'Toàn bộ chuỗi lặp', exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  const after = await raw(page);
  const repeats = after.tasks.filter((t: any) => t.repeatSeriesId);
  expect(repeats).toHaveLength(5);
  expect(repeats.every((t: any) => t.group === 'schedule')).toBe(true);
  expect(
    after.tasks.find((t: any) => t.repeat).repeat.rules[0].template.group,
  ).toBe('schedule');
  expect(repeats.find((t: any) => t.repeatDate === '2026-11-15')).toMatchObject(
    {
      completed: true,
      notes: 'Ghi chú riêng',
    },
  );
  expect(after.timer).toEqual(before.timer);
  expect(after.planner.blocks).toEqual(
    expect.arrayContaining(before.planner.blocks),
  );
  expect(after.planner.blocks).toHaveLength(before.planner.blocks.length);
});

test('Focus checklist asks before sharing changes and keeps progress by occurrence', async ({
  page,
}) => {
  await setup(page);
  await page.goto('/#Focus');
  await page.getByLabel('Task đang tập trung').selectOption('breakfast');
  const step = page.getByLabel('Nội dung bước 1');
  const scope = page.getByRole('group', { name: 'Phạm vi lưu Checklist' });
  const original = await raw(page);
  await step.fill('Bản nháp');
  await expect(scope).toBeVisible();
  expect((await raw(page)).tasks).toEqual(original.tasks);
  await scope.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(step).toHaveValue('Chuẩn bị');
  await step.fill('Chuẩn bị riêng hôm nay');
  await scope.getByRole('button', { name: 'Chỉ lần này' }).click();
  const local = await raw(page);
  expect(
    local.tasks.find((task: any) => task.id === 'breakfast').checklist[0].text,
  ).toBe('Chuẩn bị riêng hôm nay');
  expect(
    local.tasks.find((task: any) => task.repeatDate === '2026-11-16')
      .checklist[0].text,
  ).toBe('Chuẩn bị');
  await page.getByLabel('Hoàn thành bước 1').check();
  await expect(scope).toBeHidden();
  await step.fill('Chuẩn bị chung');
  await page.getByRole('button', { name: 'Thêm bước', exact: true }).click();
  await page.getByLabel('Nội dung bước 2').fill('Dọn dẹp');
  await scope.getByRole('button', { name: 'Toàn bộ chuỗi lặp' }).click();
  const shared = await raw(page);
  expect(shared.planner).toEqual(original.planner);
  expect(
    shared.tasks.find((task: any) => task.id === 'breakfast').checklist[0],
  ).toMatchObject({ text: 'Chuẩn bị chung', done: true });
  expect(
    shared.tasks.find((task: any) => task.repeatDate === '2026-11-16')
      .checklist,
  ).toMatchObject([
    { text: 'Chuẩn bị chung', done: false },
    { text: 'Dọn dẹp', done: false },
  ]);
  expect(
    shared.tasks.find((task: any) => task.repeatDate === '2026-11-15'),
  ).toEqual(
    original.tasks.find((task: any) => task.repeatDate === '2026-11-15'),
  );
  expect(
    shared.tasks.find((task: any) => task.repeat).repeat.rules[0].template
      .checklist,
  ).toMatchObject([
    { text: 'Chuẩn bị chung', done: false },
    { text: 'Dọn dẹp', done: false },
  ]);
  await page.reload();
  await expect(step).toHaveValue('Chuẩn bị chung');
  await expect(page.getByLabel('Hoàn thành bước 1')).toBeChecked();
});

test('single and whole-series deletion retain history, cancel linked blocks and stay deleted after reload', async ({
  page,
}) => {
  await setup(page);
  const before = await raw(page);
  await card(page, '2026-11-14')
    .getByRole('button', { name: 'Xóa', exact: true })
    .click();
  const choice = page.getByRole('group', { name: 'Xác nhận xóa Task' });
  const confirm = page.getByRole('dialog', {
    name: 'Xác nhận xóa toàn bộ chuỗi Task lặp',
  });
  await choice.getByRole('button', { name: 'Toàn bộ chuỗi lặp' }).click();
  await expect(confirm).toContainText('Chuỗi chứa lần ngày 2026-11-14');
  expect(await raw(page)).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(confirm).toBeHidden();
  await expect(
    choice.getByRole('button', { name: 'Toàn bộ chuỗi lặp' }),
  ).toBeFocused();
  expect(await raw(page)).toEqual(before);
  await choice
    .getByRole('button', { name: 'Chỉ lần này', exact: true })
    .click();
  await expect(card(page, '2026-11-14')).toHaveCount(0);
  await expect(page.locator('.task-repeat-badge')).toHaveCount(4);
  const once = await raw(page);
  expect(once.planner.blocks).toEqual(
    before.planner.blocks.map((block: { taskId: string }) =>
      block.taskId === 'breakfast' ? { ...block, cancelled: true } : block,
    ),
  );
  await page.goto('/#Lịch');
  await page.getByLabel('Chế độ lịch').selectOption('month');
  await expect(page.locator('.month-block')).toHaveCount(4);
  await page.goto('/#Task');
  await page.getByRole('button', { name: 'Tháng', exact: true }).click();
  await card(page, '2026-11-15')
    .getByRole('button', { name: 'Sửa', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Xóa vĩnh viễn', exact: true })
    .click();
  await choice
    .getByRole('button', { name: 'Toàn bộ chuỗi lặp', exact: true })
    .click();
  await confirm
    .getByRole('button', { name: 'Xác nhận xóa toàn bộ chuỗi' })
    .click();
  await expect(page.locator('.task-repeat-badge')).toHaveCount(0);
  const after = await raw(page);
  expect(after.tasks).toHaveLength(before.tasks.length);
  expect(
    after.tasks
      .filter((t: any) => t.repeat || t.repeatSeriesId)
      .every((t: any) => t.deletedAt > 0),
  ).toBe(true);
  expect(after.planner.blocks.every((b: any) => b.cancelled)).toBe(true);
  expect(after.timer).toEqual(before.timer);
  await expect(
    page.locator('.task-card').filter({ hasText: 'Task độc lập' }),
  ).toHaveCount(1);
  await page.reload();
  await page.getByRole('button', { name: 'Tháng', exact: true }).click();
  await page
    .getByRole('button', { name: 'Khoảng Task sau', exact: true })
    .click();
  await expect(page.locator('.task-repeat-badge')).toHaveCount(0);
  expect((await raw(page)).tasks).toEqual(after.tasks);
  await page.goto('/#Lịch');
  await page.getByLabel('Chế độ lịch').selectOption('month');
  await expect(page.locator('.month-block')).toHaveCount(0);
});
test('failed paired storage write rolls back the entire series edit and retains the draft', async ({
  page,
}) => {
  await setup(page);
  await card(page, '2026-11-14')
    .getByRole('button', { name: 'Sửa', exact: true })
    .click();
  const before = await raw(page);
  const priority = page.getByRole('combobox', {
    name: 'Nhóm ưu tiên',
    exact: true,
  });
  await priority.selectOption('delegate');
  await page
    .getByLabel('Ngày giờ dự kiến', { exact: true })
    .fill('2026-11-14T09:00');
  await page.getByLabel('Giờ kết thúc Task lặp', { exact: true }).fill('10:00');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    let failed = false;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'lbd-focus-v2-planner' && !failed) {
        failed = true;
        throw new DOMException('test quota', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Lưu Task', exact: true }).click();
  await page
    .getByRole('group', { name: 'Phạm vi lưu Task lặp' })
    .getByRole('button', { name: 'Toàn bộ chuỗi lặp', exact: true })
    .click();
  await expect(page.getByRole('alert').first()).toContainText(
    'Không lưu được Task',
  );
  expect(await raw(page)).toEqual(before);
  await expect(priority).toHaveValue('delegate');
});
