import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';

const server = createServer((_request, response) => {
  response.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>Router tests</title>');
});
const source = fileURLToPath(new URL('automark-router.js', import.meta.url));
const build = fileURLToPath(new URL('../../example/.generated/router/AutoMark.js', import.meta.url));
let browser;
let origin;

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  const name = process.env.AUTOMARK_BROWSER ?? 'chromium';
  browser = await { chromium, firefox, webkit }[name].launch({
    executablePath: name === 'chromium' ? process.env.CHROMIUM_PATH : undefined,
  });
});

after(async () => {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
});

function fixture(name, run) {
  test(name, async () => {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      await page.goto(origin + '/app/');
      await page.addScriptTag({ path: source });
      await run(page);
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  });
}

fixture('matches routes in order and safely decodes context', async (page) => {
  const results = await page.evaluate(() => {
    const router = AutoMarkRouter.create();
    const results = [];
    const record = (label) => (ctx) => results.push([
      label, { ...ctx.params }, ctx.query.getAll('q'), ctx.hash, ctx.state,
    ]);
    router('/users/new', record('new'));
    router('/users/:id?', record('user'));
    router('/literal.+', record('literal'));
    router('/files/*', record('file'));
    router('*', record('404'));
    router.dispatch('/users/new');
    router.dispatch('/users/');
    router.dispatch('/users/a%2Fb?q=a+b&q=c#%E2%9C%93', { count: 2 });
    router.dispatch('/users/%E0%A4');
    router.dispatch('/files/a/b');
    router.dispatch('/literal.+');
    router.dispatch('/unknown');
    return results;
  });
  assert.deepEqual(results, [
    ['new', {}, [], '', {}],
    ['user', {}, [], '', {}],
    ['user', { id: 'a/b' }, ['a b', 'c'], '✓', { count: 2 }],
    ['user', { id: '%E0%A4' }, [], '', {}],
    ['file', { 0: 'a/b' }, [], '', {}],
    ['literal', {}, [], '', {}],
    ['404', { 0: '/unknown' }, [], '', {}],
  ]);
  for (const path of ['//other.test/', '/a/..//other.test/', '/\\other.test/', 'https://other.test/']) {
    await assert.rejects(page.evaluate((path) => AutoMarkRouter.show(path), path), /local/);
  }
});

fixture('generates named links and navigates alongside path-based routes', async (page) => {
  const result = await page.evaluate(() => {
    const router = AutoMarkRouter.create();
    const remove = router.register('/products/:id?', () => {}, { name: 'product' });
    router.register('/legacy', (context) => context.redirect({ name: 'product' }));
    router.start({ base: '/app', dispatch: false });
    const params = { id: 'été/a' };
    const query = new URLSearchParams([['q', 'a b'], ['q', '&']]);
    const href = router.href('product', params, query);
    const context = router.show({ name: 'product', params, query }, { count: 2 });
    const legacy = router.dispatch('/legacy');
    const redirected = location.pathname;
    remove();
    router.register('/new', () => {}, { name: 'product' });
    return [
      href, context.name, context.params.id, context.query.getAll('q'), context.state,
      legacy.name ?? null, redirected, router.href('product'),
    ];
  });
  assert.deepEqual(result, [
    '/app/products/%C3%A9t%C3%A9%2Fa?q=a+b&q=%26', 'product', 'été/a', ['a b', '&'], { count: 2 },
    null, '/app/products', '/app/new',
  ]);
});

fixture('beforeEnter cancels entry and ignores guards superseded by another navigation', async (page) => {
  const calls = await page.evaluate(async () => {
    const router = AutoMarkRouter.create();
    const calls = [];
    let resume;
    router.register('/blocked', () => calls.push('blocked'), { beforeEnter: () => false });
    router.register('/slow', () => calls.push('slow'), {
      beforeEnter: async (context) => {
        await new Promise((resolve) => { resume = resolve; });
        context.redirect('/blocked');
      },
    });
    router.register('/ready', () => calls.push('ready'), { beforeEnter: async () => true });
    router.register('*', () => calls.push('fallback'));
    router.dispatch('/blocked');
    router.show('/slow');
    router.show('/ready');
    resume();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return [calls, location.pathname];
  });
  assert.deepEqual(calls, [['ready'], '/ready']);
});

fixture('handles base, history state, replace, and link exclusions', async (page) => {
  const intercepted = await page.evaluate(() => {
    const router = AutoMarkRouter.create();
    window.visits = [];
    router('/:id?', (ctx) => visits.push([ctx.path, ctx.state]));
    router.start({ base: '/app/' });
    router.start({ base: '/wrong' });
    const links = [
      ['/app/one', {}, {}], ['#anchor', {}, {}], ['/app/one', { download: '' }, {}],
      ['/app/one', { target: '_blank' }, {}], ['/app/one', {}, { ctrlKey: true }],
      ['/application/one', {}, {}], ['https://example.org/app/one', {}, {}],
      ['/app/one', { rel: 'external' }, {}], ['/app/folder/missing', {}, {}],
      ['/app/one', {}, { button: 1 }], ['/app/one', {}, { metaKey: true }],
    ];
    const intercepted = links.map(([href, attrs, modifiers]) => {
      const a = document.createElement('a');
      a.href = href;
      for (const [key, value] of Object.entries(attrs)) a.setAttribute(key, value);
      const span = a.appendChild(document.createElement('span'));
      document.body.append(a);
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...modifiers });
      let consumed;
      window.addEventListener('click', (event) => {
        consumed = event.defaultPrevented;
        event.preventDefault();
      }, { once: true });
      span.dispatchEvent(event);
      a.remove();
      return consumed;
    });
    router.show('/two', { step: 2 });
    router.replace('/three', { step: 3 });
    return intercepted;
  });
  assert.deepEqual(intercepted, [true, false, false, false, false, false, false, false, false, false, false]);
  assert.equal(new URL(page.url()).pathname, '/app/three');
  await page.evaluate(() => history.back());
  await page.waitForFunction(() => visits.length === 5);
  await page.evaluate(() => history.forward());
  await page.waitForFunction(() => visits.length === 6);
  assert.deepEqual(await page.evaluate(() => visits), [
    ['/', {}], ['/one', {}], ['/two', { step: 2 }], ['/three', { step: 3 }],
    ['/one', {}], ['/three', { step: 3 }],
  ]);
});

for (const mode of ['hash', 'hashbang']) {
  fixture(mode + ' dispatches each URL change once', async (page) => {
    await page.evaluate((mode) => {
      const router = AutoMarkRouter.create();
      window.visits = [];
      const prefix = mode === 'hash' ? '#' : '#!';
      history.replaceState({}, '', prefix + '/initial');
      router('/:id', (ctx) => visits.push(ctx.params.id));
      router.start({ mode });
      router.show('/second');
      location.hash = prefix + '/third';
    }, mode);
    await page.waitForFunction(() => visits.includes('third'));
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => visits.at(-1) === 'second');
    await page.evaluate(() => history.forward());
    await page.waitForFunction(() => visits.at(-1) === 'third');
    assert.deepEqual(await page.evaluate(() => visits), ['initial', 'second', 'third', 'second', 'third']);
  });
}

fixture('does not resume obsolete dispatch and releases routes of destroyed AutoMark instances', async (page) => {
  await page.addScriptTag({ path: build });
  const result = await page.evaluate(async () => {
    const router = AutoMarkRouter;
    const calls = [];
    let resume;
    const middleware = router.register('/right', (_context, next) => { resume = next; });
    const mount = (id) => {
      const target = document.createElement('section');
      target.id = id;
      document.body.append(target);
      return AutoMark({
        el: '#' + id,
        frames: { divRoute: { span: 'Initial' } },
        page: { view: 'divRoute', routes: [{ path: '/' + id, name: id + '-route', temp: { p: id } }] },
      });
    };
    const left = mount('left');
    const right = mount('right');
    const fallback = router.register('/left', () => calls.push('fallback'));
    router.show('/right');
    const obsolete = resume;
    router.show('/left');
    obsolete();
    await Promise.resolve();
    const obsoleteIgnored = !document.querySelector('#right p');
    router.show('/right');
    left.destroy();
    resume();
    resume();
    await Promise.resolve();
    const survivor = document.querySelector('#right p')?.textContent;
    router.show('/left');
    right.destroy();
    middleware();
    fallback();
    const link = document.createElement('a');
    link.href = '/right';
    document.body.append(link);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    let intercepted;
    window.addEventListener('click', (event) => {
      intercepted = event.defaultPrevented;
      event.preventDefault();
    }, { once: true });
    link.dispatchEvent(event);
    return { obsoleteIgnored, survivor, calls, intercepted, native: window.page === router };
  });
  assert.deepEqual(result, {
    obsoleteIgnored: true, survivor: 'right', calls: ['fallback'], intercepted: false, native: true,
  });
});

fixture('the experimental distribution also accepts the existing Page.js backend', async (page) => {
  await page.addScriptTag({
    path: fileURLToPath(new URL('../../example/.generated/page.js', import.meta.url)),
  });
  await page.addScriptTag({ path: build });
  const result = await page.evaluate(async () => {
    const reference = window.page;
    document.body.innerHTML = '<main></main>';
    const app = AutoMark({
      el: 'main',
      frames: { divRoute: {} },
      page: {
        view: 'divRoute',
        routes: [{ path: '/app/', name: 'reference', temp: { p: 'Page.js' } }],
      },
    });
    await Promise.resolve();
    const rendered = document.querySelector('main p')?.textContent;
    app.destroy();
    return { rendered, sameRouter: window.page === reference, routes: reference.callbacks.length };
  });
  assert.deepEqual(result, { rendered: 'Page.js', sameRouter: true, routes: 0 });
});

for (const mode of ['history', 'hash', 'hashbang']) {
  fixture(mode + ' replaces state when showing the current URL', async (page) => {
    const result = await page.evaluate((mode) => {
      const router = AutoMarkRouter.create();
      window.visits = [];
      router('/products', (context) => visits.push(context.state.page));
      router.start({ mode, dispatch: false });
      router.show('/products', { page: 1 });
      const length = history.length;
      const context = router.show('/products', { page: 2 });
      return {
        dispatched: context.state,
        saved: history.state,
        unchangedLength: history.length === length,
      };
    }, mode);
    assert.deepEqual(result, { dispatched: { page: 2 }, saved: { page: 2 }, unchangedLength: true });
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => !location.href.includes('/products'));
    await page.evaluate(() => history.forward());
    await page.waitForFunction(() => visits.length === 3);
    assert.deepEqual(await page.evaluate(() => visits), [1, 2, 2]);
  });
}

fixture('unregistering a suspended middleware invalidates only its continuation', async (page) => {
  const calls = await page.evaluate(async () => {
    const router = AutoMarkRouter.create();
    const calls = [];
    let resume;
    const unregister = router.register('/products', (_context, next) => {
      calls.push('middleware');
      resume = next;
    });
    router.register('/products', () => calls.push('route'));
    router.dispatch('/products');
    const pending = Promise.resolve().then(resume);
    unregister();
    await pending;
    calls.push('redispatch');
    router.dispatch('/products');
    return calls;
  });
  assert.deepEqual(calls, ['middleware', 'redispatch', 'route']);
});

fixture('rejects direct and indirect cycles and allows a new visit to the same route', async (page) => {
  const results = await page.evaluate(() => {
    return [
      { '/a': '/a' },
      { '/a': '/b', '/b': '/a' },
      { '/a': '/b', '/b': '/c', '/c': '/a' },
    ].map((redirects) => {
      const router = AutoMarkRouter.create();
      const visits = [];
      for (const [path, target] of Object.entries(redirects)) {
        router(path, () => {
          visits.push(path);
          if (path === '/a') router.redirect(target);
          else if (path === '/b') router.show(target);
          else router.replace(target);
        });
      }
      const errors = [];
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          router.show('/a');
        } catch (error) {
          errors.push(error.message);
        }
      }
      return { visits, errors, last: location.pathname };
    });
  });
  assert.deepEqual(results, [
    { visits: ['/a', '/a'], errors: ['Circular redirect to /a', 'Circular redirect to /a'], last: '/a' },
    { visits: ['/a', '/b', '/a', '/b'], errors: ['Circular redirect to /a', 'Circular redirect to /a'], last: '/b' },
    { visits: ['/a', '/b', '/c', '/a', '/b', '/c'], errors: ['Circular redirect to /a', 'Circular redirect to /a'], last: '/c' },
  ]);
});

for (const mode of ['history', 'hash', 'hashbang']) {
  fixture(mode + ' keeps only the final destination of an asynchronous redirect chain', async (page) => {
    const result = await page.evaluate(async (mode) => {
      const router = AutoMarkRouter.create();
      window.visits = [];
      let finished;
      const settled = new Promise((resolve) => { finished = resolve; });
      router('/a', async (context) => {
        visits.push(context.path);
        await Promise.resolve();
        context.redirect('/b');
      });
      router('/b', () => {
        visits.push('/b');
        router.redirect('/c', { done: true });
      });
      router('/c', (context) => {
        visits.push(context.path);
        finished(context.state);
      });
      router.start({ mode, dispatch: false });
      const initial = history.length;
      router.show('/a');
      const state = await settled;
      return { state, visits: [...visits], entries: history.length - initial };
    }, mode);
    assert.deepEqual(result, { state: { done: true }, visits: ['/a', '/b', '/c'], entries: 1 });
    const finalURL = page.url();
    assert.match(finalURL, /\/c$/);
    await page.evaluate(() => history.back());
    await page.waitForFunction((url) => location.href !== url, finalURL);
    assert.match(page.url(), /\/app\/$/);
    await page.evaluate(() => history.forward());
    await page.waitForFunction(() => visits.length === 4);
    assert.equal(page.url(), finalURL);
    assert.deepEqual(await page.evaluate(() => visits), ['/a', '/b', '/c', '/c']);
  });
}

fixture('detects asynchronous cycles and discards redirects from superseded contexts', async (page) => {
  const result = await page.evaluate(async () => {
    const router = AutoMarkRouter.create();
    let context;
    let finish;
    const outcome = new Promise((resolve) => { finish = resolve; });
    router('/a', async (route) => {
      await Promise.resolve();
      route.redirect('/b');
    });
    router('/b', async (route) => {
      await Promise.resolve();
      try {
        route.redirect('/a');
      } catch (error) {
        finish(error.message);
      }
    });
    router('/slow', (route) => { context = route; });
    router.show('/a');
    const cycle = await outcome;
    router.show('/slow');
    router.show('/user');
    context.redirect('/stale');
    return { cycle, location: location.pathname };
  });
  assert.deepEqual(result, { cycle: 'Circular redirect to /a', location: '/user' });
});

fixture('blocks the twenty-first redirect even with unique destinations', async (page) => {
  const result = await page.evaluate(() => {
    const router = AutoMarkRouter.create();
    const before = history.length;
    router('/step/:number', (context) => {
      context.redirect('/step/' + (Number(context.params.number) + 1));
    });
    try {
      router.show('/step/0');
    } catch (error) {
      return { error: error.message, path: location.pathname, entries: history.length - before };
    }
  });
  assert.deepEqual(result, { error: 'Redirect limit exceeded (20)', path: '/step/20', entries: 1 });
});

fixture('revokes a suspended middleware redirect while preserving the next middleware redirect', async (page) => {
  const result = await page.evaluate(async () => {
    const router = AutoMarkRouter.create();
    let resumeRemoved;
    let resumeSurvivor;
    let removedWork;
    let survivorWork;
    const visits = [];
    const unregister = router.register('/slow', (context, next) => {
      removedWork = new Promise((resolve) => { resumeRemoved = resolve; })
        .then(() => context.redirect('/removed'));
      next();
    });
    router.register('/slow', (context) => {
      survivorWork = new Promise((resolve) => { resumeSurvivor = resolve; })
        .then(() => context.redirect('/survivor'));
    });
    router.register('/removed', () => visits.push('/removed'));
    router.register('/survivor', () => visits.push('/survivor'));

    router.show('/slow');
    unregister();
    resumeRemoved();
    await removedWork;
    const afterRemoval = location.pathname;
    resumeSurvivor();
    await survivorWork;
    return { afterRemoval, final: location.pathname, visits };
  });
  assert.deepEqual(result, { afterRemoval: '/slow', final: '/survivor', visits: ['/survivor'] });
});

fixture('dispatch leaves history alone until a callback redirects explicitly', async (page) => {
  const result = await page.evaluate(() => {
    const router = AutoMarkRouter.create();
    history.replaceState({ original: true }, '', '/app/');
    const length = history.length;
    const visits = [];
    router('/resolved', (context) => visits.push(context.path));
    router('/redirect-source', (context) => context.redirect('/resolved', { redirected: true }));
    router.dispatch('/resolved');
    const afterDispatch = [location.pathname, history.length - length, history.state];
    router.dispatch('/redirect-source');
    const afterRedirect = [location.pathname, history.length - length, history.state];
    return { afterDispatch, afterRedirect, visits };
  });
  assert.deepEqual(result, {
    afterDispatch: ['/app/', 0, { original: true }],
    afterRedirect: ['/resolved', 0, { redirected: true }],
    visits: ['/resolved', '/resolved'],
  });
});

fixture('modular views discard loads and factories superseded by another route or destroy', async (page) => {
  await page.addScriptTag({ path: build });
  const result = await page.evaluate(async () => {
    document.body.innerHTML = '<aside>Shell</aside><main id="workspace"></main>';
    const events = [];
    const deferred = () => {
      let resolve;
      const promise = new Promise((done) => { resolve = done; });
      return { promise, resolve };
    };
    const slowModule = deferred();
    const slowFactory = deferred();
    const destroyedModule = deferred();
    const router = AutoMarkRouter;
    const template = { h1: 'Ready' };
    const app = AutoMark({
      el: '#workspace',
      page: {
        onMount: ({ context }) => events.push('mount ' + context.path),
        routes: [
          { path: '/app/', temp: { h1: 'Initial' } },
          { path: '/slow-module', load: () => slowModule.promise },
          { path: '/slow-factory', load: async () => ({
            default(context) {
              events.push('factory ' + context.path);
              return slowFactory.promise;
            },
          }) },
          { path: '/ready/:id', load: async () => ({
            default: (context) => ({
              title: context.params.id,
              frames: template,
              setup({ signal }) {
                return () => events.push('cleanup ' + signal.aborted);
              },
            }),
          }) },
          { path: '/destroyed', load: () => destroyedModule.promise },
        ],
      },
    });
    const settle = async () => {
      for (let turn = 0; turn < 5; turn++) await Promise.resolve();
    };
    router.show('/slow-module');
    await settle();
    const duringLoad = document.querySelector('main h1').textContent;
    router.show('/slow-factory');
    await settle();
    router.show('/ready/latest');
    await settle();
    slowModule.resolve({ default() { events.push('stale module'); } });
    slowFactory.resolve({ frames: { h1: 'Stale factory' } });
    await settle();
    const latest = { title: document.title, heading: document.querySelector('main h1').textContent };
    router.show('/destroyed');
    app.destroy();
    destroyedModule.resolve({ default: { frames: { h1: 'Destroyed' } } });
    await settle();
    return {
      duringLoad, latest, events, remaining: document.querySelector('main').textContent,
      shell: document.querySelector('aside').textContent,
    };
  });
  assert.deepEqual(result, {
    duringLoad: 'Initial',
    latest: { title: 'latest', heading: 'Ready' },
    events: ['mount /app/', 'factory /slow-factory', 'mount /ready/latest', 'cleanup true'],
    remaining: '',
    shell: 'Shell',
  });
});

fixture('a cached module exporting an object starts with fresh page state on each mount', async (page) => {
  await page.addScriptTag({ path: build });
  await page.evaluate(() => {
    document.body.innerHTML = '<main id="workspace"></main>';
    const module = {
      default: {
        title: 'Counter',
        data: { count: 0 },
        frames: {
          p: '{{ count }}',
          button: { textContent: 'Increment', onclick() { this.count++; } },
        },
      },
    };
    AutoMark({
      el: '#workspace',
      page: {
        focus: false,
        routes: [
          { path: '/app/', load: async () => module },
          { path: '/other', temp: { p: 'Other' } },
        ],
      },
    });
  });
  await page.getByRole('button', { name: 'Increment' }).click();
  await page.getByText('1', { exact: true }).waitFor();
  await page.evaluate(() => AutoMarkRouter.show('/other'));
  await page.getByText('Other').waitFor();
  await page.goBack();
  await page.getByText('0', { exact: true }).waitFor();
  assert.equal(await page.title(), 'Counter');
  assert.equal(await page.locator('main').getAttribute('tabindex'), null);
});
