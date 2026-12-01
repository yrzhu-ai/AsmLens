/**
 * AsmLens circular genome view (Circos-style): arc math, ring configuration,
 * the SVG painter with ribbons/ideogram/data rings/labels, zoom-pan bindings,
 * and the linear⇄circular toggle. SVG export stays in the overview export path.
 */
(function (global) {
  /** Dependencies injected by app.js — see install() for the key list. */
  let d = {};

  function $(id) {
    return document.getElementById(id);
  }

  function status(msg) {
    const el = document.getElementById("status");
    if (el) el.textContent = msg || "";
  }

  function escapeHtml(s) {
    return global.AsmLensUtil.escapeHtml(s);
  }

  /**
   * Wire the circular view to app.js / overview.js internals.
   *
   * @param {object} deps
   *   state                  global state object
   *   api                    JSON request wrapper
   *   overviewVisibleChroms  chromosomes shown in the overview (order + filter)
   *   loadGapsForChrom       gap track loader
   *   ensureSyntenyLinks     shared synteny link list (overview.js)
   *   drawChromOverview      redraw the linear overview when toggling back
   *   saveBlobAs             download / save-file helper (SVG export button)
   */
  function install(deps) {
    d = deps || {};
  }

  function circosArcMap(chroms, gapRad) {
    const total = chroms.reduce((s, c) => s + (c.length || 1), 0) || 1;
    const usable = Math.PI * 2 - gapRad * chroms.length;
    let a = -Math.PI / 2;
    const map = new Map();
    chroms.forEach((c, i) => {
      const span = ((c.length || 1) / total) * usable;
      map.set(c.id, { a0: a, a1: a + span, span, chrom: c, color: CIRCOS_COLORS[i % CIRCOS_COLORS.length] });
      a += span + gapRad;
    });
    return map;
  }

  async function circosFetchTrack(trackId, chrom, len) {
    if (!trackId) return [];
    try {
      const data = await d.api(`/api/tracks/${encodeURIComponent(trackId)}?chrom=${encodeURIComponent(chrom)}&start=0&end=${len}&limit=4000`);
      return data.features || [];
    } catch (_e) {
      return [];
    }
  }

  async function circosCoverage() {
    if (d.state.circosCov) return d.state.circosCov;
    let tracks = {};
    try {
      const data = await d.api("/api/circos?genome=query&level=10000");
      tracks = data.tracks || {};
    } catch (_e) { tracks = {}; }
    if (!Object.keys(tracks).length) {
      // fallback: build series straight from the coverage bedGraph tracks
      const metas = d.state.project?.tracks || [];
      const wanted = { cov_all: "query_coverage", cov_hifi: "query_coverage_hifi", cov_ont: "query_coverage_ont" };
      for (const [key, tid] of Object.entries(wanted)) {
        if (!metas.some((t) => t.id === tid)) continue;
        const series = {};
        for (const c of chromListOf("query")) {
          try {
            const res = await d.api(`/api/tracks/${encodeURIComponent(tid)}?chrom=${encodeURIComponent(c.id)}&start=0&end=${c.length}&limit=5000`);
            const feats = res.features || [];
            if (!feats.length) continue;
            const step = Math.max(1, Math.floor(feats.length / 600));
            series[c.id] = { values: feats.filter((_f, i) => i % step === 0).map((f) => f.value || 0) };
          } catch (_e) { /* skip chrom */ }
        }
        if (Object.keys(series).length) tracks[tid] = series;
      }
    }
    d.state.circosCov = tracks;
    return d.state.circosCov;
  }

  function circosView() {
    if (!d.state.circosView) d.state.circosView = { scale: 1, tx: 0, ty: 0 };
    return d.state.circosView;
  }

  function resetCircosView() {
    d.state.circosView = { scale: 1, tx: 0, ty: 0 };
    drawCircos().catch(() => {});
  }

  function circosRingKey() {
    return `asmlens.circosRings.${d.state.project?.name || "project"}`;
  }

  function circosRings() {
    if (d.state.circosRings) return d.state.circosRings;
    let saved = null;
    try { saved = window.AsmLensStorage.get(circosRingKey(), null); } catch (_e) {}
    const valid = Array.isArray(saved) && saved.some((r) => r && r.key === "cov_all");
    d.state.circosRings = valid ? saved : CIRCOS_RING_DEFAULTS.map((r) => ({ ...r }));
    return d.state.circosRings;
  }

  function saveCircosRings() {
    try { window.AsmLensStorage.set(circosRingKey(), circosRings()); } catch (_e) {}
  }

  function renderCircosPanel() {
    const host = $("circosPanel");
    if (!host) return;
    const rows = circosRings();
    host.innerHTML = `<h3>环配置（外 → 内）</h3>
      <label class="ring-radius">直径 <input type="range" id="circosRadius" min="0.55" max="1.05" step="0.01" value="${d.state.circosRadius || 1}"></label>` + rows.map((r, i) => `
      <div class="ring-row" data-i="${i}">
        <label title="${r.ph ? "需要额外注释数据（GFF/VCF），暂留空环" : ""}">
          <input type="checkbox" data-ring-on ${r.on ? "checked" : ""}>
          <span class="${r.ph ? "ph" : ""}">${escapeHtml(r.label)}</span>
        </label>
        <input type="color" data-ring-color value="${r.color}">
        <button type="button" data-ring-up title="上移">↑</button>
        <button type="button" data-ring-down title="下移">↓</button>
      </div>`).join("");
    const radiusEl = host.querySelector("#circosRadius");
    if (radiusEl) {
      radiusEl.addEventListener("input", (ev) => {
        d.state.circosRadius = Number(ev.target.value) || 1;
        drawCircos().catch(() => {});
      });
    }
    host.querySelectorAll(".ring-row").forEach((rowEl, i) => {
      const r = rows[i];
      rowEl.querySelector("[data-ring-on]").addEventListener("change", (ev) => {
        r.on = ev.target.checked; saveCircosRings();
        drawCircos().catch(() => {});
      });
      rowEl.querySelector("[data-ring-color]").addEventListener("input", (ev) => {
        r.color = ev.target.value; saveCircosRings();
        drawCircos().catch(() => {});
      });
      rowEl.querySelector("[data-ring-up]").addEventListener("click", () => {
        if (i > 0) { rows.splice(i - 1, 0, rows.splice(i, 1)[0]); saveCircosRings(); renderCircosPanel(); drawCircos().catch(() => {}); }
      });
      rowEl.querySelector("[data-ring-down]").addEventListener("click", () => {
        if (i < rows.length - 1) { rows.splice(i + 1, 0, rows.splice(i, 1)[0]); saveCircosRings(); renderCircosPanel(); drawCircos().catch(() => {}); }
      });
    });
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  }

  function arcPath(cx, cy, r, a0, a1) {
    const x0 = cx + Math.cos(a0) * r;
    const y0 = cy + Math.sin(a0) * r;
    const x1 = cx + Math.cos(a1) * r;
    const y1 = cy + Math.sin(a1) * r;
    const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
    return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }

  function barQuad(cx, cy, base, h, a0, a1) {
    const r1 = base, r2 = base - h;
    const p1 = [cx + Math.cos(a0) * r1, cy + Math.sin(a0) * r1];
    const p2 = [cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1];
    const p3 = [cx + Math.cos(a1) * r2, cy + Math.sin(a1) * r2];
    const p4 = [cx + Math.cos(a0) * r2, cy + Math.sin(a0) * r2];
    return `M ${p1[0].toFixed(2)} ${p1[1].toFixed(2)} L ${p2[0].toFixed(2)} ${p2[1].toFixed(2)} `
      + `L ${p3[0].toFixed(2)} ${p3[1].toFixed(2)} L ${p4[0].toFixed(2)} ${p4[1].toFixed(2)} Z`;
  }

  function ringWedgePath(cx, cy, rOuter, rInner, a0, a1) {
    return `${arcPath(cx, cy, rInner, a0, a1)} L ${(cx + Math.cos(a1) * rOuter).toFixed(2)} ${(cy + Math.sin(a1) * rOuter).toFixed(2)} `
      + `A ${rOuter.toFixed(2)} ${rOuter.toFixed(2)} 0 0 0 ${(cx + Math.cos(a0) * rOuter).toFixed(2)} ${(cy + Math.sin(a0) * rOuter).toFixed(2)} Z`;
  }

  async function drawCircos() {
    const svg = $("circosSvg");
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const W = Math.max(320, Math.round(rect.width));
    const H = Math.max(320, Math.round(rect.height));
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.appendChild(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#ffffff" }));

    const qChroms = d.overviewVisibleChroms("query");
    const rChroms = d.overviewVisibleChroms("ref");
    if (!qChroms.length || !rChroms.length) return;
    const cx = W / 2, cy = H / 2;
    const radiusScale = d.state.circosRadius || 1;
    const R = Math.min(W, H) * 0.36 * radiusScale;
    const ringW = R * 0.045;
    const view = circosView();
    const zoomGroup = svgEl("g", { transform: `translate(${view.tx} ${view.ty}) scale(${view.scale})` });
    svg.appendChild(zoomGroup);

    const qMap = circosArcMap(qChroms, 0.012);
    const rMap = circosArcMap(rChroms, 0.012);
    const palette = ["#3f6f9e", "#6f9a4f", "#c07f43", "#7d5fa0", "#a85a5a", "#3f8f8f", "#b09a3f", "#5f7b90"];

    // ---- ribbons (behind rings) ----
    if ($("circosRibbon")?.checked !== false) {
      let links = [];
      try { links = await d.ensureSyntenyLinks(); } catch (_e) { links = []; }
      const rr = R * 0.70;
      links.forEach((L) => {
        const qa = qMap.get(L.qChrom);
        const ra = rMap.get(L.rChrom);
        if (!qa || !ra) return;
        const q0 = qa.a0 + (L.qStart / qa.chrom.length) * qa.span;
        const q1 = qa.a0 + (L.qEnd / qa.chrom.length) * qa.span;
        const r0 = ra.a0 + (L.rStart / ra.chrom.length) * ra.span;
        const r1 = ra.a0 + (L.rEnd / ra.chrom.length) * ra.span;
        const p0 = [cx + Math.cos(q0) * rr, cy + Math.sin(q0) * rr];
        const p1 = [cx + Math.cos(q1) * rr, cy + Math.sin(q1) * rr];
        const p2 = [cx + Math.cos(r1) * rr, cy + Math.sin(r1) * rr];
        const p3 = [cx + Math.cos(r0) * rr, cy + Math.sin(r0) * rr];
        const ribbonD = `M ${p0[0].toFixed(1)} ${p0[1].toFixed(1)} A ${rr.toFixed(1)} ${rr.toFixed(1)} 0 0 1 ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} `
          + `Q ${cx} ${cy} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)} A ${rr.toFixed(1)} ${rr.toFixed(1)} 0 0 0 ${p3[0].toFixed(1)} ${p3[1].toFixed(1)} `
          + `Q ${cx} ${cy} ${p0[0].toFixed(1)} ${p0[1].toFixed(1)} Z`;
        zoomGroup.appendChild(svgEl("path", {
          d: ribbonD, fill: L.qChrom === L.rChrom ? "rgba(63,111,158,0.16)" : "rgba(192,127,67,0.20)",
          stroke: "none",
        }));
      });
    }

    // ---- ideogram ----
    qMap.forEach((seg, id) => {
      const color = palette[qChroms.findIndex((c) => c.id === id) % palette.length];
      zoomGroup.appendChild(svgEl("path", {
        d: arcPath(cx, cy, R, seg.a0, seg.a1),
        fill: "none", stroke: color, "stroke-width": ringW, "stroke-linecap": "butt",
      }));
      const len = seg.chrom.length;
      for (let bp = 0; bp <= len; bp += 5_000_000) {
        const a = seg.a0 + (bp / len) * seg.span;
        const major = (bp % 20_000_000) === 0;
        const r1 = R + ringW * (major ? 1.7 : 1.0);
        zoomGroup.appendChild(svgEl("line", {
          x1: (cx + Math.cos(a) * R).toFixed(2), y1: (cy + Math.sin(a) * R).toFixed(2),
          x2: (cx + Math.cos(a) * r1).toFixed(2), y2: (cy + Math.sin(a) * r1).toFixed(2),
          stroke: major ? "#5b6672" : "#aab6c0", "stroke-width": major ? 1.6 : 1,
        }));
        if (major && len > 8_000_000) {
          zoomGroup.appendChild(svgEl("text", {
            x: (cx + Math.cos(a) * (R + ringW * 2.4)).toFixed(2),
            y: (cy + Math.sin(a) * (R + ringW * 2.4)).toFixed(2),
            "text-anchor": "middle", "dominant-baseline": "middle",
            "font-size": 12, fill: "#66727c", "font-family": "sans-serif",
          })).textContent = `${bp / 1e6} Mb`;
        }
      }
    });

    // reference ring
    rMap.forEach((seg) => {
      zoomGroup.appendChild(svgEl("path", {
        d: arcPath(cx, cy, R * 0.56, seg.a0, seg.a1),
        fill: "none", stroke: "#d3dbe2", "stroke-width": ringW * 0.55,
      }));
    });

    // ---- data rings ----
    const tracks = d.state.project?.tracks || [];
    const zeroTr = tracks.find((t) => t.id === "query_zero_coverage" || t.kind === "ZERO_Q");
    const lowTr = tracks.find((t) => t.id === "query_low_coverage" || t.kind === "LOW_Q");
    const craqTrs = tracks.filter((t) => ["CRE", "CSE", "CRH", "CSH", "CRAQ_LOWCOV"].includes(String(t.kind || "").toUpperCase()));
    const dataByChrom = new Map();
    for (const c of qChroms) {
      const gaps = (await d.loadGapsForChrom(c.id, "query")) || [];
      const zero = await circosFetchTrack(zeroTr?.id, c.id, c.length);
      const low = await circosFetchTrack(lowTr?.id, c.id, c.length);
      let craq = [];
      for (const t of craqTrs) craq = craq.concat(await circosFetchTrack(t.id, c.id, c.length));
      dataByChrom.set(c.id, { gaps, zero, low, craq });
    }
    const covData = await circosCoverage();
    const BINS = 240;
    const rings = circosRings().filter((r) => r.on !== false);
    const stepR = R * 0.115;
    rings.forEach((ring, idx) => {
      const base = R * 0.94 - idx * stepR;
      if (base < R * 0.15) return;
      const maxH = stepR * 0.62;
      if (String(ring.key).startsWith("cov_")) {
        const tid = ring.key === "cov_hifi" ? "query_coverage_hifi"
          : ring.key === "cov_ont" ? "query_coverage_ont" : "query_coverage";
        const seriesAll = covData[tid] || {};
        let ringD = "";
        qMap.forEach((seg) => {
          const series = seriesAll[seg.chrom.id];
          if (!series || !series.values || !series.values.length) return;
          const vals = (series.values || []).map((v) => {
            const n = Number(v);
            return Number.isFinite(n) ? n : 0;
          });
          const sorted = Array.from(vals).sort((a, b) => a - b);
          const p98 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.98))] || 1;
          const vmax = Math.max(1, p98);
          const n = vals.length;
          const stepA = seg.span / n;
          for (let i = 0; i < n; i += 1) {
            const h = (vals[i] / vmax) * maxH;
            const hh = Math.min(maxH, Math.max(0.8, h));
            const a0 = seg.a0 + i * stepA;
            const a1 = a0 + stepA * 0.85;
            ringD += barQuad(cx, cy, base, hh, a0, a1);
          }
        });
        zoomGroup.appendChild(svgEl("path", {
          d: ringD, fill: ring.color, stroke: "none", "fill-opacity": 0.9,
        }));
      } else if (["gap", "zero", "low", "craq"].includes(ring.key)) {
        qMap.forEach((seg) => {
          const list = dataByChrom.get(seg.chrom.id)?.[ring.key] || [];
          if (!list.length) return;
          const arr = new Array(BINS).fill(0);
          list.forEach((f) => {
            const b0 = Math.min(BINS - 1, Math.floor(((f.start || 0) / seg.chrom.length) * BINS));
            const b1 = Math.min(BINS - 1, Math.floor(((f.end || f.start || 0) / seg.chrom.length) * BINS));
            for (let b = b0; b <= b1; b += 1) arr[b] += 1;
          });
          const max = Math.max(1, ...arr);
          for (let i = 0; i < BINS; i += 1) {
            if (!arr[i]) continue;
            const h = Math.max(2, (arr[i] / max) * maxH);
            const a0 = seg.a0 + (i / BINS) * seg.span;
            const a1 = seg.a0 + ((i + 1) / BINS) * seg.span;
            zoomGroup.appendChild(svgEl("path", {
              d: ringWedgePath(cx, cy, base, base - h, a0, a1),
              fill: ring.color, stroke: "none", "shape-rendering": "crispEdges",
            }));
          }
        });
      } else {
        qMap.forEach((seg) => {
          zoomGroup.appendChild(svgEl("path", {
            d: arcPath(cx, cy, base, seg.a0, seg.a1),
            fill: "none", stroke: ring.color, "stroke-width": 2,
            "stroke-dasharray": "5 7", opacity: 0.5,
          }));
        });
      }
    });

    // ---- chromosome labels (upright on both sides) ----
    qMap.forEach((seg, id) => {
      const mid = (seg.a0 + seg.a1) / 2;
      const lr = R + ringW * 3.2;
      const x = cx + Math.cos(mid) * lr;
      const y = cy + Math.sin(mid) * lr;
      let rot = (Math.cos(mid) >= 0) ? (mid + Math.PI / 2) : (mid - Math.PI / 2);
      rot = (rot * 180) / Math.PI;
      if (rot > 90 || rot < -90) rot += 180;
      const text = svgEl("text", {
        x: x.toFixed(2), y: y.toFixed(2),
        "text-anchor": "middle", "dominant-baseline": "middle",
        "font-size": 15, "font-weight": 600, fill: "#22303c",
        "font-family": "sans-serif",
        transform: `rotate(${rot.toFixed(1)} ${x.toFixed(2)} ${y.toFixed(2)})`,
      });
      text.textContent = id;
      zoomGroup.appendChild(text);
    });

    // ---- fixed legend ----
    const legend = svgEl("g", { transform: "translate(10 10)" });
    svg.appendChild(legend);
    const items = [["染色体", "#c9d2da"], ...rings.map((r) => [r.label, r.color]), ["共线", "rgba(63,111,158,0.5)"]];
    items.forEach(([name, color], i) => {
      const y = i * 20;
      legend.appendChild(svgEl("rect", { x: 0, y, width: 12, height: 12, fill: color, stroke: "#cfd6dc", "stroke-width": 0.5 }));
      const t = svgEl("text", { x: 18, y: y + 10, "font-size": 12, fill: "#33414d", "font-family": "sans-serif" });
      t.textContent = name;
      legend.appendChild(t);
    });
  }

  function openCircos() {
    d.state.ovMode = d.state.ovMode === "circos" ? "linear" : "circos";
    const wrap = $("circosWrap");
    const host = $("overviewPageHost");
    const ov = $("chromOverview");
    const btn = $("btnOvpMode");
    if (d.state.ovMode === "circos") {
      if (wrap) wrap.hidden = false;
      if (host) host.style.display = "none";
      renderCircosPanel();
      if (ov) ov.style.display = "none";
      if (btn) btn.textContent = "切换线性图";
      drawCircos().catch((err) => status(`环形图错误：${err && err.message ? err.message : err}`));
    } else {
      if (wrap) wrap.hidden = true;
      if (host) host.style.display = "";
      if (ov) ov.style.display = "";
      if (btn) btn.textContent = "切换环形图";
      d.drawChromOverview();
    }
  }

  const CIRCOS_COLORS = ["#5b8db8", "#7aa874", "#c78f5d", "#9a7fb5", "#b96b6b",
    "#4f9d9d", "#c2a35a", "#7b8fa3", "#a47fa0", "#6f9e6a"];

  const CIRCOS_RING_DEFAULTS = [
    { key: "cov_all", label: "覆盖（全部）", color: "#4f7fa8", on: true },
    { key: "cov_hifi", label: "覆盖（HiFi）", color: "#2f6f9e", on: true },
    { key: "cov_ont", label: "覆盖（ONT）", color: "#6f9a4f", on: true },
    { key: "gc", label: "GC 含量", color: "#6b8e23", on: false, ph: true },
    { key: "gene", label: "基因密度", color: "#c58b52", on: false, ph: true },
    { key: "te", label: "TE 密度", color: "#a0522d", on: false, ph: true },
    { key: "snp", label: "SNP 密度", color: "#8e6bb0", on: false, ph: true },
    { key: "gap", label: "Gap", color: "#32414d", on: true },
    { key: "zero", label: "零覆盖", color: "#c0392b", on: true },
    { key: "low", label: "低覆盖", color: "#d68910", on: true },
    { key: "craq", label: "CRAQ", color: "#8e6bb0", on: true },
    { key: "syn", label: "SyRI 变异", color: "#7d5fa0", on: false },
  ];

  const SVG_NS = "http://www.w3.org/2000/svg";

  /** Zoom / pan / reset on the circos SVG, then the toolbar bindings. */
  function bindCircosInteract() {
    const svg = $("circosSvg");
    if (!svg) return;
    let pan = null;
    svg.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const view = circosView();
      const rect = svg.getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      const k = ev.deltaY < 0 ? 1.12 : 1 / 1.12;
      const ns = Math.min(6, Math.max(0.5, view.scale * k));
      const wx = (sx - rect.width / 2 - view.tx) / view.scale;
      const wy = (sy - rect.height / 2 - view.ty) / view.scale;
      view.tx = sx - rect.width / 2 - wx * ns;
      view.ty = sy - rect.height / 2 - wy * ns;
      view.scale = ns;
      drawCircos().catch(() => {});
    }, { passive: false });
    svg.addEventListener("pointerdown", (ev) => {
      pan = { x: ev.clientX, y: ev.clientY, tx: circosView().tx, ty: circosView().ty };
      svg.setPointerCapture(ev.pointerId);
    });
    svg.addEventListener("pointermove", (ev) => {
      if (!pan) return;
      const view = circosView();
      view.tx = pan.tx + (ev.clientX - pan.x);
      view.ty = pan.ty + (ev.clientY - pan.y);
      drawCircos().catch(() => {});
    });
    svg.addEventListener("pointerup", () => { pan = null; });
    svg.addEventListener("dblclick", resetCircosView);
  }

  /** Toolbar + panel bindings (moved verbatim from app.js). */
  function bindCircosToolbar() {
    $("btnOvpMode")?.addEventListener("click", openCircos);
    $("btnCircosPng")?.addEventListener("click", async () => {
      const svg = $("circosSvg");
      if (!svg) return;
      const clone = svg.cloneNode(true);
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const text = new XMLSerializer().serializeToString(clone);
      const name = await d.saveBlobAs(
        new Blob([text], { type: "image/svg+xml;charset=utf-8" }),
        `asmlens_circos_${d.state.project?.name || "genome"}.svg`, "image/svg+xml",
      );
      status(`已导出环形图 SVG → ${name}`);
    });
    $("circosRibbon")?.addEventListener("change", () => drawCircos());
    $("circosMarks")?.addEventListener("change", () => drawCircos());
  }

  bindCircosInteract();
  bindCircosToolbar();

  global.AsmLensCircos = {
    install,
    drawCircos,
    openCircos,
    renderCircosPanel,
    resetCircosView,
    circosView,
    CIRCOS_RING_DEFAULTS,
  };
})(window);
