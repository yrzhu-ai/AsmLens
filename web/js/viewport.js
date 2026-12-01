/**
 * AsmLens viewport: the single place that owns chrom/start/end/genome.
 *
 * Modules should read it via AsmLensViewport.get() and convert coordinates via
 * toPx()/toBp(); navigation goes through set(). Subscribers are notified once per
 * change so renderers do not have to call each other.
 */
(function (global) {
  let state = null;
  const subscribers = [];

  function install(opts) {
    state = opts && opts.state ? opts.state : null;
  }

  function get() {
    if (!state) return { chrom: null, start: 0, end: 0, genome: "query" };
    return {
      chrom: state.chrom || null,
      start: Number(state.start) || 0,
      end: Number(state.end) || 0,
      genome: state.genome || "query",
    };
  }

  function span() {
    const v = get();
    return Math.max(1, v.end - v.start);
  }

  function notify() {
    const v = get();
    subscribers.slice().forEach((fn) => {
      try { fn(v); } catch (e) { console.warn("viewport subscriber", e); }
    });
  }

  /**
   * Update the viewport. start/end are clamped only when a `length` is supplied.
   * Returns the resulting viewport.
   */
  function set(next, opts) {
    if (!state) return get();
    const cur = get();
    const chrom = next.chrom != null ? next.chrom : cur.chrom;
    const genome = next.genome != null ? next.genome : cur.genome;
    const length = opts && Number.isFinite(opts.length) ? opts.length : null;

    let start = next.start != null ? Number(next.start) : cur.start;
    let end = next.end != null ? Number(next.end) : cur.end;
    if (!Number.isFinite(start)) start = 0;
    if (!Number.isFinite(end)) end = start + 1;

    start = Math.max(0, Math.floor(start));
    end = Math.ceil(end);
    if (length != null && length > 0) {
      end = Math.min(length, end);
      if (end - start < 50) end = Math.min(length, start + 50);
    }
    if (end <= start) end = start + 1;

    const changed = chrom !== cur.chrom || genome !== cur.genome
      || start !== cur.start || end !== cur.end;

    state.chrom = chrom;
    state.genome = genome;
    state.start = start;
    state.end = end;

    if (changed) notify();
    return get();
  }

  function toPx(bp, widthPx) {
    const v = get();
    const s = Math.max(1, v.end - v.start);
    return ((bp - v.start) / s) * widthPx;
  }

  function toBp(px, widthPx) {
    const v = get();
    const s = Math.max(1, v.end - v.start);
    return v.start + (px / Math.max(1, widthPx)) * s;
  }

  function subscribe(fn) {
    if (typeof fn !== "function") return () => {};
    subscribers.push(fn);
    return () => {
      const i = subscribers.indexOf(fn);
      if (i >= 0) subscribers.splice(i, 1);
    };
  }

  global.AsmLensViewport = { install, get, set, span, toPx, toBp, subscribe };
})(window);
