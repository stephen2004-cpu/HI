import { test, expect } from '@playwright/test';
test('weekly map keeps flexible tasks per week', async ({ page }) => {
  await page.goto('/#Task');
  await page
    .getByRole('button', { name: 'Tuần của mình', exact: true })
    .click();
  const map = page.locator('.wm');
  await map.getByLabel('Thêm việc vào Học tập').click();
  await map.getByLabel('Tên', { exact: true }).fill('Ôn từ vựng');
  await map.getByLabel('Việc nhẹ, ít tốn sức').check();
  await map.getByText('Lưu', { exact: true }).click();
  await map.getByText('Chỉ việc nhẹ').click();
  await map.getByText('Chọn giúp mình').click();
  await expect(map.locator('.picked')).toHaveCount(1);
  await map.getByRole('checkbox').click();
  await page.reload();
  await expect(map.getByRole('checkbox')).toBeChecked();
  await map.getByLabel('Tuần sau', { exact: true }).click();
  await expect(map.getByRole('checkbox')).toHaveCount(0);
  await map.getByLabel('Tuần trước', { exact: true }).click();
  await expect(map.getByRole('checkbox')).toBeChecked();
  expect(
    await map.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBeTruthy();
});

test('weekly materials stay with the task across drag, branch change and rename', async ({
  page,
  isMobile,
}) => {
  await page.goto('/#Tuần%20của%20mình');
  const map = page.locator('.wm'),
    modal = map.locator('dialog');
  for (const title of ['Clip 1', 'Clip 2']) {
    await map.getByLabel('Thêm việc vào Học tập').click();
    await modal.getByLabel('Tên', { exact: true }).fill(title);
    await modal.getByText('Lưu', { exact: true }).click();
  }
  const row = map.locator('.wm-leaf').filter({ hasText: 'Clip 1' });
  await row.getByRole('checkbox').click();
  await row.getByLabel(/Mục tiêu chính/).click();
  await row.locator('.wm-name').click();
  await modal.locator('textarea').fill('Nhớ mang micro');
  await modal.getByText('Lưu ghi chú', { exact: true }).click();
  await modal.getByRole('button', { name: /Liên kết/ }).click();
  await modal.getByLabel('Tên tài liệu', { exact: true }).fill('Kịch bản');
  await modal.getByLabel('Link làm việc').fill('https://example.com/script');
  await modal.getByText('Thêm tài liệu', { exact: true }).click();
  await expect(modal.locator('.step-document:visible')).toContainText(
    'Kịch bản',
  );
  await modal.getByRole('button', { name: /Tệp \(/ }).click();
  await expect(modal.getByLabel('Đính kèm file')).toBeDisabled();
  await modal.getByLabel('Tên', { exact: true }).fill('Clip A');
  await modal.getByText('Lưu', { exact: true }).click();
  const grip = map.getByLabel('Di chuyển Clip A');
  const drag = async (target: import('@playwright/test').Locator) => {
    await grip.scrollIntoViewIfNeeded();
    const a = await grip.boundingBox(),
      b = await target.boundingBox();
    const start = { x: a!.x + a!.width / 2, y: a!.y + a!.height / 2 };
    const end = { x: start.x, y: b!.y + b!.height / 2 };
    if (isMobile) {
      const session = await page.context().newCDPSession(page);
      for (const [type, touchPoints] of [
        ['touchStart', [start]],
        ['touchMove', [{ ...start, y: start.y + 10 }]],
        ['touchMove', [end]],
        ['touchEnd', []],
      ] as const) {
        await session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: [...touchPoints],
        });
        await page.waitForTimeout(80);
      }
      await session.detach();
    } else {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x, start.y + 9, { steps: 3 });
      await page.mouse.move(b!.x + 22, end.y, { steps: 12 });
      await page.mouse.up();
    }
  };
  await drag(map.locator('.wm-leaf').last());
  await expect(map.locator('.wm-leaf .wm-name')).toHaveText([
    'Clip 2',
    'Clip A',
  ]);
  await drag(map.locator('.wm-group').nth(1));
  await expect(map.locator('.wm-arm').nth(1)).toContainText('Clip A');
  await page.reload();
  const moved = map.locator('.wm-arm').nth(1);
  await expect(moved.getByRole('checkbox')).toBeChecked();
  await expect(moved.getByLabel(/Mục tiêu chính/)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await moved.locator('.wm-leaf .wm-name').click();
  await expect(modal.locator('.step-note')).toContainText('Nhớ mang micro');
  await modal.getByRole('button', { name: /Liên kết/ }).click();
  await expect(modal.locator('.step-document:visible')).toContainText(
    'Kịch bản',
  );
  expect(
    await modal.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBeTruthy();
});

test('deadline persists, changes color automatically and can be cleared', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-10-06T10:00:15') });
  await page.goto('/#Tuần%20của%20mình');
  const map = page.locator('.wm'),
    row = map.locator('.wm-leaf');
  await map.getByLabel('Thêm việc vào Học tập').click();
  await map.getByLabel('Tên', { exact: true }).fill('Đồ án');
  await map.getByLabel('Hạn chót', { exact: true }).fill('2026-10-06T10:01');
  await map.getByText('Lưu', { exact: true }).click();
  await page.reload();
  await expect(row).toHaveClass(/due-urgent/);
  await expect(row.locator('time')).toContainText('06/10/2026');
  await page.clock.fastForward(60000);
  await expect(row).toHaveClass(/due-late/);
  await row.getByRole('checkbox').click();
  await expect(row.locator('time')).toContainText('Đã xong');
  await row.locator('.wm-name').click();
  await map.getByText('Bỏ hạn').click();
  await map.getByText('Lưu', { exact: true }).click();
  await expect(row.locator('time')).toHaveCount(0);
});
