import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { FlashLibrary } from '../src/flashcards';

test('offline reviews synchronize via the workspace to a second device', async ({
  browser,
}) => {
  const cfg = JSON.parse(
    readFileSync(
      process.env.LBD_SUPABASE_TEST_CONFIG ?? '/tmp/lbd-auth-stack/public.json',
      'utf8',
    ),
  );
  const api = createClient(cfg.url, cfg.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const email = `flash-${randomUUID()}@example.com`;
  const password = `Lbd-${randomUUID()}!`;
  const signup = await api.auth.signUp({ email, password });
  expect(signup.error).toBeNull();
  const user = signup.data.user!.id;
  const desktop = await browser.newContext();
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const stored = (page: Page) =>
    page.evaluate(
      (id) =>
        JSON.parse(
          localStorage.getItem(`lbd-account:${id}:lbd-focus-v2-planner`) ??
            '{}',
        ).preferences?.flashcards,
      user,
    ) as Promise<FlashLibrary | undefined>;
  async function login(context: typeof desktop) {
    const page = await context.newPage();
    await page.goto('/?auth=login#Flashcard');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
    await page
      .getByRole('button', { name: 'Đăng nhập bằng email', exact: true })
      .click();
    await expect(page.locator('.sync-status')).toHaveClass(/synced/, {
      timeout: 15000,
    });
    return page;
  }
  try {
    const p = await login(desktop),
      q = await login(mobile);
    await p.getByRole('button', { name: 'Tạo Deck' }).click();
    await p.getByLabel('Tên Deck').fill('Giải tích');
    await p.getByRole('button', { name: 'Lưu Deck' }).click();
    await p.getByRole('button', { name: 'Thêm thẻ' }).click();
    await p
      .getByRole('textbox', { name: 'Front (Mặt trước)', exact: true })
      .fill('Đạo hàm của x²');
    await p
      .getByRole('textbox', { name: 'Back (Mặt sau)', exact: true })
      .fill('2x');
    await p.getByLabel('Thêm ảnh Back (Mặt sau)').setInputFiles({
      name: 'answer.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5xUAAAAASUVORK5CYII=',
        'base64',
      ),
    });
    await expect(p.getByAltText('Ảnh Back (Mặt sau)')).toBeVisible();
    await p.getByRole('button', { name: 'Lưu thẻ' }).click();
    await expect
      .poll(async () => (await stored(q))?.cards[0]?.back.text, {
        timeout: 20000,
      })
      .toBe('2x');
    expect((await stored(q))?.cards[0]?.back.image).toMatch(/^data:image\//);
    await desktop.setOffline(true);
    await p.getByRole('button', { name: /Bắt đầu ôn tập/ }).click();
    await p.getByRole('button', { name: 'Xem đáp án' }).click();
    await p.getByRole('button', { name: 'Rất nhớ 1 ngày' }).click();
    await p.getByRole('button', { name: 'Về Dashboard' }).click();
    const review = (await stored(p))?.reviews[0];
    expect(review?.plan).toMatchObject({
      repetitions: 1,
      interval: 1,
      ease: 2.6,
    });
    expect((await stored(q))?.reviews).toHaveLength(0);
    await desktop.setOffline(false);
    await expect
      .poll(async () => (await stored(q))?.reviews, { timeout: 20000 })
      .toEqual([review]);
    await q.reload();
    await expect(
      q.getByRole('button', { name: /Bắt đầu ôn tập/ }),
    ).toBeDisabled();
    await q.getByRole('button', { name: 'Lịch sử ôn' }).click();
    await expect(q.getByText('Rất nhớ', { exact: true })).toBeVisible();
    expect((await stored(q))?.cards[0]?.plan).toEqual(review?.plan);
  } finally {
    await desktop.close();
    await mobile.close();
    await api.auth.signOut();
  }
});
