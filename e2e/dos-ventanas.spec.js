import { expect, test } from '@playwright/test';

// Una sola ventana manda: la última que se abre. La otra se pausa, aunque tenga una ventana abierta encima.
test('la segunda ventana pausa a la primera y «Jugar aquí» devuelve el mando', async ({ context, page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Crear cuenta nueva' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Prueba ventanas');
  await page.getByLabel('Correo electrónico').fill(`ventanas-${Date.now()}@vilai.test`);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill('prueba-e2e-123');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.locator('canvas').first()).toBeVisible();
  await page.getByRole('tab', { name: /Construir/ }).click();
  await page.getByRole('button', { name: /metas/i }).first().click();
  await expect(page.getByRole('dialog').first()).toBeVisible();

  const segunda = await context.newPage();
  await segunda.goto('/');
  await expect(segunda.locator('canvas').first()).toBeVisible();

  const jugarAqui = page.getByRole('button', { name: 'Jugar aquí' });
  await jugarAqui.click();
  await expect(jugarAqui).toBeHidden();
  await expect(segunda.getByText('Tu aldea está abierta en otra ventana')).toBeVisible({ timeout: 15_000 });
});
