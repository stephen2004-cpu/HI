import { expect, test, type Locator, type Page } from '@playwright/test';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtwAAAABJRU5ErkJggg==',
  'base64',
);

test('resizes inline note images proportionally and restores the saved display size', async ({
  page,
}) => {
  await page.goto('/#Life%20Map');
  const node = page.getByRole('button', {
    name: 'Cuộc sống của tôi',
    exact: true,
  });
  const open = async () => {
    await node.click();
    await page
      .getByRole('button', { name: 'Sửa nút đã chọn', exact: true })
      .click();
  };
  await open();
  const file = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 320;
    const ink = canvas.getContext('2d')!;
    ink.fillStyle = '#ad823d';
    ink.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL().split(',')[1];
  });
  const note = page.getByRole('textbox', { name: 'Ghi chú', exact: true });
  await note.fill('Sơ đồ chiến thuật');
  await note.press('End');
  await note.press('Enter');
  await page
    .getByLabel('Chọn ảnh ghi chú', { exact: true })
    .setInputFiles({
      name: 'chien-thuat.png',
      mimeType: 'image/png',
      buffer: Buffer.from(file, 'base64'),
    });
  const image = note.getByRole('img', { name: 'Ảnh trong ghi chú' });
  await expect
    .poll(() => image.evaluate((item: HTMLImageElement) => item.naturalWidth))
    .toBe(640);
  const size = () =>
    image.evaluate((item: HTMLImageElement) => ({
      width: item.clientWidth,
      height: item.clientHeight,
    }));
  const initial = await size();
  expect(initial.width).toBeLessThanOrEqual(280);
  await image.click();
  const handle = page.getByRole('button', {
    name: 'Đổi kích thước ảnh trong ghi chú',
    exact: true,
  });
  await handle.scrollIntoViewIfNeeded();
  const from = await centre(handle);
  await drag(page, from, { x: from.x - 80, y: from.y - 40 });
  await expect
    .poll(async () => (await size()).width)
    .toBeLessThan(initial.width - 55);
  const small = await size();
  expect(small.width / small.height).toBeCloseTo(2, 1);
  await handle.press('ArrowRight');
  await expect.poll(async () => (await size()).width).toBe(small.width + 16);
  const resized = await size();
  await page.getByRole('button', { name: 'Lưu nút', exact: true }).click();
  await expect(note).toHaveCount(0);
  await page.reload();
  await open();
  await expect(note).toContainText('Sơ đồ chiến thuật');
  await expect.poll(size).toEqual(resized);
  await expect
    .poll(() => image.evaluate((item: HTMLImageElement) => item.naturalWidth))
    .toBe(640);
});

async function centre(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  if (test.info().project.name === 'mobile') {
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [from],
      });
      for (let step = 1; step <= 10; step++) {
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [
            {
              x: from.x + ((to.x - from.x) * step) / 10,
              y: from.y + ((to.y - from.y) * step) / 10,
            },
          ],
        });
      }
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    } finally {
      await session.detach();
    }
    return;
  }
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

test('wraps long titles, resizes their cards and preserves the action button and dimensions', async ({
  page,
}) => {
  await page.goto('/#Life%20Map');
  const original = page.getByRole('button', {
    name: 'Cuộc sống của tôi',
    exact: true,
  });
  await original.click();
  await page.getByRole('button', { name: 'Sửa nút đã chọn' }).click();
  const title =
    'Hành trình 100 ngày cải thiện kỹ thuật chơi cầu lông và theo dõi tiến độ luyện tập';
  await page.getByLabel('Tên nút', { exact: true }).fill(title);
  await page.getByRole('button', { name: 'Lưu nút', exact: true }).click();
  const button = page.getByRole('button', { name: title, exact: true });
  await button.click();
  const card = button.locator('..');
  const getLayout = () =>
    card.evaluate((element) => {
      const block = element.querySelector(
        '.life-map-node-title > span',
      ) as HTMLElement;
      const actions = element.querySelector('.life-map-node-actions')!;
      const lineHeight = parseFloat(getComputedStyle(block).lineHeight);
      return {
        height: block.offsetHeight,
        lineHeight,
        fits:
          block.getBoundingClientRect().right <=
          actions.getBoundingClientRect().left,
        width: (element as HTMLElement).offsetWidth,
      };
    });
  await expect.poll(async () => (await getLayout()).fits).toBe(true);
  expect((await getLayout()).height).toBeGreaterThan(
    (await getLayout()).lineHeight * 2,
  );
  const resize = page.getByRole('button', {
    name: `Đổi kích thước ô chữ ${title}`,
    exact: true,
  });
  const from = await centre(resize);
  await drag(page, from, { x: from.x + 38, y: from.y });
  await expect.poll(async () => (await getLayout()).width).toBeGreaterThan(220);
  const wider = (await getLayout()).width;
  await page.reload();
  await expect.poll(async () => (await getLayout()).width).toBe(wider);
  await button.click();
  await resize.press('ArrowLeft');
  await expect.poll(async () => (await getLayout()).width).toBe(wider - 16);
  await page.getByRole('button', { name: 'Hoàn tác', exact: true }).click();
  await expect.poll(async () => (await getLayout()).width).toBe(wider);
});

test('draws two persistent groups, moves their members and connects their borders', async ({
  page,
}) => {
  await page.goto('/#Life%20Map');
  await page.getByRole('button', { name: 'Thêm bản đồ', exact: true }).click();
  const tabName = page.getByRole('textbox', { name: 'Tên bản đồ' });
  await tabName.fill('Tập cầu lông');
  await tabName.press('Enter');
  const canvas = page.getByRole('region', { name: 'Bản đồ cuộc sống' });
  await expect(canvas.locator('.life-map-node')).toHaveCount(0);
  const area = (await canvas.boundingBox())!;
  const cards = [];
  for (const [name, x, y] of [
    ['Phông cầu', 0.49, 0.24],
    ['Đập cầu', 0.55, 0.4],
    ['Thứ 3', 0.51, 0.73],
  ] as const) {
    await canvas.click({ position: { x: area.width * x, y: area.height * y } });
    const draft = page.getByRole('textbox', { name: 'Tên nút mới' });
    await draft.fill(name);
    await draft.press('Enter');
    const card = canvas
      .getByRole('button', { name, exact: true })
      .locator('..');
    await expect(card).toBeVisible();
    cards.push(card);
    await page.keyboard.press('Escape');
  }
  const [first, second, third] = cards;
  const groupTool = page.getByRole('button', { name: 'Tạo vùng', exact: true });
  const titleField = page.getByLabel('Tên vùng', { exact: true });
  const saveRegion = page.getByRole('button', {
    name: 'Lưu vùng',
    exact: true,
  });
  const group = async (title: string, top: Locator, bottom: Locator) => {
    const a = (await top.boundingBox())!;
    const b = (await bottom.boundingBox())!;
    await groupTool.click();
    await drag(
      page,
      { x: Math.min(a.x, b.x) - 9, y: a.y - 10 },
      { x: Math.max(a.x + a.width, b.x + b.width) + 9, y: b.y + b.height + 10 },
    );
    await titleField.fill(title);
    await saveRegion.click();
  };
  await group('Kỹ thuật', first, second);
  await group('Lịch tập', third, third);
  const regionTitle = canvas.getByRole('button', {
    name: 'Vùng Kỹ thuật',
    exact: true,
  });
  const region = regionTitle.locator('..');
  const positions = () =>
    Promise.all(
      [region, first, second, third].map((card) =>
        card.evaluate((element) => ({
          x: (element as HTMLElement).offsetLeft,
          y: (element as HTMLElement).offsetTop,
        })),
      ),
    );
  const before = await positions();
  const start = await centre(regionTitle);
  await drag(page, start, { x: start.x - 23, y: start.y + 21 });
  await expect
    .poll(async () => (await positions())[0].x)
    .toBeLessThan(before[0].x);
  const after = await positions();
  const offset = { x: after[0].x - before[0].x, y: after[0].y - before[0].y };
  expect(after).toEqual(
    before.map((point, index) =>
      index === 3 ? point : { x: point.x + offset.x, y: point.y + offset.y },
    ),
  );
  const port = canvas.getByRole('button', {
    name: 'Nối vùng Kỹ thuật từ phải',
    exact: true,
  });
  const destination = canvas.getByRole('button', {
    name: 'Nối vùng Lịch tập từ phải',
    exact: true,
  });
  await drag(page, await centre(port), await centre(destination));
  const link = canvas.getByRole('button', {
    name: 'Liên kết Kỹ thuật đến Lịch tập',
    exact: true,
  });
  await expect(link).toHaveCount(1);
  await page.reload();
  await expect(link).toHaveCount(1);
  expect(await positions()).toEqual(after);
  await regionTitle.press('Enter');
  await page.keyboard.press('Delete');
  await expect(regionTitle).toHaveCount(0);
  await expect(link).toHaveCount(0);
  await expect(first).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(link).toHaveCount(1);
});

test('expands the editor and saves formatted notes and inline images without making an image node', async ({
  page,
}, info) => {
  await page.goto('/#Life%20Map');
  const node = page.getByRole('button', {
    name: 'Cuộc sống của tôi',
    exact: true,
  });
  const open = async () => {
    await node.click();
    await page
      .getByRole('button', { name: 'Sửa nút đã chọn', exact: true })
      .click();
  };
  await open();
  const inspector = page.getByRole('complementary', { name: 'Chỉnh sửa nút' });
  const width = async () => (await inspector.boundingBox())!.width;
  const initial = await width();
  await inspector
    .getByRole('button', { name: 'Thu nhỏ khung chỉnh sửa', exact: true })
    .click();
  await expect(inspector).toHaveAttribute('data-size', 'compact');
  expect(await width()).toBeLessThan(initial);
  await inspector
    .getByRole('button', { name: 'Mở rộng khung chỉnh sửa', exact: true })
    .click();
  await expect(inspector).toHaveAttribute('data-size', 'wide');
  if (info.project.name === 'desktop')
    expect(await width()).toBeGreaterThan(initial);
  const note = inspector.getByRole('textbox', { name: 'Ghi chú', exact: true });
  await note.fill('Kế hoạch luyện tập');
  await note.press('Control+a');
  await inspector.getByRole('button', { name: 'In đậm', exact: true }).click();
  await inspector
    .getByRole('button', { name: 'Canh giữa', exact: true })
    .click();
  await note.press('End');
  await note.press('Enter');
  await inspector
    .getByLabel('Chọn ảnh ghi chú', { exact: true })
    .setInputFiles({ name: 'sodo.png', mimeType: 'image/png', buffer: png });
  await expect(note.locator('img')).toHaveCount(1);
  await inspector.getByRole('button', { name: 'Lưu nút', exact: true }).click();
  await expect(inspector).toHaveCount(0);
  await page.reload();
  await open();
  await expect(
    note.locator('[style*="text-align: center"] strong').first(),
  ).toHaveText('Kế hoạch luyện tập');
  await expect
    .poll(() =>
      note
        .locator('img')
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBe(1);
  await expect(page.locator('.life-map-node[data-image]')).toHaveCount(0);
});
