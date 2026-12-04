import { test, expect } from '@playwright/test';

// Requiere las cuentas de prueba locales:
//   test-origen-005725@test.local / test-destino-005725@test.local (Test1234!)
const ORIGEN = { email: 'test-origen-005725@test.local', password: 'Test1234!' };
const DESTINO = { email: 'test-destino-005725@test.local', password: 'Test1234!' };
const API = 'http://localhost:3001/api/v1';

test('mensaje nuevo: contador en sidebar, fila en verde y contador rojo', async ({ page, request }) => {
  const loginA = await request.post(`${API}/auth/login`, { data: ORIGEN });
  expect(loginA.ok()).toBeTruthy();
  const tokA = (await loginA.json()).data.access_token as string;
  const loginB = await request.post(`${API}/auth/login`, { data: DESTINO });
  const tokB = (await loginB.json()).data.access_token as string;

  // Estado limpio: marcar el canal como leído (partir sin resaltado)
  const canalesResp = await (
    await request.get(`${API}/mensajeria/canales`, { headers: { Authorization: `Bearer ${tokA}` } })
  ).json();
  const idCanal = canalesResp.data.data[0].id_canal as number;
  await request.post(`${API}/mensajeria/canales/${idCanal}/leer`, {
    headers: { Authorization: `Bearer ${tokA}` },
  });

  // Login UI como cuenta origen
  await page.goto('/auth/login');
  await page.fill('input[name="email"]', ORIGEN.email);
  await page.fill('input[name="password"]', ORIGEN.password);
  await page.locator('main form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard|\/$/, { timeout: 15000 });

  // Sidebar: sin contador en "Consultas" al partir
  await page.goto('/dashboard');
  const consultas = page.getByRole('link', { name: /consultas/i }).first();
  await expect(consultas).toBeVisible({ timeout: 20000 });
  await expect(consultas.locator('span.bg-red-500')).toHaveCount(0);

  // La otra cuenta envía un mensaje nuevo
  const envio = await request.post(`${API}/mensajeria/canales/${idCanal}/mensajes`, {
    headers: { Authorization: `Bearer ${tokB}` },
    data: { contenido: 'Mensaje nuevo de prueba e2e' },
  });
  expect(envio.ok()).toBeTruthy();

  // El sidebar muestra el contador rojo junto a "Consultas"
  await expect(consultas.locator('span.bg-red-500')).toBeVisible({ timeout: 25000 });

  // En la página de mensajería la fila se resalta y muestra el contador
  await page.goto('/mensajeria');
  const fila = page.locator('button').filter({ hasText: 'Destino Test' }).first();
  await expect(fila).toHaveClass(/border-emerald-400/, { timeout: 20000 });
  await expect(fila.locator('span.bg-red-500')).toBeVisible();

  // Recibos: el mensaje propio muestra "Enviado" y pasa a "Visto" cuando la
  // otra parte abre la conversación.
  await fila.click();
  await page.waitForTimeout(400);
  const subFila = page.locator('button').filter({ hasText: 'Consulta de presupuesto' }).first();
  if (await subFila.isVisible().catch(() => false)) {
    await subFila.click();
  }
  await request.post(`${API}/mensajeria/canales/${idCanal}/mensajes`, {
    headers: { Authorization: `Bearer ${tokA}` },
    data: { contenido: 'Mensaje propio para recibo e2e' },
  });
  await expect(page.getByText('Enviado').first()).toBeVisible({ timeout: 25000 });

  await request.post(`${API}/mensajeria/canales/${idCanal}/leer`, {
    headers: { Authorization: `Bearer ${tokB}` },
  });
  await expect(page.getByText('Visto').first()).toBeVisible({ timeout: 25000 });
});
