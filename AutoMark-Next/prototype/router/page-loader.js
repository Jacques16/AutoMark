/* Included inside the experimental AutoMark distribution. */
function copyPageTemplate(value, seen = new WeakMap()) {
 if (!value || typeof value !== 'object') return value;
 const prototype = Object.getPrototypeOf(value);
 if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return value;
 if (seen.has(value)) return seen.get(value);
 const copy = Array.isArray(value) ? new Array(value.length) : Object.create(prototype);
 seen.set(value, copy);
 for (const key of Reflect.ownKeys(value)) {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if ('value' in descriptor) descriptor.value = copyPageTemplate(descriptor.value, seen);
  Object.defineProperty(copy, key, descriptor);
 }
 return copy;
}

function mountModularPages({ el, page }) {
 const target = document.querySelector(el);
 if (!el || !target) throw new TypeError('Modular pages require a mounted el');
 const router = selectRouter();
 if (router !== window.AutoMarkRouter) {
  throw new TypeError('Modular pages require AutoMark Router');
 }
 const registrations = [];
 let current;
 let destroyed = false;

 function release() {
  const mounted = current;
  current = undefined;
  if (!mounted) return;
  mounted.controller.abort();
  try {
   mounted.cleanup?.();
  } finally {
   mounted.view.destroy();
  }
 }

 function mount(definition, context, notify = true) {
  const { title, setup, ...options } = definition;
  const hadView = Boolean(current);
  release();
  if (destroyed || !context.isCurrent()) return;
  const controller = new AbortController();
  const mounted = { controller, view: AutoMark({ ...options, el, page: undefined }) };
  if (destroyed || !context.isCurrent()) {
   mounted.view.destroy();
   return;
  }
  current = mounted;
  if (title !== undefined) document.title = page.formatTitle?.(title, context) ?? title;
  if (hadView && page.focus !== false) target.focus();

  const details = { target, context, signal: controller.signal };
  const cleanup = setup?.(details);
  if (current === mounted) mounted.cleanup = cleanup;
  else cleanup?.();
  if (notify && current === mounted && context.isCurrent()) page.onMount?.(details);
 }

 async function show(route, context) {
  try {
   const exported = route.load ? (await route.load()).default : { frames: route.temp };
   if (destroyed || !context.isCurrent()) return;
   const definition = typeof exported === 'function' ? await exported(context) : copyPageTemplate(exported);
   if (destroyed || !context.isCurrent()) return;
   if (!definition || typeof definition.frames !== 'object' || !definition.frames) {
    throw new TypeError('A modular page must provide frames');
   }
   mount(definition, context);
  } catch (error) {
   if (destroyed || !context.isCurrent()) return;
   console.error('AutoMark could not mount ' + context.path, error);
   mount({ frames: { p: { role: 'alert', textContent: 'Unable to display this page.' } } }, context, false);
  }
 }

 function destroy() {
  if (destroyed) return;
  destroyed = true;
  for (const unregister of registrations.splice(0)) unregister();
  if (addedTabIndex) target.removeAttribute('tabindex');
  release();
 }

 const addedTabIndex = page.focus !== false && !target.hasAttribute('tabindex');
 if (addedTabIndex) target.setAttribute('tabindex', '-1');
 try {
  for (const route of page.routes) {
   registrations.push(router.register(route.path, (context) => show(route, context), {
    name: route.name,
    beforeEnter: route.beforeEnter,
   }));
  }
  startRouter(router);
 } catch (error) {
  destroy();
  throw error;
 }
 return { destroy };
}
