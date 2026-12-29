import { chromium } from "playwright-core";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { gzipSync, brotliCompressSync } from "node:zlib";
import { transform } from "esbuild";
import { parse } from "acorn";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const output = {};
try {
  for (const [name, path] of Object.entries({
    stable: "../res/AutoMark.js",
    next: "dist/AutoMark.js",
  })) {
    const bundle = await readFile(path, "utf8");
    const sources =
      name === "stable"
        ? [bundle]
        : await Promise.all(
            (await readdir("src"))
              .filter((f) => f.endsWith(".js"))
              .map((f) => readFile("src/" + f, "utf8")),
          );
    const min = (
      await transform(bundle, { minify: true, legalComments: "none" })
    ).code;
    let decisions = 0,
      functions = 0,
      dynamic = 0,
      lines = 0,
      active = 0;
    function walk(n) {
      if (!n || typeof n !== "object") return;
      if (
        [
          "FunctionExpression",
          "FunctionDeclaration",
          "ArrowFunctionExpression",
        ].includes(n.type)
      )
        functions++;
      if (
        [
          "IfStatement",
          "ConditionalExpression",
          "LogicalExpression",
          "ForStatement",
          "ForOfStatement",
          "ForInStatement",
          "WhileStatement",
          "DoWhileStatement",
          "CatchClause",
        ].includes(n.type) ||
        (n.type === "SwitchCase" && n.test)
      )
        decisions++;
      if (
        ["CallExpression", "NewExpression"].includes(n.type) &&
        ["eval", "Function"].includes(n.callee.name)
      )
        dynamic++;
      for (const v of Object.values(n)) walk(v);
    }
    for (const source of sources) {
      const tokens = [];
      walk(
        parse(source, {
          sourceType: "module",
          ecmaVersion: "latest",
          locations: true,
          onToken: tokens,
        }),
      );
      const occupied = new Set();
      for (const t of tokens)
        if (t.type.label !== "eof")
          for (let i = t.loc.start.line; i <= t.loc.end.line; i++)
            occupied.add(i);
      lines += source.trimEnd().split("\n").length;
      active += occupied.size;
    }
    const result = (output[name] = {
      lines,
      active,
      functions,
      decisions,
      complexity: decisions + functions + sources.length,
      dynamic,
      raw: Buffer.byteLength(bundle),
      min: Buffer.byteLength(min),
      gzip: gzipSync(min).length,
      brotli: brotliCompressSync(min).length,
    });
    const page = await browser.newPage();
    await page.coverage.startJSCoverage({ resetOnNavigation: false });
    await page.setContent("<main></main>");
    await page.addScriptTag({ path });
    result.protections = await page.evaluate(() => {
      const target = document.querySelector("main");
      const app = AutoMark({
        el: "main",
        data: { literal: "<b>inert</b>", n: 1 },
        frames: {
          p: "{{ literal }}",
          a: { href: "data:text/plain,example", textContent: "link" },
          "div.innerHTML": '<b>ok</b><iframe title="example"></iframe>',
          button: {
            onclick() {
              this.n++;
            },
            textContent: "{{ n }}",
          },
        },
      });
      target.querySelector("button").click();
      const checks = {
        text:
          target.querySelector("p").textContent === "<b>inert</b>" &&
          !target.querySelector("p b"),
        url: !target.querySelector("a").hasAttribute("href"),
        markup:
          !!target.querySelector("div b") && !target.querySelector("iframe"),
        event: target.querySelector("button").textContent === "2",
      };
      app.destroy();
      return checks;
    });
    const [coverage] = await page.coverage.stopJSCoverage();
    if (coverage)
      result.smokeCoverage =
        coverage.functions.filter((f) => f.ranges[0].count > 0).length /
        coverage.functions.length;
    await page.close();
    const secure = await browser.newPage();
    await secure.route("https://test.invalid/**", (r) =>
      r.fulfill(
        r.request().url().endsWith(".js")
          ? {
              contentType: "application/javascript",
              body:
                bundle +
                "\n;AutoMark({el:'main',data:{x:2},frames:{p:'[ {{ x }} * 2 ]'}});",
            }
          : {
              contentType: "text/html",
              headers: { "Content-Security-Policy": "script-src 'self'" },
              body: '<main></main><script src="/core.js"></script>',
            },
      ),
    );
    await secure.goto("https://test.invalid/");
    result.protections.csp =
      (await secure.locator("main").textContent()) === "4";
    await secure.close();
  }
  const demo = await browser.newPage();
  await demo.goto(pathToFileURL("example/.generated/frames/index.html").href);
  await demo.locator("button").click({ timeout: 8000 });
  assert.match(await demo.locator("[role=status]").innerText(), /1/);
  await writeFile("reports/audit.json", JSON.stringify(output, null, 2));
  console.log(output);
  assert.ok(Object.values(output.next.protections).every(Boolean));
} finally {
  await browser.close();
}
