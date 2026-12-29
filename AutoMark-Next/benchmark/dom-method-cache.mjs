import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });

try {
 const page = await browser.newPage();
 const report = await page.evaluate(() => {
  const fixtures = [
   ['div', 'setAttribute', true],
   ['div', 'removeAttribute', true],
   ['div', 'textContent', false],
   ['div', 'setCustomValidity', false],
   ['input', 'setAttribute', true],
   ['input', 'setCustomValidity', true],
   ['input', 'stepUp', true],
   ['input', 'value', false],
   ['button', 'focus', true],
   ['button', 'click', true],
   ['button', 'onclick', false],
   ['table', 'insertRow', true],
  ].map(([tag, name, expected]) => ({ element: document.createElement(tag), name, expected }));

  function eligible(element, name) {
   return name !== 'constructor' && !/^on/i.test(name) && !Object.hasOwn(element, name);
  }

  function walk(prototype, name) {
   for (let proto = prototype; proto && proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, name);
    if (descriptor) return typeof descriptor.value === 'function' ? descriptor.value : undefined;
   }
  }

  function cached(resetEachRender) {
   let cache = new WeakMap();
   return {
    reset() { if (resetEachRender) cache = new WeakMap(); },
    lookup(element, name) {
     if (!eligible(element, name)) return;
     const proto = Object.getPrototypeOf(element);
     let methods = cache.get(proto);
     if (!methods) {
      methods = new Map();
      cache.set(proto, methods);
     }
     if (!methods.has(name)) methods.set(name, walk(proto, name));
     return methods.get(name);
    },
   };
  }

  // The static list defines the methods exercised by this fixture.
  const staticNames = new Set(['setAttribute', 'removeAttribute', 'setCustomValidity', 'stepUp', 'focus', 'click', 'insertRow']);
  const strategies = [
   { name: 'A · Static list', lookup: (element, name) =>
    eligible(element, name) && staticNames.has(name) && typeof element[name] === 'function' ? element[name] : undefined },
   { name: 'B · Prototype walk', lookup: (element, name) =>
    eligible(element, name) ? walk(Object.getPrototypeOf(element), name) : undefined },
   { name: 'C · Per-render cache', ...cached(true) },
   { name: 'D · Persistent cache', ...cached(false) },
  ];

  const renders = 100;
  const lookupsPerRender = 504;
  const rounds = 21;
  const warmupRounds = 5;
  const expectedHits = renders * lookupsPerRender / fixtures.length * fixtures.filter(fixture => fixture.expected).length;

  for (const { lookup } of strategies) {
   for (const { element, name, expected } of fixtures) {
    if (Boolean(lookup(element, name)) !== expected) throw new Error('Incorrect classification for ' + name);
   }
  }

  const samples = strategies.map(() => []);
  for (let round = -warmupRounds; round < rounds; round++) {
   for (let offset = 0; offset < strategies.length; offset++) {
    const index = (round + warmupRounds + offset) % strategies.length;
    const { lookup, reset } = strategies[index];
    let hits = 0;
    const start = performance.now();
    for (let render = 0; render < renders; render++) {
     reset?.();
     for (let operation = 0; operation < lookupsPerRender; operation++) {
      const { element, name } = fixtures[operation % fixtures.length];
      if (lookup(element, name)) hits++;
     }
    }
    const elapsed = performance.now() - start;
    if (hits !== expectedHits) throw new Error('Incorrect hit count');
    if (round >= 0) samples[index].push(elapsed);
   }
  }

  return { rounds, renders, lookupsPerRender, results: strategies.map(({ name }, index) => {
   const ordered = [...samples[index]].sort((a, b) => a - b);
   return {
    name,
    medianMs: ordered[Math.floor(ordered.length / 2)],
    p95Ms: ordered[Math.ceil(ordered.length * 0.95) - 1],
    samplesMs: samples[index],
   };
  }) };
 });
 assert.equal(report.results.length, 4);
 console.log(JSON.stringify({ chromium: browser.version(), ...report }, null, 2));
} finally {
 await browser.close();
}
