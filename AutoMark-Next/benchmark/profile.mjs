import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, openSync, writeSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';

const { values } = parseArgs({ options: {
  before: { type: 'string' },
  only: { type: 'string', default: 'all' },
  cycles: { type: 'string', default: '100' },
  'cpu-profile': { type: 'boolean' },
  engine: { type: 'string', default: fileURLToPath(new URL('../res/AutoMark.js', import.meta.url)) },
  rows: { type: 'string', default: '500' },
  trials: { type: 'string', default: '20' },
  mounts: { type: 'string', default: '5' },
  output: { type: 'string', default: fileURLToPath(new URL('.generated/profile.json', import.meta.url)) },
} });
const size = Number(values.rows);
const trials = Number(values.trials);
const mounts = Number(values.mounts);
const cycles = Number(values.cycles);
const only = values.only;
assert.ok(['all', 'mount', 'mountNested', 'mount-cost', 'retention', 'destroy'].includes(only),
  '--only must be all, mount, mountNested, mount-cost, retention or destroy');
assert.ok(!values['cpu-profile'] || only === 'mount' || only === 'mountNested', '--cpu-profile requires a mount scenario');
for (const [name, value, minimum] of [['rows', size, 2], ['trials', trials, 1], ['mounts', mounts, 1], ['cycles', cycles, 1]]) {
  assert.ok(Number.isSafeInteger(value) && value >= minimum, `--${name} must be an integer of at least ${minimum}`);
}

const engines = {};
for (const [name, input] of Object.entries({ before: values.before, current: values.engine })) {
  if (!input) continue;
  const path = resolve(input);
  const sha256 = createHash('sha256').update(await readFile(path)).digest('hex');
  engines[name] = { path, sha256, timings: {}, memory: [], retention: [] };
}
const fixturePath = fileURLToPath(new URL('profile-fixture.js', import.meta.url));
const output = resolve(values.output);
const warmups = 5;
const nestingDepth = 8;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const configurations = Object.entries(engines);

function inOrder(round) {
  return round % 2 === 0 ? configurations : configurations.toReversed();
}

function record(engine, operation, elapsed) {
  (engine.timings[operation] ??= []).push(elapsed);
}

async function withPages(entries, scenario, run) {
  const pages = [];
  try {
    for (const [name, engine] of entries) {
      const page = await browser.newPage();
      const errors = [];
      pages.push({ name, engine, page, errors });
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await page.setContent('<main id="app"></main>');
      await page.addScriptTag({ path: engine.path });
      await page.addScriptTag({ path: fixturePath });
    }
    await run(pages);
    for (const { name, errors } of pages) assert.deepEqual(errors, [], name);
  } catch (error) {
    throw new Error(`Profile failed in ${scenario} (${entries.map(([name]) => name).join(', ')})`, { cause: error });
  } finally {
    await Promise.all(pages.map(({ page }) => page.close()));
  }
}

function prepare(page, scenario, depth = 0, rowCount = size) {
  return page.evaluateHandle(options => window.prepareProfile(options), { size: rowCount, depth, scenario });
}

async function snapshot(session) {
  await session.send('HeapProfiler.collectGarbage');
  const { usedSize } = await session.send('Runtime.getHeapUsage');
  const { documents, nodes, jsEventListeners } = await session.send('Memory.getDOMCounters');
  return { jsHeapBytes: usedSize, documents, domNodes: nodes, jsEventListeners };
}

async function saveHeapSnapshot(session, path) {
  const file = openSync(path, 'w');
  const write = ({ chunk }) => writeSync(file, chunk);
  session.on('HeapProfiler.addHeapSnapshotChunk', write);
  try {
    await session.send('HeapProfiler.takeHeapSnapshot');
  } finally {
    session.off('HeapProfiler.addHeapSnapshotChunk', write);
    closeSync(file);
  }
}

async function countNativeListItems(path) {
  const { snapshot, nodes, strings } = JSON.parse(await readFile(path, 'utf8'));
  const { node_fields: fields, node_types: types } = snapshot.meta;
  const type = fields.indexOf('type');
  const name = fields.indexOf('name');
  const native = types[type].indexOf('native');
  let count = 0;
  for (let offset = 0; offset < nodes.length; offset += fields.length) {
    if (nodes[offset + type] === native && /^(?:Detached )?<li(?:\s|>)/i.test(strings[nodes[offset + name]])) {
      count++;
    }
  }
  return count;
}

function summarize(samplesMs) {
  const sorted = samplesMs.toSorted((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return {
    samplesMs,
    medianMs: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1],
  };
}

try {
  await mkdir(dirname(output), { recursive: true });
  for (const [operation, depth] of [['mount', 0], ['mountNested', nestingDepth]]) {
    if (only !== 'all' && only !== operation) continue;
    for (let round = 0; round < mounts; round++) {
      for (const entry of inOrder(round)) {
        await withPages([entry], operation, async ([{ name, page, engine }]) => {
          const fixture = await prepare(page, 'mount', depth);
          if (!values['cpu-profile']) {
            record(engine, operation, await fixture.evaluate(profile => profile.mount()));
            return;
          }
          const session = await page.context().newCDPSession(page);
          await session.send('Profiler.enable');
          await session.send('Profiler.start');
          await fixture.evaluate(profile => profile.mount());
          const { profile } = await session.send('Profiler.stop');
          const path = `${output}.${name}.${round + 1}.cpuprofile`;
          await writeFile(path, JSON.stringify(profile));
          (engine.cpuProfiles ??= []).push(path);
        });
      }
    }
    console.log(operation + ' complete');
  }

  if (only === 'mount-cost') {
    const workloads = [['mountEmpty', 0], ['mountFilled', size]];
    for (let round = 0; round < mounts; round++) {
      for (const [operation, rowCount] of round % 2 === 0 ? workloads : workloads.toReversed()) {
        for (const entry of inOrder(round)) {
          await withPages([entry], operation, async ([{ page, engine }]) => {
            const fixture = await prepare(page, 'mountCost', 0, rowCount);
            record(engine, operation, await fixture.evaluate(profile => profile.mount()));
          });
        }
      }
    }
  }

  for (const [scenario, operations] of [
    ['text', ['local', 'catalog']],
    ['resize', ['add', 'remove']],
    ['reorder', ['reverse', 'swap']],
  ]) {
    if (only !== 'all') continue;
    await withPages(configurations, scenario, async pages => {
      const fixtures = new Map();
      for (const { name, page } of pages) {
        const fixture = await prepare(page, scenario);
        await fixture.evaluate(profile => profile.mount());
        fixtures.set(name, fixture);
      }
      for (let trial = -warmups; trial < trials; trial++) {
        const order = scenario !== 'resize' && trial % 2 ? operations.toReversed() : operations;
        for (const operation of order) {
          for (const [name, engine] of inOrder(trial)) {
            const elapsed = await fixtures.get(name).evaluate(async (profile, operation) => {
              const elapsed = await profile.update(operation);
              await new Promise(resolve => setTimeout(resolve, 0));
              return elapsed;
            }, operation);
            if (trial >= 0) record(engine, operation, elapsed);
          }
        }
      }
    });
    console.log(scenario + ' complete');
  }

  for (let round = 0; only === 'all' && round < mounts; round++) {
    for (const entry of inOrder(round)) {
      await withPages([entry], 'memory', async ([{ page, engine }]) => {
        const session = await page.context().newCDPSession(page);
        const emptyPage = await snapshot(session);
        const fixture = await prepare(page, 'memory');
        await fixture.evaluate(profile => profile.mount());
        await fixture.dispose();
        const mounted = await snapshot(session);
        await page.evaluate(() => document.querySelector('#app button').click());
        await page.waitForFunction(() => document.querySelector('#app ul').childElementCount === 0);
        const cleared = await snapshot(session);
        engine.memory.push({ emptyPage, mounted, cleared });
      });
    }
  }

  if (only === 'retention') {
    for (const entry of configurations) {
      await withPages([entry], only, async ([{ name, page, engine }]) => {
        const session = await page.context().newCDPSession(page);
        const probe = await page.evaluateHandle(size => window.prepareRetention(size), size);
        for (let cycle = 0; cycle <= cycles; cycle++) {
          if (cycle === 1) {
            await probe.evaluate(run => run.grow());
            const heapSnapshot = `${output}.${name}.mounted.heapsnapshot`;
            const counters = await snapshot(session);
            await saveHeapSnapshot(session, heapSnapshot);
            const heapNativeListItems = await countNativeListItems(heapSnapshot);
            assert.ok(heapNativeListItems >= size, 'Heap snapshot did not include the mounted list');
            engine.retentionMounted = { ...counters, heapSnapshot, heapNativeListItems };
            await probe.evaluate(run => run.clear());
          } else if (cycle > 1) {
            await probe.evaluate(run => run.cycle());
          }
          if (cycle !== 0 && cycle !== 1 && cycle % 25 !== 0 && cycle !== cycles) continue;
          const counters = await snapshot(session);
          const weakReferences = await probe.evaluate(run => run.checkReferences());
          const result = { cycle, ...counters, ...weakReferences };
          if (cycle === 0 || cycle === cycles) {
            result.heapSnapshot = `${output}.${name}.${cycle}.heapsnapshot`;
            await saveHeapSnapshot(session, result.heapSnapshot);
            result.heapNativeListItems = await countNativeListItems(result.heapSnapshot);
          }
          engine.retention.push(result);
          console.log(name, result);
        }
      });
    }
  }

  if (only === 'destroy') {
    for (const entry of configurations) {
      await withPages([entry], only, async ([{ page, engine }]) => {
        const session = await page.context().newCDPSession(page);
        const probe = await page.evaluateHandle(() => window.prepareDestruction());
        const before = await snapshot(session);
        await probe.evaluate((probe, cycles) => probe.run(cycles), cycles);
        const after = await snapshot(session);
        const survivors = await probe.evaluate(probe => probe.checkReferences());
        engine.destruction = { before, after, survivors };
        assert.deepEqual(survivors, { nodes: 0, data: 0 });
        console.log(engine.destruction);
      });
    }
  }

  for (const engine of Object.values(engines)) {
    engine.timings = Object.fromEntries(Object.entries(engine.timings).map(([operation, samples]) =>
      [operation, summarize(samples)]));
  }
  await writeFile(output, JSON.stringify({
    chromium: browser.version(), size, trials, mounts, nestingDepth, warmups, only, cycles,
    resizeRows: Math.min(10, Math.floor(size / 2)), engines,
  }, null, 2) + '\n');
  const timingRows = Object.entries(engines.current.timings);
  if (timingRows.length) {
    console.table(Object.fromEntries(timingRows.map(([operation, current]) =>
      [operation, { medianMs: current.medianMs, p95Ms: current.p95Ms, beforeMedianMs: engines.before?.timings[operation].medianMs }])));
  }
  console.log(output);
} finally {
  await browser.close();
}
