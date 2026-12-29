import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build, transform } from 'esbuild';
import { chromium } from 'playwright-core';

const nativeSource = await readFile(new URL('automark-router.js', import.meta.url), 'utf8');
const pageEntry = fileURLToPath(new URL('../../node_modules/page/index.js', import.meta.url));
const { outputFiles: [pageBundle] } = await build({
  entryPoints: [pageEntry], bundle: true, format: 'iife', globalName: 'page', write: false,
});
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });

try {
  const tab = await browser.newPage();
  await tab.addScriptTag({ content: nativeSource });
  await tab.addScriptTag({ content: pageBundle.text });
  const results = await tab.evaluate(() => {
    const samples = 9;
    const iterations = 2000;
    const cases = [];
    function percentile(values, p) {
      return values.sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
    }
    for (const count of [1, 32, 256]) {
      const native = AutoMarkRouter.create();
      const reference = page.create();
      reference.start({ dispatch: false, popstate: false, click: false });
      let checksum = 0;
      const handler = (ctx) => { checksum += Number(ctx.params.id ?? 1); };
      for (let i = 0; i < count; i++) {
        native('/route-' + i + '/:id', handler);
        reference('/route-' + i + '/:id', handler);
      }
      native('*', handler);
      reference('*', handler);
      for (const [position, path, expected] of [
        ['première', '/route-0/42?q=test', 42],
        ['dernière', '/route-' + (count - 1) + '/42?q=test', 42],
        ['404', '/missing?q=test', 1],
      ]) {
        if (count === 1 && position === 'dernière') continue;
        const dispatches = [
          () => native.dispatch(path),
          () => reference.show(path, undefined, true, false),
        ];
        const measurements = [[], []];
        for (const dispatch of dispatches) {
          for (let n = 0; n < 1000; n++) dispatch();
        }
        for (let sample = 0; sample < samples; sample++) {
          for (const index of [sample % 2, 1 - sample % 2]) {
            checksum = 0;
            const dispatch = dispatches[index];
            const start = performance.now();
            for (let n = 0; n < iterations; n++) dispatch();
            measurements[index].push((performance.now() - start) * 1000 / iterations);
            if (checksum !== expected * iterations) throw new Error('Different dispatch result');
          }
        }
        const [nativeMedian, pageMedian] = measurements.map((values) => percentile(values, 0.5));
        const [nativeP90, pageP90] = measurements.map((values) => percentile(values, 0.9));
        cases.push({
          routes: count, position,
          nativeMedian: +nativeMedian.toFixed(2), pageMedian: +pageMedian.toFixed(2),
          nativeP90: +nativeP90.toFixed(2), pageP90: +pageP90.toFixed(2),
          ratio: +(nativeMedian / pageMedian).toFixed(2),
        });
      }
    }
    return cases;
  });
  assert.equal(results.length, 8);
  console.log('Chromium %s | Node %s | microseconds per dispatch | 9 × 2000 per case', browser.version(), process.version);
  console.table(results);
  const sources = [
    ['AutoMark Router', nativeSource],
    ['Page.js 1.11.6', pageBundle.text],
  ];
  console.table(await Promise.all(sources.map(async ([router, source]) => {
    const { code } = await transform(source, { minify: true, loader: 'js' });
    return { router, minifiedBytes: Buffer.byteLength(code), gzipBytes: gzipSync(code).length };
  })));
} finally {
  await browser.close();
}
