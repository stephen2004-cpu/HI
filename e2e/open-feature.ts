import type { Page } from '@playwright/test';
export async function openFeature(page: Page, name: string) {
  const menu = page.getByRole('button', { name: 'Mở menu', exact: true });
  if (await menu.isVisible()) await menu.click();
  const nav = page.locator('#feature-navigation');
  if (['Thói quen', 'LBD Falcon', 'Vòng quay'].includes(name))
    await nav
      .getByRole('button', { name: 'Chức năng phụ', exact: true })
      .click();
  await nav.getByRole('button', { name, exact: true }).click();
}
