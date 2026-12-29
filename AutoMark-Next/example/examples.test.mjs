import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';

const coverage = new Map();
const measure = process.env.AUTOMARK_COVERAGE;
const root = fileURLToPath(new URL('..', import.meta.url));
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
};

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + pathname);
    if (!file.startsWith(resolve(root) + sep) || !(await stat(file)).isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': contentTypes[extname(file)] });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
});

const browserName = process.env.AUTOMARK_BROWSER ?? 'chromium';
assert.ok(['chromium', 'firefox', 'webkit'].includes(browserName), 'AUTOMARK_BROWSER must be chromium, firefox or webkit');
const browserType = { chromium, firefox, webkit }[browserName];

let browser;
before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  browser = await browserType.launch({
    executablePath: process.env[browserName.toUpperCase() + '_PATH'],
  });
});
after(async () => {
  if (measure) {
    const { writeFile } = await import('node:fs/promises');
    const hit = [...coverage.values()].filter(Boolean).length;
    await writeFile(measure, JSON.stringify({ hit, total: coverage.size }));
  }
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
});

function example(path, check, protocol = 'http', label = path) {
  const name = protocol === 'file' ? 'file:// ' + label : label;
  test(name, async () => {
    const page = await browser.newPage();
    if (measure) await page.coverage.startJSCoverage({resetOnNavigation:false});
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
        errors.push(message.text());
      }
    });
    page.on('response', (response) => {
      const type = response.request().resourceType();
      if (!response.ok() && ['document', 'script'].includes(type)) {
        errors.push(response.status() + ' ' + response.url());
      }
    });
    page.setDefaultTimeout(8000);
    try {
      const experimental = process.env.AUTOMARK_EXPERIMENTAL_ROUTER === '1';
      if (experimental && protocol === 'http') {
        await page.route('**/res/AutoMark.js', (route) => route.fulfill({
          path: resolve(root, 'example/.generated/router/AutoMark.js'),
          contentType: 'text/javascript',
        }));
      }
      const fixture = experimental && path.startsWith('routes/')
        ? path.replace('routes/', '.generated/router/')
        : path;
      const url = protocol === 'file'
        ? pathToFileURL(resolve(root, 'example', fixture)).href
        : `http://127.0.0.1:${server.address().port}/example/${fixture}`;
      await page.goto(url);
      if (experimental) {
        assert.equal(await page.evaluate(() => typeof window.AutoMarkRouter), 'function',
          'The example must load the experimental AutoMark bundle');
      }
      await check(page);
      assert.deepEqual(errors, []);
    } finally {
      if (measure) {
        for (const script of await page.coverage.stopJSCoverage()) {
          if (!script.url.endsWith('/res/AutoMark.js')) continue;
          for (const fn of script.functions) {
            const { startOffset, endOffset, count } = fn.ranges[0];
            const id = startOffset + '-' + endOffset;
            coverage.set(id, Boolean(coverage.get(id) || count));
          }
        }
      }
      await page.close();
    }
  });
}

example('condition/condition.html', async (page) => {
  await page.getByRole('link', { name: 'on', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Turn off' }).click();
  const link = page.getByRole('link', { name: 'off', exact: true });
  assert.equal(await link.getAttribute('href'), '/extinction.php');
  await page.getByRole('button', { name: 'Turn on' }).click();
  await page.getByRole('link', { name: 'on', exact: true }).waitFor();
  const label = `L'arc "bleu" [1] $&`;
  await page.evaluate((label) => {
    const target = document.createElement('section');
    target.id = 'literal-values';
    document.body.append(target);
    new AutoMark({
      el: '#literal-values',
      data: { active: true, label },
      frames: { p: '[ {{ active }} ? "{{ label }}" : "" ]', span: '{{ label }}' },
    });
  }, label);
  assert.equal(await page.locator('#literal-values p').textContent(), label);
  assert.equal(await page.locator('#literal-values span').textContent(), label);
});

example('dynamic style/css.html', async (page) => {
  const box = page.getByRole('heading', { name: 'Magic Box' }).locator('..');
  assert.equal(await box.evaluate((element) => element.style.width), '275px');
  await page.getByRole('button', { name: 'switch to green' }).click();
  await page.waitForFunction(() => document.querySelector('#app > div')?.style.width === '280px');
  await page.getByRole('button', { name: 'switch to red' }).waitFor();

  await page.evaluate(() => {
    for (const id of ['first-box', 'second-box']) {
      const target = document.createElement('section');
      target.id = id;
      document.body.append(target);
    }
    const first = {
      el: '#first-box',
      data: { width: 30, hooks: '' },
      css: { $_measure: { width: '{{ width }}px', borderTopLeftRadius: '7px' } },
      frames: {
        divMeasure: '{{ hooks }}',
        button: { textContent: 'Increase', onclick() { this.width += 10; } },
      },
      methods: {
        onmounted() { this.hooks += 'mounted'; },
        onready() { this.hooks += ' ready'; },
      },
    };
    const second = {
      el: '#second-box',
      data: { width: 50 },
      css: { $_measure: { width: '{{ width }}px' } },
      frames: { divMeasure: 'Second' },
    };
    new AutoMark(first, second);
  });
  const first = page.locator('#first-box > div');
  const second = page.locator('#second-box > div');
  await page.locator('#first-box').getByText('mounted ready', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Increase' }).press('Enter');
  assert.equal(await first.evaluate((element) => element.style.width), '40px');
  assert.equal(await first.evaluate((element) => element.style.borderTopLeftRadius), '7px');
  assert.equal(await second.evaluate((element) => element.style.width), '50px');
  assert.equal(await page.locator('#second-box button').count(), 0);
  assert.equal(await first.textContent(), 'mounted ready');
  assert.deepEqual(await page.evaluate(() => [
    Object.hasOwn(String.prototype, 'change'),
    Object.hasOwn(HTMLElement.prototype, 'isproto'),
  ]), [false, false]);
});

example('condition/condition.html', async (page) => {
  await page.evaluate(() => {
    const target = document.createElement('section');
    target.id = 'data-actions';
    document.body.append(target);
    window.bindingReads = 0;
    new AutoMark({
      el: '#data-actions',
      data: {
        count: 0,
        theme: 'light',
        product: { name: 'Produit témoin' },
      },
      dataActions: {
        update({ count }) { return { count: count + 1, theme: 'dark' }; },
        noop() { return { count: 1, theme: 'dark' }; },
      },
      methods: {
        restore() { this.count += 5; this.frames.p = '[ {{ count }} * 2 ]'; },
      },
      frames: {
        p: 'Total {{ count }} · {{ theme }}',
        'p.className': '{{ theme }}',
        h2: ctx => { window.bindingReads++; return ctx.product.name; },
        button: {
          0: { textContent: 'Ciblé', onclick: '{{ update }}' },
          1: { textContent: 'Identique', onclick: '{{ noop }}' },
          2: { textContent: 'Modifier la structure', onclick: '{{ restore }}' },
        },
      },
    });
  });
  const area = page.locator('#data-actions');
  const total = area.locator('p');
  assert.equal(await total.textContent(), 'Total 0 · light');
  const reads = await page.evaluate(() => window.bindingReads);
  await area.getByRole('button', { name: 'Ciblé' }).click();
  assert.equal(await total.textContent(), 'Total 1 · dark');
  assert.equal(await total.getAttribute('class'), 'dark');
  await area.getByRole('button', { name: 'Identique' }).click();
  assert.equal(await page.evaluate(() => window.bindingReads), reads);
  await area.getByRole('button', { name: 'Modifier la structure' }).click();
  assert.equal(await total.textContent(), '12');
  await area.getByRole('button', { name: 'Ciblé' }).click();
  assert.equal(await total.textContent(), '14');
  assert.equal(await area.getByRole('heading').textContent(), 'Produit témoin');
}, 'http', 'data actions target bindings and fall back for expressions');

example('dynamic val/dynamic-value.html', async (page) => {
  await page.getByRole('heading', { name: 'AutoMark.js' }).waitFor();
  await page.getByRole('button', { name: 'change the title' }).click();
  await page.getByRole('heading', { name: /Happiness makes up/ }).waitFor();
});

example('remove-toggle/remove-toggle.html', async (page) => {
  await page.getByRole('button', { name: 'effacer du dom' }).click();
  await page.getByRole('heading', { name: 'Remove', exact: true }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Ajouter au dom' }).click();
  await page.getByRole('heading', { name: 'Re-added' }).waitFor();
  await page.getByRole('button', { name: 'hide' }).click();
  await page.getByRole('heading', { name: 'Toggle' }).waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'show' }).click();
  await page.getByRole('heading', { name: 'Toggle' }).waitFor();
});

async function checkPagination(page) {
  const firstStep = page.getByText(/Recherchez dans le/);
  const secondStep = page.getByText(/Une fois que vous avez installé/);
  const next = page.getByRole('button', { name: 'next' });
  const prev = page.getByRole('button', { name: 'prev' });
  await firstStep.waitFor();
  await next.click();
  await secondStep.waitFor();
  await page.goBack();
  await firstStep.waitFor();
  await next.click();
  await secondStep.waitFor();
  await prev.click();
  await firstStep.waitFor();
}

example('routes/routes.html', checkPagination);
example('routes/routes.html', async (page) => {
  await checkPagination(page);
  await page.getByRole('button', { name: 'next' }).click();
  await page.reload();
  await page.getByText(/Une fois que vous avez installé/).waitFor();
}, 'file');

async function checkRouteParams(page) {
  await page.getByText('Welcome Lyard!').waitFor();
  await page.getByRole('button', { name: 'profile' }).click();
  await page.getByText('country flag : 🏴‍☠️').waitFor();
  await page.getByText('age: 21 years old').waitFor();
  await page.goBack();
  await page.getByText('Welcome Lyard!').waitFor();
  await page.goForward();
  await page.getByText('country flag : 🏴‍☠️').waitFor();
  await page.getByRole('button', { name: 'home' }).click();
  await page.getByText('Welcome Lyard!').waitFor();
}

example('routes/routes.params.html', checkRouteParams);
example('routes/routes.params.html', checkRouteParams, 'file');

example('src/src.html', async (page) => {
  const input = page.getByRole('textbox', { name: 'Image filename' });
  const image = page.locator('img');
  const empty = page.getByText('Enter an image filename to see a preview.');
  await empty.waitFor();
  await image.waitFor({ state: 'hidden' });

  // Exercise the blur binding directly because this page has only one focusable field.
  await input.fill('missing-image.png');
  await input.blur();
  await page.getByRole('status').filter({ hasText: /Image unavailable/ }).waitFor();
  await image.waitFor({ state: 'hidden' });

  await input.fill('uxi.png');
  await input.blur();
  await image.waitFor({ state: 'visible' });
  assert.ok(await image.evaluate((element) => element.naturalWidth > 0));

  await input.fill('');
  await input.blur();
  await empty.waitFor();
  await image.waitFor({ state: 'hidden' });
});

example('src/src.html', async (page) => {
  const input = page.getByRole('textbox', { name: 'Image filename' });
  const next = page.getByRole('textbox', { name: 'Next field' });
  const image = page.locator('img');

  await input.evaluate(field => {
    const nextField = document.createElement('input');
    nextField.setAttribute('aria-label', 'Next field');
    field.after(nextField);
  });

  await input.fill('uxi.png');
  assert.ok(await input.evaluate(field => field === document.activeElement));
  await image.waitFor({ state: 'hidden' });

  await page.keyboard.press('Tab');
  assert.ok(await next.evaluate(field => field === document.activeElement));
  await image.waitFor({ state: 'visible' });
  assert.ok(await image.evaluate(element => element.naturalWidth > 0));

  await page.keyboard.press('Shift+Tab');
  assert.ok(await input.evaluate(field => field === document.activeElement));
}, 'http', 'Tab moves focus and commits the image filename');

example('use of array/useOfArray.html', async (page) => {
  for (const kind of ['ul', 'ol']) {
    const items = page.locator(kind + ' li');
    assert.equal(await items.count(), 1);
    await page.getByRole('button', { name: `add ${kind} child` }).click();
    assert.equal(await items.count(), 2);
    await page.getByRole('button', { name: `remove ${kind} child` }).click();
    assert.equal(await items.count(), 1);
    await page.getByRole('button', { name: `remove ${kind} child` }).click();
    assert.equal(await items.count(), 0);
    await page.getByRole('button', { name: `add ${kind} child` }).click();
    assert.equal(await items.count(), 1);
  }
  const shifted = await page.evaluate(async () => {
    const host = document.body.appendChild(document.createElement('section'));
    host.id = 'list-model';
    const view = AutoMark({
      el: '#list-model',
      frames: { ol: { xmodel: 'list', li: [{ textContent: '🥒' }] } },
      methods: {
        onmounted() {
          const items = this.list.li;
          items.$unshift({ textContent: 'premier' });
          items.$push({ textContent: 'dernier' });
          host.dataset.shifted = items.$shift().textContent;
        },
      },
    });
    await Promise.resolve();
    const result = [host.dataset.shifted, ...Array.from(host.querySelectorAll('li'), item => item.textContent)];
    view.destroy();
    return result;
  });
  assert.deepEqual(shifted, ['premier', '🥒', 'dernier']);
});

example('complex-frames/index.html', async (page) => {
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'repeat-fixture';
    document.body.append(host);
    const trains = [
      { code: 'TGV42', route: 'Paris–Lyon' },
      { code: 'TER18', route: 'Lyon–Grenoble' },
    ];
    const { repeat } = AutoMark;
    const trainRows = () => repeat(trains, (train, index) => ({
      tr: {
        th: { scope: 'row', textContent: 'I like ' + train.code },
        td: `${index + 1}. ${train.route}`,
      },
    }));
    const rows = trainRows();
    window.repeatFixture = new AutoMark({
      el: '#repeat-fixture',
      frames: {
        table: { tbody: rows },
        ol: { li: [{ textContent: 'Legacy row' }] },
        section: repeat(['A', 'B'], group => ({
          ul: repeat(new Set([group, group + '2']), label => ({ li: label })),
        })),
        aside: { ul: repeat([], () => { throw new Error('Unexpected iteration'); }) },
        nav: repeat([null], () => ({ div: {} })),
        buttonReverse: { textContent: 'Reverse', onclick() {
          this.frames.table.tbody.reverse();
        } },
        buttonClear: { textContent: 'Clear', onclick() {
          this.frames.table.tbody = repeat([], () => ({}));
          this.frames.section[0].ul = repeat([], () => ({}));
        } },
        buttonRestore: { textContent: 'Restore', onclick() {
          this.frames.table.tbody = trainRows();
          this.frames.aside.ul = repeat(['Added'], value => ({ li: value }));
        } },
      },
    });
  });

  const host = page.locator('#repeat-fixture');
  const table = host.locator('table');
  const rows = table.locator('tbody > tr');
  assert.deepEqual(await rows.locator('th[scope="row"]').allTextContents(), ['I like TGV42', 'I like TER18']);
  assert.deepEqual(await rows.locator('td').allTextContents(), ['1. Paris–Lyon', '2. Lyon–Grenoble']);
  assert.deepEqual(await host.locator('section > ul').evaluateAll(groups =>
    groups.map(group => Array.from(group.children, item => item.textContent))), [['A', 'A2'], ['B', 'B2']]);
  assert.equal(await host.locator('aside > ul').count(), 1);
  assert.equal(await host.locator('aside > ul').textContent(), '');
  assert.equal(await host.locator('nav > div').count(), 1);
  await rows.first().evaluate(row => { row.repeatFixture = true; });
  await host.getByRole('button', { name: 'Reverse' }).click();
  assert.deepEqual(await rows.locator('th').allTextContents(), ['I like TER18', 'I like TGV42']);
  assert.equal(await rows.last().evaluate(row => row.repeatFixture), true);

  await host.getByRole('button', { name: 'Clear' }).click();
  assert.equal(await table.locator('tbody').count(), 1);
  assert.equal(await rows.count(), 0);
  assert.equal(await host.locator('section > ul').count(), 2);
  assert.deepEqual(await host.locator('section > ul > li').allTextContents(), ['B', 'B2']);
  await host.getByRole('button', { name: 'Restore' }).click();
  assert.deepEqual(await rows.locator('th').allTextContents(), ['I like TGV42', 'I like TER18']);
  assert.deepEqual(await host.locator('ol > li').allTextContents(), ['Legacy row']);
  assert.deepEqual(await host.locator('aside > ul > li').allTextContents(), ['Added']);

  await page.evaluate(() => window.repeatFixture.destroy());
  assert.equal(await host.locator('*').count(), 0);
}, 'http', 'repeat renders and updates nested element frames');

example('complex-frames/index.html', async (page) => {
  const result = await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'keyed-repeat-fixture';
    document.body.append(host);
    const { repeat } = AutoMark;
    let items = [
      { id: 0, label: 'Alpha' },
      { id: '', label: 'Beta' },
      { id: 2, label: 'Remove' },
    ];
    const render = item => ({
      tr: {
        td: { input: { placeholder: item.label } },
        tdLabel: item.label,
        ...(item.detail ? { tdDetail: item.detail } : {}),
      },
    });
    const rows = () => repeat(items, render, item => item.id);
    new AutoMark({
      el: '#keyed-repeat-fixture',
      frames: {
        table: { tbody: rows() },
        button: { textContent: 'Update', onclick() {
          this.frames.table.tbody = rows();
        } },
      },
    });
    const tbody = host.querySelector('tbody');
    const button = host.querySelector('button');
    const [alpha, beta, removed] = tbody.rows;
    const input = alpha.querySelector('input');
    input.value = 'Local edit';
    input.focus();
    input.setSelectionRange(1, 4);
    items = [
      { id: '', label: 'Beta updated' },
      { id: 3, label: 'Inserted' },
      { id: 0, label: 'Alpha' },
    ];
    button.click();
    const firstUpdate = {
      labels: Array.from(tbody.rows, row => row.cells[1]?.textContent),
      reused: tbody.rows[0] === beta && tbody.rows[2] === alpha,
      removed: !removed.isConnected,
      value: input.value,
      focusAndSelection: document.activeElement === input && input.selectionStart === 1 && input.selectionEnd === 4,
    };

    items[0] = { id: '', label: 'Beta updated', detail: 'Details' };
    button.click();
    const expanded = tbody.rows[0];
    const structureAdded = expanded !== beta && expanded.cells.length === 3;
    items[0] = { id: '', label: 'Beta updated' };
    button.click();
    const structureRemoved = !expanded.isConnected && tbody.rows[0].cells.length === 2;

    const duplicateRejected = (() => {
      try {
        repeat(items, render, () => 'same');
        return false;
      } catch (error) {
        return error instanceof TypeError && error.message.includes('Duplicate');
      }
    })();
    return { ...firstUpdate, structureAdded, structureRemoved, duplicateRejected };
  });
  assert.deepEqual(result, {
    labels: ['Beta updated', 'Inserted', 'Alpha'],
    reused: true,
    removed: true,
    value: 'Local edit',
    focusAndSelection: true,
    structureAdded: true,
    structureRemoved: true,
    duplicateRejected: true,
  });
}, 'http', 'keyed repeat reuses compatible rows across fresh frames');

example('complex-frames/index.html', async (page) => {
  const result = await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'mixed-repeat-fixture';
    document.body.append(host);
    const { repeat } = AutoMark;
    const rows = items => repeat(items, item => item.heading
      ? { h2: item.label }
      : { p: item.label }, item => item.id);
    new AutoMark({
      el: '#mixed-repeat-fixture',
      frames: {
        section: rows([{ id: 1, heading: true, label: 'Title' }, { id: 2, label: 'Body' }]),
        buttonClear: { textContent: 'Clear', onclick() {
          this.frames.section = rows([]);
        } },
        buttonRefill: { textContent: 'Refill', onclick() {
          this.frames.section = rows([{ id: 3, label: 'New body' }, { id: 4, heading: true, label: 'New title' }]);
        } },
      },
    });
    const section = host.querySelector('section');
    const original = [...section.children];
    const contents = () => Array.from(section.children, node => [node.localName, node.textContent]);
    const before = contents();
    host.querySelectorAll('button')[0].click();
    const empty = section.isConnected && section.childElementCount === 0;
    host.querySelectorAll('button')[1].click();
    return { before, empty, after: contents(), removed: original.every(node => !node.isConnected) };
  });
  assert.deepEqual(result, {
    before: [['h2', 'Title'], ['p', 'Body']],
    empty: true,
    after: [['p', 'New body'], ['h2', 'New title']],
    removed: true,
  });
}, 'http', 'keyed repeat supports mixed tags and repopulates an empty list');

example('complex-frames/index.html', async (page) => {
  assert.equal(await page.getByRole('navigation', { name: 'Navigation principale' }).count(), 1);
  assert.equal(await page.getByRole('region', { name: 'Indicateurs du réseau' }).count(), 1);

  const panel = await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'attribute-fixture';
    document.body.append(host);
    new AutoMark({
      el: '#attribute-fixture',
      frames: {
        sectionAttributeFixture: {
          'aria-labelledby': ['titre', 'sous-titre'],
          'aria-expanded': ['false'],
        },
      },
    });
    const section = host.querySelector('section');
    return {
      labelledBy: section?.getAttribute('aria-labelledby'),
      expanded: section?.getAttribute('aria-expanded'),
    };
  });
  assert.deepEqual(panel, { labelledBy: 'titre sous-titre', expanded: 'false' });
}, 'http', 'ARIA attributes declared with arrays');

example('condition/condition.html', async (page) => {
  const result = await page.evaluate(async () => {
    const diagnostics = [];
    const { warn, error } = console;
    console.warn = message => diagnostics.push(['warn', message]);
    console.error = message => diagnostics.push(['error', message]);
    try {
      const host = document.createElement('div');
      host.id = 'diagnostics-fixture';
      document.body.append(host);
      new AutoMark({ el: '#diagnostics-fixture', frames: {
        navSilent: { 'aria-label': 'Silencieux' },
      } });
      const disabled = diagnostics.length;

      new AutoMark(
        { el: '[', dev: true, frames: { p: 'Sélecteur invalide' } },
        { el: '#absent-fixture', dev: true, frames: { p: 'Cible absente' } },
        {
          el: '#diagnostics-fixture', dev: true, frames: {
            navDiagnostic: { 'aria-label': 'Navigation', 'data-state': ['ready'] },
            navValid: { 'aria-label': ['Correct'] },
            divDiagnosticStructure: { append() { return []; } },
            buttonDiagnostic: { textContent: 'Action', onclick: '{{ missingAction }}' },
            sectionDiagnostic: { pDiagnosticShared: 'Premier' },
            asideDiagnostic: { strongDiagnosticShared: 'Second' },
          },
        },
      );
      await new Promise(resolve => setTimeout(resolve, 40));
      return { diagnostics, disabled, valid: host.querySelector('nav[aria-label="Correct"]') !== null };
    } finally {
      console.warn = warn;
      console.error = error;
    }
  });
  assert.equal(result.disabled, 0);
  assert.equal(result.valid, true);
  const { diagnostics } = result;
  assert.ok(diagnostics.some(([level, msg]) => level === 'error' && msg.includes('INVALID_SELECTOR')));
  assert.ok(diagnostics.some(([level, msg]) => level === 'warn' && msg.includes('TARGET_NOT_FOUND')));
  assert.ok(diagnostics.some(([level, msg]) => level === 'warn' && msg.includes('FRAME_ID_COLLISION')));
  assert.ok(diagnostics.some(([level, msg]) =>
    level === 'error' && msg.includes('EVENT_HANDLER_NOT_FOUND') && msg.includes('missingAction')));
  assert.equal(diagnostics.filter(([level, msg]) =>
    level === 'warn' && msg.includes('STRUCTURAL_DOM_METHOD') && msg.includes('.append')).length, 1);
  assert.ok(diagnostics.every(([, message]) => !/ATTRIBUTE_ARRAY|DATA_ATTRIBUTE_PATH/.test(message)));
}, 'http', 'opt-in development diagnostics');

example('condition/condition.html', async (page) => {
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'dom-methods-fixture';
    document.body.append(host);
    new AutoMark({
      el: '#dom-methods-fixture',
      data: { expanded: false },
      frames: {
        divMethodPanel: {
          className: 'method-panel',
          'aria-describedby': ['one', 'two'],
          setAttribute() { return ['aria-expanded', String(this.expanded)]; },
          toggleAttribute() { return ['hidden', this.expanded]; },
        },
        divMethodLegacy: {
          className: 'method-legacy',
          setAttribute: function attribut() { return { name: 'aria-label', value: 'Ancienne syntaxe' }; },
        },
        divMethodRemove: {
          className: 'method-remove',
          title: 'À supprimer',
          removeAttribute() { return 'title'; },
        },
        inputMethodValidation: {
          type: 'text',
          setCustomValidity() { return this.expanded ? '' : 'Valeur attendue'; },
        },
        buttonMethodToggle: {
          textContent: 'Modifier le panneau',
          onclick() { this.expanded = !this.expanded; },
        },
      },
    });
  });
  const host = page.locator('#dom-methods-fixture');
  const panel = host.locator('.method-panel');
  assert.equal(await panel.getAttribute('aria-expanded'), 'false');
  assert.equal(await panel.getAttribute('aria-describedby'), 'one two');
  assert.equal(await panel.getAttribute('hidden'), null);
  assert.equal(await host.locator('.method-legacy').getAttribute('aria-label'), 'Ancienne syntaxe');
  assert.equal(await host.locator('.method-remove').getAttribute('title'), null);
  assert.equal(await host.locator('input').evaluate(input => input.validationMessage), 'Valeur attendue');
  await host.getByRole('button', { name: 'Modifier le panneau' }).click();
  assert.equal(await panel.getAttribute('aria-expanded'), 'true');
  assert.equal(await panel.getAttribute('hidden'), '');
  assert.equal(await host.locator('input').evaluate(input => input.validationMessage), '');
}, 'http', 'DOM methods as frame keys');

example('condition/condition.html', async (page) => {
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'native-action-fixture';
    document.body.append(host);
    new AutoMark({
      el: '#native-action-fixture',
      data: { valid: false },
      dataActions: {
        validate() { return { valid: true }; },
      },
      frames: {
        inputActionValidation: {
          type: 'text',
          setCustomValidity() { return this.valid ? '' : 'Valeur attendue'; },
        },
        pActionState: { textContent: '{{ valid }}' },
        buttonActionValidate: { textContent: 'Valider le champ', onclick: '{{ validate }}' },
      },
    });
  });
  const host = page.locator('#native-action-fixture');
  const input = host.locator('input');
  assert.equal(await input.evaluate(element => element.validationMessage), 'Valeur attendue');
  await host.getByRole('button', { name: 'Valider le champ' }).click();
  assert.equal(await input.evaluate(element => element.validationMessage), '');
  assert.equal(await host.locator('p').textContent(), 'true');
}, 'http', 'data actions rerender state-dependent DOM methods');

example('condition/condition.html', async (page) => {
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'native-list-fixture';
    document.body.append(host);
    const row = textContent => ({ textContent });
    new AutoMark({
      el: '#native-list-fixture',
      frames: {
        ulRemovals: {
          className: 'native-list',
          liPinned: 'Épinglé',
          li: ['A', 'B', 'C', 'D'].map(row),
        },
        olOtherList: { li: [row('Autre liste')] },
        buttonNativePop: { textContent: 'Pop', onclick() { this.frames.ulRemovals.li.pop(); } },
        buttonNativeSplice: { textContent: 'Splice', onclick() { this.frames.ulRemovals.li.splice(1, 1); } },
        buttonNativeShift: { textContent: 'Shift', onclick() { this.frames.ulRemovals.li.shift(); } },
        buttonNativePush: { textContent: 'Push', onclick() { this.frames.ulRemovals.li.push(row('E')); } },
      },
    });
  });
  const host = page.locator('#native-list-fixture');
  const rows = host.locator('.native-list > li');
  assert.deepEqual(await rows.allTextContents(), ['Épinglé', 'A', 'B', 'C', 'D']);
  for (const [operation, expected] of [
    ['Pop', ['Épinglé', 'A', 'B', 'C']],
    ['Splice', ['Épinglé', 'A', 'C']],
    ['Shift', ['Épinglé', 'C']],
    ['Pop', ['Épinglé']],
    ['Push', ['Épinglé', 'E']],
    ['Pop', ['Épinglé']],
  ]) {
    await host.getByRole('button', { name: operation, exact: true }).click();
    assert.deepEqual(await rows.allTextContents(), expected);
    assert.deepEqual(await host.locator('ol > li').allTextContents(), ['Autre liste']);
  }
}, 'http', 'native list removals clean up rendered slots');

example('condition/condition.html', async (page) => {
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'identity-fixture';
    document.body.append(host);
    const entry = placeholder => ({ type: 'text', placeholder, onclick() { this.clickCount++; } });
    const a = entry('A');
    const b = entry('B');
    const c = entry('C');
    const shared = { textContent: 'Partagé' };
    const duplicate = { textContent: 'Repère' };
    new AutoMark({
      el: '#identity-fixture',
      data: { clickCount: 0 },
      frames: {
        divIdentityItems: { className: 'identity-items', input: [b, c, a] },
        ulIdentityDuplicates: { className: 'identity-duplicates', li: [shared, duplicate, shared] },
        olIdentityOther: { className: 'identity-other', li: [shared] },
        ulIdentityNested: { className: 'identity-nested', li: [{ span: 'Premier' }, { span: 'Second' }] },
        pIdentityClicks: { textContent: '{{ clickCount }}' },
        buttonIdentityReverse: { textContent: 'Reverse', onclick() {
          this.frames.divIdentityItems.input.reverse();
          this.frames.ulIdentityDuplicates.li.reverse();
          this.frames.ulIdentityNested.li.reverse();
        } },
        buttonIdentitySort: { textContent: 'Sort', onclick() {
          this.frames.divIdentityItems.input.sort((left, right) => left.placeholder.localeCompare(right.placeholder));
        } },
        buttonIdentityUnshift: { textContent: 'Unshift', onclick() {
          this.frames.divIdentityItems.input.unshift(entry('D'));
        } },
        buttonIdentitySplice: { textContent: 'Splice', onclick() {
          this.frames.divIdentityItems.input.splice(2, 1);
          this.frames.ulIdentityDuplicates.li.splice(1, 1);
        } },
      },
    });
    window.originalIdentityNodes = [...host.querySelectorAll('.identity-items > input')];
    window.originalIdentityIds = window.originalIdentityNodes.map(node => node.id);
    window.originalDuplicates = [...host.querySelectorAll('.identity-duplicates > li')];
    window.originalOtherNode = host.querySelector('.identity-other > li');
    window.originalNestedNodes = [...host.querySelectorAll('.identity-nested > li')];
  });

  const host = page.locator('#identity-fixture');
  const field = host.locator('input[placeholder="B"]');
  await field.fill('Brouillon de B');
  await field.evaluate(element => element.setSelectionRange(2, 7));
  const list = host.locator('.identity-items');
  await list.evaluate(element => Object.defineProperty(element, 'moveBefore', { configurable: true, value: undefined }));
  for (const [operation, titles, originalIndexes] of [
    ['Reverse', ['A', 'C', 'B'], [2, 1, 0]],
    ['Sort', ['A', 'B', 'C'], [2, 0, 1]],
    ['Unshift', ['D', 'A', 'B', 'C'], [-1, 2, 0, 1]],
    ['Splice', ['D', 'A', 'C'], [-1, 2, 1]],
    ['Reverse', ['C', 'A', 'D'], [1, 2, -1]],
  ]) {
    await host.getByRole('button', { name: operation, exact: true }).evaluate(button => button.click());
    if (operation === 'Reverse') await list.evaluate(element => delete element.moveBefore);
    const result = await host.evaluate(container => {
      const fields = [...container.querySelectorAll('.identity-items > input')];
      const original = window.originalIdentityNodes;
      const duplicates = [...container.querySelectorAll('.identity-duplicates > li')];
      return {
        titles: fields.map(node => node.placeholder),
        identities: fields.map(node => original.indexOf(node)),
        stableIds: fields.every(node => !original.includes(node) ||
          node.id === window.originalIdentityIds[original.indexOf(node)]),
        ids: fields.map(node => node.id),
        otherIntact: container.querySelector('.identity-other > li') === window.originalOtherNode,
        duplicateIndexes: duplicates.map(node => window.originalDuplicates.indexOf(node)),
        nestedIndexes: [...container.querySelectorAll('.identity-nested > li')].map(node => window.originalNestedNodes.indexOf(node)),
        focus: document.activeElement === original[0],
        selection: [original[0].selectionStart, original[0].selectionEnd],
        value: original[0].value,
      };
    });
    assert.deepEqual(result.titles, titles);
    assert.deepEqual(result.identities, originalIndexes);
    assert.equal(result.stableIds && result.otherIntact, true);
    assert.equal(new Set(result.ids).size, result.ids.length);
    for (const id of result.ids) assert.match(id, /^automark-\d+$/);
    assert.deepEqual(result.nestedIndexes, originalIndexes[0] === 1 ? [0, 1] : [1, 0]);
    if (originalIndexes.includes(0)) {
      assert.equal(result.focus, true);
      assert.deepEqual(result.selection, [2, 7]);
      assert.equal(result.value, 'Brouillon de B');
      assert.deepEqual(result.duplicateIndexes, [0, 1, 2]);
    } else {
      assert.deepEqual(result.duplicateIndexes, [0, 2]);
    }
  }
  await host.locator('input[placeholder="C"]').click();
  assert.equal(await host.locator('p').textContent(), '1');
}, 'http', 'list reconciliation preserves node identity and local state');

example('condition/condition.html', async (page) => {
  const result = await page.evaluate(async () => {
    const left = document.createElement('section');
    const right = document.createElement('section');
    left.id = 'destroy-left';
    right.id = 'destroy-right';
    const existing = document.createElement('p');
    existing.textContent = 'Existing';
    left.append(existing);
    document.body.append(left, right);

    let timeoutCalls = 0;
    let intervalCalls = 0;
    let leftClicks = 0;
    const first = new AutoMark({
      el: '#destroy-left',
      css: { classdestroyOwned: { color: 'red' } },
      frames: { buttonControl: {
        textContent: 'Left',
        onclick() {
          leftClicks++;
          AutoMark.setTimeout(() => { timeoutCalls++; }, 15);
          AutoMark.setInterval(() => { intervalCalls++; }, 15);
        },
      } },
    });
    const second = AutoMark({
      el: '#destroy-right',
      data: { count: 0 },
      css: { classdestroySurvivor: { color: 'blue' } },
      frames: { buttonControl: {
        textContent: '{{ count }}',
        onclick() { AutoMark.setTimeout(() => { this.count++; }, 10); },
      } },
    });
    const leftButton = left.querySelector('button');
    const rightButton = right.querySelector('button');
    const differentIds = leftButton.id !== rightButton.id;
    const ownedStyles = [...document.head.querySelectorAll('style')].filter(style =>
      /destroyOwned|destroySurvivor/i.test(style.textContent));
    const ownedStyle = ownedStyles.find(style => /destroyOwned/i.test(style.textContent));
    const survivorStyle = ownedStyles.find(style => /destroySurvivor/i.test(style.textContent));

    leftButton.click();
    rightButton.click();
    first.destroy();
    first.destroy();
    leftButton.click();
    await new Promise(resolve => setTimeout(resolve, 60));
    const leftIsClean = left.childNodes.length === 1 && left.firstChild === existing;
    const rightIsLive = right.firstElementChild === rightButton && rightButton.textContent === '1';
    const stylesAreIsolated = !ownedStyle.isConnected && survivorStyle.isConnected;

    let mountHooks = 0;
    const remounted = new AutoMark({
      el: '#destroy-left',
      frames: { buttonControl: 'Remounted' },
      methods: {
        onmounted() { mountHooks++; },
        onready() { mountHooks++; },
      },
    });
    const didRemount = left.querySelector('button')?.textContent === 'Remounted';
    remounted.destroy();
    await new Promise(resolve => setTimeout(resolve, 0));
    let readyAfterDestroy = 0;
    const reentrant = AutoMark({
      el: '#destroy-left',
      frames: { h1: 'Dispose from onmounted' },
      methods: {
        onmounted() { reentrant.destroy(); },
        onready() { readyAfterDestroy++; },
      },
    });
    await new Promise(resolve => setTimeout(resolve, 0));
    second.destroy();
    return {
      reentrantRemoved: left.childNodes.length === 1 && left.firstChild === existing,
      readyAfterDestroy,
      differentIds, leftIsClean, rightIsLive, stylesAreIsolated, didRemount, mountHooks,
      timeoutCalls, intervalCalls, leftClicks, secondRemoved: right.childNodes.length === 0,
    };
  });
  assert.deepEqual(result, {
    differentIds: true, leftIsClean: true, rightIsLive: true, stylesAreIsolated: true,
    didRemount: true, mountHooks: 0, timeoutCalls: 0, intervalCalls: 0, leftClicks: 1,
    secondRemoved: true, reentrantRemoved: true, readyAfterDestroy: 0,
  });
}, 'http', 'destroy removes only its own view and cancels scheduled work');

example('condition/condition.html', async (page) => {
  await page.addScriptTag({ url: new URL('../.generated/page.js', page.url()).href });
  const result = await page.evaluate(async () => {
    const router = window.page.create();
    window.page = router;
    const mount = (id, path, title) => {
      const target = document.createElement('section');
      target.id = id;
      document.body.append(target);
      return AutoMark({
        el: '#' + id,
        frames: { divRoute: { span: 'Initial' } },
        page: { view: 'divRoute', routes: [{ path, name: id + '-route', temp: { p: title } }] },
      });
    };

    const first = mount('route-left', '/destroy/first', 'Left route');
    const firstRoute = router.callbacks[0];
    let resume;
    router('/destroy/second', (_context, next) => { resume = next; });
    const second = mount('route-right', '/destroy/second', 'Right route');
    const secondRoute = router.callbacks[2];
    let fallback = 0;
    router('/destroy/first', () => { fallback++; });

    router.show('/destroy/first');
    router.show('/destroy/second');
    first.destroy();
    await Promise.resolve();
    resume();
    await Promise.resolve();

    const survivor = document.querySelector('#route-right p')?.textContent;
    const firstRemoved = document.querySelector('#route-left').childNodes.length === 0;
    router.show('/destroy/first');
    second.destroy();
    return {
      firstRouteReleased: !router.callbacks.includes(firstRoute),
      secondRouteReleased: !router.callbacks.includes(secondRoute),
      fallback, survivor, firstRemoved,
    };
  });
  assert.deepEqual(result, {
    firstRouteReleased: true, secondRouteReleased: true,
    fallback: 1, survivor: 'Right route', firstRemoved: true,
  });
}, 'http', 'destroy unregisters only its own routes');

example('condition/condition.html', async (page) => {
  const result = await page.evaluate(async () => {
    const host = document.body.appendChild(document.createElement('div'));
    host.id = 'native-bindings';
    const calls = [];
    const view = AutoMark({
      el: '#native-bindings',
      data: { details: { itemId: 'A1' }, visible: true },
      frames: {
        form: { id: 'external-order' },
        label: { htmlFor: 'native-input', textContent: 'Article' },
        input: {
          id: 'native-input', '$prop:form': 'external-order',
          indeterminate: true, value: 'Article A',
          dataset: ctx => ctx.details, show: ctx => ctx.visible,
          onmount(node, ctx) {
            calls.push(['mount', node.isConnected, ctx === this]);
            return () => calls.push(['cleanup', node.isConnected]);
          },
          focus: true, '$prop:select': true,
        },
        p: { classList: ['total', 'highlight'], textContent: ctx => ctx.total ?? '[indéfini]' },
        small: '{{ total }}',
        button: {
          textContent: 'Ajouter',
          onclick(event, ctx) {
            calls.push([event.type, this === ctx]);
            ctx.total = 1;
            ctx.details.itemId = 'A2';
            ctx.details.state = 'ready';
            ctx.visible = false;
          },
        },
      },
      methods: {
        onunmounted(ctx) { calls.push(['destroy', ctx === this, !!host.querySelector('input')]); },
      },
    });
    const input = host.querySelector('input');
    const before = [
      input === document.activeElement, input.selectionEnd, input.form.id,
      host.querySelector('label').control === input, input.indeterminate,
      input.dataset.itemId, host.querySelector('p').textContent,
      Object.keys(AutoMark).some(key => /^\d+$/.test(key)),
    ];
    host.querySelector('button').click();
    await Promise.resolve();
    const after = [
      input.isConnected, input.hidden, input.dataset.itemId,
      input.dataset.state, host.querySelector('p').textContent,
      host.querySelector('small').textContent, host.querySelector('p').className,
    ];
    view.destroy();
    view.destroy();
    return { before, after, calls, children: host.children.length };
  });
  assert.deepEqual(result, {
    before: [true, 9, 'external-order', true, true, 'A1', '[indéfini]', false],
    after: [true, true, 'A2', 'ready', '1', '1', 'total highlight'],
    calls: [['mount', true, true], ['click', true], ['destroy', true, true], ['cleanup', true]],
    children: 0,
  });
}, 'http', 'native properties, callbacks, dynamically added data and element cleanup');

example('condition/condition.html', async (page) => {
  const result = await page.evaluate(async () => {
    const host = document.body.appendChild(document.createElement('div'));
    host.id = 'error-hooks';
    const seen = [];
    let ctx;
    const view = AutoMark({
      el: '#error-hooks',
      data: { mode: 'ok', counter: 0 },
      frames: { p: { textContent(c) {
        if (c.mode === 'error') throw new Error('binding');
        if (c.mode === 'loop') return c.counter++;
        return c.mode;
      } } },
      methods: {
        onmounted(c) { ctx = c; },
        onerror(error, c) { seen.push([error.message, c === ctx]); },
      },
    });
    await Promise.resolve();
    ctx.mode = 'error';
    await Promise.resolve();
    ctx.mode = 'ok';
    ctx.frames.pInvalid = '[ invalid ]';
    await Promise.resolve();
    delete ctx.frames.pInvalid;
    ctx.mode = 'loop';
    await Promise.resolve();
    ctx.mode = 'recovered';
    await Promise.resolve();
    const text = host.querySelector('p').textContent;
    view.destroy();
    return { seen, text };
  });
  assert.deepEqual(result, {
    seen: [['binding', true], ['INVALID_EXPRESSION invalid', true], ['UPDATE_LOOP', true]],
    text: 'recovered',
  });
}, 'http', 'render and reactive microtask errors reach onerror');

example('condition/condition.html', async (page) => {
  const result = await page.evaluate(() => {
    const host = document.body.appendChild(document.createElement('div'));
    host.id = 'safe-writes';
    const data = { nested: { count: 0 }, accepted: 0 };
    const view = AutoMark({
      el: '#safe-writes',
      data,
      dataActions: {
        update(snapshot) {
          snapshot.nested.count = 5;
          return { accepted: snapshot.nested.count };
        },
      },
      frames: {
        button: { textContent: 'Valider', onclick: 'update' },
        a: { href: 'javascript:void(0)', ping: '/collect', textContent: 'Lien', style: 'background: url(/asset)' },
        img: { srcset: '/asset 1x' },
        div: { innerHTML: '<section>Texte <b>conservé</b><script>ignoré</script><a target="_blank" href="/">Lien</a></section>' },
      },
    });
    host.querySelector('button').click();
    const [link, sanitized] = host.querySelectorAll('a');
    const result = {
      data,
      attributes: [link.getAttribute('href'), link.getAttribute('ping'),
        link.style.cssText, host.querySelector('img').getAttribute('srcset')],
      sanitized: [sanitized.rel, sanitized.target, host.querySelector('div').textContent],
    };
    view.destroy();
    return result;
  });
  assert.deepEqual(result, {
    data: { nested: { count: 0 }, accepted: 5 },
    attributes: [null, null, '', null],
    sanitized: ['noopener noreferrer', '_blank', 'Texte conservéLien'],
  });
}, 'http', 'isolated action snapshots and filtered DOM writes');

example('condition/condition.html', async (page) => {
  const result = await page.evaluate(() => {
    const host = document.body.appendChild(document.createElement('section'));
    host.id = 'review';
    let calls = 0;
    const name = '{{danger()}} [1+1] {{secret}}';
    const view = AutoMark({
      el: '#review',
      data: { secret: 'TOKEN', count: 0, helper() {}, name: '' },
      methods: { danger() { calls++; } },
      frames: {
        p: AutoMark.text(`Bonjour ${name}`),
        span: '{{danger()}}',
        table: { tr: { td: { colSpan: 2, textContent: 'x' } } },
        input: { inputMode: 'numeric', 'on-value': 'name', onblur: (_, ctx) => { host.title = ctx.name; } },
        button: { formAction: '/save', formNoValidate: true, onclick: 'add', textContent: ctx => ctx.count },
      },
      dataActions: { add: ({ count }) => ({ count: count + 1 }) },
    });
    const input = host.querySelector('input');
    input.value = '42';
    input.dispatchEvent(new Event('blur'));
    const button = host.querySelector('button');
    button.click();
    const td = host.querySelector('td');
    const output = [host.querySelector('p').textContent, calls, td.colSpan, td.childElementCount,
      input.getAttribute('inputmode'), button.getAttribute('formaction'), button.formNoValidate,
      button.textContent, host.title];
    view.destroy();
    return output;
  });
  assert.deepEqual(result, ['Bonjour {{danger()}} [1+1] {{secret}}', 0, 2, 0, 'numeric', '/save', true, '1', '42']);
}, 'http', 'literal text, DOM name collisions and actions with function data');

example('condition/condition.html', async (page) => {
  const result = await page.evaluate(async () => {
    const host = document.body.appendChild(document.createElement('section'));
    host.id = 'scope-test';
    const log = [];
    let context;
    const warn = console.warn;
    console.warn = message => log.push(message.includes('REMOVED_TEMPLATE_CALL') ? 'migration' : message);
    const view = AutoMark({
      el: '#scope-test', dev: true,
      data: { name: 'A', callback() {}, nested: { fn() {} }, active: true },
      frames: {
        p: '{{danger}}|{{methods.danger}}|{{frames.p}}|{{nested.fn}}',
        strong: '{{callback}}',
        small: '{{danger()}}',
        b: AutoMark.text('A'),
        i: ctx => ctx.name,
        div: { classList: ctx => ctx.active ? ['base', 'open'] : ['closed'], className: 'base' },
      },
      methods: {
        danger() { return 'PRIVATE'; },
        async onmounted(ctx) {
          context = ctx;
          await Promise.resolve();
          ctx.$setTimeout(() => log.push('late'), 20);
          ctx.$setInterval(() => log.push('tick'), 20);
        },
        onunmounted() { log.push('unmounted'); },
        ondestroy() { log.push('destroy'); },
      },
    });
    console.warn = warn;
    await Promise.resolve();
    await Promise.resolve();
    const node = host.querySelector('div');
    node.classList.add('external');
    const before = node.className;
    context.active = false;
    context.name = 'B';
    await Promise.resolve();
    const after = node.className;
    const text = [...host.children].map(node => node.textContent);
    view.destroy();
    view.destroy();
    context.$setTimeout(() => log.push('after destroy'), 0);
    AutoMark({
      el: '#scope-test', frames: { p: '[ invalid ]' },
      methods: {
        onerror() { log.push('failed'); },
        onunmounted() { log.push('unexpected'); },
        ondestroy() { log.push('unexpected'); },
      },
    }).destroy();
    await new Promise(resolve => setTimeout(resolve, 50));
    return { before, after, text, log };
  });
  assert.deepEqual(result, {
    before: 'base open external', after: 'base external closed',
    text: ['|||', '', '{{danger()}}', 'A', 'B', ''],
    log: ['migration', 'unmounted', 'destroy', 'failed'],
  });
}, 'http', 'template scope, additive classes and async lifecycle cleanup');

example('condition/condition.html', async (page) => {
  const result = await page.evaluate(async () => {
    const host = document.body.appendChild(document.createElement('section'));
    host.id = 'immediate-disposal';
    const log = [];
    const mount = methods => AutoMark({
      el: '#immediate-disposal',
      frames: { p: { onmount: () => () => log.push('cleanup') } },
      methods,
    });
    for (const hook of ['onmounted', 'onready']) {
      mount({
        [hook]() { log.push('unexpected mount'); },
        onunmounted() { this.chart.destroy(); },
        ondestroy() { log.push('unexpected destroy'); },
      }).destroy();
    }
    mount({ ondestroy() { log.push('standalone'); } }).destroy();
    const view = mount({
      onmounted() { log.push('mounted'); view.destroy(); },
      onready() { log.push('unexpected ready'); },
      onunmounted() { log.push('unmounted'); },
    });
    await Promise.resolve();
    view.destroy();
    return [log, host.childElementCount];
  });
  assert.deepEqual(result, [
    ['cleanup', 'cleanup', 'standalone', 'cleanup', 'mounted', 'unmounted', 'cleanup'], 0,
  ]);
}, 'http', 'immediate disposal skips pending view hooks and releases mounted elements');

example('condition/condition.html', async (page) => {
  const result = await page.evaluate(() => {
    const options = () => ({ el: '#app', dev: true, frames: { p: 'dev' } });
    const first = options(), second = options();
    const a = AutoMark(first);
    const b = AutoMark(second);
    const slot = config => Object.keys(AutoMark).find(key => AutoMark[key] === config);
    const increasing = Number(slot(second)) > Number(slot(first));
    a.destroy();
    const isolated = !slot(first) && !!slot(second);
    b.destroy();
    return [increasing, isolated, !slot(second)];
  });
  assert.deepEqual(result, [true, true, true]);
}, 'http', 'development slots increase across independent calls');
