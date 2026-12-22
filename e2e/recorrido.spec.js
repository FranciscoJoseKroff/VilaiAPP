import { expect, test } from '@playwright/test';

// Recorrido del demo-day: dos visitantes seguidos y la aldea del autor vuelve como estaba.
test('el recorrido se reinicia entre visitantes y devuelve la aldea real', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Crear cuenta nueva' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Prueba recorrido');
  await page.getByLabel('Correo electrónico').fill(`recorrido-${Date.now()}@vilai.test`);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill('prueba-e2e-123');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.locator('canvas').first()).toBeVisible();
  const token = await page.evaluate(() => localStorage.getItem('aldea_token'));
  let ultima = null;
  page.on('response', async (respuesta) => {
    if (/\/api\/aldea(\/escenario|\/restaurar)?$/.test(respuesta.url()) && respuesta.ok()) {
      ultima = (await respuesta.json().catch(() => null))?.aldea ?? ultima;
    }
  });
  expect(token).toBeTruthy();

  await page.goto('/ajustes');
  const version = page.getByRole('button', { name: /^Versión Vilai/ });
  for (let toque = 0; toque < 5; toque += 1) await version.click();
  await page.getByRole('button', { name: 'Iniciar recorrido' }).click();

  for (let visitante = 0; visitante < 2; visitante += 1) {
    await page.getByRole('button', { name: 'Empezar' }).click();
    await page.getByRole('button', { name: /¿Qué hace falta este año/ }).click();
    expect(ultima.marcaDemo).toBe(true);
    expect(ultima.pregon ?? null).toBeNull();
    await page.getByRole('radio', { name: /leña/i }).click();
    await page.getByRole('button', { name: 'Ver la aldea' }).click();
    await expect(page.getByText('Toca a un aldeano: ¿te oyó?')).toBeVisible();
    // Se va a otra pestaña: el siguiente visitante debe empezar igual en la aldea.
    await page.getByRole('tab', { name: /Construir/ }).click();
    await expect(page).toHaveURL(/construir/);
    await page.getByRole('button', { name: /recorrido/i }).click();
    await page.getByRole('button', { name: 'Siguiente visitante' }).click();
  }

  for (let toque = 0; toque < 5; toque += 1) await page.getByText(/^Vilai \d/).click();
  await page.getByRole('button', { name: 'Terminar' }).click();
  await expect(page.getByRole('button', { name: /¿Qué hace falta este año/ })).toHaveCount(0);
  await expect.poll(() => ultima.marcaDemo).toBe(false);
  expect(ultima.ciclo.dia).toBe(1);
  expect(ultima.edificios).toHaveLength(0);
});
