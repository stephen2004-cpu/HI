import { expect, test } from '@playwright/test';

test('creates independent wheel tabs, draws a name and deletes only the confirmed tab', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#Vòng%20quay');
  await expect(
    page.getByRole('heading', { name: 'Vòng quay may mắn' }),
  ).toBeVisible();
  const addWheel = page.getByRole('button', {
    name: 'Thêm vòng quay',
    exact: true,
  });
  const addName = async (name: string) => {
    await page
      .getByRole('textbox', { name: 'Nhập tên', exact: true })
      .fill(name);
    await page.getByRole('button', { name: 'Thêm', exact: true }).click();
  };
  const rename = async (title: string) => {
    await page.getByLabel('Tên vòng quay', { exact: true }).fill(title);
    await page.getByRole('button', { name: 'Lưu tên', exact: true }).click();
  };
  await addWheel.click();
  await rename('Bốc thăm nhóm');
  await addName('Mai');
  await addName('An');
  await page.getByRole('button', { name: 'Quay ngay', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Kết quả' }),
  ).toHaveText(/^Kết quả (Mai|An)$/);
  await addWheel.click();
  await rename('Chọn người trình bày');
  await expect(
    page.getByRole('button', { name: 'Quay ngay', exact: true }),
  ).toBeDisabled();
  await addName('Hà');
  await page.reload();
  const first = page.getByRole('tab', { name: 'Bốc thăm nhóm', exact: true });
  const second = page.getByRole('tab', {
    name: 'Chọn người trình bày',
    exact: true,
  });
  await first.click();
  await expect(
    page.getByRole('button', { name: 'Xóa tên Mai', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Xóa tên Hà', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('status').filter({ hasText: 'Kết quả' }),
  ).toBeVisible();
  const options = page.getByRole('button', {
    name: 'Tùy chọn Bốc thăm nhóm',
    exact: true,
  });
  await options.click();
  await expect(
    page.getByRole('button', { name: 'Đổi tên', exact: true }),
  ).toBeVisible();
  const remove = page.getByRole('button', {
    name: 'Xóa vòng quay',
    exact: true,
  });
  page.once('dialog', (dialog) => dialog.dismiss());
  await remove.click();
  await expect(first).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await remove.click();
  await expect(first).toHaveCount(0);
  await expect(second).toHaveAttribute('aria-selected', 'true');
  await expect(
    page.getByRole('button', { name: 'Xóa tên Hà', exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(first).toHaveCount(0);
  await expect(second).toBeVisible();
});
