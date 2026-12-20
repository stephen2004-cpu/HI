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
