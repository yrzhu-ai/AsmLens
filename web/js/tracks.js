/**
 * AsmLens track layer: track-type classification, the generic track-row
 * renderer, and the track interaction handlers (pan / hover / click select /
 * left-drag rubber band).
 *
 * Canvas drawing (drawTrack, coverage layers) stays in app.js; app.js injects
 * the helpers this file needs through install(deps).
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

  /**
   * Wire the track layer to app.js internals (all of these stay in app.js).
   *
   * @param {object} deps
   *   state                    global state object
   *   typeLabels               TYPE_ZH map (kind → 中文名)
   *   overlayKinds             OVERLAY_KINDS set (折叠进覆盖轨的 BED 类型)
   *   craqTypes                CRAQ_TYPES set
   *   drawTrack                canvas painter for one track row
   *   buildOverlayFeatures     problem overlays for the current view
   *   renderAll                full redraw
   *   updateSelectionBar       refresh the selection strip after a rubber band
   *   hideHoverTip/showHoverTip hover tooltip
   *   hitTest                  feature hit testing on a canvas
   *   redrawCanvasQuick        repaint one canvas without a full render
   *   chromLengthOf            chromosome length per genome
   *   clampView                keep the viewport inside the chromosome
   *   drawRuler                ruler repaint while panning
   *   selectFeature            set the current selection
   *   setLinkedRefFromAttr     linked reference window from attribution
   *   attrFor / problemGenome / currentAttribution  attribution helpers
   *   gotoRegion               jump to an interval
   *   renderProblemLists       refresh the sidebar problem lists
   *   scrollProblemListToActive scroll the list to the active problem
   *   fillChromSelect          rebuild the chromosome dropdown
   *   emit                     plugin hook dispatch
   */
  function install(deps) {
    d = deps || {};
  }

  // ------------------------------------------------------------ 类型判定
  function trackSection(tr) {
    const kind = tr.kind || "";
    const style = tr.style || "";
    const id = String(tr.id || "");
    if (kind === "TE_DENSITY" || id === "query_te_density") return "repeat";
    // SNP density is drawn as a line over the coverage peaks, never as its own row
    if (kind === "SNP_DENSITY" || id.includes("snp_density")) return "overlay";
    if (tr.type === "bedgraph" || style === "igv_coverage" || kind.startsWith("COV")) {
      return "coverage";
    }
    if (kind === "CEN" || kind === "TELO"
      || id.includes("centromere") || id.includes("telomere")) {
      return "cyto";
    }
    // gaps are not shown as a separate row in the main view
    if (kind === "GAP_Q" || id === "query_gaps") return "overlay";
    const overlayKinds = d.overlayKinds || new Set();
    if (overlayKinds.has(kind) || tr.ui === "overlay" || tr.hidden) return "overlay";
    if (
      kind.startsWith("SYN") || kind.startsWith("SYRI") || kind === "INV" || kind === "TRANS"
      || kind === "DUP" || kind === "NOTAL" || kind === "COLLINEAR"
      || id.includes("syri") || id.includes("synteny") || id.includes("genomesyn")
    ) {
      return "synteny";
    }
    const craqTypes = d.craqTypes || new Set();
    if (craqTypes.has(kind) || kind === "LOW_QV") return "craq";
    return "features";
  }

  function isCoverageTrackMeta(tr) {
    const kind = tr.kind || "";
    // density tracks are bedGraph too — never mistake them for reads coverage
    if (kind === "TE_DENSITY" || kind === "SNP_DENSITY") return false;
    if (tr.style === "igv_coverage" || kind.startsWith("COV")) return true;
    return tr.type === "bedgraph" && !kind; // legacy coverage bedGraph
  }

  function typeLabel(t) {
    return (d.typeLabels || {})[t] || t;
  }

  // -------------------------------------------------------- 轨道渲染入口
  /**
   * Render the "other annotation" groups (synteny / CRAQ / TE / features).
   * The dual-coverage panes and the single coverage row stay in app.js renderAll.
   */
  async function renderTrackRows(host, list) {
    const state = d.state;
    // 与原 app.js 循环保持一致：overlays 目前不参与绘制（drawTrack 第 4 参传 null）
    d.buildOverlayFeatures();
    for (const tr of list) {
      const row = document.createElement("div");
      row.className = "track-row";
      const label = tr.name;
      const kindZh = typeLabel(tr.kind) || tr.kind || tr.type || "";
      row.innerHTML = `<div class="track-label"><strong>${label}</strong>${kindZh}</div>`;
      const canvas = document.createElement("canvas");
      canvas.className = "track-canvas";
      const h = tr.height || 36;
      row.appendChild(canvas);
      host.appendChild(row);
      const drawn = await d.drawTrack(canvas, tr, h, null);
      state.lastTrackData.push({ track: tr, height: h, width: canvas.clientWidth, data: drawn });
      bindTrackInteract(canvas, tr, drawn, h);
    }
  }

  // ------------------------------------------------------------ 交互绑定
  /** Left-drag on the tracks draws a rubber-band box and selects that interval.
   *  Shift/Alt-drag keeps the old pan behaviour. */
  function initRubberBand() {
    const state = d.state;
    const host = $("tracks");
    if (!host || host._rbBound) return;
    host._rbBound = true;
    let drag = null;
    let box = null;
    const hostRect = () => host.getBoundingClientRect();

    const onMove = (ev) => {
      if (!drag) return;
      const hr = hostRect();
      const x1 = Math.min(drag.x, ev.clientX);
      const y1 = Math.min(drag.y, ev.clientY);
      box.style.left = `${x1 - hr.left}px`;
      box.style.top = `${y1 - hr.top}px`;
      box.style.width = `${Math.abs(ev.clientX - drag.x)}px`;
      box.style.height = `${Math.abs(ev.clientY - drag.y)}px`;
      if (Math.abs(ev.clientX - drag.x) > 2) ev.preventDefault();
    };

    const onUp = (ev) => {
      if (!drag) return;
      const cur = drag;
      drag = null;
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      if (box) {
        if (box.parentElement) box.remove();
        box = null;
      }
      const x = Number.isFinite(ev.clientX) ? ev.clientX : cur.x;
      if (Math.abs(x - cur.x) < 4) return; // plain click: let click handlers run
      const span = cur.loc.end - cur.loc.start;
      const x1 = Math.min(cur.x, x);
      const x2 = Math.max(cur.x, x);
      const frac1 = Math.min(1, Math.max(0, (x1 - cur.rect.left) / cur.rect.width));
      const frac2 = Math.min(1, Math.max(0, (x2 - cur.rect.left) / cur.rect.width));
      const s0 = Math.floor(cur.loc.start + frac1 * span);
      const e0 = Math.ceil(cur.loc.start + frac2 * span);
      if (e0 - s0 < 2) return;
      state.selection = {
        key: `${cur.loc.chrom}:${s0 + 1}-${e0}`,
        chrom: cur.loc.chrom,
        start0: s0,
        end: e0,
        start1: s0 + 1,
        end1: e0,
        name: "",
        type: "REGION",
        source: "rubber",
        sourceGenome: cur.loc.genome || global.AsmLensViewport.get().genome,
      };
      d.updateSelectionBar();
      d.renderAll();
    };

    host.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || ev.shiftKey || ev.altKey || ev.ctrlKey) return;
      const row = ev.target.closest(".track-row");
      if (!row || !host.contains(row)) return;
      const canvas = row.querySelector("canvas");
      if (!canvas || !canvas._locus) return;
      const rect = canvas.getBoundingClientRect();
      if (ev.clientX < rect.left - 1 || ev.clientX > rect.right + 1) return;
      drag = { x: ev.clientX, y: ev.clientY, rect, loc: canvas._locus };
      const hr = hostRect();
      box = document.createElement("div");
      box.className = "rb-box";
      box.style.left = `${ev.clientX - hr.left}px`;
      box.style.top = `${ev.clientY - hr.top}px`;
      box.style.width = "0px";
      box.style.height = "0px";
      host.appendChild(box);
      window.addEventListener("pointermove", onMove, true);
      window.addEventListener("pointerup", onUp, true);
      window.addEventListener("pointercancel", onUp, true);
    });
  }

  function bindTrackInteract(canvas, tr, drawn, height, locus) {
    const state = d.state;
    const locOf = () => locus || drawn.locus || global.AsmLensViewport.get();
    const isSecondaryRef = () => {
      const loc = locOf();
      return loc.genome === "ref" && global.AsmLensViewport.get().genome !== "ref";
    };
    let moved = false;
    canvas.addEventListener("pointerdown", (ev) => {
      // left-drag is reserved for rubber-band selection (host-level handler)
      if (!(ev.shiftKey || ev.altKey || ev.button === 1)) return;
      moved = false;
      canvas.setPointerCapture(ev.pointerId);
      const loc = locOf();
      state.drag = {
        x: ev.clientX,
        start: loc.start,
        end: loc.end,
        w: canvas.clientWidth,
        secondaryRef: isSecondaryRef(),
        chrom: loc.chrom,
      };
      canvas.classList.add("is-panning");
    });
    canvas.addEventListener("pointermove", (ev) => {
      if (state.drag) {
        if (Math.abs(ev.clientX - state.drag.x) > 3) moved = true;
        if (moved) {
          canvas.classList.remove("is-hot");
          d.hideHoverTip();
          const dx = ev.clientX - state.drag.x;
          const span = state.drag.end - state.drag.start;
          const shift = (-dx / state.drag.w) * span;
          if (state.drag.secondaryRef) {
            const L = d.chromLengthOf(state.drag.chrom, "ref") || state.drag.end;
            let s = state.drag.start + shift;
            let e = state.drag.end + shift;
            if (s < 0) { e -= s; s = 0; }
            if (e > L) { s -= (e - L); e = L; }
            state.linkedRef = {
              chrom: state.drag.chrom,
              start: Math.floor(s),
              end: Math.ceil(e),
              mode: "window",
              genome: "ref", // this branch only runs on the secondary reference strip
            };
          } else {
            global.AsmLensViewport.set({ start: state.drag.start + shift, end: state.drag.end + shift });
            d.clampView();
            d.drawRuler();
          }
        }
        return;
      }
      const loc = locOf();
      const overlayHit = d.hitTest(drawn.overlays, canvas, ev.clientX, loc);
      const featHit = !overlayHit && drawn.type === "bed" ? d.hitTest(drawn.features, canvas, ev.clientX, loc) : null;
      const hit = overlayHit || featHit;
      if (hit) {
        canvas.classList.add("is-hot");
        const next = { chrom: loc.chrom, start: hit.start, end: hit.end, name: hit.name || "" };
        const changed = !state.hover
          || state.hover.start !== next.start
          || state.hover.end !== next.end
          || state.hover.chrom !== next.chrom;
        state.hover = next;
        if (changed) d.redrawCanvasQuick(canvas, tr, drawn, height, loc);
        const label = hit.problem
          ? `${typeLabel(hit.problem.type)}\n${loc.chrom}:${hit.start + 1}-${hit.end}`
          : `${hit.name || tr.name}\n${loc.chrom}:${hit.start + 1}-${hit.end}`;
        d.showHoverTip(label, ev.clientX, ev.clientY);
      } else {
        canvas.classList.remove("is-hot");
        if (state.hover) {
          state.hover = null;
          d.redrawCanvasQuick(canvas, tr, drawn, height, loc);
        }
        d.hideHoverTip();
      }
    });
    canvas.addEventListener("pointerleave", () => {
      canvas.classList.remove("is-hot", "is-panning");
      if (state.hover) {
        state.hover = null;
        d.redrawCanvasQuick(canvas, tr, drawn, height, locOf());
      }
      d.hideHoverTip();
    });
    canvas.addEventListener("pointerup", (ev) => {
      canvas.classList.remove("is-panning");
      if (!state.drag) return;
      const wasDrag = moved;
      const loc = locOf();
      state.drag = null;
      if (wasDrag) {
        d.renderAll();
        return;
      }
      const overlayHit = d.hitTest(drawn.overlays, canvas, ev.clientX, loc);
      if (overlayHit) {
        const p = overlayHit.problem;
        // switch primary genome to this strip when selecting its problem
        if (loc.genome && loc.genome !== global.AsmLensViewport.get().genome) {
          global.AsmLensViewport.set({ genome: loc.genome });
          $("genomeSelect").value = loc.genome;
          d.fillChromSelect();
        }
        d.selectFeature({
          chrom: loc.chrom,
          start: overlayHit.start,
          end: overlayHit.end,
          name: overlayHit.name,
          type: overlayHit.type || (p && p.type) || "REGION",
          source: "coverage-overlay",
        });
        if (p) d.setLinkedRefFromAttr(d.attrFor(p), d.problemGenome(p));
        else d.setLinkedRefFromAttr(d.currentAttribution(), state.selection?.sourceGenome || loc.genome);
        state.activeProblem = (p && p.label) || overlayHit.name || null;
        d.gotoRegion(loc.chrom, overlayHit.start, overlayHit.end);
        d.renderProblemLists();
        d.scrollProblemListToActive();
        status(`选中 ${loc.chrom}:${overlayHit.start + 1}-${overlayHit.end}`);
        d.emit("onSelection", state.selection);
        return;
      }
      if (drawn.type === "bed") {
        const hit = d.hitTest(drawn.features, canvas, ev.clientX, loc);
        if (hit) {
          d.selectFeature({
            chrom: loc.chrom,
            start: hit.start,
            end: hit.end,
            name: hit.name || tr.name,
            type: tr.kind || tr.type,
            source: "track",
          });
          state.activeProblem = hit.name || null;
          d.renderAll();
          d.renderProblemLists();
          status(`选中 ${loc.chrom}:${hit.start + 1}-${hit.end}`);
          d.emit("onSelection", state.selection);
        }
      } else if (drawn.type === "bedgraph") {
        const hit = d.hitTest(drawn.features, canvas, ev.clientX, loc);
        if (hit) {
          status(`覆盖 ${loc.chrom}:${hit.start + 1}-${hit.end} ≈ ${(hit.value || 0).toFixed(2)}×`);
        }
      }
    });
  }

  global.AsmLensTracks = {
    install,
    trackSection,
    isCoverageTrackMeta,
    typeLabel,
    renderTrackRows,
    initRubberBand,
    bindTrackInteract,
  };
})(window);
