/**
 * AsmLens frontend utilities (pure functions, no state).
 * Loaded before app.js; exposed as window.AsmLensUtil.
 */
(function (global) {
  function fmt(n) {
    return Number(n).toLocaleString("zh-CN");
  }

  function formatBpPerPx(span, widthPx) {
    const w = Math.max(1, widthPx || 1);
    const bpp = span / w;
    if (bpp >= 1000) return `${(bpp / 1000).toFixed(1)} kb/px`;
    if (bpp >= 10) return `${bpp.toFixed(0)} bp/px`;
    return `${bpp.toFixed(1)} bp/px`;
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeXml(s) {
    return escapeHtml(s);
  }

  function fmtBytes(n) {
    const v = Number(n) || 0;
    if (v < 1024) return `${v} B`;
    if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
    if (v < 1024 * 1024 * 1024) return `${(v / (1024 * 1024)).toFixed(1)} MB`;
    return `${(v / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  global.AsmLensUtil = { fmt, formatBpPerPx, escapeHtml, escapeXml, fmtBytes };
})(window);
