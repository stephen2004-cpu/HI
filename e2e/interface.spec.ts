import { test, expect, type Page } from '@playwright/test';
const stored = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries(
      Object.entries(localStorage).filter(([key]) => key.startsWith('lbd-')),
    ),
  );

test('tactile navigation and reduced motion leave workspace data unchanged', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (typeof options === 'object' && options.id === 'lbd-page-enter') {
        this.setAttribute('data-test-page-motion', '');
      }
      return original.call(this, frames, options);
    };
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/#Focus');
  await expect(
    page.getByRole('button', { name: 'Bắt đầu tập trung', exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => !!localStorage.getItem('lbd-focus-v2-timer')),
    )
    .toBe(true);
  const before = await stored(page);
  const button = page
    .getByRole('navigation')
    .getByRole('button', { name: 'Task', exact: true });
  await expect(button).not.toHaveCSS('box-shadow', 'none');
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 1.5);
  await page.mouse.down();
  await expect(button).toHaveCSS('transform', 'matrix(0.98, 0, 0, 0.98, 0, 2)');
  await page.mouse.up();
  await expect(page.locator('.task-board')).toHaveAttribute(
    'data-test-page-motion',
    '',
  );
  await page.goBack();
  await expect(page.locator('.focus-workspace')).toHaveAttribute(
    'data-test-page-motion',
    '',
  );
  await page.goForward();
  await expect(page.locator('.task-board')).toHaveAttribute(
    'data-test-page-motion',
    '',
  );
  expect(await stored(page)).toEqual(before);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const focus = page
    .getByRole('navigation')
    .getByRole('button', { name: 'Focus', exact: true });
  await focus.click();
  await expect(page.locator('.focus-workspace')).toBeVisible();
  await expect(page.locator('.focus-workspace')).not.toHaveAttribute(
    'data-test-page-motion',
  );
  await expect(focus).toHaveCSS('transition-duration', '0s');
  await expect(focus).toHaveCSS('transform', 'none');
  await expect
    .poll(() =>
      page
        .locator('.focus-workspace')
        .evaluate(
          (el) =>
            el
              .getAnimations({ subtree: true })
              .filter((a) => a.playState === 'running').length,
        ),
    )
    .toBe(0);
  expect(await stored(page)).toEqual(before);
});

test('completion feedback follows actual saved state and never celebrates a failed task write', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (this.matches('.task-checkbox')) {
        this.setAttribute('data-test-completion-glow', '');
      }
      return original.call(this, frames, options);
    };
  });
  await page.goto('/#Task');
  await page
    .getByLabel('Tên công việc', { exact: true })
    .fill('Phản hồi đúng trạng thái');
  await page.getByRole('button', { name: 'Thêm Task', exact: true }).click();
  const card = page.locator('.task-card'),
    check = card.getByRole('checkbox'),
    indicator = card.locator('.task-checkbox');
  await expect(card).not.toHaveClass(/task-done/);
  await expect(indicator).not.toHaveAttribute('data-test-completion-glow');
  await expect(indicator.locator('svg')).toHaveCSS('opacity', '0');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Object.assign(window, {
      restoreUiStorage: () => {
        Storage.prototype.setItem = original;
      },
    });
    Storage.prototype.setItem = function (key, value) {
      if (key === 'lbd-focus-v2-tasks')
        throw new DOMException('test quota', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await check.click();
  await expect(page.getByRole('alert')).toContainText('Không lưu được Task');
  await expect(check).not.toBeChecked();
  await expect(card).not.toHaveClass(/task-done/);
  await expect(indicator).not.toHaveAttribute('data-test-completion-glow');
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('lbd-focus-v2-tasks')!).tasks[0]
          .completed,
    ),
  ).toBe(false);
  await page.evaluate(() =>
    (window as unknown as { restoreUiStorage: () => void }).restoreUiStorage(),
  );
  await check.press('Space');
  await expect(check).toBeChecked();
  await expect(card).toHaveClass(/task-done/);
  await expect(indicator).toHaveAttribute('data-test-completion-glow', '');
  await expect(indicator.locator('svg')).toHaveCSS('opacity', '1');
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('lbd-focus-v2-tasks')!).tasks[0]
          .completed,
    ),
  ).toBe(true);
  await page.reload();
  await expect(card).toHaveClass(/task-done/);
  await expect(indicator).not.toHaveAttribute('data-test-completion-glow');
  await card.getByRole('button', { name: 'Sửa', exact: true }).press('Enter');
  await expect(card).toHaveAttribute('data-editing', 'true');
  await expect(page.getByLabel('Tên công việc', { exact: true })).toBeFocused();
  await expect(page.locator('.task-form')).toHaveCSS(
    'animation-name',
    'lbd-setup-in',
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.task-form')).toHaveCSS('animation-name', 'none');
  await check.press('Space');
  await expect(check).not.toBeChecked();
  await check.press('Space');
  await expect(check).toBeChecked();
  await expect(indicator).not.toHaveAttribute('data-test-completion-glow');
});

test('dialog fades out after Escape, restores keyboard focus and exits immediately with reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/#Task');
  await page
    .getByLabel('Tên công việc', { exact: true })
    .fill('Kiểm tra hộp thoại');
  await page.getByRole('button', { name: 'Thêm Task', exact: true }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Lịch', exact: true })
    .click();
  await page.evaluate(() => {
    document.addEventListener('transitionrun', (event) => {
      if (
        event.propertyName !== 'opacity' ||
        !(event.target instanceof HTMLElement) ||
        !event.target.matches('.modal-backdrop')
      )
        return;
      document.body.dataset.testDialogMotion = event.target.inert
        ? 'exit'
        : 'enter';
    });
  });
  const trigger = page.getByRole('button', {
    name: '＋ Time Block',
    exact: true,
  });
  const layer = page.locator('.modal-backdrop');
  const dialog = page.getByRole('dialog', { name: 'Time Block', exact: true });
  await trigger.press('Enter');
  await expect(dialog.getByLabel('Task liên kết')).toBeFocused();
  await expect(page.locator('body')).toHaveAttribute(
    'data-test-dialog-motion',
    'enter',
  );
  await expect(layer).toHaveCSS('opacity', '1');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page.locator('body')).toHaveAttribute(
    'data-test-dialog-motion',
    'exit',
  );
  await expect(layer).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await trigger.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(layer).toHaveCSS('transition-duration', '0s');
  await dialog
    .getByRole('button', { name: 'Đóng', exact: true })
    .press('Enter');
  await expect(layer).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('calendar drag affordances cancel cleanly without changing data or hour geometry', async ({
  page,
}) => {
  await page.goto('/#Task');
  await page
    .getByLabel('Tên công việc', { exact: true })
    .fill('Kéo thử không lưu');
  await page.getByRole('button', { name: 'Thêm Task', exact: true }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Lịch', exact: true })
    .click();
  await page
    .getByRole('button', { name: '＋ Time Block', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Lưu Time Block', exact: true })
    .click();
  const before = await stored(page),
    source = page.locator('.time-block'),
    column = page.locator('.day-column').first();
  const bounds = (await column.boundingBox())!,
    transfer = await page.evaluateHandle(() => new DataTransfer());
  const slotHeight = await page
    .locator('.hour-slot')
    .first()
    .evaluate((el) => el.getBoundingClientRect().height);
  await source.dispatchEvent('dragstart', { dataTransfer: transfer });
  await expect(source).toHaveAttribute('data-ui-drag-source', '');
  await column.dispatchEvent('dragover', {
    dataTransfer: transfer,
    clientY: bounds.y + 120,
  });
  await expect(column).toHaveAttribute('data-ui-drop-target', '');
  expect(await stored(page)).toEqual(before);
  expect(
    await page
      .locator('.hour-slot')
      .first()
      .evaluate((el) => el.getBoundingClientRect().height),
  ).toBe(slotHeight);
  await source.dispatchEvent('dragend', { dataTransfer: transfer });
  await expect(
    page.locator('[data-ui-drag-source],[data-ui-drop-target]'),
  ).toHaveCount(0);
  expect(await stored(page)).toEqual(before);
});

test('workflow screens and account panel remain usable at narrow widths', async ({
  page,
}) => {
  await page.goto(`/#${encodeURI('Thống kê')}`);
  const navigation = page.getByRole('navigation', { name: 'Điều hướng chính' });
  const menu=page.getByRole('button',{name:'Mở menu',exact:true});
  const showNav=async()=>{if(await menu.isVisible())await menu.click()};
  await showNav();
  await expect(navigation.getByRole('button')).toHaveCount(9);
  for(const name of ['Tuần của mình','Task','Focus','Mind Map','Training','Spaced Repetition','Thói quen','Vòng quay','Cài đặt','Lịch']){
    const extra=['Thói quen','Vòng quay'].includes(name);
    const tools=navigation.getByRole('button',{name:'Chức năng phụ'});
    if(extra)await tools.click();
    const button=navigation.getByRole('button',{name,exact:true});
    await button.focus();
    await expect(button).toBeFocused();
    await button.press('Enter');
    await showNav();
    if(extra) await tools.click();
    await expect(button).toHaveAttribute('aria-current','page');
    if(extra)await tools.click();
    if(['Training','Spaced Repetition'].includes(name))
      await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
    await expect(page.locator('main')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  if(await page.getByLabel('Đóng menu').isVisible())await page.getByLabel('Đóng menu').click();
  await page
    .getByRole('button', { name: 'Đăng nhập / Đăng ký', exact: true })
    .click();
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Quên mật khẩu?', exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight,
    ),
  ).toBe(true);
  await expect(page.getByRole('region', { name: 'Bảng giờ' })).toBeInViewport();
});
