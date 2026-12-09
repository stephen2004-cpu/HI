import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { LifeMap } from '../src/lifeMap';
import type { LifeMapLibrary } from '../src/lifeMapSync';

test('migrates an account’s local maps and images across origins, including offline edits and an additive import', async ({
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
  const email = `map-${randomUUID()}@example.com`;
  const password = `Lbd-${randomUUID()}!`;
  const signup = await api.auth.signUp({ email, password });
  expect(signup.error).toBeNull();
  const owner = signup.data.user!.id;

  const desktop = await browser.newContext();
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const localMap: LifeMap = {
    version: 1,
    nodes: [
      {
        id: 'plan',
        title: 'Đề cương đồ án',
        note: 'Ghi chú đã có',
        x: -200,
        y: -80,
        color: 'gold',
      },
      {
        id: 'picture',
        title: 'Ảnh sơ đồ.png',
        note: '',
        x: 100,
        y: -20,
        color: 'neutral',
        image: { width: 160, height: 110 },
      },
    ],
    links: [{ from: 'plan', to: 'picture' }],
  };
  const status = (page: Page) => page.locator('.sync-status');
  async function signIn(page: Page) {
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
    await page
      .getByRole('button', { name: 'Đăng nhập bằng email', exact: true })
      .click();
    await expect(status(page)).toHaveClass(/synced/, { timeout: 20000 });
  }
  try {
    const p = await desktop.newPage(),
      q = await mobile.newPage();
    await p.goto('/?auth=login#Life%20Map');
    await p.evaluate(
      async ({ owner, localMap }) => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('lbd-life-map', 1);
          request.onupgradeneeded = () => {
            request.result.createObjectStore('boards');
            request.result.createObjectStore('images');
          };
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        const canvas = document.createElement('canvas');
        canvas.width = 88;
        canvas.height = 53;
        canvas.getContext('2d')!.fillRect(0, 0, 88, 53);
        const image = await new Promise<Blob>((resolve) =>
          canvas.toBlob((blob) => resolve(blob!)),
        );
        const scope = JSON.stringify([owner, 'project']);
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(['boards', 'images'], 'readwrite');
          tx.objectStore('boards').put(
            {
              active: 'project',
              tabs: [
                { id: 'life', title: 'Cuộc sống' },
                { id: 'project', title: 'Đồ án' },
              ],
            },
            [owner, 'tabs'],
          );
          tx.objectStore('boards').put(localMap, scope);
          tx.objectStore('images').put(image, [scope, 'picture']);
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(tx.error);
        });
        db.close();
      },
      { owner, localMap },
    );
    await signIn(p);
    await expect(
      p.getByRole('tab', { name: 'Đồ án', exact: true }),
    ).toBeVisible();
    await expect
      .poll(
        async () => {
          const value = (await api.rpc('lbd_read_workspace')).data?.payload
            ?.planner?.preferences?.lifeMap as LifeMapLibrary | undefined;
          return value?.maps.find((map) => map.id === 'project')?.board.nodes[1]
            .syncedImage;
        },
        { timeout: 20000 },
      )
      .toMatch(/^data:image\/png;base64,/);
    const waitingForBackup = p.waitForEvent('download');
    await p.addScriptTag({
      content: readFileSync('docs/life-map-export-legacy.js', 'utf8'),
    });
    const legacyBackup = await (await waitingForBackup).path();
    expect(legacyBackup).not.toBeNull();
    await q.goto('http://localhost:5174/?auth=login#Life%20Map');
    await signIn(q);
    await q.getByRole('tab', { name: 'Đồ án', exact: true }).click();
    const mobileCanvas = q.getByRole('region', { name: 'Bản đồ cuộc sống' });
    await expect(
      mobileCanvas.getByRole('button', { name: 'Đề cương đồ án', exact: true }),
    ).toBeVisible();
    await expect(
      mobileCanvas.getByRole('button', {
        name: 'Liên kết Đề cương đồ án đến Ảnh sơ đồ.png',
      }),
    ).toHaveCount(1);
    await expect
      .poll(() =>
        mobileCanvas
          .locator('.life-map-media img')
          .evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBe(88);

    await desktop.setOffline(true);
    await p
      .getByRole('button', { name: 'Đề cương đồ án', exact: true })
      .click();
    await p
      .getByRole('button', { name: 'Sửa nút đã chọn', exact: true })
      .click();
    await p
      .getByLabel('Ghi chú', { exact: true })
      .fill('Chỉnh sửa khi mất mạng');
    await p.getByRole('button', { name: 'Lưu nút', exact: true }).click();
    await desktop.setOffline(false);
    await expect
      .poll(
        async () => {
          const value = (await api.rpc('lbd_read_workspace')).data?.payload
            ?.planner?.preferences?.lifeMap as LifeMapLibrary | undefined;
          return value?.maps.find((map) => map.id === 'project')?.board.nodes[0]
            .note;
        },
        { timeout: 20000 },
      )
      .toBe('Chỉnh sửa khi mất mạng');
    await q.reload();
    await q.getByRole('tab', { name: 'Đồ án', exact: true }).click();
    await q.getByRole('button', { name: 'Vừa màn hình', exact: true }).click();
    await q
      .getByRole('button', { name: 'Đề cương đồ án', exact: true })
      .click();
    await q
      .getByRole('button', { name: 'Sửa nút đã chọn', exact: true })
      .click();
    await expect(q.getByLabel('Ghi chú', { exact: true })).toHaveValue(
      'Chỉnh sửa khi mất mạng',
    );
    await q
      .getByRole('button', { name: 'Đóng chỉnh sửa', exact: true })
      .click();

    await q.getByLabel('Chọn tệp Life Map').setInputFiles(legacyBackup!);
    await expect(
      q.getByRole('tab', { name: 'Đồ án (bản nhập)', exact: true }),
    ).toBeVisible();
    await q.getByLabel('Chọn tệp Life Map').setInputFiles(legacyBackup!);
    await expect(
      q.getByRole('tab', { name: 'Đồ án (bản nhập)', exact: true }),
    ).toHaveCount(1);
    await expect(
      q.getByRole('tab', { name: 'Đồ án', exact: true }),
    ).toHaveCount(1);
    await expect(mobileCanvas.locator('.life-map-media img')).toBeVisible();
  } finally {
    await desktop.close();
    await mobile.close();
    await api.auth.signOut();
  }
});
