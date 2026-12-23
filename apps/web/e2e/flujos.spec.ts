import { expect, test } from '@playwright/test';
import { DIRECCIONES, estiloLocal, informeDe, simularApi, vigilarConsola } from './ayudas';

const URL_INFORME = (direccion: string, radio?: number): string =>
  `/?direccion=${encodeURIComponent(direccion)}${radio ? `&radio=${radio}` : ''}`;

// Estos flujos prueban la web con las respuestas reales de la API (docs/ejemplos); el mapa real tiene su propio spec.
test.beforeEach(async ({ page }) => {
  // Sin red para los tiles: estos tests no dependen de un servicio externo.
  await page.route('**/tiles.openfreemap.org/**', (r) => r.abort());
});

test.describe('portada', () => {
  test('explica qué es, ofrece los seis ejemplos y no tiene errores de consola', async ({ page }) => {
    const errores = vigilarConsola(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Radiografía de la cuadra' })).toBeVisible();
    await expect(page.getByText('No son una calificación de seguridad')).toBeVisible();
    await expect(page.getByRole('region', { name: /ejemplo/i }).getByRole('link')).toHaveCount(6);
    expect(errores).toEqual([]);
  });

  test('con el teclado: el primer Tab es "Saltar al contenido" y se puede buscar sin mouse', async ({ page }) => {
    await simularApi(page);
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
    await page.getByLabel(/Dirección en la Ciudad/).focus();
    await page.keyboard.type('Av. Corrientes 1234');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/\?direccion=Av\.\+Corrientes\+1234/);
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
  });

  test('un campo vacío avisa junto al campo y no llama a la API', async ({ page }) => {
    const pedidos = await simularApi(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Ver informe' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Escribí una dirección' })).toBeVisible();
    expect(pedidos).toHaveLength(0);
  });
});

test.describe('informe', () => {
  for (const direccion of DIRECCIONES) {
    test(`${direccion}: muestra las cuatro tarjetas con las frases de la API`, async ({ page }) => {
      const errores = vigilarConsola(page);
      await simularApi(page);
      await page.goto('/');
      await page.getByRole('link', { name: new RegExp(direccion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click();
      for (const t of ['Delitos registrados', 'Reclamos por ruido', 'Anegamiento (relevamiento de 2019)', 'Subte más cercano']) {
        await expect(page.getByRole('region', { name: t })).toBeVisible();
      }
      const informe = informeDe(direccion) as { indicadores: { delitos: { texto: string[] } } };
      await expect(page.getByText(informe.indicadores.delitos.texto[0]!)).toBeVisible();
      expect(errores.filter((e) => !/tiles\.openfreemap|Failed to load resource|net::ERR_FAILED/.test(e))).toEqual([]);
    });
  }

  test('se puede compartir y recargar: la URL es el estado', async ({ page }) => {
    await simularApi(page);
    await page.goto(URL_INFORME('Honduras 5000', 200));
    await expect(page.getByRole('radio', { name: '200 m' })).toBeChecked();
    await page.reload();
    await expect(page.getByRole('region', { name: 'Reclamos por ruido' })).toBeVisible();
    await expect(page.getByRole('radio', { name: '200 m' })).toBeChecked();
  });

  test('cambiar el radio actualiza la URL, pide una sola vez y no pierde el foco ni el informe', async ({ page }) => {
    const pedidos = await simularApi(page, () => ({ tipo: 'informe' }));
    await page.goto(URL_INFORME('Av. Corrientes 1234'));
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    const antes = pedidos.length;

    // Varios clics seguidos: se debe hacer un solo pedido, con el último radio.
    // Los dos primeros en un mismo instante: con la máquina cargada, tres clics reales pueden tardar más de los 300 ms de espera.
    await page.evaluate(() => {
      for (const radio of ['150', '250']) document.querySelector<HTMLInputElement>(`input[type="radio"][value="${radio}"]`)!.click();
    });
    await page.getByRole('radio', { name: '400 m' }).click();
    await expect(page.getByRole('radio', { name: '400 m' })).toBeFocused();
    await expect(page).toHaveURL(/radio=400/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible(); // el informe nunca desapareció
    expect(pedidos.length - antes).toBe(1);
    expect(pedidos.at(-1)).toContain('radio=400');
  });

  test('un radio inválido en la URL se corrige a 300 antes de pedir', async ({ page }) => {
    const pedidos = await simularApi(page);
    await page.goto(URL_INFORME('Av. Corrientes 1234', 275));
    await expect(page).toHaveURL(/radio=300/);
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    for (const p of pedidos) expect(p).toContain('radio=300');
  });

  test('"atrás" desde un radio inválido corregido lleva a la pantalla anterior y no atrapa a la persona', async ({ page }) => {
    await simularApi(page);
    await page.goto('/');
    await page.goto(URL_INFORME('Av. Corrientes 1234', 275));
    await expect(page).toHaveURL(/radio=300/);
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    // Con push en lugar de replace quedaría [/, 275, 300]: atrás volvería a 275, se corregiría otra vez y no se saldría nunca.
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Radiografía de la cuadra' })).toBeVisible();
  });

  test('al buscar, la pestaña lleva el título de la dirección y el foco queda en el buscador', async ({ page }) => {
    await simularApi(page);
    await page.goto('/');
    await expect(page).toHaveTitle('Radiografía de la cuadra');
    await page.getByLabel(/Dirección en la Ciudad/).fill('Av. Corrientes 1234');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    await expect(page.getByLabel(/Dirección en la Ciudad/)).toBeFocused();
    await expect(page).toHaveTitle('Corrientes Av. 1234 · Radiografía de la cuadra');
  });

  test('la región en vivo anuncia que el informe está listo', async ({ page }) => {
    await simularApi(page);
    await page.goto(URL_INFORME('Av. Corrientes 1234'));
    await expect(page.locator('[aria-live="polite"].sr-only')).toHaveText('Informe listo para Corrientes Av. 1234');
  });

  test('si el servidor tarda, a los 4 s avisa que puede estar despertando y después muestra el informe', async ({ page }) => {
    await simularApi(page, () => ({ tipo: 'lento', ms: 5_500 }));
    await page.goto(URL_INFORME('Av. Corrientes 1234'));
    await expect(page.getByRole('status').filter({ hasText: 'Buscando el informe' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'despertando' })).toBeVisible({ timeout: 6_000 });
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible({ timeout: 10_000 });
  });
});

test.describe('errores', () => {
  const caso = (nombre: string, comportamiento: Parameters<typeof simularApi>[1], titulo: string) =>
    test(nombre, async ({ page }) => {
      await simularApi(page, comportamiento);
      await page.goto(URL_INFORME('Algo 1'));
      // El campo de dirección tiene su propia alerta (vacía): se mira la que trae el mensaje.
      const alerta = page.getByRole('alert').filter({ hasText: titulo });
      await expect(alerta).toBeVisible();
      // Nunca se ve un código de la API ni texto técnico.
      await expect(alerta).not.toContainText(/[A-Z]{3,}_[A-Z_]{3,}|Bad Gateway|SyntaxError|TypeError|undefined/);
      await expect(page.getByRole('region', { name: 'Delitos registrados' })).toHaveCount(0);
    });

  caso('dirección inexistente', () => ({ tipo: 'error', estado: 404, codigo: 'DIRECCION_NO_ENCONTRADA', mensaje: 'Calle inexistente: Algo 1, CABA' }), 'No encontramos esa dirección');
  caso('fuera de CABA', () => ({ tipo: 'error', estado: 422, codigo: 'DIRECCION_FUERA_DE_CABA' }), 'Esa dirección no está en la Ciudad de Buenos Aires');
  caso('geocodificador caído', () => ({ tipo: 'error', estado: 503, codigo: 'GEOCODIFICADOR_NO_DISPONIBLE' }), 'El servicio de direcciones no responde');
  caso('red caída o CORS bloqueado', () => ({ tipo: 'red-caida' }), 'No pudimos conectar con el servidor');
  caso('502 con HTML de un proxy', () => ({ tipo: 'html', estado: 502 }), 'No pudimos conectar con el servidor');
  caso('200 con JSON roto', () => ({ tipo: 'json-roto' }), 'No pudimos leer la respuesta del servidor');

  test('Reintentar después de una caída muestra el informe', async ({ page }) => {
    await simularApi(page, (_d, n) => (n === 1 ? { tipo: 'red-caida' } : { tipo: 'informe' }));
    await page.goto(URL_INFORME('Av. Corrientes 1234'));
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
  });

  test('límite de uso: cuenta regresiva con el Retry-After y el botón se habilita al terminar', async ({ page }) => {
    await simularApi(page, (_d, n) =>
      n === 1 ? { tipo: 'error', estado: 429, codigo: 'LIMITE_DE_USO_EXCEDIDO', cabeceras: { 'retry-after': '3' } } : { tipo: 'informe' },
    );
    await page.goto(URL_INFORME('Av. Corrientes 1234'));
    const boton = page.getByRole('button', { name: /Probar de nuevo/ });
    await expect(boton).toBeDisabled();
    await expect(boton).toContainText(/en [123] s/);
    await expect(boton).toBeEnabled({ timeout: 6_000 });
    await boton.click();
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
  });
});

test.describe('política de seguridad de contenido', () => {
  test('se manda y no permite scripts ni estilos inline, ni cargar nada de otros orígenes salvo los tiles del mapa', async ({ request }) => {
    const csp = (await request.get('/')).headers()['content-security-policy'];
    expect(csp).toBeDefined();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toMatch(/script-src 'self'(;|$)/);
    expect(csp).toMatch(/style-src 'self'(;|$)/);
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    const externos = [...csp!.matchAll(/https:\/\/[^\s;]+/g)].map((m) => m[0]);
    expect([...new Set(externos)]).toEqual(['https://tiles.openfreemap.org']);
  });

  test('con la política activa, la web y el mapa funcionan sin una sola violación', async ({ page }) => {
    const violaciones: string[] = [];
    page.on('console', (m) => /Content Security Policy|Refused to/i.test(m.text()) && violaciones.push(m.text()));
    await estiloLocal(page);
    await simularApi(page);
    await page.goto('/');
    await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible();
    await page.getByRole('button', { name: 'Elegir el centro del mapa' }).click();
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    await page.getByRole('button', { name: /Tema: Automático/ }).click();
    await page.waitForTimeout(500);
    expect(violaciones).toEqual([]);
  });
});

test.describe('tema y otras rutas', () => {
  test('sigue el modo oscuro del sistema y el selector lo alterna, lo guarda y lo recuerda al recargar', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    const fondo = (): Promise<string> => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(await fondo()).toBe('rgb(26, 23, 20)'); // papel oscuro #1a1714

    await page.getByRole('button', { name: /Tema: Automático/ }).click();
    await expect(page.getByRole('button', { name: /Tema: Claro/ })).toBeVisible();
    expect(await fondo()).toBe('rgb(250, 247, 242)'); // papel claro #faf7f2

    await page.reload();
    expect(await fondo()).toBe('rgb(250, 247, 242)'); // lo recordó
    await page.getByRole('button', { name: /Tema: Claro/ }).click();
    await expect(page.getByRole('button', { name: /Tema: Oscuro/ })).toBeVisible();
    expect(await fondo()).toBe('rgb(26, 23, 20)');
    await page.getByRole('button', { name: /Tema: Oscuro/ }).click();
    await expect(page.getByRole('button', { name: /Tema: Automático/ })).toBeVisible();
  });

  test('una ruta que no existe dice que no existe', async ({ page }) => {
    await page.goto('/nada-por-aca');
    await expect(page.getByRole('heading', { name: 'No encontramos esa página' })).toBeVisible();
  });

  test('el catálogo del sistema de diseño muestra todo en los dos temas', async ({ page }) => {
    const errores = vigilarConsola(page);
    await page.goto('/sistema-de-diseno');
    await expect(page.getByRole('heading', { level: 1, name: 'Sistema de diseño' })).toBeVisible();
    await expect(page.getByText(/^Tema claro$/)).toHaveCount(8);
    await expect(page.getByText(/^Tema oscuro$/)).toHaveCount(8);
    await expect(page.getByRole('table')).toBeVisible();
    expect(errores).toEqual([]);
  });
});

test.describe('pantalla chica (320 px)', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  for (const [nombre, ir] of [
    ['portada', (p: import('@playwright/test').Page) => p.goto('/')],
    ['informe', (p: import('@playwright/test').Page) => p.goto(URL_INFORME('Av. Corrientes 1234'))],
    ['catálogo', (p: import('@playwright/test').Page) => p.goto('/sistema-de-diseno')],
  ] as const) {
    test(`${nombre}: sin scroll horizontal`, async ({ page }) => {
      await simularApi(page);
      await ir(page);
      await page.getByRole('heading', { level: 1 }).waitFor();
      if (nombre === 'informe') {
        // La hoja del informe arranca cerrada (lo que tapa queda oculto): se la abre para medir también las tarjetas.
        await page.getByRole('button', { name: 'Ampliar el informe' }).click();
        await page.getByRole('region', { name: 'Delitos registrados' }).waitFor();
      }
      const { scroll, ancho } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, ancho: document.documentElement.clientWidth }));
      expect(scroll).toBeLessThanOrEqual(ancho);
    });
  }
});
