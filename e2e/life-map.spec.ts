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

  await page.getByRole('button', { name: 'Vừa màn hình', exact: true }).click();
  await uploaded.click();
  await page.keyboard.press('Delete');
  await expect(uploaded).toHaveCount(0);
  await expect(images).toHaveCount(1);
  await page.keyboard.press('Meta+z');
  await expect(images).toHaveCount(2);
  await expect
    .poll(() =>
      card.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBe(1);
  await expect(card).toHaveAttribute('style', moved!);
  await page.reload();
  await expect(uploaded).toBeVisible();
  await canvas.focus();
  await page.keyboard.press('Meta+Shift+z');
  await expect(uploaded).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(card.locator('img')).toBeVisible();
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
  await expect(form.getByLabel('Ghi chú', { exact: true })).toHaveText(
    'Luyện mỗi ngày',
  );
  await expect(
    form.getByRole('radio', { name: 'Xanh lá', exact: true }),
  ).toBeChecked();
  await form.getByLabel('Ghi chú', { exact: true }).press('Delete');
  await expect(branch).toBeVisible();
  await form.getByRole('button', { name: 'Xóa nút', exact: true }).click();
  await expect(branch).toHaveCount(0);
  await page.keyboard.press('Meta+z');
  await expect(branch).toBeVisible();
  await health.click();
  await page.keyboard.press('Delete');
  await expect(canvas.locator('.life-map-cross-link')).toHaveCount(1);
  await page.keyboard.press('Meta+z');
  await expect(canvas.locator('.life-map-cross-link')).toHaveCount(2);
});

test('Life Map fills a fixed workspace and deletes a rectangular selection in one undo step', async ({
  page,
}) => {
  await page.goto('/#Task');
  const navigation = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await navigation
    .getByRole('button', { name: 'Life Map', exact: true })
    .click();
  const canvas = page.getByRole('region', { name: 'Bản đồ cuộc sống' });
  const health = canvas.getByRole('button', { name: 'Sức khỏe', exact: true });
  const money = canvas.getByRole('button', { name: 'Tài chính', exact: true });
  const fit = page.getByRole('button', { name: 'Vừa màn hình', exact: true });
  await expect(health).toBeVisible();
  await fit.click();
  expect(
    await page.evaluate(() => {
      window.scrollTo(0, 800);
      return (
        document.documentElement.scrollHeight <= innerHeight && scrollY === 0
      );
    }),
  ).toBe(true);
  const from = (await health.boundingBox())!,
    to = (await money.boundingBox())!;
  await page.mouse.move(from.x - 4, from.y - 4);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width + 4, to.y + to.height + 4, {
    steps: 9,
  });
  await expect(canvas.locator('.life-map-selection')).toBeVisible();
  await page.mouse.up();
  await expect(health).toHaveAttribute('aria-pressed', 'true');
  await expect(money).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas.locator('.life-map-node[data-selected]')).toHaveCount(2);
  await page.keyboard.press('Delete');
  await expect(health).toHaveCount(0);
  await expect(money).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(health).toBeVisible();
  await expect(money).toBeVisible();
  await page.getByRole('button', { name: 'Làm lại', exact: true }).click();
  await expect(
    canvas.getByRole('button', { name: /^(Sức khỏe|Tài chính)$/ }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Hoàn tác', exact: true }).click();
  await expect(health).toBeVisible();
  await expect(money).toBeVisible();

  const full = page.getByRole('button', {
    name: 'Mở toàn màn hình',
    exact: true,
  });
  const exit = page.getByRole('button', {
    name: 'Thoát toàn màn hình',
    exact: true,
  });
  await full.click();
  await expect(exit).toBeVisible();
  await expect
    .poll(() =>
      page.locator('.life-map').evaluate((section) => {
        const bounds = section.getBoundingClientRect();
        return (
          bounds.width >= innerWidth - 1 && bounds.height >= innerHeight - 1
        );
      }),
    )
    .toBe(true);
  await exit.click();
  await expect(full).toBeVisible();

  await page
    .locator('.life-map')
    .evaluate((section) =>
      Object.defineProperty(section, 'requestFullscreen', { value: undefined }),
    );
  await full.click();
  await expect(page.locator('.life-map')).toHaveAttribute(
    'data-fullscreen',
    'expanded',
  );
  await page.keyboard.press('Escape');
  await expect(full).toBeVisible();
});

test('Life Map creates text at the click point, snaps nearby nodes and keeps map tabs separate', async ({
  page,
}) => {
  await page.goto('/#Life%20Map');
  const canvas = page.getByRole('region', { name: 'Bản đồ cuộc sống' });
  const life = page.getByRole('tab', { name: 'Cuộc sống', exact: true });
  await expect(life).toHaveAttribute('aria-selected', 'true');
  await expect(
    canvas.getByRole('button', { name: 'Cuộc sống của tôi', exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Thêm bản đồ', exact: true }).click();
  const name = page.getByRole('textbox', { name: 'Tên bản đồ', exact: true });
  await name.fill('Đồ án');
  await name.press('Enter');
  const project = page.getByRole('tab', { name: 'Đồ án', exact: true });
  await expect(project).toHaveAttribute('aria-selected', 'true');
  await expect(canvas.locator('.life-map-node')).toHaveCount(0);

  const area = (await canvas.boundingBox())!;
  const create = async (x: number, y: number, title: string) => {
    await canvas.click({ position: { x: area.width * x, y: area.height * y } });
    const field = canvas.getByRole('textbox', { name: 'Tên nút mới' });
    await expect(field).toBeFocused();
    await field.fill(title);
    await field.press('Enter');
    await expect(
      canvas.getByRole('button', { name: title, exact: true }),
    ).toBeVisible();
  };
  await create(0.25, 0.52, 'Kế hoạch đồ án');
  await create(0.43, 0.74, 'Chương 1');
  await expect(canvas.locator('.life-map-links > path')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await create(0.76, 0.25, 'Tài liệu');
  await expect(canvas.locator('.life-map-links > path')).toHaveCount(1);

  const root = canvas.getByRole('button', {
    name: 'Kế hoạch đồ án',
    exact: true,
  });
  const material = canvas.getByRole('button', {
    name: 'Tài liệu',
    exact: true,
  });
  const target = (await root.locator('..').boundingBox())!;
  const start = (await material.locator('..').boundingBox())!;
  await page.mouse.move(
    start.x + start.width / 2 - 7,
    start.y + start.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    target.x + target.width + start.width / 2 + 5,
    target.y + target.height / 2,
    { steps: 10 },
  );
  await expect(canvas.locator('.life-map-snap-preview')).toBeVisible();
  await page.mouse.up();
  await expect(canvas.locator('.life-map-cross-link')).toHaveCount(1);

  await life.click();
  await expect(
    canvas.getByRole('button', { name: 'Cuộc sống của tôi', exact: true }),
  ).toBeVisible();
  await expect(root).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Hoàn tác', exact: true }),
  ).toBeDisabled();
  await project.click();
  await expect(root).toBeVisible();
  await expect(canvas.locator('.life-map-cross-link')).toHaveCount(1);
  await page.reload();
  await expect(project).toHaveAttribute('aria-selected', 'true');
  await expect(
    canvas.getByRole('button', { name: 'Chương 1', exact: true }),
  ).toBeVisible();
  await expect(canvas.locator('.life-map-cross-link')).toHaveCount(1);
});

test('resizes an image proportionally with mouse or touch, supports undo, and saves its size', async ({
  page,
  context,
}, testInfo) => {
  await page.goto('/#Life%20Map');
  const canvas = page.getByRole('region', { name: 'Bản đồ cuộc sống' });
  const photo = await page.evaluate(() => {
    const image = document.createElement('canvas');
    image.width = 80;
    image.height = 50;
    const brush = image.getContext('2d')!;
    brush.fillStyle = '#e8bd72';
    brush.fillRect(0, 0, image.width, image.height);
    return image.toDataURL().split(',')[1];
  });
  await page.getByLabel('Chọn tệp ảnh', { exact: true }).setInputFiles({
    name: 'Ảnh tùy chỉnh.png',
    mimeType: 'image/png',
    buffer: Buffer.from(photo, 'base64'),
  });
  const image = canvas.getByRole('button', {
    name: 'Ảnh tùy chỉnh.png',
    exact: true,
  });
  const card = image.locator('..');
  const handle = canvas.getByRole('button', {
    name: 'Đổi kích thước ảnh Ảnh tùy chỉnh.png',
    exact: true,
  });
  await expect(handle).toBeVisible();
  const dimensions = () =>
    card.evaluate((element: HTMLElement) => ({
      width: parseFloat(element.style.width),
      height: parseFloat(
        element.querySelector<HTMLElement>('.life-map-media')!.style.height,
      ),
      x: element.style.left,
      y: element.style.top,
    }));
  const before = await dimensions();
  const touch =
    testInfo.project.name === 'mobile'
      ? await context.newCDPSession(page)
      : undefined;
  const drag = async (dx: number, dy: number) => {
    const box = (await handle.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (touch) {
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      });
      for (let step = 1; step <= 5; step++) {
        await touch.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + (dx * step) / 5, y: y + (dy * step) / 5 }],
        });
      }
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 5 });
      await page.mouse.up();
    }
  };

  await drag(-32, -18);
  await expect
    .poll(async () => (await dimensions()).width)
    .toBeLessThan(before.width - 10);
  const small = await dimensions();
  await drag(44, 12);
  await expect
    .poll(async () => (await dimensions()).width)
    .toBeGreaterThan(small.width + 10);
  const enlarged = await dimensions();
  expect(enlarged.width / enlarged.height).toBeCloseTo(
    before.width / before.height,
    4,
  );
  expect(enlarged).toMatchObject({ x: before.x, y: before.y });
  await expect(canvas.locator('.life-map-cross-link')).toHaveCount(0);

  await page.getByRole('button', { name: 'Hoàn tác', exact: true }).click();
  await expect.poll(dimensions).toEqual(small);
  await page.getByRole('button', { name: 'Làm lại', exact: true }).click();
  await expect.poll(dimensions).toEqual(enlarged);
  await page.reload();
  await expect(image).toBeVisible();
  await expect.poll(dimensions).toEqual(enlarged);
  await expect(card.locator('img')).toBeVisible();
  if (!touch) {
    await image.click();
    await handle.press('ArrowLeft');
    await expect
      .poll(async () => (await dimensions()).width)
      .toBeLessThan(enlarged.width);
  }
});

test('detaches a selected image arrow without deleting the image, nodes, or other links', async ({
  page,
}, testInfo) => {
  await page.goto('/#Life%20Map');
  const canvas = page.getByRole('region', { name: 'Bản đồ cuộc sống' });
  const thinking = canvas.getByRole('button', { name: 'Tư duy', exact: true });
  const project = canvas.getByRole('button', { name: 'Dự án', exact: true });
  await expect(thinking).toBeVisible();
  await page.getByRole('button', { name: 'Vừa màn hình', exact: true }).click();
  await page.getByLabel('Chọn tệp ảnh', { exact: true }).setInputFiles({
    name: 'Ảnh liên kết.png',
    mimeType: 'image/png',
    buffer: png,
  });
  const image = canvas.getByRole('button', {
    name: 'Ảnh liên kết.png',
    exact: true,
  });
  await expect(image).toHaveAttribute('aria-pressed', 'true');
  const connect = page.getByRole('button', { name: 'Liên kết', exact: true });
  await connect.click();
  await thinking.click();
  const first = canvas.getByRole('button', {
    name: 'Liên kết Ảnh liên kết.png đến Tư duy',
    exact: true,
  });
  await expect(first).toHaveCount(1);
  await connect.click();
  await project.click();
  const second = canvas.getByRole('button', {
    name: 'Liên kết Ảnh liên kết.png đến Dự án',
    exact: true,
  });
  await expect(second).toHaveCount(1);
  const unlink = page.getByRole('button', { name: 'Gỡ liên kết', exact: true });
  await expect(unlink).toBeDisabled();

  const point = await first.evaluate((path: SVGPathElement) => {
    const matrix = path.getScreenCTM()!;
    for (const fraction of [0.5, 0.65, 0.35, 0.8]) {
      const { x, y } = path
        .getPointAtLength(path.getTotalLength() * fraction)
        .matrixTransform(matrix);
      if (document.elementFromPoint(x, y) === path) return { x, y };
    }
    throw Error('The link must have a clickable segment between the nodes.');
  });
  if (testInfo.project.name === 'mobile')
    await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(image).toHaveAttribute('aria-pressed', 'false');
  await expect(
    canvas.getByRole('textbox', { name: 'Tên nút mới' }),
  ).toHaveCount(0);
  await unlink.click();
  await expect(first).toHaveCount(0);
  await expect(second).toHaveCount(1);
  await expect(image.locator('img')).toBeVisible();
  await expect(thinking).toBeVisible();
  await expect(project).toBeVisible();
  await expect(
    page.getByText('Đã gỡ liên kết. Dùng Hoàn tác để khôi phục.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Hoàn tác', exact: true }).click();
  await expect(first).toHaveCount(1);
  await first.press('Enter');
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Delete');
  await expect(first).toHaveCount(0);
  await page.reload();
  await expect(second).toHaveCount(1);
  await expect(first).toHaveCount(0);
  await expect(image.locator('img')).toBeVisible();
});

test('Life Map fills its workspace and shows the running Focus shortcut at the top left', async ({
  page,
}) => {
  await page.goto('/#Focus');
  await page.getByLabel('Giờ', { exact: true }).fill('0');
  await page.getByLabel('Phút', { exact: true }).fill('10');
  await page.getByLabel('Giây', { exact: true }).fill('0');
  await page
    .getByRole('button', { name: 'Bắt đầu tập trung', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Tạm dừng', exact: true }),
  ).toBeVisible();
  const navigation = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await navigation
    .getByRole('button', { name: 'Life Map', exact: true })
    .click();

  const map = page.getByRole('region', { name: 'Life Map', exact: true });
  const canvas = map.getByRole('region', { name: 'Bản đồ cuộc sống' });
  const focusReturn = map.getByRole('button', {
    name: /Focus đang chạy · \d\d:\d\d:\d\d · Quay lại/,
  });
  await expect(canvas).toBeVisible();
  await expect(focusReturn).toBeVisible();
  await expect(
    map.getByText('Lưu trên trình duyệt này', { exact: true }),
  ).toHaveCount(0);
  await expect(
    map.getByRole('tab', { name: 'Cuộc sống', exact: true }),
  ).toBeVisible();

  const workspace = (await map.boundingBox())!;
  const board = (await canvas.boundingBox())!;
  const shortcut = (await focusReturn.boundingBox())!;
  expect(board.width).toBeGreaterThanOrEqual(workspace.width - 1);
  expect(board.height).toBeGreaterThan(workspace.height * 0.65);
  expect(shortcut.x - workspace.x).toBeLessThanOrEqual(10);
  expect(shortcut.y - workspace.y).toBeLessThanOrEqual(10);

  await focusReturn.click();
  await expect(
    navigation.getByRole('button', { name: 'Focus', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(
    page.getByRole('button', { name: 'Tạm dừng', exact: true }),
  ).toBeVisible();
});

test('deletes only the selected map tab and supports an empty map library', async ({
  page,
}) => {
  await page.goto('/#Life%20Map');
  const original = page.getByRole('tab', { name: 'Cuộc sống', exact: true });
  await expect(original).toBeVisible();
  const addMap = page.getByRole('button', { name: 'Thêm bản đồ', exact: true });
  await addMap.click();
  const rename = page.getByRole('textbox', { name: 'Tên bản đồ' });
  await rename.fill('Sơ đồ sẽ xóa');
  await rename.press('Enter');
  const extra = page.getByRole('tab', { name: 'Sơ đồ sẽ xóa', exact: true });
  await expect(extra).toHaveAttribute('aria-selected', 'true');
  const remove = page.getByRole('button', {
    name: 'Xóa bản đồ đang mở',
    exact: true,
  });
  page.once('dialog', (dialog) => dialog.dismiss());
  await remove.click();
  await expect(extra).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await remove.click();
  await expect(extra).toHaveCount(0);
  await expect(original).toHaveAttribute('aria-selected', 'true');
  await expect(
    page.getByRole('button', { name: 'Cuộc sống của tôi', exact: true }),
  ).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await remove.click();
  await expect(
    page.getByText('Chưa có bản đồ.', { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(original).toHaveCount(0);
  await expect(
    page.getByText('Chưa có bản đồ.', { exact: true }),
  ).toBeVisible();
  await addMap.click();
  await expect(rename).toBeFocused();
});

test('collapses and restores a linked image with its ancestor after reload', async ({
  page,
}) => {
  await page.goto('/#Life%20Map');
  const canvas = page.getByRole('region', { name: 'Bản đồ cuộc sống' });
  const thinking = canvas.getByRole('button', { name: 'Tư duy', exact: true });
  await expect(thinking).toBeVisible();
  await page.getByRole('button', { name: 'Vừa màn hình', exact: true }).click();
  await page.getByLabel('Chọn tệp ảnh', { exact: true }).setInputFiles({
    name: 'Ảnh liên kết.png',
    mimeType: 'image/png',
    buffer: png,
  });
  const image = canvas.getByRole('button', {
    name: 'Ảnh liên kết.png',
    exact: true,
  });
  await expect(image).toHaveAttribute('aria-pressed', 'true');
  const connect = page.getByRole('button', { name: 'Liên kết', exact: true });
  await connect.click();
  await thinking.click();
  const first = canvas.getByRole('button', {
    name: 'Liên kết Ảnh liên kết.png đến Tư duy',
    exact: true,
  });
  await expect(first).toHaveCount(1);
  await canvas.getByRole('button', { name: 'Thu gọn nhánh Kiến thức' }).click();
  await expect(thinking).toHaveCount(0);
  await expect(image).toHaveCount(0);
  await expect(first).toHaveCount(0);
  await page.reload();
  await canvas.getByRole('button', { name: 'Mở nhánh Kiến thức' }).click();
  await expect(thinking).toBeVisible();
  await expect(image).toBeVisible();
  await expect(first).toHaveCount(1);
  await page.getByRole('button', { name: 'Vừa màn hình', exact: true }).click();
  await canvas.getByRole('button', { name: 'Thu gọn nhánh Tư duy' }).click();
  await expect(image).toHaveCount(0);
  await expect(thinking).toBeVisible();
});

test('restores the same group frame after collapsing and reloading', async ({ page }) => {
  await page.goto('/#Life%20Map');
  const canvas = page.getByRole('region', { name: 'Bản đồ cuộc sống' });
  const child = canvas.getByRole('button', { name: 'Tư duy', exact: true });
  await expect(child).toBeVisible();
  await page.getByRole('button', { name: 'Vừa màn hình', exact: true }).click();
  await page.getByRole('button', { name: 'Tạo vùng', exact: true }).click();
  const box = (await child.boundingBox())!;
  await page.mouse.move(box.x - 6, box.y - 6);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 6, box.y + box.height + 6, { steps: 8 });
  await page.mouse.up();
  const frame = canvas.locator('[data-region-id]');
  await expect(frame).toHaveCount(1);
  await page.keyboard.press('Escape');
  const geometry = await frame.getAttribute('style');
  await canvas.getByRole('button', { name: 'Thu gọn nhánh Kiến thức' }).click();
  await expect(frame).toHaveCount(0);
  await page.reload();
  const expand = canvas.getByRole('button', { name: 'Mở nhánh Kiến thức' });
  await expect(expand).toBeVisible();
  await expect(frame).toHaveCount(0);
  await expand.click();
  await expect(frame).toHaveAttribute('style', geometry!);
});
