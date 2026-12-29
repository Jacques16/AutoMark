// Each view owns its subscriptions. Jobs unsubscribe before collecting new reads.
export function reactive(data, onError) {
  const cache = new WeakMap(),
    originals = new WeakMap(),
    pending = new Set();
  const keys = Symbol("keys");
  let current,
    scheduled = false,
    stopped = false;
  function flush() {
    scheduled = false;
    let passes = 0;
    while (pending.size && !stopped) {
      if (++passes > 100) {
        pending.clear();
        const error = new Error("UPDATE_LOOP");
        if (onError) return onError(error);
        throw error;
      }
      const jobs = [...pending];
      pending.clear();
      for (const job of jobs) {
        if (stopped) break;
        try {
          job();
        } catch (error) {
          if (!onError) throw error;
          onError(error);
        }
      }
    }
  }
  function wrap(obj) {
    if (
      !obj ||
      typeof obj !== "object" ||
      ![Object.prototype, null, Array.prototype].includes(
        Object.getPrototypeOf(obj),
      )
    )
      return obj;
    if (cache.has(obj)) return cache.get(obj);
    const deps = new Map();
    function invalidate(key) {
      if (stopped) return;
      for (const job of deps.get(key) ?? []) pending.add(job);
      if (pending.size && !scheduled) {
        scheduled = true;
        queueMicrotask(flush);
      }
    }
    function track(key) {
      if (!current) return;
      if (!deps.has(key)) deps.set(key, new Set());
      const set = deps.get(key);
      set.add(current);
      current.links.add(set);
    }
    const proxy = new Proxy(obj, {
      get(target, key) {
        track(key);
        const value = target[key];
        if (!value || typeof value !== "object") return value;
        const desc = Object.getOwnPropertyDescriptor(target, key);
        if (desc?.configurable === false && desc.writable === false)
          return value;
        return wrap(value);
      },
      set(target, key, value) {
        value = originals.get(value) ?? value;
        const present = Object.hasOwn(target, key);
        if (present && Object.is(target[key], value)) return true;
        const length = target.length;
        if (!Reflect.set(target, key, value)) return false;
        invalidate(key);
        if (!present) invalidate(keys);
        if (Array.isArray(target) && length !== target.length)
          invalidate("length");
        return true;
      },
      deleteProperty(target, key) {
        const present = Object.hasOwn(target, key);
        if (!Reflect.deleteProperty(target, key)) return false;
        if (present) {
          invalidate(key);
          invalidate(keys);
        }
        return true;
      },
      getOwnPropertyDescriptor(target, key) {
        if (!Object.hasOwn(target, key)) track(key);
        return Reflect.getOwnPropertyDescriptor(target, key);
      },
      ownKeys(target) {
        track(keys);
        return Reflect.ownKeys(target);
      },
    });
    cache.set(obj, proxy);
    cache.set(proxy, proxy);
    originals.set(proxy, obj);
    return proxy;
  }
  function effect(fn) {
    function clear() {
      for (const set of job.links) set.delete(job);
      job.links.clear();
      pending.delete(job);
    }
    function job() {
      clear();
      const previous = current;
      current = job;
      try {
        fn();
      } finally {
        current = previous;
      }
    }
    job.links = new Set();
    try {
      job();
    } catch (error) {
      clear();
      throw error;
    }
    return clear;
  }
  return {
    data: wrap(data),
    effect,
    flush,
    stop() {
      stopped = true;
      pending.clear();
    },
  };
}
