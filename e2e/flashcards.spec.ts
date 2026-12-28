import { expect, test, type Page } from '@playwright/test';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5xUAAAAASUVORK5CYII=',
  'base64',
);
const today = new Date(2026, 11, 9, 12);
const readPlanner = (page: Page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem('lbd-focus-v2-planner')!),
  );

async function deck(page: Page, name: string) {
  await page.goto('/#Flashcard');
  await page.getByRole('button', { name: 'Tạo Deck' }).click();
  await page.getByLabel('Tên Deck').fill(name);
  await page.getByLabel('Chủ đề', { exact: true }).fill('Từ vựng');
  await page.getByRole('button', { name: 'Lưu Deck' }).click();
}

test('creates a formatted card with an image and saves a fixed-interval review after reload', async ({
  page,
}) => {
  await page.clock.setSystemTime(today);
  await deck(page, 'Tiếng Anh');
  await page.getByRole('button', { name: 'Thêm thẻ' }).click();
  await page
    .getByRole('textbox', { name: 'Front (Mặt trước)', exact: true })
    .fill('What does **learn** mean?');
  await page
    .getByRole('textbox', { name: 'Back (Mặt sau)', exact: true })
    .fill('Học');
  await page
    .getByLabel('Thêm ảnh Back (Mặt sau)')
    .setInputFiles({ name: 'learn.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByAltText('Ảnh Back (Mặt sau)')).toBeVisible();
  await page.getByRole('button', { name: 'Xem mặt sau' }).click();
  await expect(page.getByAltText('Hình minh họa mặt sau')).toBeVisible();
  await page.getByRole('button', { name: 'Lưu thẻ' }).click();
  await page.getByRole('button', { name: /Bắt đầu ôn tập/ }).click();
  await expect(
    page.getByRole('button', { name: 'Nhớ 4 ngày', exact: true }),
  ).toBeDisabled();
  await expect(page.locator('.flash-study-card strong')).toHaveText('learn');
  await expect(
    page.locator('.flash-study-card').getByText('Học', { exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Xem đáp án' }).click();
  await expect(page.getByAltText('Hình minh họa đáp án')).toBeVisible();
  for (const name of [
    'Chưa nhớ 1 ngày',
    'Khó 2 ngày',
    'Nhớ 4 ngày',
    'Dễ 7 ngày',
  ]) {
    await expect(page.getByRole('button', { name, exact: true })).toBeEnabled();
  }
  await page.getByRole('button', { name: 'Nhớ 4 ngày', exact: true }).click();
  await page.getByRole('button', { name: 'Về Dashboard' }).click();
  await page.reload();
  await expect(
    page.getByRole('button', { name: /Bắt đầu ôn tập/ }),
  ).toBeDisabled();
  await page.getByRole('button', { name: '7 ngày tới' }).click();
  await expect(
    page.getByRole('listitem').filter({ hasText: '13/12' }),
  ).toContainText('1');
  await page.getByRole('button', { name: 'Lịch sử ôn' }).click();
  await expect(page.getByText('Ôn lại 13/12 · 4 ngày')).toBeVisible();
  await page.clock.setSystemTime(new Date(2026, 11, 13, 12));
  await page.reload();
  await expect(
    page.getByRole('button', { name: /Bắt đầu ôn tập \(1 thẻ\)/ }),
  ).toBeEnabled();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test('reuses Calendar, Habit and Life Map links without duplicates', async ({
  page,
}) => {
  await page.clock.setSystemTime(today);
  await deck(page, 'Toán');
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Lên lịch ôn' }).click();
    await page.getByLabel('Ngày giờ ôn').fill(`2026-12-09T${13 + i}:00`);
    await page.getByRole('button', { name: 'Lưu lịch ôn' }).click();
    await expect(
      page.locator('#feature-navigation button').filter({ hasText: /^Lịch$/ }),
    ).toHaveAttribute('aria-current', 'page');
    await page.goto('/#Flashcard');
    await page.getByRole('button', { name: /Toán.*Từ vựng/ }).click();
  }
  const planner = await readPlanner(page);
  expect(
    planner.blocks.filter(
      (block: { title: string }) => block.title === 'Ôn Toán',
    ),
  ).toHaveLength(1);
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Tạo Habit' }).click();
    await page.getByRole('button', { name: 'Lưu Habit' }).click();
    await expect(
      page
        .locator('#feature-navigation button')
        .filter({ hasText: /^Thói quen$/ }),
    ).toHaveAttribute('aria-current', 'page');
    await page.goto('/#Flashcard');
    await page.getByRole('button', { name: /Toán.*Từ vựng/ }).click();
  }
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('lbd-focus-v2-habits')!).habits.filter(
          (habit: { name: string }) => habit.name === 'Ôn Toán',
        ).length,
    ),
  ).toBe(1);
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Gắn Life Map' }).click();
    await page.getByRole('button', { name: 'Gắn Deck' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Đã gắn Deck' }),
    ).toBeVisible();
  }
  await page.goto('/#Life%20Map');
  const node = page.getByRole('button', { name: 'Toán', exact: true });
  await expect(node).toHaveCount(1);
  await node.click();
  await page.getByRole('button', { name: 'Mở Deck', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Toán', exact: true }),
  ).toBeVisible();
});

test('edits and deletes cards and Decks by ID while preserving review history', async ({
  page,
}) => {
  await deck(page, 'Deck cần sửa');
  await page.getByRole('button', { name: 'Sửa Deck' }).click();
  await page.getByLabel('Tên Deck').fill('Deck đã sửa');
  await page.getByLabel('Chủ đề', { exact: true }).fill('Toán');
  await page.getByRole('button', { name: 'Lưu Deck' }).click();
  await page.getByRole('button', { name: 'Thêm thẻ' }).click();
  await page
    .getByRole('textbox', { name: 'Front (Mặt trước)', exact: true })
    .fill('Câu hỏi');
  await page
    .getByRole('textbox', { name: 'Back (Mặt sau)', exact: true })
    .fill('Đáp án');
  await page.getByRole('button', { name: 'Lưu thẻ' }).click();
  await page
    .getByRole('button', { name: 'Sửa thẻ Câu hỏi', exact: true })
    .click();
  await page
    .getByRole('textbox', { name: 'Back (Mặt sau)', exact: true })
    .fill('Đáp án đã cập nhật');
  await page.getByRole('button', { name: 'Lưu thẻ' }).click();
  await page.getByRole('button', { name: /Bắt đầu ôn tập/ }).click();
  await page.getByRole('button', { name: 'Xem đáp án' }).click();
  await expect(
    page.getByText('Đáp án đã cập nhật', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Khó 2 ngày', exact: true }).click();
  await page.getByRole('button', { name: 'Về Dashboard' }).click();
  page.on('dialog', (dialog) => dialog.accept());
  await page
    .getByRole('button', { name: 'Xóa thẻ Câu hỏi', exact: true })
    .click();
  await expect(page.getByText('Deck này chưa có thẻ.')).toBeVisible();
  await page.getByRole('button', { name: 'Xóa Deck', exact: true }).click();
  await expect(page.getByRole('button', { name: /Deck đã sửa/ })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: 'Lịch sử ôn' }).click();
  await expect(page.getByText('Deck đã xóa', { exact: true })).toBeVisible();
});

test('isolates Decks, caps mixed sessions and moves cards without resetting progress', async ({
  page,
}) => {
  await deck(page, 'Đồ ăn');
  await page.evaluate(() => {
    const key = 'lbd-focus-v2-planner',
      data = JSON.parse(localStorage.getItem(key)!);
    const f = data.preferences.flashcards;
    f.decks.push({ ...f.decks[0], id: 'trip', name: 'Du lịch' });
    f.cards = Array.from({ length: 23 }, (_, i) => ({
      id: String(i),
      deckId: i < 2 ? f.decks[0].id : 'trip',
      front: { text: 'Word' + i },
      back: { text: 'Meaning' + i },
    }));
    f.cards[0].plan = {
      ease: 2.5,
      interval: 4,
      repetitions: 1,
      due: '2099-01-01',
    };
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' });
  await button('Mới · 22 thẻ').click();
  await expect(page.getByLabel('Tiến độ phiên ôn')).toHaveAttribute(
    'max',
    '10',
  );
  await button('Thoát').click();
  await button(/^Đồ ăn/).click();
  await button('Mới · 1 thẻ').click();
  await expect(page.locator('.flash-study-card')).toContainText('Word1');
  await button('Thoát').click();
  await button('> 7 ngày · 1 thẻ').click();
  await expect(page.locator('.flash-study-card')).toContainText('Word0');
  await button('Thoát').click();
  await button('Quay lại tổng quan').click();
  await expect(button('Mới · 22 thẻ')).toBeEnabled();
  await button(/^Đồ ăn/).click();
  await button('Bắt đầu ôn tập (2 thẻ)').click();
  await expect(page.locator('.flash-study-card')).toContainText('Word1');
  await button('Thoát').click();
  await button('Ôn chung tất cả Deck').click();
  await button('20 thẻ').click();
  await expect(button('Bắt đầu ôn tập (20 thẻ)')).toBeEnabled();
  await button('Tùy chỉnh').click();
  await page.getByLabel('Số thẻ tùy chỉnh').fill('3');
  await button('Bắt đầu ôn tập (3 thẻ)').click();
  await expect(page.getByLabel('Tiến độ phiên ôn')).toHaveAttribute('max', '3');
  await button('Thoát').click();
  await button(/^Đồ ăn/).click();
  await page.getByLabel('Chọn thẻ Word0').check();
  await page.getByLabel('Chọn thẻ Word1').check();
  await button('Chuyển Deck').click();
  await page.getByLabel('Deck đích').selectOption('trip');
  await button('Xác nhận chuyển').click();
  await page.reload();
  const cards = (await readPlanner(page)).preferences.flashcards.cards;
  expect(cards.every((c: { deckId: string }) => c.deckId === 'trip')).toBe(
    true,
  );
  expect(cards[0].plan.due).toBe('2099-01-01');
});

test('early reviews can keep the schedule or rerate from today without losing history', async ({
  page,
}) => {
  await page.clock.setSystemTime(today);
  await deck(page, 'Ôn sớm');
  await page.evaluate(() => {
    const key = 'lbd-focus-v2-planner';
    const data = JSON.parse(localStorage.getItem(key)!);
    const f = data.preferences.flashcards;
    f.cards = [
      {
        id: 'early',
        deckId: f.decks[0].id,
        front: { text: 'A' },
        back: { text: 'B' },
        plan: { ease: 2.5, interval: 7, repetitions: 1, due: '2026-12-15' },
      },
    ];
    localStorage.setItem(key, JSON.stringify(data));
  });
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' });
  const library = async () => (await readPlanner(page)).preferences.flashcards;
  const start = async () => {
    await page.reload();
    await button(/^Ôn sớm/).click();
    await button(/Bắt đầu ôn tập/).click();
    await expect(page.locator('.flash-ratings button:disabled')).toHaveCount(4);
    await expect(button(/Giữ lịch ôn/)).toBeDisabled();
    await button('Xem đáp án').click();
    await expect(page.locator('.flash-ratings button:enabled')).toHaveCount(4);
  };
  const original = await library();
  await start();
  await button(/Giữ lịch ôn 15\/12/).click();
  await expect(button('Về Dashboard')).toBeVisible();
  expect(await library()).toEqual(original);
  for (const [label, days, due] of [
    ['Chưa nhớ', 1, '10'],
    ['Khó', 2, '11'],
    ['Nhớ', 4, '13'],
    ['Dễ', 7, '16'],
  ] as const) {
    await start();
    const prior = await library();
    await button(label + ' ' + days + ' ngày').click();
    await expect(button('Về Dashboard')).toBeVisible();
    const next = await library();
    expect(next.cards[0].plan).toMatchObject({
      interval: days,
      due: '2026-12-' + due,
    });
    expect(next.reviews).toHaveLength(prior.reviews.length + 1);
    expect(next.reviews.slice(0, -1)).toEqual(prior.reviews);
  }
});
