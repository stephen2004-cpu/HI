import { test, expect } from '@playwright/test';
test('first real Focus, shop, reload and family', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install();
  await page.goto('/#LBD%20Falcon');
  const game = page.locator('.fa');
  const click = (name: string) =>
    game.getByRole('button', { name, exact: true }).first().click();
  await click('Bắt đầu hành trình');
  await expect(game).toContainText('50 xu');
  await game.screenshot({ path: '/tmp/' + testInfo.project.name + '-egg.png' });
  await click('Focus');
  for (const [label, n] of [
    ['Giờ', '0'],
    ['Phút', '25'],
    ['Giây', '0'],
  ])
    await page.getByLabel(label, { exact: true }).fill(n);
  await page.getByRole('button', { name: 'Bắt đầu tập trung' }).click();
  await expect(
    page.getByRole('button', { name: 'Tạm dừng', exact: true }),
  ).toBeVisible();

  const balance = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('lbd-focus-v2-planner')!).preferences
          .falcon.coins,
    );
  await page.clock.fastForward(61000);
  await expect.poll(balance).toBe(51);
  await page.getByRole('button', { name: 'Tạm dừng', exact: true }).click();
  await page.clock.fastForward(120000);
  await expect.poll(balance).toBe(51);
  await page.reload();
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await page.clock.fastForward(1440000);
  await expect.poll(balance).toBe(75);
  await page.goto('/#LBD%20Falcon');
  await page.reload();
  await expect(game).toContainText('Chào đời');
  await click('Cửa hàng');
  await click('Mua & cho ăn');
  await expect.poll(balance).toBe(70);
  await page.evaluate(() => {
    const k = 'lbd-focus-v2-planner';
    const d = JSON.parse(localStorage.getItem(k)!);
    Object.assign(d.preferences.falcon, { xp: 3010, total: 3010, coins: 200 });
    d.preferences.falcon.log.unshift({
      id: 'fixture',
      at: Date.now(),
      bird: 'Mây',
      label: 'Test',
      coins: 130,
      xp: 2935,
    });
    localStorage.setItem(k, JSON.stringify(d));
  });
  await page.reload();
  await click('Kết đôi');
  await click('Xây tổ chung miễn phí');
  await click('Đón con');
  await expect(game).toContainText('Nắng');
  await page.clock.fastForward(4000);
  await game.screenshot({ path: '/tmp/' + testInfo.project.name + '-fam.png' });
  page.once('dialog', (d) => d.accept());
  await click('Nắng');
  await page.reload();
  await expect(game).toContainText('60 EXP');
  await click('Gia phả');
  await expect(game).toContainText('THẾ HỆ 2');
  expect(errors).toEqual([]);
  expect(
    await game.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBeTruthy();
});
