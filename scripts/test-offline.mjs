// Run against preview built with VITE_SUPABASE_URL=https://offline-test.invalid
// and VITE_SUPABASE_PUBLISHABLE_KEY=test.
import { chromium, expect } from '@playwright/test';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      baseURL: 'http://127.0.0.1:4173',
    });
    let revision = 0,
      payload = null;
    await context.route('https://offline-test.invalid/**', async (route) => {
      const req = route.request();
      if (req.url().endsWith('/lbd_read_workspace'))
        return route.fulfill({ json: { revision, payload } });
      if (req.url().endsWith('/lbd_commit_workspace')) {
        const body = req.postDataJSON();
        expect(body.expected_revision).toBe(revision);
        payload = body.payload;
        return route.fulfill({ json: ++revision });
      }
      return route.abort();
    });
    let page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.goto('/');
    await page.evaluate(async () => {
      localStorage.setItem(
        'lbd-supabase-auth',
        JSON.stringify({
          access_token: 'test',
          refresh_token: 'test',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: 'test', email: 'test@example.org' },
        }),
      );
      await navigator.serviceWorker.ready;
    });
    await page.goto('/?start=1#Task');
    await expect(page.locator('.sync-status.synced')).toBeVisible();
    const nav = page.locator('#feature-navigation');
    if (width === 390) {
      await expect(nav).toBeHidden();
      await page.locator('.feature-menu').click();
      await expect(nav).toBeVisible();
      await nav.getByText('Task', { exact: true }).click();
      await expect(nav).toBeHidden();
    } else await expect(nav).toBeVisible();
    await context.setOffline(true);
    await page.close();
    async function reopen() {
      const p = await context.newPage();
      p.setDefaultTimeout(7000);
      await p.goto('/#Task');
      await expect(p.locator('.sync-status')).toContainText('Ngoại tuyến');
      return p;
    }
    page = await reopen();
    await page.getByLabel('Tên công việc').fill('Offline');
    await page.getByRole('button', { name: 'Thêm Task', exact: true }).click();
    await page
      .locator('.task-card')
      .getByRole('button', { name: 'Sửa', exact: true })
      .click();
    await page.getByLabel('Tên công việc').fill('Offline edited');
    await page.getByRole('button', { name: 'Lưu Task', exact: true }).click();
    await expect(page.locator('.task-card')).toContainText('Offline edited');
    await page.close();
    page = await reopen();
    await expect(page.locator('.task-card')).toContainText('Offline edited');
    await context.setOffline(false);
    await expect
      .poll(() => payload?.tasks.tasks.map((t) => t.title), { timeout: 10000 })
      .toEqual(['Offline edited']);
    await expect(page.locator('.sync-status.synced')).toBeVisible();
    await context.setOffline(true);
    await page
      .locator('.task-card')
      .getByRole('button', { name: 'Xóa', exact: true })
      .click();
    await page
      .getByRole('button', { name: 'Xác nhận xóa', exact: true })
      .click();
    await page.close();
    page = await reopen();
    await expect(page.getByLabel('Tên công việc')).toBeVisible();
    await expect(page.locator('.task-card')).toHaveCount(0);
    await context.setOffline(false);
    await expect
      .poll(() => payload.tasks.tasks.filter((t) => !t.deletedAt).length, {
        timeout: 10000,
      })
      .toBe(0);
    await context.setOffline(true);
    await page.goto('/#Life%20Map');
    const branch = page.getByRole('button', { name: 'Tư duy', exact: true });
    await expect(branch).toBeVisible();
    await page.getByRole('button', { name: 'Thu gọn nhánh Kiến thức' }).click();
    await expect(branch).toHaveCount(0);
    await page.close();
    await context.setOffline(false);
    page = await context.newPage();
    await page.goto('/#Life%20Map');
    await expect(page.locator('.sync-status.synced')).toBeVisible({
      timeout: 10000,
    });
    await expect(
      page.getByRole('button', { name: /Mở nhánh Kiến thức/ }),
    ).toBeVisible();
    expect(
      payload.planner.preferences.lifeMap.maps[0].board.nodes.some(
        (node) => node.title === 'Kiến thức' && node.collapsed,
      ),
    ).toBe(true);
    console.log(width, 'passed');
    await context.close();
  }
} finally {
  await browser.close();
}
