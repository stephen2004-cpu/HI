import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.clock.setSystemTime(new Date(2026, 9, 26, 8));
});
test('habit streak links completed occurrences and flashes only when the saved chain grows', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      if (this.classList.contains('habit-streak-rays')) {
        const { dataset } = document.documentElement;
        dataset.streakFlashes = String(
          Number(dataset.streakFlashes ?? '0') + 1,
        );
      }
      return animate.call(this, keyframes, options);
    };
  });
  await page.goto('/#Thói%20quen');
  await page.evaluate(() => {
    localStorage.setItem(
      'lbd-focus-v2-habits',
      JSON.stringify({
        version: 1,
        habits: [
          {
            id: 'reading',
            name: 'Đọc sách',
            category: 'Cá nhân',
            days: [1, 3, 5],
            weeklyTarget: 3,
            minutes: 20,
            archived: false,
            logs: {
              '2026-10-14': 'done',
              '2026-10-16': 'done',
              '2026-10-19': 'done',
              '2026-10-21': 'rest',
              '2026-10-23': 'done',
            },
          },
        ],
      }),
    );
  });
  await page.reload();
  const streak = page.getByRole('status', { name: 'Chuỗi thói quen Đọc sách' });
  const cells = streak.locator('.habit-streak-node');
  const today = (status: string) =>
    page.getByRole('button', {
      name: `Đọc sách 2026-10-26: ${status}`,
      exact: true,
    });
  await expect(streak).toHaveText('4 lần liên tiếp');
  await expect(cells).toHaveCount(7);
  await expect(streak.locator('[data-filled]')).toHaveCount(4);

  await today('Chưa nhập').click();
  await expect(streak).toHaveText('5 lần liên tiếp');
  await expect(cells.nth(4)).toHaveAttribute('data-head', 'true');
  await expect(streak.locator('[data-filled]')).toHaveCount(5);
  await expect(page.locator('html')).toHaveAttribute(
    'data-streak-flashes',
    '1',
  );

  await page.reload();
  await expect(streak).toHaveText('5 lần liên tiếp');
  await expect(page.locator('html')).not.toHaveAttribute('data-streak-flashes');
  await today('Đã làm').click();
  await expect(streak).toHaveText('4 lần liên tiếp');
  await today('Tạm nghỉ').click();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await today('Chưa nhập').click();
  await expect(streak).toHaveText('5 lần liên tiếp');
  await expect(page.locator('html')).not.toHaveAttribute('data-streak-flashes');
});
test('habits weekly/monthly logs, edit, archive and restoration remain separate from tasks', async ({
  page,
}) => {
  await page.goto('/#Thói%20quen');
  await expect(
    page.getByRole('heading', { name: 'Thói quen của tôi' }),
  ).toBeVisible();
  await page.getByLabel('Tên thói quen', { exact: true }).fill('Đi bộ');
  await page
    .getByLabel('Lịch lặp tự động trên Calendar', { exact: true })
    .uncheck();
  await page
    .getByRole('button', { name: 'Tạo thói quen', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Đi bộ 2026-10-26: Chưa nhập', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Đi bộ 2026-10-26: Đã làm', exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Đi bộ 2026-10-26: Đã làm', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Đi bộ 2026-10-28: Chưa nhập',
      exact: true,
    }),
  ).toBeDisabled();
  await page
    .getByRole('button', { name: 'Đi bộ 2026-10-26: Đã làm', exact: true })
    .click();
  await expect(
    page.getByRole('button', {
      name: 'Đi bộ 2026-10-26: Tạm nghỉ',
      exact: true,
    }),
  ).toBeVisible();
  await page.getByLabel('Xem thói quen', { exact: true }).selectOption('month');
  await expect(page.locator('.habit-cell')).toHaveCount(31);
  await page
    .getByRole('button', { name: 'Sửa thói quen Đi bộ', exact: true })
    .click();
  await expect(
    page.getByRole('row').filter({ hasText: 'Đi bộ' }),
  ).toHaveAttribute('data-editing', 'true');
  await expect(page.locator('.habit-form')).toHaveCSS(
    'animation-name',
    'lbd-setup-in',
  );
  await page.getByLabel('Tên thói quen', { exact: true }).fill('Đi bộ nhẹ');
  await page
    .getByRole('button', { name: 'Lưu thói quen', exact: true })
    .click();
  await expect(
    page.getByRole('row').filter({ hasText: 'Đi bộ nhẹ' }),
  ).not.toHaveAttribute('data-editing');
  await expect(
    page.getByRole('button', {
      name: 'Đi bộ nhẹ 2026-10-26: Tạm nghỉ',
      exact: true,
    }),
  ).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Lưu trữ', exact: true }).click();
  await page.getByLabel('Hiện thói quen đã lưu trữ').check();
  await page
    .getByRole('button', { name: 'Khôi phục Đi bộ nhẹ', exact: true })
    .click();
  await expect(
    page.getByRole('button', {
      name: 'Đi bộ nhẹ 2026-10-26: Tạm nghỉ',
      exact: true,
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('lbd-focus-v2-tasks') ?? '{"tasks":[]}')
          .tasks.length,
    ),
  ).toBe(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test('explicit habit connection reuses occurrence and never checks habit when timer finishes', async ({
  page,
}) => {
  await page.goto('/#Thói%20quen');
  await page.getByLabel('Tên thói quen', { exact: true }).fill('Đọc');
  await page
    .getByLabel('Lịch lặp tự động trên Calendar', { exact: true })
    .uncheck();
  await page
    .getByRole('button', { name: 'Tạo thói quen', exact: true })
    .click();
  await page.getByRole('button', { name: 'Lên lịch Đọc', exact: true }).click();
  await expect(page.locator('.time-block')).toHaveCount(1);
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Thói quen', exact: true })
    .click();
  await page.getByRole('button', { name: 'Lên lịch Đọc', exact: true }).click();
  await expect(page.locator('.time-block')).toHaveCount(1);
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Thói quen', exact: true })
    .click();
  await page.getByRole('button', { name: 'Focus Đọc', exact: true }).click();
  await page.getByLabel('Giờ', { exact: true }).fill('0');
  await page.getByLabel('Phút', { exact: true }).fill('0');
  await page.getByLabel('Giây', { exact: true }).fill('2');
  await page
    .getByRole('button', { name: 'Bắt đầu tập trung', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Ghi nhận kết quả phiên', exact: true }),
  ).toBeVisible({ timeout: 6000 });
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Thói quen', exact: true })
    .click();
  await expect(
    page.getByRole('button', {
      name: 'Đọc 2026-10-26: Chưa nhập',
      exact: true,
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('lbd-focus-v2-tasks')!).tasks.length,
    ),
  ).toBe(1);
});
