import { pathOf } from "./compiler.js";
const pass = (_, next) => next();
export function routes(page, ctx, render, cleanup) {
  const router = window.page ?? window.AutoMarkRouter;
  if (!router) throw new Error("ROUTER_REQUIRED");
  window.page = router;
  const path = pathOf(page.view);
  for (const route of page.routes) {
    let handler = (context) => {
      ctx.$page = context;
      let parent = ctx.frames;
      for (const part of path.slice(0, -1)) parent = parent[part];
      parent[path.at(-1)] = route.temp;
      render();
    };
    if (router.register) cleanup.push(router.register(route.path, handler));
    else {
      const i = router.callbacks.length;
      router(route.path, (context, next) =>
        handler ? handler(context) : next(),
      );
      const callback = router.callbacks[i];
      cleanup.push(() => {
        handler = null;
        const index = router.callbacks.indexOf(callback);
        if (index !== -1) router.callbacks[index] = pass;
        while (router.callbacks.at(-1) === pass) router.callbacks.pop();
      });
    }
  }
  const local = location.protocol === "file:";
  router.start({
    hashbang: local,
    dispatch: !local || location.hash.startsWith("#!/"),
  });
}
