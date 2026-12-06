import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import {
  habitScopeFixture,
  laterDate,
  name,
  now,
  selectedDate,
} from '../e2e/habit-scope-fixture';
import type { Workspace } from '../src/workspace';

const cfg = JSON.parse(
  readFileSync(
    process.env.LBD_SUPABASE_TEST_CONFIG ?? '/tmp/lbd-auth-stack/public.json',
    'utf8',
  ),
);

async function login(page: Page, email: string, password: string) {
  await page.clock.setSystemTime(now);
  await page.goto('/?auth=login#Thói%20quen');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page
    .getByRole('button', { name: 'Đăng nhập bằng email', exact: true })
    .click();
  await expect(page.locator('.sync-status')).toHaveClass(/synced/, {
    timeout: 15000,
  });
}

const stored = (page: Page, user: string) =>
  page.evaluate(
    (id) => ({
      habits: JSON.parse(
        localStorage.getItem(`lbd-account:${id}:lbd-focus-v2-habits`)!,
      ),
      tasks: JSON.parse(
        localStorage.getItem(`lbd-account:${id}:lbd-focus-v2-tasks`)!,
      ),
      planner: JSON.parse(
        localStorage.getItem(`lbd-account:${id}:lbd-focus-v2-planner`)!,
      ),
    }),
    user,
  ) as Promise<Pick<Workspace, 'habits' | 'tasks' | 'planner'>>;

test('habit schedule and future Checklist sync to a second signed-in device', async ({
  browser,
}) => {
  const api = createClient(cfg.url, cfg.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const email = `habit-scope-${randomUUID()}@example.com`;
  const password = `Lbd-${randomUUID()}!`;
  const signup = await api.auth.signUp({ email, password });
  expect(signup.error).toBeNull();
  const user = signup.data.user!.id;
  const workspace = habitScopeFixture();
  expect(
    (
      await api.rpc('lbd_commit_workspace', {
        expected_revision: 0,
        payload: workspace,
      })
    ).error,
  ).toBeNull();
  const desktop = await browser.newContext();
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const futureTask = workspace.tasks.tasks.find(
    (t) => t.habitDate === laterDate,
  )!;
  try {
    const p = await desktop.newPage();
    const q = await mobile.newPage();
    await login(p, email, password);
    await login(q, email, password);
    await p
      .getByRole('navigation')
      .getByRole('button', { name: 'Lịch', exact: true })
      .click();
    await p.getByLabel('Chế độ lịch').selectOption('day');
    await p
      .getByRole('button', { name: `Sửa lịch ${name}`, exact: true })
      .click();
    const dialog = p.getByRole('dialog');
    await dialog
      .getByLabel('Bắt đầu', { exact: true })
      .fill(`${selectedDate}T11:00`);
    await dialog
      .getByLabel('Kết thúc', { exact: true })
      .fill(`${selectedDate}T11:45`);
    await dialog
      .getByRole('button', { name: 'Lưu Time Block', exact: true })
      .click();
    await dialog
      .getByRole('button', { name: 'Áp dụng cho các lần sau', exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await stored(q, user)).planner.blocks.find(
            (b) => b.taskId === futureTask.id,
          )?.start,
        { timeout: 20000 },
      )
      .toBe(+new Date(`${laterDate}T11:00`));
    await p
      .getByRole('button', { name: `Time Block ${name}`, exact: true })
      .click();
    await p
      .getByLabel('Nội dung bước 2', { exact: true })
      .fill('Luyện lại theo dàn ý');
    await p
      .getByRole('group', { name: 'Phạm vi lưu Checklist' })
      .getByRole('button', { name: 'Áp dụng cho các lần sau', exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await stored(q, user)).habits.habits[0].checklistRules?.at(-1)
            ?.steps[1],
        { timeout: 20000 },
      )
      .toMatchObject({ text: 'Luyện lại theo dàn ý', done: false });
    await q.reload();
    await q
      .getByRole('navigation')
      .getByRole('button', { name: 'Focus', exact: true })
      .click();
    await q.getByLabel('Task đang tập trung').selectOption(futureTask.id);
    await expect(q.getByLabel('Nội dung bước 2', { exact: true })).toHaveValue(
      'Luyện lại theo dàn ý',
    );
    await expect(
      q.getByLabel('Hoàn thành bước 2', { exact: true }),
    ).not.toBeChecked();
    const synced = await stored(q, user);
    expect(synced.habits.habits[0].logs).toEqual(
      workspace.habits.habits[0].logs,
    );
  } finally {
    await desktop.close();
    await mobile.close();
    await api.auth.signOut();
  }
});
