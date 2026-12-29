import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium, firefox, webkit } from 'playwright-core';
import { createDashboardServer } from './server.mjs';

const server = createDashboardServer();
let browser;
let origin;

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  const name = process.env.AUTOMARK_BROWSER ?? 'chromium';
  browser = await { chromium, firefox, webkit }[name].launch({
    executablePath: name === 'chromium' ? process.env.CHROMIUM_PATH : undefined,
  });
});

after(async () => {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
});

function scenario(name, run) {
  test(name, async () => {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    page.setDefaultNavigationTimeout(25000);
    const errors = [];
    const externalRequests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('request', (request) => {
      if (!request.url().startsWith(origin + '/')) externalRequests.push(request.url());
    });
    try {
      await run(page);
      assert.deepEqual(errors, []);
      assert.deepEqual(externalRequests, []);
    } finally {
      await page.close();
    }
  });
}

scenario('catalogue order, stock update, search and deep-link reload', async (page) => {
  await page.goto(origin);
  await page.getByRole('heading', { name: 'Vue d’ensemble' }).waitFor();
  await page.getByRole('link', { name: 'Catalogue', exact: true }).click();
  const cards = page.locator('.product h2');
  assert.equal(await cards.first().textContent(), 'Boîte à archives');
  await page.getByRole('button', { name: 'Trier · A à Z' }).click();
  await page.getByRole('button', { name: 'Trier · Z à A' }).waitFor();
  assert.equal(await cards.first().textContent(), 'Trieur en kraft');
  await page.getByRole('link', { name: 'Lampe de bureau' }).click();
  await page.getByRole('button', { name: 'Ajouter une unité' }).click();
  await page.getByText('5 unités', { exact: true }).waitFor();
  await page.goBack();
  await page.getByText('5 en stock', { exact: true }).waitFor();

  await page.getByRole('link', { name: 'Recherche' }).click();
  await page.getByRole('searchbox', { name: 'Terme de recherche' }).fill('Éclairage');
  await page.getByRole('button', { name: 'Rechercher' }).click();
  await page.getByRole('link', { name: 'Lampe de bureau' }).waitFor();
  assert.equal(new URL(page.url()).searchParams.get('q'), 'Éclairage');
  await page.reload();
  await page.getByRole('link', { name: 'Lampe de bureau' }).waitFor();
  assert.equal(await page.getByRole('searchbox').inputValue(), 'Éclairage');
});

scenario('returning from a product restores the catalogue filter, sort and scroll', async (page) => {
  await page.setViewportSize({ width: 350, height: 450 });
  await page.goto(origin + '/products');
  await page.getByRole('searchbox', { name: 'Rechercher dans le catalogue' }).fill('Papeterie');
  await page.getByRole('button', { name: 'Rechercher' }).click();
  await page.waitForURL('**/products?q=Papeterie');
  await page.getByRole('button', { name: 'Trier · A à Z' }).click();
  await page.getByRole('button', { name: 'Trier · Z à A' }).waitFor();
  const listURL = page.url();
  const product = page.getByRole('link', { name: 'Crayon graphite' });

  for (const returnWithLink of [false, true]) {
    const position = await product.evaluate((link) => {
      link.scrollIntoView({ block: 'center' });
      return window.scrollY;
    });
    assert.ok(position > 0);
    await product.click();
    await page.getByRole('heading', { name: 'Crayon graphite' }).waitFor();
    if (returnWithLink) await page.getByRole('link', { name: '← Catalogue' }).click();
    else await page.goBack();
    await page.getByRole('button', { name: 'Trier · Z à A' }).waitFor();
    assert.equal(page.url(), listURL);
    assert.equal(await page.getByRole('searchbox').inputValue(), 'Papeterie');
    assert.deepEqual(await page.locator('.product h2').allTextContents(), ['Crayon graphite', 'Carnet quadrillé']);
    assert.equal(await page.evaluate(() => window.scrollY), position);
  }
});

scenario('settings, protected route, simulated session and fallback', async (page) => {
  await page.goto(origin + '/settings');
  await page.getByRole('textbox', { name: 'Nom de l’atelier' }).fill('Rivage Nord');
  await page.getByRole('checkbox', { name: 'Activer les alertes de stock' }).uncheck();
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByText('Préférences enregistrées.').waitFor();
  await page.getByRole('link', { name: 'Administration' }).click();
  await page.getByRole('heading', { name: 'Connexion' }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/login');
  await page.getByRole('button', { name: 'Ouvrir la session' }).click();
  await page.getByRole('heading', { name: 'Rivage Nord' }).waitFor();
  await page.getByText('Alertes de stock désactivées.').waitFor();
  await page.goBack();
  await page.getByRole('heading', { name: 'Paramètres' }).waitFor();
  assert.equal(await page.getByRole('checkbox').isChecked(), false);
  await page.goForward();
  await page.getByRole('heading', { name: 'Administration' }).waitFor();
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await page.getByRole('heading', { name: 'Connexion' }).waitFor();
  await page.goto(origin + '/adresse-inconnue');
  await page.getByRole('heading', { name: 'Page introuvable' }).waitFor();
  await page.getByRole('link', { name: '← Vue d’ensemble' }).click();
  await page.getByRole('heading', { name: 'Vue d’ensemble' }).waitFor();
});

scenario('direct Administration URLs resume after login without loading Administration first', async (page) => {
  const modules = [];
  page.on('request', (request) => modules.push(new URL(request.url()).pathname));
  const destination = '/admin?tab=stock%20bas#alertes';
  await page.goto(origin + destination);
  await page.getByRole('heading', { name: 'Connexion' }).waitFor();
  assert.equal(new URL(page.url()).searchParams.get('next'), destination);
  assert.ok(!modules.includes('/pages/admin.js'));
  await page.getByRole('button', { name: 'Ouvrir la session' }).click();
  await page.getByRole('heading', { name: 'Administration' }).waitFor();
  assert.equal(page.url(), origin + destination);
});

scenario('leaving a product cancels the pending lookup and reopening starts a fresh one', async (page) => {
  const time = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
  await page.goto(origin + '/products/lampe');
  await page.getByText('Vérification de l’emplacement…').waitFor();
  await page.getByRole('link', { name: 'Paramètres' }).click();
  await page.getByRole('heading', { name: 'Paramètres' }).waitFor();
  await page.clock.runFor(1600);
  assert.equal(await page.getByText('Emplacement confirmé').count(), 0);
  await page.goBack();
  await page.getByText('Vérification de l’emplacement…').waitFor();
  await page.clock.runFor(1600);
  await page.getByText('Emplacement confirmé · Réserve A').waitFor();
});

scenario('downloads page modules on demand and returns 404 for unknown modules', async (page) => {
  const modules = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/pages/')) modules.push(pathname);
  });
  await page.goto(origin);
  await page.getByRole('heading', { name: 'Vue d’ensemble' }).waitFor();
  assert.deepEqual(modules, ['/pages/home.js']);
  await page.getByRole('link', { name: 'Catalogue', exact: true }).click();
  await page.getByRole('heading', { name: 'Catalogue', exact: true }).waitFor();
  assert.deepEqual(modules, ['/pages/home.js', '/pages/products.js']);
  const missing = await page.request.get(origin + '/pages/unknown.js');
  assert.equal(missing.status(), 404);
  assert.doesNotMatch(await missing.text(), /<!doctype html>/i);
});
