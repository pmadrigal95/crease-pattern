import { expect, test } from '@playwright/test';

// The demo of Crease No. 012 only makes its point while the two controls stay different: the mouse
// uses both, and the keyboard reaches the real button alone.
test('the mouse uses both twins, and the keyboard only the real button', async ({ page }) => {
  await page.goto('/es/precrease/el-boton-que-no-era-boton');
  const demo = page.locator('[data-inspect="TwinButtons"]');
  const twins = demo.locator('[data-twin]');
  const uses = demo.locator('output');
  await twins.nth(0).click();
  await twins.nth(1).click();
  await expect(uses).toHaveText(['Usos: 1', 'Usos: 1']);

  await twins.nth(0).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(uses).toHaveText(['Usos: 3', 'Usos: 1']);

  await page.keyboard.press('Tab');
  await expect(twins.nth(0)).not.toBeFocused();
  await expect(twins.nth(1)).not.toBeFocused();
});
