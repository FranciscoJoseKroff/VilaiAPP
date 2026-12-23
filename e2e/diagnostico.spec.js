import { expect, test } from '@playwright/test';

test('un 400 de guardado no se confunde con desconexión ni entra en reintentos', async ({ page }) => {
  const erroresPagina = [];
  let rechazarGuardados = false;
  const momentosRechazo = [];
  let resincronizaciones = 0;
  page.on('pageerror', (error) => erroresPagina.push(error.message));
  await page.goto('/');
  await page.getByRole('tab', { name: 'Crear cuenta nueva' }).click();
  await page.getByLabel('Correo electrónico').fill(`diagnostico-${Date.now()}@vilai.test`);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill('diagnostico-e2e-123');
  await page.getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  await expect(page.getByText('Tu aldea despierta')).toBeVisible();
  await page.route('**/api/aldea', async (route) => {
    if (rechazarGuardados && route.request().method() === 'GET') resincronizaciones += 1;
    if (rechazarGuardados && route.request().method() === 'PUT') {
      momentosRechazo.push(Date.now());
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'Datos de la aldea inválidos',
          detalle: 'aldeanos.0.estado tiene un valor no válido',
        }),
      });
      return;
    }
    await route.continue();
  });
  await page.getByRole('tab', { name: 'Construir' }).click();
  const respuesta400 = page.waitForResponse((response) => (
    response.request().method() === 'PUT'
    && new URL(response.url()).pathname.endsWith('/api/aldea')
    && response.status() === 400
  ));
  rechazarGuardados = true;
  await page.getByRole('button', { name: 'Construir Aserradero' }).click();
  await respuesta400;
  await page.waitForTimeout(11_000);
  // Tras un 400 la app no reintenta el mismo guardado (eso solo pasa sin red, cada 1,5 s): vuelve al
  // último estado del servidor y el autoguardado normal sigue cada 5 s.
  // El primer rechazo es el guardado manual al construir; el autoguardado corre cada 5 s con su propio
  // reloj, así que el siguiente puede llegar entre 0 y 5 s después. Lo que no debe haber es un bucle de
  // reintentos (cada 1,5 s): entre autoguardados rechazados pasan ~5 s.
  expect(momentosRechazo.length).toBeGreaterThanOrEqual(2);
  momentosRechazo.slice(2).forEach((momento, indice) => {
    expect(momento - momentosRechazo[indice + 1]).toBeGreaterThanOrEqual(4000);
  });
  expect(resincronizaciones).toBeGreaterThanOrEqual(1);

  await page.getByRole('button', { name: 'Abrir ajustes' }).click();
  // Solo se ve en modo demo: 5 toques en la versión.
  const version = page.getByRole('button', { name: /^Versión Vilai/ });
  for (let toque = 0; toque < 5; toque += 1) await version.click();
  await expect(page.getByText('Conexión: Conectado')).toBeVisible();
  // Cada rechazo queda en el diagnóstico (uno por autoguardado): basta con ver el primero.
  await expect(page.getByText(/API 400: Datos de la aldea inválidos: aldeanos\.0\.estado tiene un valor no válido/).first()).toBeVisible();
  await expect(page.getByText('Sin conexión: no cierres esta pestaña')).toBeHidden();
  expect(erroresPagina).toEqual([]);
});
