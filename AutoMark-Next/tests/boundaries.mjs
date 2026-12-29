import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage(),
    warnings = [],
    errors = [];
  page.on("console", (m) => {
    if (m.type() === "warning") warnings.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  const core = await readFile("dist/AutoMark.js", "utf8");
  const test = `
 const policy=trustedTypes.createPolicy('example',{createHTML:()=>'<b>Autorisé</b><iframe></iframe>'});
 const trusted=policy.createHTML('constant');
 const view=AutoMark({el:'#app',dev:true,frames:{p:{innerHTML:trusted}}});
 const filtered=document.querySelector('#app').innerHTML;
 view.destroy();
 let rejected=false;
 try{AutoMark({el:'#app',frames:{h1:'temp',p:{innerHTML:'<b>texte brut</b>'}}})}
 catch(e){rejected=e instanceof TypeError}
 window.result={filtered,rejected,clean:!document.querySelector('#app').children.length};
 `;
  await page.route("https://example.invalid/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    return r.fulfill(
      path === "/"
        ? {
            contentType: "text/html; charset=utf-8",
            headers: {
              "Content-Security-Policy":
                "script-src 'self'; trusted-types example; require-trusted-types-for 'script'",
            },
            body: '<div id="app"></div><script src="/core.js"></script><script src="/test.js"></script>',
          }
        : {
            contentType: "application/javascript; charset=utf-8",
            body: path === "/core.js" ? core : test,
          },
    );
  });
  await page.goto("https://example.invalid/");
  assert.deepEqual(errors, []);
  const result = await page.evaluate(() => window.result);
  assert.equal(result.rejected, true);
  assert.equal(result.clean, true);
  assert.match(result.filtered, /<b>Autorisé<\/b>/);
  assert.doesNotMatch(result.filtered, /iframe/i);
  assert.ok(
    warnings.some((w) => w.includes("HTML_FILTERED") && w.includes("IFRAME")),
  );
  console.log("TrustedHTML, CSP, filtering, warning and rollback OK");
  const cache = await page.evaluate(() => {
    let version = 0,
      reads = 0;
    const items = [{ textContent: "A" }];
    const frames = {
      get ul() {
        reads++;
        return { li: items };
      },
      p: "{{ count }}",
      button: {
        onclick() {
          this.count++;
        },
      },
      buttonAdd: {
        onclick() {
          items.push({ textContent: "B" });
          version++;
        },
      },
    };
    const view = AutoMark({
      el: "#app",
      data: { count: 0 },
      frames,
      framesVersion: () => version,
    });
    const [inc, add] = document.querySelectorAll("button");
    const before = reads;
    inc.click();
    const after = reads;
    add.click();
    const result = {
      before,
      after,
      reads,
      count: document.querySelector("p").textContent,
      items: [...document.querySelectorAll("li")].map((n) => n.textContent),
    };
    view.destroy();
    return result;
  });
  assert.deepEqual(cache, {
    before: 1,
    after: 1,
    reads: 2,
    count: "1",
    items: ["A", "B"],
  });
  assert.deepEqual(errors, []);
  console.log("Frame version reuses structure and refreshes after mutation OK");
} finally {
  await browser.close();
}
