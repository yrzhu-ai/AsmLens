/**
 * AsmLens frontend storage (localStorage wrapper, JSON by default).
 * All preference keys live under "asmlens.*".
 */
(function (global) {
  function get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* quota or privacy mode */ }
  }

  function remove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }

  function getRaw(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }

  function setRaw(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (e) {}
  }

  global.AsmLensStorage = { get, set, remove, getRaw, setRaw };
})(window);
