import { chromium } from "playwright-core";
import { readFile, writeFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage();
  await page.setContent('<main id="app"></main>');
  const data = { browser: browser.version(), samples: [], memory: {} };
  for (const [name, path] of Object.entries({
    stable: "../res/AutoMark.js",
    next: "dist/AutoMark.js",
  })) {
    await page.addScriptTag({ path });
    await page.evaluate(
      (name) => (window[name + "Engine"] = window.AutoMark),
      name,
    );
  }
  await page.evaluate(() => {
    const host = document.querySelector("main");
    window.measure = (name, size, retain = false) => {
      const Engine = (window.AutoMark = window[name + "Engine"]);
      const rows = Array.from({ length: size }, (_, i) => ({
        textContent: "Produit " + i + " · version {{ version }}",
      }));
      const opts = {
        el: "#app",
        data: { count: 0, version: 0 },
        dataActions: {
          inc: ({ count }) => ({ count: count + 1 }),
          refresh: ({ version }) => ({ version: version + 1 }),
        },
        frames: {
          h1: "Tableau de bord",
          buttonInc: { textContent: "Local", onclick: "{{ inc }}" },
          buttonAll: { textContent: "Global", onclick: "{{ refresh }}" },
          p: "Clics : {{ count }}",
          ul: { li: rows },
        },
      };
      const t = performance.now();
      const view = new Engine(opts);
      const mount = performance.now() - t;
      if (retain) {
        window.view = view;
        return;
      }
      const [local, all] = host.querySelectorAll("button");
      const list = host.querySelector("ul");
      if (list.children.length !== size) throw Error("mount " + name);
      const a = performance.now();
      for (let i = 0; i < 20; i++) local.click();
      const localTime = (performance.now() - a) / 20;
      const b = performance.now();
      all.click();
      const global = performance.now() - b;
      if (
        host.querySelector("p").textContent !== "Clics : 20" ||
        list.lastChild.textContent !== "Produit " + (size - 1) + " · version 1"
      )
        throw Error("update " + name);
      const d = performance.now();
      view.destroy();
      const destroy = performance.now() - d;
      if (host.children.length) throw Error("destroy " + name);
      return { name, size, mount, local: localTime, global, destroy };
    };
  });
  for (const size of [10, 50, 100, 200, 500, 1000, 5000]) {
    for (let i = -3; i < 30; i++) {
      const pair = await page.evaluate(
        ({ size, i }) =>
          (i % 2 ? ["stable", "next"] : ["next", "stable"]).map((n) =>
            measure(n, size),
          ),
        { size, i },
      );
      if (i >= 0) data.samples.push(...pair);
    }
    console.log(size);
    await writeFile("reports/samples.json", JSON.stringify(data));
  }
  const cdp = await page.context().newCDPSession(page);
  async function heap() {
    await cdp.send("HeapProfiler.collectGarbage");
    return (await cdp.send("Runtime.getHeapUsage")).usedSize;
  }
  for (const name of ["stable", "next"]) {
    const before = await heap();
    await page.evaluate((n) => measure(n, 500, true), name);
    const mounted = await heap();
    await page.evaluate(() => {
      view.destroy();
      window.view = null;
    });
    const after = await heap();
    data.memory[name] = { before, mounted, after };
  }
  await writeFile("reports/samples.json", JSON.stringify(data));
} finally {
  await browser.close();
}
