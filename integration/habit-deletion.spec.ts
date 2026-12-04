import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { emptyWorkspace } from '../src/workspace';
import { setHabitSchedule, deleteHabit, type Habit } from '../src/habits';
import { begin, record } from '../src/engine';
const cfg = JSON.parse(
  readFileSync(
    process.env.LBD_SUPABASE_TEST_CONFIG ?? '/tmp/lbd-auth-stack/public.json',
    'utf8',
  ),
);
const client = () =>
  createClient(cfg.url, cfg.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
function fixture() {
  const w = emptyWorkspace(),
    now = Date.now();
  const h: Habit = setHabitSchedule(
    {
      id: randomUUID(),
      name: 'Xóa an toàn',
      category: 'Cá nhân',
      days: [0, 1, 2, 3, 4, 5, 6],
      weeklyTarget: 7,
      minutes: 25,
      archived: false,
      logs: { '2026-10-26': 'done' },
    },
    '2026-10-26',
    '09:00',
  );
  w.habits.habits = [h];
  w.tasks.tasks = [
    {
      id: 'independent',
      title: 'Task độc lập',
      notes: '',
      group: 'do',
      color: '',
      completed: false,
    },
  ];
  w.planner.blocks = [
    {
      id: 'future',
      taskId: 'habit-occurrence',
      title: h.name,
      start: now + 86400000,
      end: now + 90000000,
      color: '',
      recurringHabitId: h.id,
      habitDate: '2026-11-01',
    },
  ];
  const run = begin(
    'timer',
    [
      {
        id: 's',
        name: 'Giữ Focus History',
        kind: 'study',
        seconds: 60,
        sound: 'bell',
      },
    ],
    false,
    now - 120000,
  );
  run.taskId = 'habit-occurrence';
  w.timer.snapshot.history = [record(run, now - 60000, 'completed')];
  return { w, h };
}
async function login(page: Page, email: string, password: string) {
  await page.goto('/?auth=login#Thói%20quen');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page
    .getByRole('button', { name: 'Đăng nhập bằng email', exact: true })
    .click();
  await expect(
    page.getByRole('button', {
      name: 'Sửa thói quen Xóa an toàn',
      exact: true,
    }),
  ).toBeVisible();
}

test('permanent deletion survives offline device conflicts, use-local, refresh, logout/login and legacy writes; ledger RLS isolates owners', async ({
  browser,
}) => {
  const a = client(),
    email = `deletion-${randomUUID()}@example.com`,
    pass = `Lbd-${randomUUID()}!`,
    { w, h } = fixture();
  const signup = await a.auth.signUp({ email, password: pass });
  expect(signup.error === null).toBe(true);
  expect(
    (await a.rpc('lbd_commit_workspace', { expected_revision: 0, payload: w }))
      .error === null,
  ).toBe(true);
  const desktop = await browser.newContext(),
    phone = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
  const p = await desktop.newPage(),
    q = await phone.newPage();
  await login(p, email, pass);
  await login(q, email, pass);
  await phone.setOffline(true);
  await q
    .getByRole('button', { name: 'Sửa thói quen Xóa an toàn', exact: true })
    .click();
  await q
    .getByLabel('Tên thói quen', { exact: true })
    .fill('Bản chỉnh offline');
  await q.getByRole('button', { name: 'Lưu thói quen', exact: true }).click();
  await p
    .getByRole('button', { name: 'Sửa thói quen Xóa an toàn', exact: true })
    .click();
  await p.getByRole('button', { name: 'Xóa vĩnh viễn', exact: true }).click();
  await expect(p.locator('.habit-table tbody tr')).toHaveCount(0);
  await expect(p.locator('.sync-status')).toContainText('Đã đồng bộ', {
    timeout: 15000,
  });
  await p.reload();
  await expect(
    p.getByRole('button', { name: 'Tài khoản & đồng bộ', exact: true }),
  ).toBeVisible();
  await expect(
    p.getByRole('heading', { name: 'Thói quen của tôi', exact: true }),
  ).toBeVisible();
  await expect(p.locator('.habit-table tbody tr')).toHaveCount(0);
  if (
    !(await p
      .getByRole('heading', { name: 'Tài khoản & đồng bộ', exact: true })
      .isVisible())
  )
    await p
      .getByRole('button', { name: 'Tài khoản & đồng bộ', exact: true })
      .click();
  await p.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await loginAfterDeletion(p, email, pass);
  await phone.setOffline(false);
  await expect(q.locator('.sync-status')).toContainText(/thay đổi|thiết bị/, {
    timeout: 15000,
  });
  await expect(q.locator('.habit-table tbody tr')).toHaveCount(0);
  if (
    !(await q
      .getByRole('heading', { name: 'Tài khoản & đồng bộ', exact: true })
      .isVisible())
  )
    await q
      .getByRole('button', { name: 'Tài khoản & đồng bộ', exact: true })
      .click();
  q.once('dialog', (d) => d.accept());
  await q
    .getByRole('button', { name: 'Dùng bản thiết bị này', exact: true })
    .click();
  await expect(q.locator('.habit-table tbody tr')).toHaveCount(0);
  await expect(q.locator('.sync-status')).toContainText('Đã đồng bộ', {
    timeout: 15000,
  });
  const current = await a.rpc('lbd_read_workspace');
  expect(current.data.payload.habits.habits[0].deletedAt > 0).toBe(true);
  expect(current.data.payload.habits.habits[0].logs).toEqual(h.logs);
  expect(current.data.payload.timer.snapshot.history).toEqual(
    w.timer.snapshot.history,
  );
  expect(
    current.data.payload.tasks.tasks.some(
      (t: { id: string }) => t.id === 'independent',
    ),
  ).toBe(true);
  expect(current.data.payload.planner.blocks[0].cancelled).toBe(true);
  // A pre-upgrade browser can intentionally upload its entire stale snapshot.
  // Even with a fresh revision this cannot resurrect the permanent ID.
  expect(
    (
      await a.rpc('lbd_commit_workspace', {
        expected_revision: current.data.revision,
        payload: w,
      })
    ).error === null,
  ).toBe(true);
  const restored = await a.rpc('lbd_read_workspace');
  expect(restored.data.payload.habits.habits[0].deletedAt > 0).toBe(true);
  expect(restored.data.payload.planner.blocks[0].cancelled).toBe(true);
  const legacy = structuredClone(w);
  legacy.planner.blocks[0].id = `habit-block:${h.id}:2026-11-01`;
  delete legacy.planner.blocks[0].recurringHabitId;
  expect(
    (
      await a.rpc('lbd_commit_workspace', {
        expected_revision: restored.data.revision,
        payload: legacy,
      })
    ).error === null,
  ).toBe(true);
  expect(
    (await a.rpc('lbd_read_workspace')).data.payload.planner.blocks[0]
      .cancelled,
  ).toBe(true);
  await a.from('lbd_habits').delete().eq('id', h.id);
  expect(
    (await a.rpc('lbd_read_workspace')).data.payload.habits.habits[0]
      .deletedAt > 0,
  ).toBe(true);
  const other = client();
  await other.auth.signUp({
    email: `other-${randomUUID()}@example.com`,
    password: `Lbd-${randomUUID()}!`,
  });
  expect((await other.from('lbd_habit_deletions').select('id')).data).toEqual(
    [],
  );
  expect(
    (
      await other
        .from('lbd_habit_deletions')
        .insert({ user_id: signup.data.user!.id, id: h.id, payload: {} })
    ).error !== null,
  ).toBe(true);
  expect(
    (await a.from('lbd_habit_deletions').delete().eq('id', h.id)).error !==
      null,
  ).toBe(true);
  await desktop.close();
  await phone.close();
  await a.auth.signOut();
  await other.auth.signOut();
});
async function loginAfterDeletion(page: Page, email: string, password: string) {
  await page.goto('/?auth=login#Thói%20quen');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page
    .getByRole('button', { name: 'Đăng nhập bằng email', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Tài khoản & đồng bộ', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Thói quen của tôi', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.habit-table tbody tr')).toHaveCount(0);
}

test('history purge cannot be undone by a stale snapshot; an absent migration blocks account deletion without changing data', async ({
  page,
}) => {
  const a = client(),
    email = `purge-${randomUUID()}@example.com`,
    pass = `Lbd-${randomUUID()}!`,
    { w, h } = fixture();
  await a.auth.signUp({ email, password: pass });
  await a.rpc('lbd_commit_workspace', { expected_revision: 0, payload: w });
  await login(page, email, pass);
  await page.route('**/rest/v1/rpc/lbd_habit_deletion_capabilities', (r) =>
    r.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'missing migration' }),
    }),
  );
  await page
    .getByRole('button', { name: 'Sửa thói quen Xóa an toàn', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Xóa vĩnh viễn', exact: true })
    .click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'migration' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Sửa thói quen Xóa an toàn',
      exact: true,
    }),
  ).toBeVisible();
  await page.unroute('**/rest/v1/rpc/lbd_habit_deletion_capabilities');
  const current = await a.rpc('lbd_read_workspace');
  const dead = structuredClone(current.data.payload);
  dead.habits.habits = [deleteHabit(h, true)];
  expect(
    (
      await a.rpc('lbd_commit_workspace', {
        expected_revision: current.data.revision,
        payload: dead,
      })
    ).error === null,
  ).toBe(true);
  expect(
    (
      await a.rpc('lbd_commit_workspace', {
        expected_revision: current.data.revision + 1,
        payload: w,
      })
    ).error === null,
  ).toBe(true);
  const read = await a.rpc('lbd_read_workspace');
  expect(read.data.payload.habits.habits[0].logs).toEqual({});
  expect(read.data.payload.habits.habits[0].deletedHistory).toBe(true);
  expect(read.data.payload.timer.snapshot.history).toEqual(
    w.timer.snapshot.history,
  );
  await a.auth.signOut();
});

test('GYM one-click deletion shows capability failures in the mobile editor, preserve data and allow a safe retry', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const a = client(),
    email = `gym-${randomUUID()}@example.com`,
    pass = `Lbd-${randomUUID()}!`,
    { w, h } = fixture();
  h.name = 'GYM';
  h.weeklyTarget = 3;
  h.logs = { '2026-10-26': 'done', '2026-10-27': 'done', '2026-10-28': 'done' };
  await a.auth.signUp({ email, password: pass });
  expect(
    (await a.rpc('lbd_commit_workspace', { expected_revision: 0, payload: w }))
      .error,
  ).toBeNull();
  await page.goto('/?auth=login#Thói%20quen');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(pass);
  await page
    .getByRole('button', { name: 'Đăng nhập bằng email', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Sửa thói quen GYM', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Sửa thói quen GYM', exact: true })
    .click();
  const editor = page.locator('.habit-form');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const before = await page.evaluate(() =>
    Object.fromEntries(
      Object.entries(localStorage).filter(
        ([key]) => key.includes(':lbd-focus-') || key === 'lbd-focus-v1',
      ),
    ),
  );
  const remoteBefore = (await a.rpc('lbd_read_workspace')).data;
  for (const [status, body, message] of [
    [404, { code: 'PGRST202', message: 'private-server-details' }, 'Thiếu RPC'],
    [
      403,
      { code: '42501', message: 'private-server-details' },
      'không có quyền',
    ],
    [
      401,
      { code: 'PGRST301', message: 'private-server-details' },
      'đăng nhập lại',
    ],
    [
      500,
      { code: 'XX000', message: 'private-server-details' },
      'Chưa kiểm tra được',
    ],
    [200, '1', 'không được hỗ trợ'],
    [0, null, 'Kiểm tra mạng'],
  ] as const) {
    await page.route(
      '**/rest/v1/rpc/lbd_habit_deletion_capabilities',
      (route) =>
        status === 0
          ? route.abort()
          : route.fulfill({
              status,
              contentType: 'application/json',
              body: JSON.stringify(body),
            }),
    );
    await editor
      .getByRole('button', { name: 'Xóa vĩnh viễn', exact: true })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(editor.getByRole('alert')).toContainText(message);
    await expect(editor.getByRole('alert')).toContainText('Chưa xóa thói quen');
    await expect(editor.getByRole('alert')).not.toContainText(
      'private-server-details',
    );
    await editor.getByRole('alert').scrollIntoViewIfNeeded();
    expect(
      await editor.getByRole('alert').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight;
      }),
    ).toBe(true);
    expect(
      await page.evaluate(() =>
        Object.fromEntries(
          Object.entries(localStorage).filter(
            ([key]) => key.includes(':lbd-focus-') || key === 'lbd-focus-v1',
          ),
        ),
      ),
    ).toEqual(before);
    await page.unroute('**/rest/v1/rpc/lbd_habit_deletion_capabilities');
  }
  expect((await a.rpc('lbd_read_workspace')).data).toEqual(remoteBefore);
  await page.screenshot({ path: '/tmp/lbd-habit-delete-error-mobile.png' });
  // One click in the same editor retries after the actual server capability is reachable.
  await editor
    .getByRole('button', { name: 'Xóa vĩnh viễn', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.habit-table tbody tr')).toHaveCount(0);
  await expect(
    page.getByRole('status').filter({ hasText: 'Đã lưu dấu xóa' }),
  ).toBeVisible();
  await expect(page.locator('.sync-status')).toContainText('Đã đồng bộ', {
    timeout: 15000,
  });
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Thói quen của tôi' }),
  ).toBeVisible();
  await expect(page.locator('.habit-table tbody tr')).toHaveCount(0);
  const after = (await a.rpc('lbd_read_workspace')).data.payload;
  expect(after.habits.habits[0].deletedAt).toBeGreaterThan(0);
  expect(after.habits.habits[0].logs).toEqual(h.logs);
  expect(after.timer.snapshot.history).toEqual(w.timer.snapshot.history);
  expect(
    after.tasks.tasks.some((t: { id: string }) => t.id === 'independent'),
  ).toBe(true);
  await a.auth.signOut();
});

test('hung capability checks time out safely and retry preserves Habit changes made while the RPC is pending', async ({
  page,
}) => {
  const a = client(),
    email = `latency-${randomUUID()}@example.com`,
    pass = `Lbd-${randomUUID()}!`,
    { w, h } = fixture();
  await a.auth.signUp({ email, password: pass });
  await a.rpc('lbd_commit_workspace', { expected_revision: 0, payload: w });
  await login(page, email, pass);
  await page
    .getByRole('button', { name: 'Sửa thói quen Xóa an toàn', exact: true })
    .click();
  const editor = page.locator('.habit-form');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const before = (await a.rpc('lbd_read_workspace')).data;
  await page.route('**/rest/v1/rpc/lbd_habit_deletion_capabilities', () => {
    /* Intentionally leave the request pending. */
  });
  await editor
    .getByRole('button', { name: 'Xóa vĩnh viễn', exact: true })
    .click();
  await expect(
    editor.getByRole('button', { name: 'Đang xóa…', exact: true }),
  ).toBeDisabled();
  await expect(editor.getByRole('alert')).toContainText('phản hồi quá lâu', {
    timeout: 16000,
  });
  expect((await a.rpc('lbd_read_workspace')).data).toEqual(before);
  await page.unroute('**/rest/v1/rpc/lbd_habit_deletion_capabilities');
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    '**/rest/v1/rpc/lbd_habit_deletion_capabilities',
    async (route) => {
      await gate;
      await route.continue();
    },
  );
  const request = page.waitForRequest(
    '**/rest/v1/rpc/lbd_habit_deletion_capabilities',
  );
  await editor
    .getByRole('button', { name: 'Xóa vĩnh viễn', exact: true })
    .click();
  await request;
  await page.evaluate(async () => {
    const { loadHabits, saveHabits } = await import('/src/habits.ts');
    const habits = loadHabits().habits;
    habits[0].logs['2026-10-29'] = 'done';
    saveHabits([
      ...habits,
      {
        ...habits[0],
        id: 'concurrent-habit',
        name: 'Giữ Habit mới',
        recurrence: undefined,
        logs: {},
      },
    ]);
  });
  release();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('button', {
      name: 'Sửa thói quen Giữ Habit mới',
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator('.sync-status')).toContainText('Đã đồng bộ', {
    timeout: 15000,
  });
  const after = (await a.rpc('lbd_read_workspace')).data.payload;
  const deleted = after.habits.habits.find((x: Habit) => x.id === h.id);
  expect(deleted.deletedAt).toBeGreaterThan(0);
  expect(deleted.logs).toEqual({ ...h.logs, '2026-10-29': 'done' });
  expect(
    after.habits.habits.some(
      (x: Habit) => x.id === 'concurrent-habit' && x.deletedAt === undefined,
    ),
  ).toBe(true);
  expect(after.timer.snapshot.history).toEqual(w.timer.snapshot.history);
  await a.auth.signOut();
});
