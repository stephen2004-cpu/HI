import { expect, test } from '@playwright/test';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtwAAAABJRU5ErkJggg==',
  'base64',
);

test('Life Map saves a pasted image and an uploaded image across reload', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Life Map', exact: true }).click();
  const canvas = page.getByRole('region', { name: 'Bản đồ cuộc sống' });
  await expect(
    canvas.getByRole('button', { name: 'Cuộc sống của tôi', exact: true }),
  ).toBeVisible();
  await page.evaluate(async () => {
    const bitmap = document.createElement('canvas');
    bitmap.width = 24;
    bitmap.height = 20;
    const ctx = bitmap.getContext('2d')!;
    ctx.fillStyle = '#e8bd72';
    ctx.fillRect(0, 0, bitmap.width, bitmap.height);
    const blob = await new Promise<Blob>((resolve) =>
      bitmap.toBlob((image) => resolve(image!)),
    );
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  });
  await canvas.focus();
  await page.keyboard.press('Control+v');
  const images = canvas.locator('.life-map-media img');
  await expect(images).toHaveCount(1);
  await expect
    .poll(() =>
      images.first().evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBe(24);
  await page.getByLabel('Chọn tệp ảnh', { exact: true }).setInputFiles({
    name: 'Gợi ý.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await expect(images).toHaveCount(2);
  const uploaded = canvas.getByRole('button', {
    name: 'Gợi ý.png',
    exact: true,
  });
  await expect(uploaded).toBeVisible();
  const card = canvas.locator('.life-map-node').filter({
    has: page.getByRole('button', { name: 'Gợi ý.png', exact: true }),
  });
  const start = (await uploaded.boundingBox())!;
  const stage = (await canvas.boundingBox())!;
  const before = await card.getAttribute('style');
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(stage.x + stage.width / 2, stage.y + 32, { steps: 9 });
  await page.mouse.up();
  await expect(card).not.toHaveAttribute('style', before!);
  const moved = await card.getAttribute('style');
  await page.reload();
  await expect(images).toHaveCount(2);
  await expect
    .poll(() =>
      images.evaluateAll((items) =>
        items.every((img) => (img as HTMLImageElement).naturalWidth > 0),
      ),
    )
    .toBe(true);
  await expect(uploaded).toBeVisible();
  await expect(card).toHaveAttribute('style', moved!);
});

test('Life Map creates, edits, collapses and connects branches and keeps them on reload', async ({
  page,
}) => {
  await page.goto('/#Life%20Map');
  const canvas = page.getByRole('region', { name: 'Bản đồ cuộc sống' });
  const knowledge = canvas.getByRole('button', {
    name: 'Kiến thức',
    exact: true,
  });
  await expect(knowledge).toBeVisible();
  await page.getByRole('button', { name: 'Vừa màn hình', exact: true }).click();
  await canvas
    .getByRole('button', { name: 'Thu gọn nhánh Kiến thức', exact: true })
    .click();
  await expect(
    canvas.getByRole('button', { name: 'Tư duy', exact: true }),
  ).toHaveCount(0);
  await canvas
    .getByRole('button', { name: 'Mở nhánh Kiến thức', exact: true })
    .click();
  await expect(
    canvas.getByRole('button', { name: 'Tư duy', exact: true }),
  ).toBeVisible();
  await canvas
    .getByRole('button', { name: 'Thêm nhánh vào Kiến thức', exact: true })
    .click();
  const form = page.getByRole('complementary', { name: 'Chỉnh sửa nút' });
  await form.getByLabel('Tên nút', { exact: true }).fill('Học tiếng Việt');
  await form.getByLabel('Ghi chú', { exact: true }).fill('Luyện mỗi ngày');
  await form.getByRole('radio', { name: 'Xanh lá', exact: true }).check();
  await form.getByRole('button', { name: 'Lưu nút', exact: true }).click();
  const branch = canvas.getByRole('button', {
    name: 'Học tiếng Việt',
    exact: true,
  });
  await expect(branch).toBeVisible();
  await knowledge.click();
  await page.getByRole('button', { name: 'Liên kết', exact: true }).click();
  await canvas.getByRole('button', { name: 'Sự nghiệp', exact: true }).click();
  await expect(canvas.locator('.life-map-cross-link')).toHaveCount(1);

  const health = canvas.getByRole('button', { name: 'Sức khỏe', exact: true });
  const money = canvas.getByRole('button', { name: 'Tài chính', exact: true });
  const start = (await health.boundingBox())!,
    target = (await money.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    target.x + target.width / 2,
    target.y + target.height / 2,
    { steps: 12 },
  );
  await page.mouse.up();
  await expect(canvas.locator('.life-map-cross-link')).toHaveCount(2);

  const zoom = page.locator('.life-map-zoom output');
  const initial = await zoom.textContent();
  await page.getByRole('button', { name: 'Phóng to', exact: true }).click();
  await expect(zoom).not.toHaveText(initial!);
  await page.reload();
  await expect(branch).toBeVisible();
  await expect(canvas.locator('.life-map-cross-link')).toHaveCount(2);
  await page.getByRole('button', { name: 'Vừa màn hình', exact: true }).click();
  await branch.click();
  await page
    .getByRole('button', { name: 'Sửa nút đã chọn', exact: true })
    .click();
  await expect(form.getByLabel('Ghi chú', { exact: true })).toHaveValue(
    'Luyện mỗi ngày',
  );
  await expect(
    form.getByRole('radio', { name: 'Xanh lá', exact: true }),
  ).toBeChecked();
});
