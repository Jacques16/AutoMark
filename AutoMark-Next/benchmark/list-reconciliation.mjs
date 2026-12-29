import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const size = Number(process.argv[2] ?? 500);
assert.ok(Number.isSafeInteger(size) && size >= 2, 'Provide a list size of at least 2');
const enginePath = process.argv[3] ?? fileURLToPath(new URL('../res/AutoMark.js', import.meta.url));
const baselinePath = process.argv[4];
const trials = Number(process.argv[5] ?? (baselinePath ? 100 : 20));
assert.ok(Number.isSafeInteger(trials) && trials >= 2, 'Provide at least 2 trials');

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
async function prepare(path) {
 const page = await browser.newPage();
 const errors = [];
 page.on('pageerror', error => errors.push(error.message));
 await page.setContent('<main id="app"></main>');
 await page.addScriptTag({ path });
 const inversion = await page.evaluateHandle(async size => {
  const items = Array.from({ length: size }, (_, index) => ({ textContent: String(index) }));
  let elapsed;
  const endOfRender = new MutationObserver(() => { elapsed = performance.now() - start; });
  let start;
  new AutoMark({
   el: '#app',
   frames: {
    ulList: { li: items },
    buttonReverse: { textContent: 'Reverse', onclick() { items.reverse(); } },
   },
  });
  await new Promise(resolve => setTimeout(resolve, 0));
  const list = document.querySelector('#app ul');
  const button = document.querySelector('#app button');
  const originals = new Map([...list.children].map(node => [node.textContent, { node, id: node.id }]));
  if (originals.size !== size) throw new Error('Unexpected initial list size');

  return async function invert() {
   elapsed = undefined;
   endOfRender.observe(list, { childList: true });
   start = performance.now();
   button.click();
   await Promise.resolve();
   endOfRender.disconnect();

   if (elapsed === undefined || list.children.length !== size) throw new Error('Missing list update');
   for (const [index, item] of items.entries()) {
    const { node, id } = originals.get(item.textContent);
    if (list.children[index] !== node || node.id !== id) throw new Error('Node identity changed');
   }
   return elapsed;
  };
 }, size);
 return { inversion, errors, samplesMs: [] };
}

function summarize(samplesMs) {
 const sorted = [...samplesMs].sort((a, b) => a - b);
 const middle = Math.floor(sorted.length / 2);
 return {
  samplesMs,
  medianMs: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
  p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1],
 };
}

try {
 const before = baselinePath ? await prepare(baselinePath) : null;
 const after = await prepare(enginePath);
 for (let trial = -5; trial < trials; trial++) {
  const configurations = before ? (trial % 2 === 0 ? [before, after] : [after, before]) : [after];
  for (const configuration of configurations) {
   const elapsed = await configuration.inversion.evaluate(invert => invert());
   if (trial >= 0) configuration.samplesMs.push(elapsed);
  }
 }
 assert.deepEqual(after.errors, []);
 const result = { chromium: browser.version(), size };
 if (before) {
  assert.deepEqual(before.errors, []);
  Object.assign(result, { trials, before: summarize(before.samplesMs), after: summarize(after.samplesMs) });
 } else {
  Object.assign(result, summarize(after.samplesMs));
 }
 console.log(JSON.stringify(result, null, 2));
} finally {
 await browser.close();
}
