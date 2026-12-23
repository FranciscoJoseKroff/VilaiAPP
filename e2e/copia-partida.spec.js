import { expect, test } from '@playwright/test';

test('descarga una copia de la partida y ya no ofrece importarla', async ({ page }) => {
  const erroresPagina = [];
  page.on('pageerror', (error) => erroresPagina.push(error.message));
  await page.goto('/');
  await page.getByRole('tab', { name: 'Crear cuenta nueva' }).click();
  await page.getByLabel('Correo electrónico').fill(`copia-${Date.now()}@vilai.test`);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill('copia-partida-123');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.getByText('Tu aldea despierta')).toBeVisible();
  await page.getByRole('button', { name: 'Abrir ajustes' }).click();
  // Solo se ve en modo demo: 5 toques en la versión.
  const version = page.getByRole('button', { name: /^Versión Vilai/ });
  for (let toque = 0; toque < 5; toque += 1) await version.click();

  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar partida' }).click();
  const archivoDescargado = await descarga;
  expect(archivoDescargado.suggestedFilename()).toBe('vilai-partida.json');
  const archivoLocal = await archivoDescargado.path();
  const partida = JSON.parse(await (await import('node:fs/promises')).readFile(archivoLocal, 'utf8'));
  expect(Array.isArray(partida.aldea.aldeanos)).toBe(true);
  // La opción de importar se quitó: solo queda exportar.
  await expect(page.getByRole('button', { name: 'Importar partida JSON' })).toHaveCount(0);
  expect(erroresPagina).toEqual([]);
});
