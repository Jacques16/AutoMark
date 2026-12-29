/* AutoMark Router 0.2.0-beta.1 | MIT */
(function (scope) {
  'use strict';

  const maxRedirects = 20;
  const prefixes = { hash: '#', hashbang: '#!' };
  const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const decode = (value, query = false) => {
    const raw = query ? value.replace(/\+/g, ' ') : value;
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  };

  const parameterPattern = /^:([a-zA-Z0-9_]+)(\?)?$/;

  function compile(pattern) {
    if (pattern === '*') return { expression: /^(.*)$/, keys: ['0'] };
    if (typeof pattern !== 'string' || !pattern.startsWith('/')) {
      throw new TypeError('A route must start with / or be *');
    }
    const keys = [];
    const segments = pattern.replace(/\/$/, '').slice(1).split('/');
    const source = segments.map((segment, index) => {
      if (segment === '*') {
        if (index !== segments.length - 1) throw new TypeError('A wildcard must be the final segment');
        keys.push('0');
        return '/(.*)';
      }
      const parameter = parameterPattern.exec(segment);
      if (!parameter) return '/' + escape(segment);
      keys.push(parameter[1]);
      return parameter[2] ? '(?:/([^/]+))?' : '/([^/]+)';
    }).join('');
    return { expression: new RegExp('^' + (pattern === '/' ? '' : source) + '/?$','i'), keys };
  }

  function create() {
    let routes = [];
    const namedRoutes = new Map();
    let running = false;
    let mode = 'history';
    let base = '';
    let shell = '';
    let previousURL;
    let navigation = 0;
    let activeRedirect;

    function stripBase(pathname) {
      if (!base) return pathname;
      if (pathname === base) return '/';
      return pathname.startsWith(base + '/') ? pathname.slice(base.length) : null;
    }

    function read(url) {
      if (mode === 'history') {
        const path = stripBase(url.pathname);
        return path === null || path.startsWith('//') ? null : path + url.search + url.hash;
      }
      if (url.pathname + url.search !== shell) return null;
      if (!url.hash) return '/';
      const path = url.hash.slice(prefixes[mode].length);
      return url.hash.startsWith(prefixes[mode]) && path.startsWith('/') && !path.startsWith('//') ? path : null;
    }

    function resolve(path) {
      if (typeof path !== 'string' || !path.startsWith('/') || /^\/[\/\\]|[\\\t\r\n]/.test(path)) {
        throw new TypeError('Navigation requires a local absolute path');
      }
      const url = new URL(path, 'https://automark.invalid');
      if (url.pathname.startsWith('//')) throw new TypeError('Invalid local pathname');
      return url;
    }

    function resolveTarget(target) {
      if (typeof target !== 'object' || target === null) return resolve(target);
      const { name, params = {}, query } = target;
      if (!namedRoutes.has(name)) throw new RangeError('Unknown route name: ' + name);
      const pattern = namedRoutes.get(name);
      const segments = pattern.replace(/\/$/, '').slice(1).split('/');
      const path = segments.flatMap((segment) => {
        const parameter = parameterPattern.exec(segment);
        if (!parameter && segment !== '*') return [segment];
        const key = parameter?.[1] ?? '0';
        const value = Object.hasOwn(params, key) ? params[key] : undefined;
        if (value == null || value === '') {
          if (parameter?.[2]) return [];
          throw new TypeError('Missing route parameter: ' + key);
        }
        const parts = segment === '*' ? String(value).split('/') : [String(value)];
        if (parts.some((part) => part === '.' || part === '..')) {
          throw new TypeError('Invalid route parameter: ' + key);
        }
        return [parts.map(encodeURIComponent).join('/')];
      }).join('/');
      const search = new URLSearchParams(query).toString();
      return resolve('/' + path + (search ? '?' + search : ''));
    }

    function linkTarget(url) {
      const destination = url.pathname + url.search + url.hash;
      return mode === 'history' ? base + destination : shell + prefixes[mode] + destination;
    }

    function dispatch(url, state, visited) {
      const token = ++navigation;
      function redirect(path, state) {
        if (token !== navigation) return;
        const destination = resolveTarget(path);
        visited ??= new Set([url.href]);
        if (visited.has(destination.href)) {
          throw new RangeError('Circular redirect to ' + destination.pathname + destination.search + destination.hash);
        }
        if (visited.size > maxRedirects) {
          throw new RangeError('Redirect limit exceeded (' + maxRedirects + ')');
        }
        return navigate(destination, state, true, visited);
      }

      const contextFields = {
        path: url.pathname + url.search,
        fullPath: url.pathname + url.search + url.hash,
        pathname: decode(url.pathname),
        canonicalPath: base + url.pathname + url.search + url.hash,
        querystring: decode(url.search.slice(1), true),
        query: url.searchParams,
        hash: decode(url.hash.slice(1)),
        state: state ?? {},
      };
      let lastContext;
      const pending = routes;
      const limit = pending.length;
      function advance(start) {
        if (token !== navigation) return;
        for (let index = start; index < limit; index++) {
          const route = pending[index];
          if (!route.active) continue;
          const match = route.expression.exec(url.pathname);
          if (!match) continue;
          const params = Object.create(null);
          const redirectFromRoute = (path, state) => {
            if (route.active) return redirect(path, state);
          };
          const context = {
            ...contextFields,
            params,
            name: route.name,
            redirect: redirectFromRoute,
            isCurrent: () => route.active && token === navigation,
          };
          lastContext = context;
          route.keys.forEach((key, position) => {
            const value = match[position + 1];
            if (value !== undefined) params[key] = decode(value);
          });
          let called = false;
          const enter = (allowed) => {
            if (allowed === false || !context.isCurrent()) return;
            const previousRedirect = activeRedirect;
            activeRedirect = redirectFromRoute;
            try {
              route.callback(context, () => {
                if (called || !route.active) return;
                called = true;
                advance(index + 1);
              });
            } finally {
              activeRedirect = previousRedirect;
            }
          };

          if (route.beforeEnter) {
            const result = route.beforeEnter(context);
            if (result?.then) {
              Promise.resolve(result).then(enter).catch((error) => {
                if (context.isCurrent()) console.error('AutoMark beforeEnter failed for ' + context.path, error);
              });
            } else {
              enter(result);
            }
          } else {
            enter();
          }
          return;
        }
      }
      advance(0);
      return lastContext ?? { ...contextFields, params: Object.create(null) };
    }

    function navigate(url, state, replace, visited) {
      const target = linkTarget(url);
      const current = scope.location.href;
      const sameURL = new URL(target, current).href === current;
      scope.history[replace || sameURL ? 'replaceState' : 'pushState'](state ?? {}, '', target);
      previousURL = scope.location.href;
      visited?.add(url.href);
      return dispatch(url, scope.history.state, visited);
    }

    function onLocation(event) {
      const current = scope.location.href;
      if (event.type === 'hashchange' && previousURL === current) return;
      const oldURL = previousURL && new URL(previousURL);
      previousURL = current;
      const url = new URL(current);
      // In history mode a fragment-only change belongs to the document.
      if (mode === 'history' && oldURL?.pathname === url.pathname &&
          oldURL.search === url.search && oldURL.hash !== url.hash) return;
      const path = read(url);
      if (path !== null) dispatch(resolve(path), scope.history.state);
      else navigation++;
    }

    function onClick(event) {
      if (event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.composedPath().find((element) => element.localName === 'a' && element.hasAttribute('href'));
      if (!link || link.hasAttribute('download') || link.relList?.contains('external')) return;
      const target = link.getAttribute('target') || scope.document.querySelector('base[target]')?.target;
      if (target && target.toLowerCase() !== '_self') return;
      const url = new URL(link.href.baseVal ?? link.href, scope.document.baseURI);
      const current = scope.location;
      if (url.protocol !== current.protocol || url.origin !== current.origin ||
          url.username || url.password) return;
      if (mode === 'history' && url.pathname === current.pathname &&
          url.search === current.search && link.getAttribute('href').includes('#')) return;
      if (mode !== 'history' && !url.hash) return;
      const path = read(url);
      if (path === null) return;
      const destination = resolve(path);
      if (!routes.some((route) => route.expression.test(destination.pathname))) return;
      event.preventDefault();
      navigate(destination);
    }

    function router(path, ...handlers) {
      if (typeof handlers[0] !== 'function') return router.show(path, handlers[0]);
      handlers.forEach((handler) => router.register(path, handler));
      return router;
    }

    router.register = (path, callback, { name, beforeEnter } = {}) => {
      if (typeof callback !== 'function') throw new TypeError('A route requires a callback');
      if (beforeEnter !== undefined && typeof beforeEnter !== 'function') {
        throw new TypeError('beforeEnter must be a function');
      }
      if (name !== undefined) {
        if (typeof name !== 'string' || !name.trim()) throw new TypeError('A route name must be a non-empty string');
        if (path === '*') throw new TypeError('The catch-all route cannot be named');
        if (namedRoutes.has(name)) throw new RangeError('Duplicate route name: ' + name);
      }
      const route = { ...compile(path), callback, name, beforeEnter, active: true };
      if (name !== undefined) namedRoutes.set(name, path);
      routes.push(route);
      return () => {
        if (!route.active) return;
        route.active = false;
        route.callback = undefined;
        route.beforeEnter = undefined;
        if (name !== undefined) namedRoutes.delete(name);
        routes = routes.filter((entry) => entry !== route);
        if (!routes.length) router.stop();
      };
    };
    router.start = (options = {}) => {
      if (running) return;
      const nextMode = options.mode ?? (options.hashbang ? 'hashbang' : 'history');
      if (!['history', 'hash', 'hashbang'].includes(nextMode)) throw new TypeError('Unknown router mode');
      const nextBase = options.base ?? '';
      if (nextBase) {
        const parsed = resolve(nextBase);
        if (parsed.search || parsed.hash || /^\/\//.test(parsed.pathname)) {
          throw new TypeError('A base must be a local pathname');
        }
        base = parsed.pathname.replace(/\/+$/, '');
      } else {
        base = '';
      }
      mode = nextMode;
      if (mode === 'history' && scope.location.protocol === 'file:') {
        throw new TypeError('Use hash or hashbang mode with file URLs');
      }
      shell = scope.location.pathname + scope.location.search;
      previousURL = scope.location.href;
      running = true;
      scope.addEventListener('popstate', onLocation);
      scope.addEventListener('hashchange', onLocation);
      if (options.click !== false) scope.document.addEventListener('click', onClick);
      if (options.dispatch !== false) onLocation({ type: 'start' });
    };
    router.stop = () => {
      running = false;
      navigation++;
      scope.removeEventListener('popstate', onLocation);
      scope.removeEventListener('hashchange', onLocation);
      scope.document.removeEventListener('click', onClick);
    };
    router.show = (path, state) => activeRedirect
      ? activeRedirect(path, state) : navigate(resolveTarget(path), state, false);
    router.replace = (path, state) => activeRedirect
      ? activeRedirect(path, state) : navigate(resolveTarget(path), state, true);
    router.redirect = (path, state) => {
      if (!activeRedirect) throw new Error('Use redirect from a route callback or use context.redirect');
      return activeRedirect(path, state);
    };
    router.dispatch = (path, state) => dispatch(resolveTarget(path), state);
    router.href = (name, params, query) => linkTarget(resolveTarget({ name, params, query }));
    router.create = create;
    return router;
  }

  scope.AutoMarkRouter = create();
})(globalThis);
