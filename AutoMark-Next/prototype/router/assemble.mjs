import { readFile } from "node:fs/promises";

export async function assembleRouterBundle(core) {
  const [router, pageLoader] = await Promise.all([
    readFile(new URL("automark-router.js", import.meta.url), "utf8"),
    readFile(new URL("page-loader.js", import.meta.url), "utf8"),
  ]);
  return (
    router +
    "\n" +
    core +
    ` 
(() => {
 const base = window.AutoMark;
 function selectRouter(){return window.page ??= window.AutoMarkRouter}
 function startRouter(router){const local=location.protocol==='file:'; router.start({hashbang:local,dispatch:!local||location.hash.startsWith('#!/')})}
 function AutoMark(...options){
  if(options[0]?.page?.routes?.some(r=>r.load)&&options[0].page.view==null) return mountModularPages(options[0]);
  return base(...options);
 }
 ${pageLoader}
 window.AutoMark=Object.setPrototypeOf(AutoMark,base);
})();`
  );
}
