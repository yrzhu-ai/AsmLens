/**
 * AsmLens selection service: single entry point for "current interval" related state.
 * Readers may still read state.* during the migration; writers should go through here
 * so that subscribers (linking, detail panel, real-map) are notified consistently.
 */
(function (global) {
  let state = null;
  const subscribers = [];

  function install(opts) {
    state = opts && opts.state ? opts.state : null;
  }

  function notify(sel) {
    subscribers.slice().forEach((fn) => {
      try { fn(sel); } catch (e) { console.warn("selection subscriber", e); }
    });
  }

  function get() {
    if (!state) return null;
    return state.selection || null;
  }

  function set(sel) {
    if (!state) return null;
    state.selection = sel || null;
    notify(state.selection);
    return state.selection;
  }

  function clear() {
    return set(null);
  }

  function getLinked() {
    return state ? state.linkedRef || null : null;
  }

  function setLinked(v) {
    if (!state) return null;
    state.linkedRef = v || null;
    return state.linkedRef;
  }

  function getRealMap() {
    return state ? state.realMapInterval || null : null;
  }

  function setRealMap(v) {
    if (!state) return null;
    state.realMapInterval = v || null;
    return state.realMapInterval;
  }

  function subscribe(fn) {
    if (typeof fn !== "function") return () => {};
    subscribers.push(fn);
    return () => {
      const i = subscribers.indexOf(fn);
      if (i >= 0) subscribers.splice(i, 1);
    };
  }

  global.AsmLensSelection = {
    install, get, set, clear,
    getLinked, setLinked,
    getRealMap, setRealMap,
    subscribe,
  };
})(window);
