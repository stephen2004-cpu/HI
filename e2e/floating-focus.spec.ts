import { test, expect } from '@playwright/test';
test('floating clock follows Focus, supports touch and mouse, and remembers placement', async ({
  page,
  isMobile,
}) => {
  test.setTimeout(90000);
  await page.goto('/#Focus');
  const clock = page.locator('.float-focus');
  await expect(clock).toHaveCount(0);
  await page.getByLabel('Phút', { exact: true }).fill('25');
  await page
    .getByRole('button', { name: 'Bắt đầu tập trung', exact: true })
    .click();
  const time = clock.locator('.ff-time');
  await expect(time).toBeVisible();
  await page.goto('/#Flashcard');
  await expect(page.getByRole('button', { name: 'Tạo Deck' })).toBeVisible();
  await page.getByRole('button', { name: 'Tạo Deck' }).click();
  await expect(page.getByLabel('Tên Deck')).toBeVisible();
  await expect(clock).toBeVisible();
  await clock.getByLabel('Tạm dừng Focus').click();
  await clock.getByLabel('Tiếp tục Focus').click();
  await page.getByLabel('Tên Deck').fill('Test');
  await page.getByRole('button', { name: 'Lưu Deck' }).click();
  await expect(page.getByLabel('Tên Deck')).toHaveCount(0);
  const b = (await time.boundingBox())!;
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  if (isMobile) {
    const session = await page.context().newCDPSession(page);
    for (const [type, touchPoints] of [
      ['touchStart', [{ x, y }]],
      ['touchMove', [{ x: 100, y: 510 }]],
      ['touchEnd', []],
    ] as const) {
      await session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: [...touchPoints],
      });
    }
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(100, 510, { steps: 8 });
    await page.mouse.up();
  }
  await expect(page).toHaveURL(/Flashcard/);
  const moved = (await clock.boundingBox())!;
  expect(moved.x).toBeLessThan(110);
  expect(moved.y).toBeGreaterThan(460);
  await clock.getByLabel('Tạm dừng Focus').click();
  await expect(clock.getByLabel('Tiếp tục Focus')).toBeVisible();
  const frozen = await time.innerText();
  await page.reload();
  await expect(time).toHaveText(frozen);
  expect(Math.abs((await clock.boundingBox())!.x - moved.x)).toBeLessThan(3);
  await clock.getByLabel('Tiếp tục Focus').click();
  await expect(time).not.toHaveText(frozen);
  await clock.getByLabel('Tùy chọn đồng hồ nổi').click();
  await clock.getByText('Thu nhỏ').click();
  await clock.getByText(/Độ rõ/).click();
  await clock.getByLabel('Tùy chọn đồng hồ nổi').click();
  await expect(clock).toHaveCSS('opacity', '0.8');
  expect((await clock.boundingBox())!.width).toBeLessThan(moved.width);
  await page.setViewportSize({ width: 360, height: 500 });
  await expect
    .poll(async () => {
      const c = (await clock.boundingBox())!;
      return c.y + c.height;
    })
    .toBeLessThanOrEqual(500);
  await time.click();
  await expect(page).toHaveURL(/#Focus/);
  await clock.getByLabel('Tùy chọn đồng hồ nổi').click();
  await clock.getByText('Ẩn đồng hồ nổi').click();
  await expect(clock).toHaveCount(0);
  await page.getByLabel('Bật đồng hồ nổi').click();
  await expect(clock).toBeVisible();
});

test('supported desktop browsers can pause from a separate floating window', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile);
  await page.goto('/#Focus');
  test.skip(!(await page.evaluate(() => 'documentPictureInPicture' in window)));
  await page
    .getByRole('button', { name: 'Bắt đầu tập trung', exact: true })
    .click();
  const clock = page.locator('.float-focus');
  await clock.getByLabel('Tùy chọn đồng hồ nổi').click();
  await clock.getByText('Mở cửa sổ nổi').click();
  const pip = () =>
    page.evaluate(
      () =>
        (window as any).documentPictureInPicture.window?.document.querySelector(
          'button',
        )?.textContent,
    );
  await expect.poll(pip).toMatch(/\d+:\d+/);
  await page.evaluate(() =>
    (window as any).documentPictureInPicture.window.document
      .querySelector('button')
      .click(),
  );
  await expect(clock.getByLabel('Tiếp tục Focus')).toBeVisible();
  await clock.getByLabel('Tùy chọn đồng hồ nổi').click();
  await clock.getByText('Đóng cửa sổ nổi').click();
  await expect.poll(pip).toBeUndefined();
});
