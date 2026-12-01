/**
 * AsmLens frontend API client: thin JSON wrapper around fetch().
 * All backend calls should go through here so error handling stays in one place.
 */
(function (global) {
  async function json(path, options) {
    const res = await fetch(path, options);
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    return res.json();
  }

  async function text(path, options) {
    const res = await fetch(path, options);
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    return res.text();
  }

  global.AsmLensApi = { json, text };
})(window);
