import assert from 'node:assert/strict';
import { access, cp, mkdir, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const { values: options } = parseArgs({ options: {
  before: { type: 'string' },
  'before-data-actions': { type: 'boolean' },
  rows: { type: 'string', default: '50,100,200' },
  rounds: { type: 'string', default: '2' },
  samples: { type: 'string', default: '8' },
  'build-only': { type: 'boolean' },
  'js-bindings': { type: 'boolean' },
} });
const directory = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(directory, '..');
const output = join(directory, '.generated');
const reference = join(output, 'AutoMark.before.js');
await mkdir(output, { recursive: true });
if (options.before && resolve(options.before) !== reference) {
  await cp(resolve(options.before), reference);
}
await access(reference).catch(() => {
  throw new Error('Fournissez la version de référence avec --before /chemin/vers/AutoMark.js.');
});
const scripts = {
  'automark-before': basename(reference),
  'automark-after': 'AutoMark.after.js',
  vue: 'vue.global.prod.js',
  react: 'react.production.js',
};
await Promise.all([
  cp(join(root, 'res/AutoMark.js'), join(output, scripts['automark-after'])),
  cp(join(root, 'node_modules/vue/dist/vue.global.prod.js'), join(output, scripts.vue)),
  cp(join(directory, 'dashboard.js'), join(output, 'dashboard.js')),
  build({
    stdin: {
      contents: "import * as React from 'react'; import * as ReactDOM from 'react-dom/client'; Object.assign(window, { React, ReactDOM });",
      resolveDir: root,
    },
    bundle: true,
    minify: true,
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    outfile: join(output, scripts.react),
  }),
]);
for (const [name, script] of Object.entries(scripts)) {
  await writeFile(join(output, name + '.html'), `<!DOCTYPE html>
<html lang="fr" data-framework="${name}"${name === 'automark-before' && options['before-data-actions'] ? ' data-before-data-actions' : ''}${options['js-bindings'] ? ' data-js-bindings' : ''}>
<meta charset="utf-8">
<title>Benchmark local · ${name}</title>
<style>
 body { font: 16px system-ui; margin: 2rem auto; max-width: 46rem; }
 button { margin-inline-end: .6rem; }
 ul { max-height: 55vh; overflow: auto; }
 li { padding: .25rem; }
</style>
<main id="app"></main>
<script src="${script}"></script>
<script src="dashboard.js"></script>
</html>
`);
}
console.log('Pages locales : ' + output);
if (options['build-only']) process.exit(0);

const sizes = options.rows.split(',').map(Number);
const rounds = Number(options.rounds);
const samples = Number(options.samples);
assert([rounds, samples, ...sizes].every(value => Number.isSafeInteger(value) && value > 0));
const frameworks = options['js-bindings']
  ? ['automark-before', 'automark-after']
  : Object.keys(scripts);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const results = [];
const mountTimeout = 30000;
const sorted = values => values.toSorted((a, b) => a - b);
const median = values => {
  if (!values.length) return null;
  const ordered = sorted(values);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
};
const p95 = values => sorted(values)[Math.ceil(values.length * .95) - 1] ?? null;
async function saveResults() {
  const summary = results.map(({ size, name, mount, local, catalog, timeout }) => ({
    size, name, timeout,
    mountP50: median(mount),
    localP50: median(local), localP95: p95(local),
    catalogP50: median(catalog), catalogP95: p95(catalog),
  }));
  await writeFile(join(output, 'results.json'), JSON.stringify({
    browser: browser.version(), sizes, rounds, samples, mountTimeout,
    beforeDataActions: Boolean(options['before-data-actions']),
    jsBindings: Boolean(options['js-bindings']), summary, results,
  }, null, 2) + '\n');
  return summary;
}
try {
  for (const size of sizes) {
    const runs = Object.fromEntries(frameworks.map(name => [name, { mount: [], local: [], catalog: [] }]));
    for (let round = 0; round < rounds; round++) {
      for (let offset = 0; offset < frameworks.length; offset++) {
        const name = frameworks[(offset + round) % frameworks.length];
        if (runs[name].timeout) continue;
        const page = await browser.newPage();
        try {
          const errors = [];
          page.on('pageerror', error => errors.push(error.message));
          page.on('console', message => {
            if (message.type() === 'error') errors.push(message.text());
          });
          try {
            await page.goto(pathToFileURL(join(output, name + '.html')).href + '?rows=' + size,
              { waitUntil: 'commit', timeout: mountTimeout });
            await page.waitForFunction(() => Number.isFinite(window.benchmarkMount), null, { timeout: mountTimeout });
          } catch (error) {
            if (error.name !== 'TimeoutError' || errors.length) throw error;
            runs[name].timeout = 'Montage > ' + mountTimeout / 1000 + ' s';
            console.log(`${size} lignes · ${name} · ${runs[name].timeout}`);
            continue;
          }
          const run = await page.evaluate(async ({ size, samples, round }) => {
            const app = document.getElementById('app');
            const [increment, update] = app.querySelectorAll('button');
            const summary = app.querySelector('p');
            const list = app.querySelector('ul');
            const lastRow = list.lastElementChild;
            const check = (count, version) => {
              if (summary.textContent !== 'Clics : ' + count || list.children.length !== size) {
                throw new Error('Le compteur ou le nombre de lignes est incorrect.');
              }
              for (let index = 0; index < size; index++) {
                const expected = 'Produit ' + (index + 1) + ' · version ' + version;
                if (list.children[index].textContent !== expected) throw new Error('Ligne incorrecte : ' + expected);
              }
            };
            // Let AutoMark's mount callbacks and any initial tasks settle before timing updates.
            await new Promise(resolve => setTimeout(resolve, 80));
            check(0, 0);
            function measure(button, node, expected) {
              return new Promise((resolve, reject) => {
                const timeout = setTimeout(() => {
                  observer.disconnect();
                  reject(new Error('Le DOM ne contient pas ' + expected));
                }, 10000);
                const observer = new MutationObserver(() => {
                  if (node.textContent === expected) {
                    const elapsed = performance.now() - start;
                    observer.disconnect();
                    clearTimeout(timeout);
                    resolve(elapsed);
                  }
                });
                observer.observe(node, { subtree: true, childList: true, characterData: true });
                const start = performance.now();
                button.click();
              });
            }
            const result = { mount: window.benchmarkMount, local: [], catalog: [] };
            let count = 0;
            let version = 0;
            for (const scenario of round % 2 ? ['catalog', 'local'] : ['local', 'catalog']) {
              for (let index = -5; index < samples; index++) {
                const elapsed = scenario === 'local'
                  ? await measure(increment, summary, 'Clics : ' + ++count)
                  : await measure(update, lastRow, 'Produit ' + size + ' · version ' + ++version);
                check(count, version);
                if (index >= 0) result[scenario].push(elapsed);
                // Yield between interactions so each one has its own task.
                await new Promise(resolve => setTimeout(resolve, 0));
              }
            }
            return result;
          }, { size, samples, round });
          assert.deepEqual(errors, [], name);
          runs[name].mount.push(run.mount);
          runs[name].local.push(...run.local);
          runs[name].catalog.push(...run.catalog);
        } catch (error) {
          throw new Error(`${name}, ${size} lignes, série ${round + 1}`, { cause: error });
        } finally {
          await page.close();
        }
      }
      console.log(`${size} lignes · série ${round + 1}/${rounds}`);
    }
    for (const name of frameworks) {
      const { mount, local, catalog, timeout = null } = runs[name];
      results.push({ size, name, mount, local, catalog, timeout });
    }
    await saveResults();
  }
  console.table(await saveResults());
} finally {
  await browser.close();
}
