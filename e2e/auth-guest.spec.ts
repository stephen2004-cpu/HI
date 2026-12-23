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

test('Life Map sign-in leaves the map in place and fits the viewport', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1366, height: 650 });
  await page.goto('/#Life%20Map');
  const toolbar = page.locator('.life-map-toolbar').first();
  await expect(toolbar).toBeVisible();
  const top = await toolbar.evaluate(el => el.getBoundingClientRect().top);
  await page.getByRole('button', { name: 'Đăng nhập / Đăng ký' }).click();
  const panel = page.locator('.account-login');
  await expect(panel).toBeInViewport({ ratio: 0.99 });
  await expect(panel.getByLabel('Mật khẩu', { exact: true })).toBeInViewport();
  await expect(panel.getByText('Đăng nhập bằng email')).toBeInViewport();
  expect(await toolbar.evaluate(el => el.getBoundingClientRect().top)).toBe(top);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(toolbar).toBeInViewport();
});
