'use strict';

function createCache(defaultTtlMs = 3000) {
  const entries = new Map();
  let clock = () => Date.now();

  function makeKey(parts) {
    return parts.map((p) => encodeURIComponent(String(p))).join('|');
  }

  function get(key) {
    const hit = entries.get(key);
    if (!hit) return undefined;
    if (clock() >= hit.expiresAt) {
      entries.delete(key);
      return undefined;
    }
    return hit.value;
  }

  function set(key, value, ttlMs = defaultTtlMs) {
    entries.set(key, { value, expiresAt: clock() + Math.max(0, ttlMs) });
  }

  function invalidate(prefix) {
    if (!prefix) {
      entries.clear();
      return;
    }
    for (const k of Array.from(entries.keys())) {
      if (k.startsWith(prefix)) entries.delete(k);
    }
  }

  return {
    get,
    set,
    invalidate,
    makeKey,
    _setClock(fn) {
      clock = fn;
    },
    _size() {
      return entries.size;
    },
  };
}

module.exports = { createCache };
