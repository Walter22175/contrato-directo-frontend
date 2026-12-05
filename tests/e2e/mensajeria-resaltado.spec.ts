import { test, expect } from '@playwright/test';

// Requiere las cuentas de prueba locales:
//   test-origen-005725@test.local / test-destino-005725@test.local (Test1234!)
const ORIGEN = { email: 'test-origen-005725@test.local', password: 'Test1234!' };
const DESTINO = { email: 'test-destino-005725@test.local', password: 'Test1234!' };
const API = 'http://localhost:3001/api/v1';

test('mensaje nuevo: contador en sidebar, fila en verde y contador rojo', async ({ page, request }) => {
  test.setTimeout(120_000);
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

  // Flujo de acuerdo digital para un presupuesto que supera el tope Express:
  // el cliente firma en el chat y el pago se habilita al firmar el proveedor.
  const claimsB = JSON.parse(Buffer.from(tokB.split('.')[1], 'base64url').toString('utf8'));
  const idDestino = claimsB.sub as string;
  const serviciosResp = await (await request.get(`${API}/servicios`)).json();
  const servicios = Array.isArray(serviciosResp.data)
    ? serviciosResp.data
    : serviciosResp.data.data;
  const servicio = servicios[Math.floor(Math.random() * servicios.length)] as {
    id_servicio: number;
    nombre: string;
  };

  const consultaResp = await request.post(`${API}/mensajeria/canales/consulta`, {
    headers: { Authorization: `Bearer ${tokA}` },
    data: {
      id_proveedor_destino: idDestino,
      id_servicio: servicio.id_servicio,
      mensaje_inicial: 'Consulta e2e de acuerdo digital de alto monto',
    },
  });
  const canalAlto = (await consultaResp.json()).data;
  await request.post(`${API}/mensajeria/canales/${canalAlto.id_canal}/presupuesto`, {
    headers: { Authorization: `Bearer ${tokB}` },
    data: { monto: 250000, moneda: 'ARS', descripcion: 'Acuerdo digital e2e' },
  });

  // El proveedor pre-firma el presupuesto al enviarlo (monto > tope Express).
  const presupuestosResp = await (
    await request.get(`${API}/mensajeria/canales/${canalAlto.id_canal}/presupuestos`, {
      headers: { Authorization: `Bearer ${tokB}` },
    })
  ).json();
  const presupuestoAlto = presupuestosResp.data[0];
  const hashPresupuesto = presupuestoAlto.firma_digital_hash as string;
  expect(presupuestoAlto.firma_digital_proveedor).toBe('docusign');
  expect(hashPresupuesto).toHaveLength(64);

  // El proveedor puede previsualizar el PDF del acuerdo antes de que el
  // cliente firme, sin persistir contrato ni transacción.
  const previewResp = await request.post(
    `${API}/mensajeria/canales/${canalAlto.id_canal}/acuerdo-previsualizacion`,
    {
      headers: { Authorization: `Bearer ${tokB}` },
      data: { monto: 250000, moneda: 'ARS', descripcion: 'Previsualización e2e' },
    },
  );
  expect(previewResp.status()).toBe(200);
  expect(previewResp.headers()['content-type']).toContain('application/pdf');
  expect((await previewResp.body()).subarray(0, 4).toString()).toBe('%PDF');

  await page.goto('/mensajeria');
  const grupo = page.locator('button').filter({ hasText: 'Destino Test' }).first();
  await expect(grupo).toBeVisible({ timeout: 20000 });
  await grupo.click();
  const subAlto = page.locator('button').filter({ hasText: servicio.nombre }).first();
  await expect(subAlto).toBeVisible({ timeout: 20000 });
  await expect(subAlto.locator('span.text-cyan-300')).toHaveText(servicio.nombre);
  await subAlto.click();

  const botonFirmarPagar = page.getByRole('button', { name: /Firmar y Pagar/i }).first();
  await expect(botonFirmarPagar).toBeVisible({ timeout: 20000 });
  await botonFirmarPagar.click();

  const modal = page.getByRole('dialog', { name: 'Acuerdo digital' });
  await expect(modal).toBeVisible({ timeout: 25000 });

  // El PDF se sirve desde la API (sin redirect a S3), evitando el CORS que
  // producía "Network Error" en el navegador.
  const [pdfResp] = await Promise.all([
    page.waitForResponse(
      (resp) => resp.url().includes('/pdf-borrador') && resp.request().method() === 'GET',
    ),
    modal.getByRole('button', { name: /Ver PDF del acuerdo/i }).click(),
  ]);
  expect(pdfResp.status()).toBe(200);
  expect(pdfResp.headers()['content-type']).toContain('application/pdf');

  await modal.getByRole('button', { name: /Firmar acuerdo/i }).click();
  await page.getByTestId('confirm-accept').click();

  // Con la pre-firma del proveedor, la firma del cliente cierra el acuerdo.
  const botonPagarModal = modal.getByRole('button', { name: /^Pagar$/ });
  await expect(botonPagarModal).toBeVisible({ timeout: 25000 });

  const canalTrasFirma = await (
    await request.get(`${API}/mensajeria/canales/${canalAlto.id_canal}`, {
      headers: { Authorization: `Bearer ${tokA}` },
    })
  ).json();
  const contratoResp = await (
    await request.get(
      `${API}/contratos?id_transaccion=${canalTrasFirma.data.transaccion.id_transaccion}`,
      { headers: { Authorization: `Bearer ${tokB}` } },
    )
  ).json();
  const contrato = contratoResp.data.data[0];
  expect(contrato.estado).toBe('firmado');
  expect(contrato.firmas).toHaveLength(2);
  expect(
    contrato.firmas.some(
      (firma: { id_usuario: string; hash_documento: string }) =>
        firma.id_usuario === idDestino && firma.hash_documento === hashPresupuesto,
    ),
  ).toBe(true);

  await botonPagarModal.click();
  await expect(page).toHaveURL(/\/checkout\?id_transaccion=/, { timeout: 20000 });
});
