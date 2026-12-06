import { test, expect } from '@playwright/test';
import { seriesFixture } from './task-series-fixture';
test.beforeEach(async ({ page }) => {
  await page.clock.setSystemTime(new Date(2026, 9, 26, 8));
});

test('checklist fills the Time Block outline, celebrates once and reopens only that occurrence', async ({
  page,
}) => {
  test.slow();
  await page.clock.setSystemTime(new Date(2026, 10, 16, 6));
  const { workspace } = seriesFixture();
  const task = workspace.tasks.tasks.find(
    (item) => item.repeatDate === '2026-11-16',
  )!;
  task.checklist = Array.from({ length: 4 }, (_, index) => ({
    id: `step-${index}`,
    text: `Chuẩn bị ${index + 1}`,
    done: false,
  }));
  const series = workspace.tasks.tasks.find(
    (item) => item.id === task.repeatSeriesId,
  )!;
  series.repeat!.rules[0].template.checklist = task.checklist;
  const scheduled = workspace.planner.blocks.find((b) => b.taskId === task.id)!;
  // Use a second, manually scheduled block with its own color.
  workspace.planner.blocks.push({
    id: 'custom-block',
    taskId: task.id,
    title: task.title,
    start: scheduled.end,
    end: scheduled.end + 5_400_000,
    color: '',
    displayColor: '#f87171',
  });
  await page.addInitScript(() => {
    document.addEventListener('animationstart', (event) => {
      if (event.animationName === 'block-check-pop')
        document.documentElement.dataset.celebrated = 'true';
      if (event.animationName === 'block-ray-burst')
        document.documentElement.dataset.raysAnimated = 'true';
    });
  });
  await page.goto('/#Lịch');
  await page.evaluate((data) => {
    for (const [key, value] of Object.entries(data))
      localStorage.setItem(`lbd-focus-v2-${key}`, JSON.stringify(value));
  }, workspace);
  await page.reload();

  const nav = page.getByRole('navigation');
  const calendar = nav.getByRole('button', { name: 'Lịch', exact: true });
  const focus = nav.getByRole('button', { name: 'Focus', exact: true });
  const block = page
    .getByRole('button', { name: 'Time Block Ăn sáng', exact: true })
    .filter({ hasText: '08:00 – 09:30' });
  const outline = block.locator('.block-progress-outline');
  const fill = block.locator('.block-progress-fill');
  const effects = page.locator('.time-block .block-completion-effect');
  const badge = block.locator('.block-completion-badge');
  await expect(outline).toHaveAttribute('data-progress', '0');

  await block.click();
  const step = (index: number) =>
    page.getByRole('checkbox', {
      name: `Hoàn thành bước ${index}`,
      exact: true,
    });
  for (const count of [1, 2, 3, 4]) {
    await step(count).check();
    await calendar.click();
    await expect(outline).toHaveAttribute('data-progress', String(count * 25));
    await expect(fill).toHaveAttribute(
      'stroke-dashoffset',
      String(100 - count * 25),
    );
    await expect(block.locator('.block-step-progress')).toHaveText(
      `${count}/4 bước`,
    );
    if (count < 4) await focus.click();
  }
  await block.scrollIntoViewIfNeeded();
  await expect(page.locator('html')).toHaveAttribute('data-celebrated', 'true');
  await expect(page.locator('html')).toHaveAttribute(
    'data-rays-animated',
    'true',
  );
  await expect(effects).toHaveCount(0);
  await expect(block).toHaveCSS('background-color', 'rgb(7, 61, 41)');
  await expect(block.getByText('Đã hoàn thành')).toHaveCount(0);
  await expect(block).toHaveAccessibleDescription('Đã hoàn thành · 4/4 bước');
  await expect(badge.getByText('100%', { exact: true })).toBeVisible();
  const cardBounds = (await block.boundingBox())!;
  const badgeBounds = (await badge.boundingBox())!;
  expect(badgeBounds.x + badgeBounds.width / 2).toBeCloseTo(
    cardBounds.x + cardBounds.width / 2,
    0,
  );
  expect(badgeBounds.y).toBeLessThan(cardBounds.y);
  expect(badgeBounds.y + badgeBounds.height).toBeGreaterThan(cardBounds.y);

  await page.reload();
  await block.scrollIntoViewIfNeeded();
  await expect(outline).toHaveAttribute('data-progress', '100');
  await expect(badge.locator('.block-completion-check')).toBeVisible();
  await expect(badge.locator('.block-completion-rays')).toHaveCount(2);
  await expect(effects).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute(
    'data-celebrated',
    'true',
  );
  await block
    .getByRole('button', { name: 'Sửa lịch Ăn sáng', exact: true })
    .click();
  const editor = page.getByRole('dialog');
  await expect(editor).toBeVisible();
  await editor.getByRole('button', { name: 'Đóng', exact: true }).click();
  await page.getByLabel('Chế độ lịch').selectOption('month');
  await expect(
    page
      .locator('.month-block.task-completed')
      .filter({ hasText: '08:00' })
      .first(),
  ).toBeVisible();
  await expect(
    page.locator('.month-block').filter({ hasText: '3/4 bước' }),
  ).toHaveCount(0);

  await page.getByLabel('Chế độ lịch').selectOption('week');
  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await block.click();
  await step(4).uncheck();
  await calendar.click();
  await expect(outline).toHaveAttribute('data-progress', '75');
  await expect(badge).toHaveCount(0);
  await expect(block).toHaveCSS('background-color', 'rgb(248, 113, 113)');
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem('lbd-focus-v2-tasks')!).tasks,
  );
  expect(saved).toContainEqual(
    expect.objectContaining({
      id: task.id,
      completed: false,
      status: 'doing',
    }),
  );
  expect(saved).toContainEqual(
    expect.objectContaining({
      repeatDate: '2026-11-15',
      completed: true,
      checklist: [{ id: 'step', text: 'Chuẩn bị', done: true }],
    }),
  );
  expect(saved).toContainEqual(
    expect.objectContaining({
      repeatDate: '2026-11-14',
      completed: false,
      checklist: [{ id: 'step', text: 'Chuẩn bị', done: false }],
    }),
  );
});
test('calendar first navigation, manual scheduling, edit, colors, restore and reporting', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Lịch của bạn' }),
  ).toBeVisible();
  await expect(page.getByRole('timer')).toHaveCount(0);
  await expect(page.locator('.day-column')).toHaveCount(7);
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Task', exact: true })
    .click();
  await page.getByLabel('Tên công việc').fill('Lập trình lịch');
  await page.getByRole('button', { name: 'Thêm Task', exact: true }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Lịch', exact: true })
    .click();
  const sidebar = page.locator('.calendar-sidebar');
  await expect(sidebar.getByRole('listitem')).toHaveText([
    'Làm ngay',
    'Lên lịch',
    'Ủy quyền',
    'Loại bỏ',
  ]);
  await expect(sidebar.getByText('Task chưa lên lịch')).toHaveCount(0);
  await expect(sidebar.getByRole('button')).toHaveCount(0);
  await page
    .getByRole('button', { name: '＋ Time Block', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByLabel('Task liên kết').locator('option:checked'),
  ).toHaveText('Lập trình lịch');
  const priority = dialog.getByRole('group', { name: 'Nhóm ưu tiên' });
  await expect(priority.getByRole('radio')).toHaveCount(4);
  for (const name of ['Làm ngay', 'Lên lịch', 'Ủy quyền', 'Loại bỏ'])
    await expect(priority.getByText(name, { exact: true })).toBeVisible();
  await expect(priority.getByRole('radio', { name: 'Làm ngay' })).toBeChecked();
  await priority.getByText('Lên lịch', { exact: true }).click();
  await dialog.getByLabel('Bắt đầu', { exact: true }).fill('2026-10-26T09:00');
  await dialog.getByLabel('Kết thúc', { exact: true }).fill('2026-10-26T10:30');
  await dialog
    .getByRole('button', { name: 'Lưu Time Block', exact: true })
    .click();
  await expect(page.locator('.time-block')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.time-block')).toHaveCSS(
    'background-color',
    'rgb(251, 191, 36)',
  );
  await page.getByLabel('Chế độ lịch').selectOption('day');
  const options = page.getByLabel('Tùy chọn lịch', { exact: true });
  await options.click();
  const date = page.getByLabel('Chọn ngày', { exact: true });
  await date.fill('2026-10-27');
  await expect(page.getByLabel('Lịch 27/10', { exact: true })).toBeVisible();
  await expect(page.locator('.time-block')).toHaveCount(0);
  await date.fill('2026-10-26');
  await options.click();
  await expect(page.locator('.day-column')).toHaveCount(1);
  await expect(page.locator('.time-block')).toHaveCount(1);
  await page.getByLabel('Chế độ lịch').selectOption('month');
  await expect(page.locator('.month-grid > section')).toHaveCount(42);
  await expect(page.locator('.month-block')).toHaveCSS(
    'border-left-color',
    'rgb(251, 191, 36)',
  );
  await page.getByRole('button', { name: '26/10', exact: true }).click();
  await page
    .getByRole('button', { name: 'Sửa lịch Lập trình lịch', exact: true })
    .click();
  const colors = dialog.getByRole('group', { name: 'Màu Time Block' });
  const autoColor = colors.getByRole('radio', { name: 'Theo nhóm ưu tiên' });
  const red = colors.getByRole('radio', { name: 'Đỏ', exact: true });
  await expect(autoColor).toBeChecked();
  await red.check();
  await dialog.getByLabel('Kết thúc', { exact: true }).fill('2026-10-26T08:00');
  await dialog
    .getByRole('button', { name: 'Lưu Time Block', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText('sau giờ bắt đầu');
  await expect(red).toBeChecked();
  await dialog.getByLabel('Kết thúc', { exact: true }).fill('2026-10-26T11:00');
  await dialog
    .getByRole('button', { name: 'Lưu Time Block', exact: true })
    .click();
  await expect(page.locator('.time-block')).toHaveCSS(
    'background-color',
    'rgb(248, 113, 113)',
  );
  await expect(page.locator('.time-block .priority-tag')).toHaveText(
    'Lên lịch',
  );
  await page.reload();
  await expect(page.locator('.time-block')).toHaveCSS(
    'background-color',
    'rgb(248, 113, 113)',
  );
  await page.getByLabel('Chế độ lịch').selectOption('month');
  await expect(page.locator('.month-block')).toHaveCSS(
    'border-left-color',
    'rgb(248, 113, 113)',
  );
  await page.getByRole('button', { name: '26/10', exact: true }).click();
  await page
    .getByRole('button', { name: 'Sửa lịch Lập trình lịch', exact: true })
    .click();
  await expect(red).toBeChecked();
  await autoColor.check();
  await dialog
    .getByRole('button', { name: 'Lưu Time Block', exact: true })
    .click();
  await expect(page.locator('.time-block')).toHaveCSS(
    'background-color',
    'rgb(251, 191, 36)',
  );
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Tổng quan', exact: true })
    .click();
  await expect(
    page.locator('.metric-grid article').filter({
      hasText: 'Planned Calendar Duration',
    }),
  ).toContainText('2 giờ');
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Cài đặt', exact: true })
    .click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất bản sao lưu JSON' }).click();
  expect((await download).suggestedFilename()).toBe('lbd-focus-backup.json');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test('a Calendar priority change recolors every linked block and the Task card, even with legacy colors', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => {
    const task = {
      id: 'legacy',
      title: 'Màu cũ',
      notes: '',
      completed: false,
      group: 'do',
      color: '#123456',
    };
    localStorage.setItem(
      'lbd-focus-v2-tasks',
      JSON.stringify({ version: 1, tasks: [task] }),
    );
    const blocks = [9, 11].map((hour) => ({
      id: `legacy-${hour}`,
      taskId: task.id,
      title: task.title,
      start: +new Date(2026, 9, 26, hour),
      end: +new Date(2026, 9, 26, hour + 1),
      color: '#fedcba',
    }));
    localStorage.setItem(
      'lbd-focus-v2-planner',
      JSON.stringify({
        version: 1,
        preferences: { weekStart: 1, blockMinutes: 60 },
        blocks,
      }),
    );
  });
  await page.reload();
  const blocks = page.locator('.time-block');
  await expect(blocks).toHaveCount(2);
  await expect(blocks.first()).toHaveCSS(
    'background-color',
    'rgb(74, 222, 128)',
  );
  const stored = () =>
    page.evaluate(() => [
      localStorage.getItem('lbd-focus-v2-tasks'),
      localStorage.getItem('lbd-focus-v2-planner'),
    ]);
  const before = await stored();
  await blocks.first().getByRole('button', { name: 'Sửa lịch Màu cũ' }).click();
  const dialog = page.getByRole('dialog');
  const delegate = dialog.getByRole('group', { name: 'Nhóm ưu tiên' });
  await delegate.getByText('Ủy quyền', { exact: true }).click();
  await dialog.getByLabel('Kết thúc', { exact: true }).fill('2026-10-26T10:15');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'lbd-focus-v2-planner') {
        Storage.prototype.setItem = original;
        throw new DOMException('test quota', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });
  const save = dialog.getByRole('button', {
    name: 'Lưu Time Block',
    exact: true,
  });
  await save.click();
  await expect(dialog.getByRole('alert')).toContainText('Không lưu được lịch');
  expect(await stored()).toEqual(before);
  await expect(delegate.getByRole('radio', { name: 'Ủy quyền' })).toBeChecked();
  await save.click();
  await expect(dialog).toHaveCount(0);
  await expect(blocks.first()).toContainText('09:00 – 10:15');
  for (const block of await blocks.all()) {
    await expect(block).toHaveCSS('background-color', 'rgb(96, 165, 250)');
    await expect(block.getByText('Ủy quyền', { exact: true })).toBeVisible();
  }
  await page.goto('/#Task');
  const region = page.getByRole('region', { name: 'Ủy quyền', exact: true });
  await expect(region.locator('.task-card')).toHaveCSS(
    'border-left-color',
    'rgb(96, 165, 250)',
  );
});

test('the hour grid contains scrolling, keeps its labels fixed and restores the viewed hour', async ({
  page,
}) => {
  await page.goto('/');
  const grid = page.getByRole('region', { name: 'Bảng giờ', exact: true });
  await expect(grid).toHaveCSS('overscroll-behavior', 'contain');
  await grid.evaluate((element) => (element.scrollTop = 0));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight,
    ),
  ).toBe(true);
  const box = (await grid.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 100);
  await page.mouse.wheel(0, -500);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  const corner = grid.locator('.hours-heading');
  const day = grid.locator('.day-heading.today');
  const hours = grid.locator('.hours-axis');
  const before = (await corner.boundingBox())!;
  const dayTop = (await day.boundingBox())!.y;
  const hoursLeft = (await hours.boundingBox())!.x;
  await grid.evaluate((element) => {
    element.scrollTop = 510;
    element.scrollLeft += 80;
  });
  await expect
    .poll(() => grid.evaluate((element) => element.scrollTop))
    .toBe(510);
  const after = (await corner.boundingBox())!;
  expect(after.x).toBeCloseTo(before.x);
  expect(after.y).toBeCloseTo(before.y);
  expect((await day.boundingBox())!.y).toBeCloseTo(dayTop);
  expect((await hours.boundingBox())!.x).toBeCloseTo(hoursLeft);
  const view = page.getByLabel('Chế độ lịch', { exact: true });
  await view.selectOption('month');
  await expect(
    page.getByRole('region', { name: 'Lịch tháng', exact: true }),
  ).toHaveCSS('overscroll-behavior', 'contain');
  await view.selectOption('day');
  await expect
    .poll(() => grid.evaluate((element) => element.scrollTop))
    .toBe(510);
});

test('horizontal trackpad scrolling crosses weeks in both directions without moving the page or resetting the hour', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => {
    const task = {
      id: 'next-week',
      title: 'Hẹn thứ Hai tuần sau',
      notes: '',
      group: 'schedule',
      completed: false,
      color: '',
    };
    localStorage.setItem(
      'lbd-focus-v2-tasks',
      JSON.stringify({ version: 1, tasks: [task] }),
    );
    const start = +new Date(2026, 10, 2, 9);
    localStorage.setItem(
      'lbd-focus-v2-planner',
      JSON.stringify({
        version: 1,
        preferences: { weekStart: 1, blockMinutes: 60 },
        blocks: [
          {
            id: 'next-monday',
            taskId: task.id,
            title: task.title,
            start,
            end: start + 3600000,
            color: '',
          },
        ],
      }),
    );
  });
  await page.reload();
  const grid = page.getByRole('region', { name: 'Bảng giờ', exact: true });
  const monday = page.getByRole('button', {
    name: 'Time Block Hẹn thứ Hai tuần sau',
  });
  await expect(monday).toHaveCount(0);
  const rail = page.locator('.calendar-rail');
  const railPosition = await rail.boundingBox();
  const top = 420;
  const left = await grid.evaluate((element, top) => {
    element.scrollTop = top;
    return element.scrollLeft;
  }, top);
  const weekWidth = Math.round(left / 2);
  const dayWidth = Math.round(weekWidth / 7);
  const box = (await grid.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 100);
  await page.mouse.wheel(dayWidth, 0);
  await expect(page.locator('.calendar-title')).toContainText('27/10 – 02/11');
  await page.mouse.wheel(weekWidth - dayWidth, 0);
  await expect(page.locator('.calendar-title')).toContainText('02/11 – 08/11');
  await expect(monday).toBeInViewport();
  await expect
    .poll(() => grid.evaluate((element) => element.scrollLeft))
    .toBe(left);
  expect(await grid.evaluate((element) => element.scrollTop)).toBe(top);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await rail.boundingBox()).toEqual(railPosition);
  await page.mouse.wheel(0, 120);
  await expect
    .poll(() => grid.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(top);
  await expect(page.locator('.calendar-title')).toContainText('02/11 – 08/11');
  await page.mouse.wheel(-weekWidth, 0);
  await expect(page.locator('.calendar-title')).toContainText('26/10 – 01/11');
  await expect(monday).toHaveCount(0);
  await expect
    .poll(() => grid.evaluate((element) => element.scrollLeft))
    .toBe(left);
});

test('linked focus continues across navigation and reload and reports actual', async ({
  page,
}) => {
  await page.goto('/#Task');
  await page.getByLabel('Tên công việc').fill('Focus task');
  await page.getByRole('button', { name: 'Thêm Task', exact: true }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Focus', exact: true })
    .click();
  await page
    .getByLabel('Task đang tập trung')
    .selectOption({ label: 'Focus task' });
  await page.getByLabel('Giờ', { exact: true }).fill('0');
  await page.getByLabel('Phút', { exact: true }).fill('0');
  await page.getByLabel('Giây', { exact: true }).fill('2');
  await page.getByRole('button', { name: 'Bắt đầu tập trung' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Lịch', exact: true })
    .click();
  await expect(page.getByRole('timer')).toHaveCount(0);
  await page.reload();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem('lbd-focus-v2-timer')!).snapshot
            .history.length,
      ),
    )
    .toBe(1);
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Tổng quan', exact: true })
    .click();
  const actualFocus = page.locator('.metric-grid article').filter({
    hasText: 'Actual Focus Time đã lưu',
  });
  await expect(actualFocus).toContainText('2 giây');
  await page.reload();
  await expect(actualFocus).toContainText('2 giây');
});
test('scheduling from an hour slot, moving and resizing a block preserve task priority', async ({
  page,
}) => {
  await page.goto('/#Task');
  await page.getByLabel('Tên công việc').fill('Drag task');
  await page.getByRole('button', { name: 'Thêm Task', exact: true }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Lịch', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Lên lịch 26/10 9:00', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Bắt đầu', { exact: true })).toHaveValue(
    '2026-10-26T09:00',
  );
  await dialog
    .getByRole('button', { name: 'Lưu Time Block', exact: true })
    .click();
  await expect(page.locator('.time-block')).toHaveCount(1);
  const original = await page.evaluate(
    () => JSON.parse(localStorage.getItem('lbd-focus-v2-planner')!).blocks[0],
  );
  const move = await page.evaluateHandle(() => new DataTransfer());
  await page
    .locator('.time-block')
    .dispatchEvent('dragstart', { dataTransfer: move });
  const target = page.locator('.day-column').nth(1);
  const rect = (await target.boundingBox())!;
  await target.dispatchEvent('drop', {
    dataTransfer: move,
    clientY: rect.y + 600,
  });
  const changed = await page.evaluate(
    () => JSON.parse(localStorage.getItem('lbd-focus-v2-planner')!).blocks[0],
  );
  expect(changed.start).not.toBe(original.start);
  expect(changed.end - changed.start).toBe(original.end - original.start);
  const handle = page.locator('.resize-handle');
  await handle.scrollIntoViewIfNeeded();
  await handle.dispatchEvent('pointerdown', { pointerId: 1, clientY: 100 });
  await handle.dispatchEvent('pointermove', { pointerId: 1, clientY: 130 });
  await handle.dispatchEvent('pointerup', { pointerId: 1, clientY: 130 });
  const resized = await page.evaluate(
    () => JSON.parse(localStorage.getItem('lbd-focus-v2-planner')!).blocks[0],
  );
  expect(resized.end - changed.end).toBe(30 * 60000);
  await page.reload();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('lbd-focus-v2-planner')!).blocks[0].end,
    ),
  ).toBe(resized.end);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('lbd-focus-v2-tasks')!).tasks[0].group,
    ),
  ).toBe('do');
});
