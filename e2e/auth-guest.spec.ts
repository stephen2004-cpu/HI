import { test, expect } from '@playwright/test';
import { savedHistory } from './focus-history';
test('guest timer remains usable and account import cannot happen without login', async ({
  page,
}) => {
  await page.goto('/#Focus');
  await page
    .getByRole('button', { name: 'Đăng nhập / Đăng ký', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Đăng nhập', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Xác nhận nhập dữ liệu khách',
      exact: true,
    }),
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Đóng tài khoản', exact: true })
    .click();
  await page.getByLabel('Giờ', { exact: true }).fill('0');
  await page.getByLabel('Phút', { exact: true }).fill('0');
  await page.getByLabel('Giây', { exact: true }).fill('2');
  await page
    .getByRole('button', { name: 'Bắt đầu tập trung', exact: true })
    .click();
  await expect
    .poll(() => savedHistory(page), { timeout: 6000 })
    .toMatchObject([{ status: 'completed' }]);
});

test('login overlays the planner without moving it', async ({ page }) => {
  await page.goto('/');
  const planner = page.locator('.app-shell');
  await expect(planner).toBeVisible();
  const before = await planner.boundingBox();
  await page.getByRole('button', { name: 'Đăng nhập / Đăng ký' }).click();
  const panel = page.locator('dialog.account-panel:modal');
  await expect(panel).toBeInViewport({ ratio: 0.99 });
  await expect(panel.getByLabel('Email', { exact: true })).toBeInViewport();
  await expect(panel.getByLabel('Mật khẩu', { exact: true })).toBeInViewport();
  expect(await planner.boundingBox()).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});
