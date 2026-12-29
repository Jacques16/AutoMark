import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  for (const file of ["AutoMark.js", "AutoMark.min.js", "AutoMark.esm.js"]) {
    const page = await browser.newPage();
    const source = await readFile("dist/" + file, "utf8");
    const module = file.endsWith(".esm.js");
    const setup =
      (module ? 'import AutoMark from "./engine.js";' : "") +
      `
    const view=new AutoMark({
     el:'#app',data:{count:0},frames:{
      p:'{{ count }}',span:'Total {{ count }}',button:{textContent:'Ajouter',onclick:'{{ add }}'}
     },dataActions:{add:({count})=>({count:count+1})}
    });
    document.querySelector('button').click();
    const text=document.querySelector('p').textContent+' '+document.querySelector('span').textContent;
    view.destroy();
    document.body.dataset.result=text+'/'+document.querySelector('#app').childNodes.length;`;
    await page.route("https://test.invalid/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/")
        return route.fulfill({
          contentType: "text/html",
          headers: { "Content-Security-Policy": "script-src 'self'" },
          body:
            '<div id="app"></div>' +
            (module ? "" : '<script src="/engine.js"></script>') +
            '<script type="module" src="/setup.js"></script>',
        });
      return route.fulfill({
        contentType: "application/javascript",
        body: path === "/engine.js" ? source : setup,
      });
    });
    await page.goto("https://test.invalid/");
    assert.equal(await page.getAttribute("body", "data-result"), "1 Total 1/0");
    console.log(file, "OK");
    await page.close();
  }
} finally {
  await browser.close();
}
