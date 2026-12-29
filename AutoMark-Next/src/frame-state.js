// Keep the renderer on raw objects. Array moves must preserve identity and
// AutoMark.repeat metadata, even after a row has been read through a proxy.
const rawValues = new WeakMap();
export const rawFrame = (value) => rawValues.get(value) ?? value;

export function frameState(root, invalidate) {
  const proxies = new WeakMap();
  const handler = {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver);
      if (!value || typeof value !== "object") return value;
      // A proxy must return the exact value of a locked data property.
      const desc = Object.getOwnPropertyDescriptor(target, key);
      if (desc && !desc.configurable && desc.writable === false) return value;
      return wrap(value);
    },
    set(target, key, value) {
      const next = rawFrame(value);
      const desc = Object.getOwnPropertyDescriptor(target, key);
      if (desc?.writable && Object.is(desc.value, next)) return true;
      if (!Reflect.set(target, key, next)) return false;
      invalidate();
      return true;
    },
    deleteProperty(target, key) {
      const present = Object.hasOwn(target, key);
      if (!Reflect.deleteProperty(target, key)) return false;
      if (present) invalidate();
      return true;
    },
    defineProperty(target, key, desc) {
      if (!Reflect.defineProperty(target, key, desc)) return false;
      invalidate();
      return true;
    },
  };
  function wrap(value) {
    const raw = rawFrame(value);
    if (!raw || typeof raw !== "object") return raw;
    const known = proxies.get(raw);
    if (known) return known;
    const proto = Object.getPrototypeOf(raw);
    if (!Array.isArray(raw) && proto !== Object.prototype && proto !== null)
      return raw;
    const proxy = new Proxy(raw, handler);
    proxies.set(raw, proxy);
    rawValues.set(proxy, raw);
    return proxy;
  }
  return {
    wrap,
    get root() {
      return wrap(root);
    },
    set root(value) {
      const next = rawFrame(value);
      if (next === root) return;
      if (!next || typeof next !== "object" || Array.isArray(next))
        throw new TypeError("INVALID_FRAMES");
      root = next;
      invalidate();
    },
  };
}

// Older callbacks sometimes close over the original list instead of using
// this.frames. Compare only shallow list membership, never row properties.
export function listsChanged(snapshots) {
  for (const [list, previous] of snapshots) {
    if (list.length !== previous.length) return true;
    for (let i = 0; i < previous.length; i++)
      if (!Object.is(list[i], previous[i])) return true;
  }
  return false;
}
