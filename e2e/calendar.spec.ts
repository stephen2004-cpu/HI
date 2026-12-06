import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.clock.setSystemTime(new Date(2026, 9, 26, 8));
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
