import { expect, test, type Page } from '@playwright/test';
import { estiloLocal, simularApi, vigilarConsola } from './ayudas';

/**
 * El mapa principal: aparece al abrir la web y se usa para elegir un lugar. Es MapLibre de verdad (WebGL, clics, arrastres),
 * pero con un estilo local mínimo: no depende de un servicio externo, y por eso no es frágil en el CI.
 */
test.describe('explorar la Ciudad con el mapa', () => {
  let estilo: Awaited<ReturnType<typeof estiloLocal>>;
  test.beforeEach(async ({ page }) => {
    estilo = await estiloLocal(page);
  });

  const lienzo = (page: Page) => page.locator('canvas.maplibregl-canvas');
  async function esperarMapa(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
    await expect(lienzo(page)).toBeVisible({ timeout: 20_000 });
    // El mapa está listo para usarse cuando el contorno de la Ciudad ya está dibujado: se ve en el flujo de capas.
    await page.waitForFunction(() => document.querySelector('canvas.maplibregl-canvas')?.getBoundingClientRect().width! > 100);
    const caja = await lienzo(page).boundingBox();
    expect(caja).not.toBeNull();
    return caja!;
  }
  /** Un punto dentro del lienzo, como fracción de su ancho y alto. */
  const clic = async (page: Page, fx: number, fy: number): Promise<void> => {
    const c = await esperarMapa(page);
    await page.mouse.click(c.x + c.width * fx, c.y + c.height * fy);
  };

  test('al abrir la web ya está el mapa de la Ciudad, con el buscador, sin pedir nada a la API', async ({ page }) => {
    const errores = vigilarConsola(page);
    const pedidos = await simularApi(page);
    await page.goto('/');
    await esperarMapa(page);
    await expect(page.getByRole('region', { name: /Mapa de la Ciudad de Buenos Aires\./ })).toBeVisible();
    await expect(page.getByText(/tocá el mapa o buscá una dirección/)).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Radiografía de la cuadra' })).toBeVisible();
    await expect(page.getByLabel(/Dirección en la Ciudad/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Elegir el centro del mapa' })).toBeVisible();
    expect(pedidos).toHaveLength(0);
    expect(errores.filter((e) => !/tiles\.openfreemap|Failed to load resource|net::ERR_FAILED/.test(e))).toEqual([]);
  });

  test('tocar el mapa dentro de la Ciudad muestra el informe de ese lugar, con su marcador y la URL para compartir', async ({ page }) => {
    const pedidos = await simularApi(page);
    await page.goto('/');
    await clic(page, 0.5, 0.5);
    await expect(page).toHaveURL(/\/\?lat=-34\.\d+&lon=-58\.\d+&radio=300/);
    await expect(page.getByRole('heading', { level: 1, name: 'Lugar elegido en el mapa' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    await expect(page.locator('[aria-label="El lugar elegido"]')).toBeVisible();
    await expect(page.getByText(/tocá el mapa o buscá una dirección/)).toHaveCount(0);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]).toMatch(/^\?lat=-34\.\d+&lon=-58\.\d+&radio=300$/);
    expect(pedidos[0]).not.toContain('direccion');
  });

  test('tocar fuera de la Ciudad avisa y no pide nada (no se gasta el límite de uso)', async ({ page }) => {
    const pedidos = await simularApi(page);
    await page.goto('/');
    await clic(page, 0.96, 0.3); // el borde este del mapa es el Río de la Plata (el oeste lo tapa el panel del buscador)
    await expect(page.getByRole('status').filter({ hasText: 'fuera de la Ciudad' })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    expect(pedidos).toHaveLength(0);
    // Después, un punto bueno limpia el aviso.
    await clic(page, 0.5, 0.5);
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'fuera de la Ciudad' })).toHaveCount(0);
  });

  test('"Elegir el centro del mapa" funciona con el teclado, sin tocar el mapa', async ({ page }) => {
    await simularApi(page);
    await page.goto('/');
    await esperarMapa(page);
    const boton = page.getByRole('button', { name: 'Elegir el centro del mapa' });
    await boton.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\?lat=-34\.\d+&lon=-58\.\d+&radio=300/);
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
  });

  test('arrastrar el marcador a otro lugar pide el informe del lugar nuevo', async ({ page }) => {
    const pedidos = await simularApi(page);
    await page.goto('/');
    await clic(page, 0.5, 0.5);
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    const antes = new URL(page.url()).searchParams.get('lat');

    const marcador = page.locator('[aria-label="El lugar elegido"]');
    // El mapa se acerca al elegir (zoom de barrio): hay que esperar a que termine antes de agarrar el marcador.
    await page.waitForTimeout(800);
    const caja = (await marcador.boundingBox())!;
    const x = caja.x + caja.width / 2;
    const y = caja.y + caja.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 40, y + 60, { steps: 8 });
    await page.mouse.up();

    await expect.poll(() => new URL(page.url()).searchParams.get('lat')).not.toBe(antes);
    await expect.poll(() => pedidos.length).toBeGreaterThanOrEqual(2); // la URL cambia antes de que salga el pedido
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
  });

  test('buscar una dirección pone el marcador en ella y cambiar el radio no recrea el mapa', async ({ page }) => {
    const pedidos = await simularApi(page);
    await page.goto('/');
    await esperarMapa(page);
    const pedidosDeEstilo = estilo.pedidos();
    await page.getByLabel(/Dirección en la Ciudad/).fill('Av. Corrientes 1234');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    await expect(page.locator('[aria-label="El lugar elegido"]')).toBeVisible();
    await expect(page.locator('[aria-label^="Estación"]')).toBeVisible();

    await page.getByRole('radio', { name: '450 m' }).click();
    await expect(page).toHaveURL(/radio=450/);
    await expect(lienzo(page)).toHaveCount(1);
    expect(estilo.pedidos()).toBe(pedidosDeEstilo); // ni la búsqueda ni el radio volvieron a pedir el estilo
    expect(pedidos.at(-1)).toContain('radio=450');
  });

  test('al buscar una dirección el marcador queda en el área libre, no detrás del panel', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await simularApi(page);
    await page.goto('/?direccion=Av.+Corrientes+1234');
    const marcador = page.locator('[aria-label="El lugar elegido"]');
    await expect(marcador).toBeVisible();
    await page.waitForTimeout(1_000); // termina la animación del encuadre
    const caja = (await marcador.boundingBox())!;
    expect(caja.x).toBeGreaterThan(456); // a la derecha de la columna del buscador y el informe (26 rem + márgenes)
  });

  test('los botones de alquiler llevan al barrio del lugar elegido, se abren en otra pestaña y van arriba de los comercios', async ({ page }) => {
    await simularApi(page);
    await page.goto('/');
    await clic(page, 0.7, 0.45); // un punto de la Ciudad
    const seccion = page.getByRole('region', { name: /^Alquileres en/ });
    await expect(seccion).toBeVisible();
    const enlaces = seccion.getByRole('link');
    await expect(enlaces).toHaveCount(3);
    for (const a of await enlaces.all()) {
      await expect(a).toHaveAttribute('target', '_blank');
      await expect(a).toHaveAttribute('rel', /noopener/);
      expect(await a.getAttribute('href')).toMatch(/^https:\/\/(www\.zonaprop\.com\.ar|www\.argenprop\.com|inmuebles\.mercadolibre\.com\.ar)\//);
    }
    // Delitos y ruido antes que los comercios de alrededor.
    const y = async (nombre: string | RegExp) => (await page.getByRole('region', { name: nombre }).boundingBox())!.y;
    expect(await y('Delitos registrados')).toBeLessThan(await y(/Qué hay a menos de/));
    expect(await y('Reclamos por ruido')).toBeLessThan(await y(/Qué hay a menos de/));
  });

  test('un enlace con un lugar abre el mapa ya con el marcador, y atrás vuelve al lugar anterior', async ({ page }) => {
    await simularApi(page);
    await page.goto('/?lat=-34.60371&lon=-58.38156&radio=200');
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    await expect(page.locator('[aria-label="El lugar elegido"]')).toBeVisible();
    await expect(page.getByText(/-34\.60371, -58\.38156 · Radio de 200 metros/)).toBeVisible();
    await expect(page.getByRole('radio', { name: '200 m' })).toBeChecked();

    await clic(page, 0.7, 0.4);
    await expect(page).not.toHaveURL(/lat=-34\.60371/);
    await page.goBack();
    await expect(page).toHaveURL(/lat=-34\.60371&lon=-58\.38156&radio=200/);
  });

  test('los enlaces viejos (/informe?direccion=…) siguen andando', async ({ page }) => {
    await simularApi(page);
    await page.goto('/informe?direccion=Av.+Corrientes+1234&radio=250');
    await expect(page).toHaveURL(/\/\?direccion=Av\.\+Corrientes\+1234&radio=250/);
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    await expect(page.getByRole('radio', { name: '250 m' })).toBeChecked();
  });

  test('"Volver a ver toda la Ciudad" saca el marcador y vuelve a la vista inicial', async ({ page }) => {
    await simularApi(page);
    await page.goto('/?direccion=Av.+Corrientes+1234');
    await expect(page.locator('[aria-label="El lugar elegido"]')).toBeVisible();
    await page.getByRole('link', { name: 'Volver a ver toda la Ciudad' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('[aria-label="El lugar elegido"]')).toHaveCount(0);
    await expect(page.getByText(/tocá el mapa o buscá una dirección/)).toBeVisible();
  });

  test('en un teléfono el mapa ocupa toda la pantalla, el informe es una hoja desde abajo y no hay scroll horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await simularApi(page);
    await page.goto('/');
    const c = await esperarMapa(page);
    expect(c.width).toBeGreaterThanOrEqual(380);
    expect(c.height).toBeGreaterThanOrEqual(800);
    await clic(page, 0.5, 0.5);
    // El informe es una hoja que se asoma desde abajo: cerrada deja ver el título y el resumen; con el asa se abre.
    const asa = page.getByRole('button', { name: 'Ampliar el informe' });
    await expect(asa).toBeVisible();
    await expect(page.getByRole('list', { name: 'Resumen' })).toBeInViewport();
    // Cerrada, lo que la hoja tapa no se puede enfocar ni leer: no hay botones "fantasma" en el orden de tabulación.
    await expect(page.getByRole('radio', { name: '150 m' })).toBeHidden();
    await expect(page.getByRole('link', { name: /ZonaProp/ })).toBeHidden();
    await asa.click();
    await expect(page.getByRole('radio', { name: '150 m' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Achicar el informe' })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('region', { name: 'Delitos registrados' })).toBeVisible();
    const { scroll, ancho } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, ancho: document.documentElement.clientWidth }));
    expect(scroll).toBeLessThanOrEqual(ancho);
  });

  test('en una pantalla ancha, el buscador y el informe flotan a la izquierda y el mapa ocupa toda la ventana', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await simularApi(page);
    await page.goto('/?direccion=Av.+Corrientes+1234');
    const c = await esperarMapa(page);
    const buscador = (await page.getByLabel(/Dirección en la Ciudad/).boundingBox())!;
    expect(buscador.x + buscador.width).toBeLessThan(430); // el panel mide 26 rem
    // Como en los mapas de uso diario: el mapa es toda la ventana y el buscador y el informe están encima.
    expect(c.width).toBeGreaterThanOrEqual(1270);
    expect(c.height).toBeGreaterThanOrEqual(790);
  });
});
