/**
 * AsmLens coverage layer: reads coverage peaks, per-type read ribbons / density,
 * problem flags, SNP line, the coverage toolbar, and the assembly/reference
 * dual-pane view (with its two splitters and the real-map overlay).
 *
 * Theme data (READ_TYPE_STYLE) and app.js helpers are injected via install(deps).
 */
(function (global) {
  /** Dependencies injected by app.js — see install() for the key list. */
  let d = {};

  // Selection/link accessors: route reads through the service (same object as state).
  function sel() {
    return global.AsmLensSelection ? global.AsmLensSelection.get() : d.state["selection"];
  }
  function linked() {
    return global.AsmLensSelection ? global.AsmLensSelection.getLinked() : d.state["linkedRef"];
  }
  function realMapInterval() {
    return global.AsmLensSelection ? global.AsmLensSelection.getRealMap() : d.state["realMapInterval"];
  }


  function $(id) {
    return document.getElementById(id);
  }

  function fmt(n) {
    return global.AsmLensUtil.fmt(n);
  }

  function formatBpPerPx(span, widthPx) {
    return global.AsmLensUtil.formatBpPerPx(span, widthPx);
  }

  function escapeHtml(s) {
    return global.AsmLensUtil.escapeHtml(s);
  }

  /** Drop the padded caches (loadProject calls this). */
  function clearCaches() {
    trackFeatureCache.clear();
    readCache.clear();
  }

  /**
   * Wire the coverage layer to app.js internals.
   *
   * @param {object} deps
   *   state                 global state object
   *   api                   JSON request wrapper
   *   flagColors            FLAG_COLORS map (problem band colors)
   *   readTypeStyles        READ_TYPE_STYLE map (mutated by applyTheme)
   *   trackGenome           track → genome
   *   isCoverageTrackMeta   coverage track predicate
   *   buildOverlayFeatures  problem overlays for the current view
   *   bindTrackInteract     canvas interaction binding (tracks.js wrapper)
   *   loadRealMap           real alignment mapping for the selected interval
   *   renderAll             full redraw
   *   scheduleRender        debounced redraw
   *   viewLocusFor          viewport window per genome (linked when paired)
   *   pairedChrom           chromosome name on the peer genome
   *   chromLengthOf         chromosome length per genome
   */
  function install(deps) {
    d = deps || {};
  }

  function appendCoverageToolbar(host) {
    const avail = availableReadTypes();
    const bar = document.createElement("div");
    bar.className = "cov-toolbar";
    const chosen = selectedCovTypes();
    const chips = avail.map((t) => {
      const st = readTypeStyle(t);
      const on = chosen.includes(t);
      return `<button type="button" class="cov-chip${on ? " is-on" : ""}"`
        + ` data-type="${escapeHtml(t)}"><i style="background:${st.color}"></i>${escapeHtml(st.label)}</button>`;
    }).join("");
    const wins = [[50000, "50 kb"], [100000, "100 kb"], [500000, "500 kb"], [1000000, "1 Mb"]];
    bar.innerHTML = `<span class="cov-lab">覆盖</span>${chips}`
      + `<label class="cov-snp"><input type="checkbox" id="covLog"${d.state.covLog ? " checked" : ""}> 峰图对数</label>`
      + `<label class="cov-snp" title="密度模式：reads 全部叠加为半透明层，重叠越多颜色越深；关闭时为分层条带"><input type="checkbox" id="readDensity"${d.state.readDensity ? " checked" : ""}> 密度</label>`
      + `<label class="cov-snp" title="每层显示的行数；行数越多画布越高（最多 200）">条带 `
      + `<input id="laneRows" type="range" min="2" max="200" step="1" value="${d.state.laneRows || 8}"> `
      + `<input id="laneRowsNum" type="number" min="2" max="200" step="1" value="${d.state.laneRows || 8}" class="lane-num"> 行</label>`
      + `<span class="cov-sep"></span>`
      + `<label class="cov-snp"><input type="checkbox" id="snpOverlay"${d.state.snpOverlay ? " checked" : ""}> SNP 折线</label>`
      + `<label class="cov-snp"><input type="checkbox" id="realMap"` + (d.state.realMap ? " checked" : "") + `> 真实映射框</label>`
      + `<select id="snpWindow" title="SNP 统计窗口">`
      + wins.map(([v, l]) => `<option value="${v}"${v === d.state.snpWindow ? " selected" : ""}>${l}</option>`).join("")
      + `</select>`
      + `<label class="cov-snp"><input type="checkbox" id="snpLog"${d.state.snpLog ? " checked" : ""}> 对数</label>`
      + `<button type="button" id="covExport" class="linkish">导出图片…</button>`
      + `<span id="realMapInfo" class="muted"></span>`;
    bar.querySelectorAll(".cov-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.dataset.type;
        const cur = new Set(selectedCovTypes());
        if (cur.has(t) && cur.size > 1) cur.delete(t);
        else cur.add(t);
        d.state.covTypes = [...cur];
        saveCovPrefs();
        d.renderAll();
      });
    });
    const realMapEl = bar.querySelector("#realMap");
    if (realMapEl) {
      realMapEl.addEventListener("change", () => {
        d.state.realMap = realMapEl.checked;
        saveCovPrefs();
        d.loadRealMap();
      });
    }
    const covExportEl = bar.querySelector("#covExport");
    if (covExportEl) {
      covExportEl.addEventListener("click", () => $("btnExport")?.click());
    }
    const covLogEl = bar.querySelector("#covLog");
    if (covLogEl) {
      covLogEl.addEventListener("change", () => {
        d.state.covLog = covLogEl.checked;
        saveCovPrefs();
        d.renderAll();
      });
    }
    const laneRowsEl = bar.querySelector("#laneRows");
    const densEl = bar.querySelector("#readDensity");
    if (densEl) {
      densEl.addEventListener("change", () => {
        d.state.readDensity = densEl.checked;
        saveCovPrefs();
        d.renderAll();
      });
    }
    const laneNumEl = bar.querySelector("#laneRowsNum");
    const setRows = (value) => {
      const n = Math.max(2, Math.min(200, parseInt(value, 10) || 8));
      d.state.laneRows = n;
      if (laneRowsEl) laneRowsEl.value = String(n);
      if (laneNumEl) laneNumEl.value = String(n);
      saveCovPrefs();
      d.scheduleRender(150);
    };
    if (laneRowsEl) laneRowsEl.addEventListener("input", () => setRows(laneRowsEl.value));
    if (laneNumEl) laneNumEl.addEventListener("change", () => setRows(laneNumEl.value));
    const snpEl = bar.querySelector("#snpOverlay");
    if (snpEl) {
      snpEl.addEventListener("change", () => {
        d.state.snpOverlay = snpEl.checked;
        saveCovPrefs();
        d.renderAll();
      });
    }
    const winEl = bar.querySelector("#snpWindow");
    if (winEl) {
      winEl.addEventListener("change", () => {
        d.state.snpWindow = parseInt(winEl.value, 10) || 100000;
        saveCovPrefs();
        d.renderAll();
      });
    }
    const logEl = bar.querySelector("#snpLog");
    if (logEl) {
      logEl.addEventListener("change", () => {
        d.state.snpLog = logEl.checked;
        saveCovPrefs();
        d.renderAll();
      });
    }
    host.appendChild(bar);
  }

  function saveCovPrefs() {
    try {
      window.AsmLensStorage.set("asmlens.covPrefs", {
        types: d.state.covTypes,
        snp: d.state.snpOverlay,
        window: d.state.snpWindow,
        log: d.state.snpLog,
        covLog: d.state.covLog,
        laneRows: d.state.laneRows,
        readDensity: d.state.readDensity,
        share: d.state.paneShare,
        realMap: d.state.realMap,
      });
    } catch (_) { /* ignore */ }
  }

  function findCoverageTrack(genome) {
    for (const t of selectedCovTypes()) {
      const tr = findCoverageTrackByType(genome, t);
      if (tr) return tr;
    }
    return (d.state.project.tracks || []).find(
      (tr) => d.trackGenome(tr) === genome && d.isCoverageTrackMeta(tr)
    ) || null;
  }

  function paintRegion(ctx, f, x1, x2, height, fill, isGap, loc) {
    const chrom = loc?.chrom || d.state.chrom;
    const locG = loc?.genome || d.state.genome;
    const selG = sel()?.sourceGenome || d.state.genome;
    const sel = sel()
      && sel().chrom === chrom
      && selG === locG
      && f.start === sel().start0
      && f.end === sel().end;
    const hov = d.state.hover
      && d.state.hover.chrom === chrom
      && f.start === d.state.hover.start
      && f.end === d.state.hover.end;
    const y = isGap ? 4 : 6;
    const bh = isGap ? height - 8 : height - 12;
    ctx.fillStyle = fill;
    ctx.globalAlpha = hov ? 1 : 0.88;
    ctx.fillRect(x1, y, Math.max(2, x2 - x1), bh);
    if (hov) {
      ctx.strokeStyle = d.flagColors.hover;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x1 - 1, y - 1, Math.max(2, x2 - x1) + 2, bh + 2);
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = d.flagColors.hover;
      ctx.fillRect(x1, 0, Math.max(2, x2 - x1), height);
      ctx.globalAlpha = 1;
    }
    if (sel) {
      ctx.strokeStyle = d.flagColors.select;
      ctx.lineWidth = 2;
      ctx.strokeRect(x1, y, Math.max(2, x2 - x1), bh);
      ctx.lineWidth = 1;
    }
    ctx.globalAlpha = 1;
  }

  function drawDensityTrack(ctx, feats, w, height, span, color, loc, label) {
    const start = loc ? loc.start : d.state.start;
    const plotH = Math.max(20, height - 16);
    ctx.fillStyle = "#fbfcfd";
    ctx.fillRect(0, 0, w, height);
    ctx.strokeStyle = "#e3e9ee";
    ctx.beginPath();
    ctx.moveTo(0, plotH + 0.5);
    ctx.lineTo(w, plotH + 0.5);
    ctx.stroke();
    let vmax = 0;
    feats.forEach((f) => { vmax = Math.max(vmax, f.value || 0); });
    vmax = Math.max(vmax, 1);
    ctx.fillStyle = color || "#6d4c41";
    feats.forEach((f) => {
      const x1 = ((f.start - start) / span) * w;
      const x2 = ((f.end - start) / span) * w;
      if (x2 < 0 || x1 > w) return;
      const bh = Math.max(1, ((f.value || 0) / vmax) * (plotH - 4));
      ctx.globalAlpha = 0.75;
      ctx.fillRect(x1, plotH - bh, Math.max(1, x2 - x1), bh);
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#5c6b7a";
    ctx.font = "10px sans-serif";
    ctx.fillText(label || "TE 覆盖比例（每窗口）", 6, 12);
    return {
      features: feats,
      overlays: [],
      type: "bedgraph",
      vmax,
      color,
      plotH,
      bandH: 0,
      readsH: 0,
      density: true,
      densityLabel: label || "TE 覆盖比例（每窗口）",
      locus: loc,
    };
  }

  function availableReadTypes() {
    const seen = new Set();
    (d.state.project?.tracks || []).forEach((tr) => {
      const rt = tr && tr.read_type;
      if (rt && rt !== "all" && String(tr.kind || "").startsWith("COV")) seen.add(rt);
    });
    const ordered = READ_TYPE_ORDER.filter((t) => seen.has(t));
    return ordered.concat([...seen].filter((t) => !READ_TYPE_ORDER.includes(t)));
  }

  function selectedCovTypes() {
    const avail = availableReadTypes();
    if (!avail.length) return [];
    const picked = (d.state.covTypes || []).filter((t) => avail.includes(t));
    if (picked.length) return picked;
    return [avail.includes("hifi") ? "hifi" : avail[0]];
  }

  function readTypeStyle(t) {
    return d.readTypeStyles[t] || { label: String(t || "").toUpperCase(), color: "#7e9bbf" };
  }

  async function getTrackFeatures(tr, chrom, start, end) {
    const key = String(tr.id);
    const now = Date.now();
    const cached = trackFeatureCache.get(key);
    if (cached && cached.chrom === chrom && cached.start <= start && cached.end >= end
      && now - cached.ts < 120000) {
      return cached.features.filter((f) => f.end > start && f.start < end);
    }
    const span = Math.max(1, end - start);
    const pad = Math.max(20000, Math.round(span * 0.5));
    const qs = Math.max(0, start - pad);
    const qe = end + pad;
    let feats = [];
    if (tr.bins && tr.bins.index) {
      // uint16 multi-resolution bins: seekable, 2 bytes per bin
      const bins = await d.api(`/api/bins?track=${encodeURIComponent(tr.id)}`
        + `&chrom=${encodeURIComponent(chrom)}&start=${qs}&end=${qe}`);
      const bin = bins.bin || 1000;
      feats = (bins.values || []).map((v, i) => ({
        start: bins.start + i * bin,
        end: bins.start + (i + 1) * bin,
        value: v,
      }));
    } else {
      const data = await d.api(`/api/tracks/${encodeURIComponent(tr.id)}?chrom=${encodeURIComponent(chrom)}`
        + `&start=${qs}&end=${qe}&limit=40000`);
      feats = data.features || [];
    }
    trackFeatureCache.set(key, { chrom, start: qs, end: qe, features: feats, ts: now });
    return feats.filter((f) => f.end > start && f.start < end);
  }

  function findCoverageTrackByType(genome, readType) {
    return (d.state.project.tracks || []).find((tr) => d.trackGenome(tr) === genome
      && String(tr.kind || "").startsWith("COV") && (tr.read_type || "all") === readType) || null;
  }

  async function getSnpSeries(genome, loc) {
    const tr = (d.state.project.tracks || []).find(
      (t) => t.kind === "SNP_DENSITY" && d.trackGenome(t) === genome
    );
    if (!tr) return null;
    const feats = await getTrackFeatures(tr, loc.chrom, loc.start, loc.end);
    if (!feats.length) return { window: d.state.snpWindow, values: [] };
    const win = Math.max(1000, d.state.snpWindow || 100000);
    const buckets = new Map();
    feats.forEach((f) => {
      // absolute grid so panning does not shift the bins
      const anchor = Math.floor(f.start / win) * win;
      buckets.set(anchor, (buckets.get(anchor) || 0) + (f.value || 0));
    });
    // complete grid: windows without SNPs are 0 so the line spans the whole view
    const first = Math.floor(loc.start / win) * win;
    const last = Math.floor(loc.end / win) * win;
    const values = [];
    for (let s = first; s <= last; s += win) {
      values.push({ start: s, end: s + win, value: buckets.get(s) || 0 });
    }
    return { window: win, values };
  }

  async function getReadsCached(genome, readType, loc) {
    const key = `${genome}|${readType}|${loc.chrom}`;
    const now = Date.now();
    const hit = readCache.get(key);
    if (hit && hit.start <= loc.start && hit.end >= loc.end && now - hit.ts < 60000) {
      return hit.reads.filter((r) => r.e > loc.start && r.s < loc.end);
    }
    const span = Math.max(1, loc.end - loc.start);
    const pad = Math.max(20000, Math.round(span * 0.5));
    const s = Math.max(0, loc.start - pad);
    const e = loc.end + pad;
    const data = await d.api(`/api/reads?genome=${encodeURIComponent(genome)}`
      + `&read_type=${encodeURIComponent(readType)}&chrom=${encodeURIComponent(loc.chrom)}`
      + `&start=${s}&end=${e}&max=6000`);
    if (!data || !data.available) return null;
    const reads = data.reads || [];
    readCache.set(key, { chrom: loc.chrom, start: s, end: e, reads, ts: now });
    return reads.filter((r) => r.e > loc.start && r.s < loc.end);
  }

  function drawSnpLine(ctx, snp, w, height, span, start, baseYIn) {
    const values = snp.values || [];
    if (!values.length) return 0;
    let maxV = 0;
    values.forEach((v) => { maxV = Math.max(maxV, v.value || 0); });
    maxV = Math.max(1, maxV);
    const plotH = baseYIn || Math.max(40, height - 20);
    const baseY = plotH;
    const useLog = !!d.state.snpLog;
    const norm = (v) => (useLog ? Math.log10(1 + v) / Math.log10(1 + maxV) : v / maxV);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, baseY);
    ctx.clip();
    ctx.strokeStyle = (d.state.palette && d.state.palette.snp) || "#8a6f8f";
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    values.forEach((v, i) => {
      const x1 = ((v.start - start) / span) * w;
      const x2 = ((v.end - start) / span) * w;
      const y = baseY - norm(v.value || 0) * (plotH - 6);
      if (i === 0) ctx.moveTo(x1, y);
      else ctx.lineTo(x1, y);
      ctx.lineTo(x2, y);
    });
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = (d.state.palette && d.state.palette.snp) || "#8a6f8f";
    ctx.font = "10px sans-serif";
    ctx.fillText(`SNP${useLog ? " (log)" : ""} max ${maxV}/窗口`, Math.max(6, w - 150), 12);
    ctx.restore();
    return maxV;
  }

  function drawCoverageLayers(ctx, layers, w, height, span, overlays, loc, snp, readsByType) {
    const start = loc ? loc.start : d.state.start;
    const flagH = 12;
    const peakH = Math.min(COV_PEAK_H, Math.max(80, height - flagH - 40));
    const lanesH = Math.max(30, height - flagH - peakH - 8);
    const baseY = peakH;
    const useLog = !!d.state.covLog;
    ctx.fillStyle = "#fbfcfd";
    ctx.fillRect(0, 0, w, height);

    let vmax = 1;
    layers.forEach((L) => (L.feats || []).forEach((f) => { vmax = Math.max(vmax, f.value || 0); }));
    const denom = useLog ? Math.log10(1 + vmax) : vmax;
    const norm = (v) => {
      const val = Math.max(0, Number(v) || 0);
      return useLog ? Math.log10(1 + val) / denom : Math.min(val, vmax) / denom;
    };
    const scaleY = (v) => baseY - norm(v) * (peakH - 10);

    // soft horizontal grid + y labels
    ctx.strokeStyle = "#eceff3";
    ctx.fillStyle = "#7a8794";
    ctx.font = "10px sans-serif";
    [0, 0.5, 1].forEach((frac) => {
      const y = baseY - frac * (peakH - 10);
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
      const label = useLog
        ? Math.round(Math.pow(1 + vmax, frac) - 1)
        : Math.round(vmax * frac);
      ctx.fillText(String(label), 4, Math.max(10, y - 3));
    });

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, peakH);
    ctx.clip();

    layers.forEach((L) => {
      const feats = L.feats || [];
      const color = L.color || "#4f8f8a";
      if (!feats.length) return;
      ctx.beginPath();
      let started = false;
      feats.forEach((f) => {
        const x1 = ((f.start - start) / span) * w;
        const x2 = ((f.end - start) / span) * w;
        if (x2 < 0 || x1 > w) return;
        const y = scaleY(f.value || 0);
        if (!started) {
          ctx.moveTo(x1, baseY);
          ctx.lineTo(x1, y);
          started = true;
        } else {
          ctx.lineTo(x1, y);
        }
        ctx.lineTo(x2, y);
      });
      if (!started) return;
      ctx.lineTo(w, baseY);
      ctx.closePath();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
    ctx.restore(); // end peak-area clip

    // ---- reads ribbons: one group per selected type (upper/lower) ----
    const laneTop = peakH + 4;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, laneTop, w, lanesH);
    const requestedRows = Math.max(2, Math.min(200, Number(d.state.laneRows) || 8));
    const groupCount = Math.max(1, layers.length);
    const groupH = lanesH / groupCount;
    layers.forEach((L, gi) => {
      const top = laneTop + gi * groupH;
      const feats = L.feats || [];
      const color = L.color || "#4f8f8a";
      const rows = Math.max(1, Math.min(requestedRows, Math.floor((groupH - 10) / 5)));
      const rowH = Math.max(2, Math.floor((groupH - 10) / rows) - 1);
      if (gi > 0) {
        ctx.strokeStyle = "#e6ebf0";
        ctx.beginPath();
        ctx.moveTo(0, top + 0.5);
        ctx.lineTo(w, top + 0.5);
        ctx.stroke();
      }
      if (feats.length || (readsByType && readsByType[L.type])) {
        const layerReads = readsByType && readsByType[L.type];
        if (Array.isArray(layerReads) && layerReads.length) {
          if (d.state.readDensity) {
            // density mode: every alignment painted full-height, alpha accumulates on overlap
            ctx.save();
            ctx.fillStyle = color;
            ctx.globalAlpha = 0.18;
            const readThick = Math.max(8, Math.min(16, (groupH - 8) / Math.max(4, requestedRows)));
            layerReads.forEach((r) => {
              const x1 = ((r.s - start) / span) * w;
              const x2 = ((r.e - start) / span) * w;
              if (x2 < 0 || x1 > w) return;
              // one read = one horizontal bar (length = read, thickness = one read row)
              ctx.fillRect(x1, top + 2, Math.max(1, x2 - x1), readThick);
            });
            ctx.globalAlpha = 1;
            ctx.restore();
          } else {
          // real alignments: greedy row packing, one bar per read
          const maxRows = Math.max(1, Math.min(requestedRows, Math.floor((groupH - 12) / 2)));
          const rowH = Math.max(1.4, (groupH - 12) / maxRows);
          const rowEnds = [];
          let overflow = 0;
          layerReads.forEach((r) => {
            let placed = false;
            for (let i = 0; i < rowEnds.length; i++) {
              if (rowEnds[i] <= r.s) {
                rowEnds[i] = r.e;
                r._row = i;
                placed = true;
                break;
              }
            }
            if (!placed) {
              if (rowEnds.length < maxRows) {
                rowEnds.push(r.e);
                r._row = rowEnds.length - 1;
              } else {
                overflow += 1;
              }
            }
          });
          layerReads.forEach((r) => {
            if (r._row === undefined) return;
            const x1 = ((r.s - start) / span) * w;
            const x2 = ((r.e - start) / span) * w;
            if (x2 < 0 || x1 > w) return;
            const yy = top + 3 + r._row * rowH;
            ctx.fillStyle = color;
            ctx.globalAlpha = r.r ? 0.34 : 0.58;
            ctx.fillRect(x1, yy, Math.max(1, x2 - x1), Math.max(1, rowH - 0.7));
          });
          ctx.globalAlpha = 1;
          if (overflow) {
            ctx.fillStyle = "#7a8794";
            ctx.font = "9px sans-serif";
            ctx.fillText(`+${overflow}`, Math.max(4, w - 42), top + 10);
          }
          }
        } else {
          const levels = feats.map((f) => Math.min(rows, Math.max(0, Math.round(norm(f.value || 0) * rows))));
          for (let r = 0; r < rows; r++) {
            const yy = top + 3 + r * (rowH + 1);
            ctx.fillStyle = color;
            ctx.globalAlpha = r % 2 === 0 ? 0.34 : 0.22;
            let runStart = null;
            let runEnd = null;
            const flush = () => {
              if (runStart == null) return;
              const x1 = ((runStart - start) / span) * w;
              const x2 = ((runEnd - start) / span) * w;
              if (x2 - x1 >= 4) ctx.fillRect(x1, yy, x2 - x1, rowH);
              runStart = null;
              runEnd = null;
            };
            for (let i = 0; i < feats.length; i++) {
              if (levels[i] > r) {
                if (runStart == null) runStart = feats[i].start;
                runEnd = feats[i].end;
              } else {
                flush();
              }
            }
            flush();
          }
        }
        ctx.globalAlpha = 1;
      }
      // small type tag so each group is identifiable
      const tag = readTypeStyle(L.type).label;
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = 0.8;
      ctx.fillRect(0, top + 2, Math.max(26, tag.length * 7 + 6), 11);
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.font = "9px sans-serif";
      ctx.fillText(tag, 3, top + 10);
    });
    ctx.strokeStyle = "#e6ebf0";
    ctx.beginPath();
    ctx.moveTo(0, laneTop + lanesH + 0.5);
    ctx.lineTo(w, laneTop + lanesH + 0.5);
    ctx.stroke();

    if (snp && snp.values && snp.values.length) {
      drawSnpLine(ctx, snp, w, height, span, start, baseY);
    }

    // problem flags
    const flagTop = height - flagH;
    ctx.fillStyle = "#f1f4f7";
    ctx.fillRect(0, flagTop, w, flagH);
    const locG = loc?.genome || d.state.genome;
    const selG = sel()?.sourceGenome || d.state.genome;
    (overlays || []).forEach((f) => {
      const x1 = ((f.start - start) / span) * w;
      const x2 = ((f.end - start) / span) * w;
      const sel = sel() && sel().chrom === d.state.chrom
        && selG === locG && f.start === sel().start0 && f.end === sel().end;
      const hov = d.state.hover && d.state.hover.chrom === d.state.chrom
        && f.start === d.state.hover.start && f.end === d.state.hover.end;
      ctx.fillStyle = f.color || d.flagColors.low;
      ctx.globalAlpha = hov ? 1 : 0.85;
      ctx.fillRect(x1, flagTop + 2, Math.max(3, x2 - x1), flagH - 4);
      if (hov || sel) {
        ctx.strokeStyle = hov ? d.flagColors.hover : d.flagColors.select;
        ctx.lineWidth = 2;
        ctx.strokeRect(x1, 1, Math.max(3, x2 - x1), height - 2);
        ctx.lineWidth = 1;
      }
      ctx.globalAlpha = 1;
    });

    const boxLoc = loc || { chrom: d.state.chrom, start: d.state.start, end: d.state.end, genome: d.state.genome };
    paintSelectionOwnBox(ctx, w, height, span, boxLoc);
    paintMappedRefBox(ctx, w, height, span, boxLoc);

    return {
      type: "coverage",
      coverageLayers: layers,
      features: (layers[0] || {}).feats || [],
      overlays: overlays || [],
      snp: snp || null,
      reads: readsByType || null,
      requestedRows,
      vmax,
      plotH: peakH,
      peakH,
      lanesH,
      useLog,
      bandH: flagH,
      locus: loc,
    };
  }

  async function renderCoverageRow(host, genome, loc, approxW, heightOverride) {
    const types = selectedCovTypes().filter((t) => findCoverageTrackByType(genome, t));
    const layers = [];
    if (types.length) {
      for (const t of types) {
        const tr = findCoverageTrackByType(genome, t);
        if (!tr) continue;
        let feats = [];
        try {
          feats = await getTrackFeatures(tr, loc.chrom, loc.start, loc.end);
        } catch (err) {
          console.warn("coverage fetch failed", t, err);
        }
        layers.push({ type: t, color: readTypeStyle(t).color, feats, track: tr });
      }
    } else {
      // legacy bundle: only a merged coverage track exists
      const merged = (d.state.project.tracks || []).find(
        (tr) => d.trackGenome(tr) === genome && d.isCoverageTrackMeta(tr)
      );
      if (merged) {
        let feats = [];
        try {
          feats = await getTrackFeatures(merged, loc.chrom, loc.start, loc.end);
        } catch (err) {
          console.warn("coverage fetch failed", merged.id, err);
        }
        layers.push({ type: "all", color: readTypeStyle("all").color, feats, track: merged });
      }
    }
    if (!layers.length) {
      const note = document.createElement("div");
      note.className = "cov-missing";
      note.textContent = `${genome === "ref" ? "参考" : "组装"}：没有可显示的覆盖轨`;
      host.appendChild(note);
      return;
    }
    const snp = d.state.snpOverlay ? await getSnpSeries(genome, loc) : null;
    // Real read alignments (if the bundle ships a read pack): one bar per read.
    const readsByType = {};
    let hasReads = false;
    if (d.state.project?.read_pack?.manifest?.files?.length) {
      const wanted = layers.filter((L) => L.type !== "all");
      const results = await Promise.all(wanted.map(async (L) => {
        try {
          return [L.type, await getReadsCached(genome, L.type, loc)];
        } catch (err) {
          return [L.type, null];
        }
      }));
      results.forEach(([type, reads]) => {
        if (Array.isArray(reads) && reads.length) {
          readsByType[type] = reads;
          hasReads = true;
        }
      });
    }
    const overlays = d.buildOverlayFeatures(loc);
    const row = document.createElement("div");
    row.className = "track-row " + (genome === "ref" ? "is-paired-ref" : "is-paired-query");
    const span = Math.max(1, loc.end - loc.start);
    const chips = layers.map((L) => `<span class="cov-chip-static"><i style="background:${L.color}"></i>${readTypeStyle(L.type).label}</span>`).join("");
    row.innerHTML = `<div class="track-label"><strong>${genome === "ref" ? "参考覆盖" : "组装覆盖"}</strong>`
      + `${loc.chrom}:${fmt(loc.start + 1)}-${fmt(loc.end)}`
      + `<span class="track-res">${fmt(span)} bp</span>`
      + `<div class="cov-chips">${chips}</div></div>`;
    const canvas = document.createElement("canvas");
    canvas.className = "track-canvas cov-track";
    canvas._locus = loc;
    const h = Math.max(190, Math.min(3400, Math.round(heightOverride || 240)));
    row.appendChild(canvas);
    host.appendChild(row);
    const labelEl = row.querySelector(".track-label");
    const labelW = labelEl ? labelEl.getBoundingClientRect().width : 0;
    const w = Math.max(100, Math.round((row.clientWidth || approxW) - labelW - 8));
    const dpr = window.devicePixelRatio || 1;
    const pxW = Math.round(w * dpr);
    const pxH = Math.round(h * dpr);
    if (canvas.width !== pxW) canvas.width = pxW;
    if (canvas.height !== pxH) canvas.height = pxH;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const drawn = drawCoverageLayers(ctx, layers, w, h, span, overlays, loc, snp, hasReads ? readsByType : null);
    const resEl = row.querySelector(".track-res");
    if (resEl) resEl.textContent = `${fmt(span)} bp · ${formatBpPerPx(span, w)}`;
    d.state.lastTrackData.push({ track: layers[0].track, height: h, width: w, data: drawn, locus: loc });
    d.bindTrackInteract(canvas, layers[0].track, drawn, h, loc);
  }

  /**
   * Dual coverage: assembly (top) + reference (bottom) at once, with the two
   * splitters and the real-map overlay. Extracted from renderAll's coverage branch.
   */
  async function renderCoveragePanes(host) {
    const state = d.state;
    const head = document.createElement("div");
    head.className = "track-section-head";
    head.textContent = "Reads 覆盖（组装上 / 参考下）";
    host.appendChild(head);
    appendCoverageToolbar(host);
    const legend = document.createElement("div");
    legend.className = "cov-legend";
    legend.innerHTML =
      `<span><i style="background:${d.flagColors.zero}"></i>零覆盖</span>`
      + `<span><i style="background:${d.flagColors.low}"></i>覆盖偏低</span>`
      + `<span><i style="background:${d.flagColors.attr}"></i>映射问题</span>`
      + (state.features.craq ? `<span><i style="background:${d.flagColors.craq}"></i>CRAQ</span>` : "")
      + (state.features.synteny ? `<span><i style="background:${d.flagColors.syn}"></i>结构变异</span>` : "")
      + (state.snpOverlay ? `<span><i style="background:#8a6f8f"></i>SNP 折线</span>` : "");
    host.appendChild(legend);

    const approxW = Math.max(100, (host.clientWidth || 800) - 120);

    const rows = Math.max(2, Math.min(200, Number(state.laneRows) || 8));
    const layerN = Math.max(1, selectedCovTypes().length);
    const perH = Math.max(190, Math.min(2600, COV_PEAK_H + 46 + rows * 14 * layerN));
    const share = Math.min(0.75, Math.max(0.25, Number(state.paneShare) || 0.55));
    const totalH = perH * 2;
    const qH = Math.round(totalH * share);
    const rH = totalH - qH;

    const panes = document.createElement("div");
    panes.className = "genome-panes";
    panes.innerHTML = `<div class="genome-pane" data-genome="query" style="height:${qH}px"></div>`
      + `<div class="pane-splitter" title="拖动调整上下两个窗口的高度"></div>`
      + `<div class="genome-pane" data-genome="ref" style="height:${rH}px"></div>`
      + `<div class="pane-splitter pane-splitter-bottom" title="拖动调整下方覆盖区域高度"></div>`;
    host.appendChild(panes);
    const qPane = panes.querySelector('[data-genome="query"]');
    const rPane = panes.querySelector('[data-genome="ref"]');
    for (const [genome, pane, ph] of [["query", qPane, qH], ["ref", rPane, rH]]) {
      const loc = d.viewLocusFor(genome);
      if (!loc) {
        pane.innerHTML = '<div class="cov-missing">无对应窗口</div>';
        continue;
      }
      await renderCoverageRow(pane, genome, loc, approxW, Math.max(90, ph - 8));
    }

    // ---- real-map overlay: highlight the mapped interval on the target pane ----
    try {
      const iv = state.realMapInterval && state.realMapInterval.interval;
      if (state.realMap && iv) {
        panes.style.position = "relative";
        const targetPane = iv.genome === "ref" ? rPane : qPane;
        const targetLoc = iv.genome === "ref" ? d.viewLocusFor("ref") : d.viewLocusFor("query");
        const cv = targetPane && targetPane.querySelector("canvas");
        if (cv && targetLoc && targetLoc.chrom === iv.chrom) {
          const pr = panes.getBoundingClientRect();
          const cr = cv.getBoundingClientRect();
          const x1 = cr.left - pr.left + ((iv.start - targetLoc.start) / (targetLoc.end - targetLoc.start)) * cr.width;
          const x2 = cr.left - pr.left + ((iv.end - targetLoc.start) / (targetLoc.end - targetLoc.start)) * cr.width;
          const box = document.createElement("div");
          box.className = "realmapped-box";
          box.style.left = `${Math.max(0, Math.min(x1, x2))}px`;
          box.style.top = `${cr.top - pr.top}px`;
          box.style.width = `${Math.max(2, Math.abs(x2 - x1))}px`;
          box.style.height = `${cr.height}px`;
          box.title = `真实映射 ${iv.chrom}:${iv.start}-${iv.end}`;
          panes.appendChild(box);
        }
      }
    } catch (_e) { /* overlay is best-effort */ }

    // splitter: drag to rebalance the two genome panes
    const splitter = panes.querySelector(".pane-splitter");
    let dragSplit = null;
    splitter.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      splitter.setPointerCapture(ev.pointerId);
      dragSplit = { y: ev.clientY, q: qH, total: qH + rH };
    });
    splitter.addEventListener("pointermove", (ev) => {
      if (!dragSplit) return;
      const dy = ev.clientY - dragSplit.y;
      const q = Math.min(dragSplit.total - 120, Math.max(120, dragSplit.q + dy));
      qPane.style.height = `${Math.round(q)}px`;
      rPane.style.height = `${Math.round(dragSplit.total - q)}px`;
      panes._pendingShare = q / dragSplit.total;
    });
    const endSplit = () => {
      if (!dragSplit) return;
      if (panes._pendingShare) {
        state.paneShare = panes._pendingShare;
        saveCovPrefs();
      }
      dragSplit = null;
      d.scheduleRender(60);
    };
    splitter.addEventListener("pointerup", endSplit);
    splitter.addEventListener("pointercancel", endSplit);

    const bottomSplitter = panes.querySelector(".pane-splitter-bottom");
    if (bottomSplitter) {
      let dragB = null;
      bottomSplitter.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        dragB = { y: ev.clientY, h: rPane.getBoundingClientRect().height };
        bottomSplitter.setPointerCapture(ev.pointerId);
      });
      bottomSplitter.addEventListener("pointermove", (ev) => {
        if (!dragB) return;
        const nh = Math.max(120, dragB.h + (ev.clientY - dragB.y));
        rPane.style.height = `${Math.round(nh)}px`;
      });
      const endB = () => { dragB = null; };
      bottomSplitter.addEventListener("pointerup", endB);
      bottomSplitter.addEventListener("pointercancel", endB);
    }
  }

  /** Single-genome coverage section (no reference in the bundle). */
  async function renderCoverageSingle(host, title) {
    const state = d.state;
    const headEl = document.createElement("div");
    headEl.className = "track-section-head";
    headEl.textContent = title;
    host.appendChild(headEl);
    appendCoverageToolbar(host);
    const v = global.AsmLensViewport.get();
    const loc = { chrom: v.chrom, start: v.start, end: v.end, genome: v.genome };
    const rows = Math.max(2, Math.min(200, Number(state.laneRows) || 8));
    const layerN = Math.max(1, selectedCovTypes().length);
    const canvasH = Math.max(190, Math.min(2600, COV_PEAK_H + 46 + rows * 14 * layerN));
    await renderCoverageRow(host, v.genome, loc, Math.max(100, (host.clientWidth || 800) - 120), canvasH);
  }

  function drawIgvCoverage(ctx, feats, w, height, span, color, overlays, loc) {
    return drawCoverageLayers(ctx, [{ feats, color }], w, height, span, overlays, loc, null, null);
  }

  function counterpartInterval(targetGenome) {
    if (!sel()) return null;
    if (realMapInterval() && realMapInterval().key === sel().key) {
      return { ...realMapInterval().interval };
    }
    const selG = sel().sourceGenome || "query";
    if (!targetGenome || targetGenome === selG) return null;
    if (linked() && linked().chrom
      && (!linked().genome || linked().genome === targetGenome)) {
      return {
        chrom: linked().chrom,
        start: linked().start || 0,
        end: Math.max((linked().start || 0) + 1, linked().end || 0),
      };
    }
    const srcChrom = sel().chrom;
    const dstChrom = d.pairedChrom(srcChrom, selG);
    const Lsrc = d.chromLengthOf(srcChrom, selG) || 1;
    const Ldst = dstChrom ? d.chromLengthOf(dstChrom, targetGenome) : 0;
    if (!Ldst) return null;
    const s0 = sel().start0;
    const e0 = sel().end;
    return {
      chrom: dstChrom,
      start: Math.floor((s0 / Lsrc) * Ldst),
      end: Math.max(Math.floor((s0 / Lsrc) * Ldst) + 1, Math.ceil((e0 / Lsrc) * Ldst)),
    };
  }

  function paintSelectionOwnBox(ctx, w, height, span, loc) {
    if (!loc || !loc.genome || !sel()) return;
    const selG = sel().sourceGenome || "query";
    if (loc.genome !== selG) return;
    if (sel().chrom !== loc.chrom) return;
    const x1 = ((sel().start0 - loc.start) / span) * w;
    const x2 = ((sel().end - loc.start) / span) * w;
    if (x2 < -2 || x1 > w + 2) return;
    const left = Math.max(-1, x1);
    const right = Math.min(w + 1, x2);
    ctx.save();
    ctx.setLineDash([]);
    ctx.strokeStyle = d.flagColors.select;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(left, 1, Math.max(3, right - left), height - 2);
    ctx.restore();
  }

  function paintMappedRefBox(ctx, w, height, span, loc) {
    if (!loc || !loc.genome || !sel()) return;
    const selG = sel().sourceGenome || "query";
    if (loc.genome === selG) return;
    const mapped = counterpartInterval(loc.genome);
    if (!mapped || mapped.chrom !== loc.chrom) return;
    const x1 = ((mapped.start - loc.start) / span) * w;
    const x2 = ((mapped.end - loc.start) / span) * w;
    if (x2 < -2 || x1 > w + 2) return;
    const left = Math.max(-1, x1);
    const right = Math.min(w + 1, x2);
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = d.flagColors.select;
    ctx.lineWidth = 2;
    ctx.strokeRect(left, 1, Math.max(3, right - left), height - 2);
    ctx.setLineDash([]);
    ctx.restore();
  }

  function shadeColor(hex, amt) {
    const h = String(hex || "#377eb8").replace("#", "");
    if (h.length !== 6) return hex;
    const num = parseInt(h, 16);
    let r = (num >> 16) + Math.round(255 * amt);
    let g = ((num >> 8) & 0xff) + Math.round(255 * amt);
    let b = (num & 0xff) + Math.round(255 * amt);
    r = Math.max(0, Math.min(255, r));
    g = Math.max(0, Math.min(255, g));
    b = Math.max(0, Math.min(255, b));
    return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
  }

  const READ_TYPE_ORDER = ["illumina", "hifi", "ont", "clr"];

  const trackFeatureCache = new Map();

  const readCache = new Map();

  const COV_PEAK_H = 128;

  global.AsmLensCoverage = {
    install,
    clearCaches,
    appendCoverageToolbar,
    saveCovPrefs,
    findCoverageTrack,
    paintRegion,
    drawDensityTrack,
    availableReadTypes,
    selectedCovTypes,
    readTypeStyle,
    getTrackFeatures,
    findCoverageTrackByType,
    getSnpSeries,
    getReadsCached,
    drawSnpLine,
    drawCoverageLayers,
    renderCoverageRow,
    renderCoveragePanes,
    renderCoverageSingle,
    drawIgvCoverage,
    counterpartInterval,
    paintSelectionOwnBox,
    paintMappedRefBox,
    shadeColor,
  };
})(window);
