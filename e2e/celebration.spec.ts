import { test, expect } from '@playwright/test';
test('checklist celebrates a step and then the finale', async ({ page }) => {
  await page.goto('/#Task');
  await page.getByLabel('Tên công việc', { exact: true }).fill('LBD GO');
  for (const i of [1, 2]) {
    await page.getByRole('button', { name: 'Thêm bước', exact: true }).click();
    await page
      .getByLabel('Nội dung bước ' + i, { exact: true })
      .fill('Bước ' + i);
  }
  for (const i of [1, 2]) {
    await page.getByLabel('Hoàn thành bước ' + i, { exact: true }).check();
    const dialog = page.locator('dialog.reward');
    await expect(dialog).toHaveAccessibleName(
      i === 1 ? 'Giỏi lắm!' : 'Đỉnh lắm, bro!',
    );
    await dialog
      .getByRole('button', { name: i === 1 ? 'Tiếp tục' : 'Đi tiếp' })
      .click();
  }
  await page.getByLabel('Hoàn thành bước 2', { exact: true }).uncheck();
  await expect(page.locator('dialog.reward')).toHaveCount(0);
});
