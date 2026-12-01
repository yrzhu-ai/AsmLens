/**
 * AsmLens whole-genome overview layer: chromosome bars, synteny ribbons,
 * problem marks, pick/apply chromosome filter, and the standalone overview page.
 *
 * Canvas/track drawing below (drawTrack, coverage) stays in app.js; app.js
 * injects the helpers this file needs through install(deps).
 */
(function (global) {
  /** Dependencies injected by app.js — see install() for the key list. */
  let d = {};

  // Viewport accessor: reads go through the service; writes still update state
  // directly inside this module until navigation is fully migrated.
  function vp() {
    return global.AsmLensViewport ? global.AsmLensViewport.get() : d.state;
  }


  /** Where the overview block lives when the overview page is closed. */
  let overviewHome = null;

  function $(id) {
    return document.getElementById(id);
  }

  function status(msg) {
    const el = document.getElementById("status");
    if (el) el.textContent = msg || "";
  }

  function fmt(n) {
    return global.AsmLensUtil.fmt(n);
  }

  /**
   * Wire the overview layer to app.js internals (all of these stay in app.js).
   *
   * @param {object} deps
   *   state                    global state object
   *   api                      JSON request wrapper
   *   flagColors               FLAG_COLORS map
   *   craqTypes                CRAQ_TYPES set
   *   overviewMarkCap          OVERVIEW_MARK_CAP
   *   trackGenome              track → genome
   *   chromListOf              chromosome list per genome
   *   activeChromList          chromosomes after organelle filtering
   *   detailChromScope         chroms that have detailed annotations loaded
   *   viewLocusFor             viewport window per genome (linked when paired)
   *   loadGapsForChrom         gap track loader
   *   problemsForGenome        problems filtered per genome
   *   categorizeProblem        problem → feature category
   *   featureAllowsCategory    feature toggle check
   *   lowcovPasses             severity / min-length filter
   *   ensureDetailData         lazy detail loading
   *   renderProblemLists       sidebar problem list refresh
   *   renderAll                full redraw
   *   attrFor / problemGenome / setLinkedRefFromAttr  attribution helpers
   *   selectFeature            set the current selection
   *   gotoRegion               jump to an interval
   *   showDetail               fill the detail panel
   *   scrollProblemListToActive scroll the list to the active problem
   *   fillChromSelect          rebuild the chromosome dropdown
   *   setLocusBox              sync the locus input
   *   saveBlobAs               download / save-file helper
   *   sceneToSvg / sceneToPdf  vector export
   */
  function install(deps) {
    d = deps || {};
  }

  async function drawChromOverview() {
    const hasRef = !!(d.state.project.has_ref || (d.state.project.ref_chromosomes || []).length);
    $("overviewRefRow").hidden = !hasRef;
    const synRow = $("overviewSynRow");
    if (synRow) synRow.hidden = !hasRef;
    const tb = $("overviewToolbar");
    if (tb) tb.hidden = !hasRef;
    await drawOverviewCanvas($("overviewQuery"), overviewVisibleChroms("query"), "query");
    if (hasRef) {
      await drawOverviewCanvas($("overviewRef"), overviewVisibleChroms("ref"), "ref");
      await drawOverviewSynteny();
    }
  }

  function overviewViewportFor(genome) {
    const loc = d.viewLocusFor(genome);
    if (loc) return loc;
    if (genome === vp().genome) {
      return { chrom: vp().chrom, start: vp().start, end: vp().end };
    }
    return null;
  }

  function buildOverviewLayout(chroms, w) {
    // Keep inside canvas: side pad + wider inter-chrom gaps
    const pad = 8;
    const gap = chroms.length <= 1 ? 0 : 14;
    const inner = Math.max(40, w - pad * 2);
    const total = chroms.reduce((s, c) => s + c.length, 0) || 1;
    const usable = Math.max(20, inner - gap * Math.max(0, chroms.length - 1));
    let x = pad;
    const layout = [];
    for (const c of chroms) {
      const cw = Math.max(6, (c.length / total) * usable);
      layout.push({ chrom: c, x, w: cw });
      x += cw + gap;
    }
    // Clamp last block so we never paint past the right edge
    if (layout.length) {
      const last = layout[layout.length - 1];
      const maxRight = w - pad;
      if (last.x + last.w > maxRight) last.w = Math.max(4, maxRight - last.x);
    }
    return layout;
  }

  function chromBodyPath(ctx, x, y, w, h, telo) {
    const rr = Math.min(h / 2, w / 2);
    const rl = telo.left ? rr : 0;
    const rrgt = telo.right ? rr : 0;
    ctx.beginPath();
    if (rl <= 0 && rrgt <= 0) {
      ctx.rect(x, y, w, h);
      return;
    }
    if (rl > 0) {
      ctx.moveTo(x + rl, y);
      ctx.arcTo(x, y, x, y + h, rl);
      ctx.arcTo(x, y + h, x + rl, y + h, rl);
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + h);
    }
    if (rrgt > 0) {
      ctx.lineTo(x + w - rrgt, y + h);
      ctx.arcTo(x + w, y + h, x + w, y, rrgt);
      ctx.arcTo(x + w, y, x + w - rrgt, y, rrgt);
    } else {
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w, y);
    }
    ctx.closePath();
  }

  function drawChromBody(ctx, x, y, w, h, fill, stroke, telo) {
    chromBodyPath(ctx, x, y, w, h, telo);
    if (fill && fill !== "transparent") {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    // Telomere range: subtle deepen at each end
    if (telo && (telo.left || telo.right) && w > 4) {
      const band = Math.max(2, Math.min(w * 0.04, h * 0.9));
      ctx.save();
      chromBodyPath(ctx, x, y, w, h, telo);
      ctx.clip();
      ctx.fillStyle = "rgba(0,0,0,0.11)";
      if (telo.left) ctx.fillRect(x, y, band, h);
      if (telo.right) ctx.fillRect(x + w - band, y, band, h);
      ctx.restore();
    }
    if (stroke && stroke !== "transparent") {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  async function drawOverviewCanvas(canvas, chroms, genome) {
    if (!canvas) return;
    const parentW = canvas.parentElement?.clientWidth || 400;
    const w = Math.max(80, parentW - 4);
    const h = 44;
    canvas.width = w * devicePixelRatio;
    canvas.height = h * devicePixelRatio;
    canvas.style.width = "100%";
    canvas.style.maxWidth = w + "px";
    canvas.style.height = h + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#f6f7f8";
    ctx.fillRect(0, 0, w, h);
    if (!chroms.length) {
      canvas._layout = [];
      canvas._genome = genome;
      return;
    }

    const layout = buildOverviewLayout(chroms, w);
    // Highlight picked chroms (before 确定); applied filter already shrunk chroms list
    const selected = new Set(d.state.overviewPicked[genome] || []);
    const hoverId = d.state.overviewHover?.genome === genome ? d.state.overviewHover.id : null;
    const barY = 11;
    const barH = 22;
    const problemHits = [];

    for (const block of layout) {
      const { chrom: c, x, w: cw } = block;
      const telo = telomereEnds(c.id);
      const isSel = selected.has(c.id);
      const isHov = hoverId === c.id;
      let fill = genome === "ref" ? "#d6e0d8" : "#cfdce6";
      let stroke = genome === "ref" ? "#a9bda9" : "#9db3c4";
      if (isSel) {
        fill = genome === "ref" ? "#c3d4c6" : "#b9cddb";
        stroke = genome === "ref" ? "#6f9a86" : "#6f8fa8";
      }
      if (isHov) {
        // floating highlight
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.28)";
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
        drawChromBody(ctx, x - 1, barY - 2, cw + 2, barH + 4, fill, "#fff", telo);
        ctx.restore();
        stroke = "#8a7355";
      }
      drawChromBody(ctx, x, barY, cw, barH, fill, stroke, telo);
      if (isSel) {
        chromBodyPath(ctx, x, barY, cw, barH, telo);
        ctx.strokeStyle = "#8a7355";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineWidth = 1;
      }
      if (d.state.ovDrag) {
        if (d.state.ovDrag.from === c.id) {
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.fillRect(x, barY, cw, barH);
        }
        if (d.state.ovDrag.hover === c.id && d.state.ovDrag.from !== c.id) {
          ctx.strokeStyle = "#c05621";
          ctx.lineWidth = 3;
          ctx.strokeRect(x - 1, barY - 1, cw + 2, barH + 2);
          ctx.lineWidth = 1;
        }
      }

      // Whole-genome mode: chrom bodies + synteny only (no annotation flood).
      // After 确定: paint marks for enabled feature categories on focused chroms.
      const showMarks = overviewHasFocus() || d.state.overviewPageOpen;
      if (showMarks) {
        ctx.save();
        chromBodyPath(ctx, x, barY, cw, barH, telo);
        ctx.clip();

        let gaps = d.state.gapCache[`${genome}:${c.id}`];
        if (!gaps) gaps = await d.loadGapsForChrom(c.id, genome);
        (gaps || []).forEach((g) => {
          const gx1 = x + (g.start / c.length) * cw;
          const gx2 = x + (g.end / c.length) * cw;
          ctx.fillStyle = "#2c3e50";
          ctx.fillRect(gx1, barY, Math.max(1.5, gx2 - gx1), barH);
        });

        const paintMark = (s0, e0, color, problem) => {
          const gx1 = x + (s0 / c.length) * cw;
          const gx2 = x + (e0 / c.length) * cw;
          const bw = Math.max(2, gx2 - gx1);
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.9;
          ctx.fillRect(gx1, barY, bw, barH);
          ctx.globalAlpha = 1;
          if (problem) {
            problemHits.push({
              x1: gx1, x2: gx1 + bw, y1: barY, y2: barY + barH,
              problem, genome, chrom: c.id,
            });
            const selKey = d.state.selection?.key;
            const isSelMark = d.state.activeProblem === problem.label
              || selKey === `${problem.chrom}:${problem.start}-${problem.end}`;
            if (isSelMark) {
              ctx.strokeStyle = d.flagColors.select;
              ctx.lineWidth = 2;
              ctx.strokeRect(gx1 - 1, barY - 2, bw + 2, barH + 4);
              ctx.lineWidth = 1;
            }
          }
        };

        const chromProblems = d.problemsForGenome(genome).filter((p) => {
          if (p.chrom !== c.id) return false;
          const cat = d.categorizeProblem(p);
          if (!d.featureAllowsCategory(cat)) return false;
          if (cat === "lowcov" && !d.lowcovPasses(p)) return false;
          return true;
        });
        const stepP = chromProblems.length > d.overviewMarkCap
          ? Math.ceil(chromProblems.length / d.overviewMarkCap) : 1;
        for (let i = 0; i < chromProblems.length; i += stepP) {
          const p = chromProblems[i];
          if (!legendOn(legendKeyForType(p.type || ""))) continue;
          paintMark((p.start || 1) - 1, p.end || p.start, overviewMarkColor(p), p);
        }

        if (d.state.features.coverage || d.state.features.craq) {
          const markFeats = await loadOverviewMarkTracks(genome, c.id, c.length);
          const stepM = markFeats.length > d.overviewMarkCap
            ? Math.ceil(markFeats.length / d.overviewMarkCap) : 1;
          for (let i = 0; i < markFeats.length; i += stepM) {
            const m = markFeats[i];
            const mk = m.color === d.flagColors.zero ? "zero"
              : m.color === d.flagColors.low ? "low"
                : m.color === d.flagColors.craq ? "craq"
                  : m.color === "#2c3e50" ? "gap" : null;
            if (!legendOn(mk)) continue;
            const already = problemHits.some(
              (h) => h.chrom === c.id && h.problem
                && Math.abs(((h.problem.start || 1) - 1) - m.start) < 2
                && Math.abs((h.problem.end || 0) - m.end) < 2
            );
            if (already) {
              paintMark(m.start, m.end, m.color, null);
              continue;
            }
            const stub = {
              chrom: c.id,
              start: (m.start || 0) + 1,
              end: m.end || m.start,
              length: Math.max(1, (m.end || 0) - (m.start || 0)),
              type: genome === "ref" ? "LOW_R" : "LOW_Q",
              label: `${genome === "ref" ? "REF" : "ASM"}:${c.id}:${m.start}-${m.end}`,
            };
            paintMark(m.start, m.end, m.color, stub);
          }
        }
        ctx.restore();
      }

      // orange viewport box
      const vp = overviewViewportFor(genome);
      if (vp && vp.chrom === c.id) {
        const vx1 = x + (vp.start / c.length) * cw;
        const vx2 = x + (vp.end / c.length) * cw;
        ctx.strokeStyle = "#e67e22";
        ctx.fillStyle = "rgba(230, 126, 34, 0.2)";
        ctx.lineWidth = 2;
        const bw = Math.max(3, vx2 - vx1);
        ctx.fillRect(vx1, barY - 3, bw, barH + 6);
        ctx.strokeRect(vx1, barY - 3, bw, barH + 6);
        ctx.lineWidth = 1;
      }

      if (cw > 22) {
        ctx.fillStyle = "#1a1f24";
        ctx.font = "10px sans-serif";
        ctx.fillText(c.id, x + 4, barY + 15);
      }
    }
    canvas._layout = layout;
    canvas._genome = genome;
    canvas._problemHits = problemHits;
  }

  function parseSyntenyName(name) {
    // syn_Chr01:123-456+  or syn_Chr01:123-456-
    const m = String(name || "").match(/^syn_([^:]+):(\d+)-(\d+)([+-])?/);
    if (!m) return null;
    return {
      chrom: m[1],
      start: parseInt(m[2], 10),
      end: parseInt(m[3], 10),
      strand: m[4] || "+",
    };
  }

  async function ensureSyntenyLinks() {
    if (d.state.syntenyLinks) return d.state.syntenyLinks;
    if (d.state.syntenyLoading) {
      // Wait briefly for in-flight load
      for (let i = 0; i < 100 && d.state.syntenyLoading; i++) {
        await new Promise((r) => setTimeout(r, 50));
      }
      if (d.state.syntenyLinks) return d.state.syntenyLinks;
    }
    const tr = (d.state.project.tracks || []).find(
      (t) => t.id === "synteny_query"
        || (t.kind === "COLLINEAR" && d.trackGenome(t) === "query")
        || ((t.id || "").includes("synteny") && d.trackGenome(t) === "query")
    );
    const links = [];
    if (!tr) {
      d.state.syntenyLinks = links;
      return links;
    }
    d.state.syntenyLoading = true;
    try {
      const chroms = d.chromListOf("query");
      const batchSize = 8;
      for (let i = 0; i < chroms.length; i += batchSize) {
        const batch = chroms.slice(i, i + batchSize);
        await Promise.all(batch.map(async (c) => {
          try {
            const data = await d.api(
              `/api/tracks/${encodeURIComponent(tr.id)}?chrom=${encodeURIComponent(c.id)}&start=0&end=${c.length}&limit=8000`
            );
            (data.features || []).forEach((f) => {
              const other = parseSyntenyName(f.name);
              if (!other) return;
              links.push({
                qChrom: c.id,
                qStart: f.start,
                qEnd: f.end,
                rChrom: other.chrom,
                rStart: other.start,
                rEnd: other.end,
                strand: other.strand,
              });
            });
          } catch (_) { /* skip */ }
        }));
      }
      // downsample long lists for overview drawing
      if (links.length > 4000) {
        const step = Math.ceil(links.length / 4000);
        d.state.syntenyLinks = links.filter((_, i) => i % step === 0);
      } else {
        d.state.syntenyLinks = links;
      }
    } finally {
      d.state.syntenyLoading = false;
    }
    return d.state.syntenyLinks;
  }

  async function drawOverviewSynteny() {
    const canvas = $("overviewSynteny");
    const qCanvas = $("overviewQuery");
    const rCanvas = $("overviewRef");
    if (!canvas || !qCanvas?._layout || !rCanvas?._layout) return;
    const w = Math.max(80, (qCanvas.parentElement?.clientWidth || 400) - 4);
    // taller in "all" mode so GenomeSyn2.figure2-style cross-chrom ribbons are readable
    const h = overviewHasFocus() ? 56 : 72;
    canvas.width = w * devicePixelRatio;
    canvas.height = h * devicePixelRatio;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#fbfcfd";
    ctx.fillRect(0, 0, w, h);

    const qLayout = qCanvas._layout;
    const rLayout = rCanvas._layout;
    const qMap = Object.fromEntries(qLayout.map((b) => [b.chrom.id, b]));
    const rMap = Object.fromEntries(rLayout.map((b) => [b.chrom.id, b]));

    let links = await ensureSyntenyLinks();
    // After 确定: keep ribbons whose ends are in the applied sets (1-to-many OK).
    // Empty set on a side means "any chrom on that side".
    const qSel = d.state.overviewApplied.query || [];
    const rSel = d.state.overviewApplied.ref || [];
    if (qSel.length || rSel.length) {
      const qSet = new Set(qSel);
      const rSet = new Set(rSel);
      links = links.filter((lnk) => {
        if (qSel.length && !qSet.has(lnk.qChrom)) return false;
        if (rSel.length && !rSet.has(lnk.rChrom)) return false;
        return true;
      });
    }

    const drawRibbon = (qa, qb, ra, rb, color, alpha) => {
      ctx.beginPath();
      ctx.moveTo(qa, 1);
      ctx.lineTo(qb, 1);
      ctx.bezierCurveTo(qb, h * 0.4, rb, h * 0.6, rb, h - 1);
      ctx.lineTo(ra, h - 1);
      ctx.bezierCurveTo(ra, h * 0.6, qa, h * 0.4, qa, 1);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    // Draw same-chrom first (blue), then cross-chrom on top (orange) — figure2 style
    const same = [];
    const cross = [];
    if (links.length) {
      links.forEach((lnk) => {
        (lnk.qChrom === lnk.rChrom ? same : cross).push(lnk);
      });
    } else {
      Object.keys(qMap).forEach((id) => {
        if (!rMap[id]) return;
        same.push({
          qChrom: id, qStart: 0, qEnd: qMap[id].chrom.length,
          rChrom: id, rStart: 0, rEnd: rMap[id].chrom.length,
          strand: "+",
        });
      });
    }

    const paint = (list, color, alpha) => {
      list.forEach((lnk) => {
        const qb = qMap[lnk.qChrom];
        const rb = rMap[lnk.rChrom];
        if (!qb || !rb) return;
        const qa = qb.x + (lnk.qStart / qb.chrom.length) * qb.w;
        const qe = qb.x + (lnk.qEnd / qb.chrom.length) * qb.w;
        const ra = rb.x + (lnk.rStart / rb.chrom.length) * rb.w;
        const re = rb.x + (lnk.rEnd / rb.chrom.length) * rb.w;
        const inv = lnk.strand === "-";
        drawRibbon(
          Math.min(qa, qe), Math.max(qa, qe),
          inv ? Math.max(ra, re) : Math.min(ra, re),
          inv ? Math.min(ra, re) : Math.max(ra, re),
          color,
          alpha
        );
      });
    };
    paint(same, "#6f9a86", 0.16);
    paint(cross, "#b08a62", 0.22);

    if (cross.length && !overviewHasFocus()) {
      ctx.fillStyle = "#8a7355";
      ctx.font = "10px sans-serif";
      ctx.fillText(`跨染色体共线 ${cross.length} 段（可能错装）`, 6, h - 6);
    }
  }

  function hitOverviewLayout(canvas, clientX) {
    const layout = canvas._layout;
    if (!layout) return null;
    const rect = canvas.getBoundingClientRect();
    // Map CSS pixels → layout coords (canvas may be scaled by style width 100%)
    const scaleX = (canvas.width / devicePixelRatio) / Math.max(1, rect.width);
    const px = (clientX - rect.left) * scaleX;
    const hit = layout.find((b) => px >= b.x && px <= b.x + b.w);
    if (!hit) return null;
    const frac = (px - hit.x) / hit.w;
    const pos = Math.floor(frac * hit.chrom.length);
    return { block: hit, px, pos: Math.max(0, Math.min(hit.chrom.length - 1, pos)) };
  }

  function bindOverviewInteract(canvas) {
    if (!canvas || canvas._overviewBound) return;
    canvas._overviewBound = true;
    let moved = false;
    let pickPending = null;

    canvas.addEventListener("pointerdown", (ev) => {
      const hit = hitOverviewLayout(canvas, ev.clientX);
      if (!hit) return;
      const genome = canvas._genome;
      const chromId = hit.block.chrom.id;
      moved = false;
      pickPending = null;
      if (d.state.overviewReorder) {
        const startId = chromId;
        d.state.ovDrag = {
          from: startId, genome, hover: null,
          order: overviewVisibleChroms(genome).map((c) => c.id),
        };
        const ghost = ensureGhost();
        if (ghost) {
          ghost.hidden = false;
          ghost.style.left = `${ev.clientX}px`;
          ghost.style.top = `${ev.clientY}px`;
        }
        drawChromOverview();
        const onUp = (upEv) => {
          window.removeEventListener("pointerup", onUp, true);
          window.removeEventListener("pointermove", onMoveDrag, true);
          const finalOrder = (d.state.ovDrag && d.state.ovDrag.order) ? d.state.ovDrag.order.slice() : null;
          d.state.ovDrag = null;
          if (ghost) ghost.hidden = true;
          const target = hitOverviewLayout(canvas, upEv.clientX);
          if (!target) return;
          const order = finalOrder || overviewVisibleChroms(genome).map((c) => c.id);
          d.state.chromOrder[genome] = order;
          saveChromOrder();
          drawChromOverview();
        };
        let rafPending = false;
        const onMoveDrag = (e) => {
          const tgt = hitOverviewLayout(canvas, e.clientX);
          const hover = tgt ? tgt.block.chrom.id : null;
          if (ghost) {
            ghost.style.left = `${e.clientX}px`;
            ghost.style.top = `${e.clientY}px`;
            ghost.textContent = hover ? `${startId} → ${hover}` : startId;
          }
          if (!d.state.ovDrag || d.state.ovDrag.hover === hover) return;
          d.state.ovDrag.hover = hover;
          const fromIdx = d.state.ovDrag.order.indexOf(startId);
          const toIdx = hover ? d.state.ovDrag.order.indexOf(hover) : -1;
          if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
            d.state.ovDrag.order.splice(toIdx, 0, d.state.ovDrag.order.splice(fromIdx, 1)[0]);
          }
          if (!rafPending) {
            rafPending = true;
            requestAnimationFrame(() => { rafPending = false; drawChromOverview(); });
          }
        };
        window.addEventListener("pointermove", onMoveDrag, true);
        window.addEventListener("pointerup", onUp, true);
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }

      // Click on a problem mark → select it (works for query & ref)
      const scaleX = (canvas.width / devicePixelRatio) / Math.max(1, canvas.getBoundingClientRect().width);
      const px = (ev.clientX - canvas.getBoundingClientRect().left) * scaleX;
      const py = (ev.clientY - canvas.getBoundingClientRect().top)
        * ((canvas.height / devicePixelRatio) / Math.max(1, canvas.getBoundingClientRect().height));
      const hits = canvas._problemHits || [];
      const ph = hits.find((h) => px >= h.x1 && px <= h.x2 && py >= h.y1 && py <= h.y2);
      if (ph && ph.problem) {
        const p = ph.problem;
        const a = d.attrFor(p);
        if (vp().genome !== genome) {
          d.state.genome = genome;
          $("genomeSelect").value = genome;
          d.fillChromSelect();
        }
        d.state.activeProblem = p.label;
        d.setLinkedRefFromAttr(a, d.problemGenome(p));
        d.selectFeature({
          chrom: p.chrom,
          start: (p.start || 1) - 1,
          end: p.end,
          name: p.label,
          type: p.type,
          source: "overview",
        });
        d.gotoRegion(p.chrom, (p.start || 1) - 1, p.end);
        d.showDetail(p, a);
        d.renderProblemLists();
        d.scrollProblemListToActive();
        return;
      }

      // Default click = multi-pick highlight only (no filter until 确定).
      // Drag = navigate orange viewport. Alt+click also starts drag immediately.
      pickPending = { genome, chromId };
      canvas.setPointerCapture(ev.pointerId);
      const span = Math.max(50, vp().end - vp().start);
      d.state.overviewDrag = {
        genome,
        chrom: chromId,
        length: hit.block.chrom.length,
        span,
        originX: ev.clientX,
        pos0: hit.pos,
        navigate: !!(ev.altKey),
      };
      if (ev.altKey) {
        // Alt+click/drag: jump viewport without changing pick set
        const L = hit.block.chrom.length;
        const half = Math.floor(span / 2);
        let s0 = Math.max(0, hit.pos - half);
        let e0 = Math.min(L, s0 + span);
        if (e0 - s0 < span) s0 = Math.max(0, e0 - span);
        d.state.genome = genome;
        $("genomeSelect").value = genome;
        d.fillChromSelect();
        global.AsmLensViewport.set({ chrom: chromId, start: s0, end: e0 }, { length: L });
        $("chromSelect").value = chromId;
        d.setLocusBox();
        drawChromOverview();
      }
    });

    canvas.addEventListener("pointermove", (ev) => {
      if (d.state.overviewDrag) {
        if (Math.abs(ev.clientX - d.state.overviewDrag.originX) > 4) {
          moved = true;
          // First drag movement → switch from pick to navigate
          if (!d.state.overviewDrag.navigate) {
            d.state.overviewDrag.navigate = true;
            const genome = d.state.overviewDrag.genome;
            const chromId = d.state.overviewDrag.chrom;
            const L = d.state.overviewDrag.length;
            const sp = d.state.overviewDrag.span;
            const half = Math.floor(sp / 2);
            let s1 = Math.max(0, d.state.overviewDrag.pos0 - half);
            let e1 = Math.min(L, s1 + sp);
            if (e1 - s1 < sp) s1 = Math.max(0, e1 - sp);
            d.state.genome = genome;
            $("genomeSelect").value = genome;
            d.fillChromSelect();
            global.AsmLensViewport.set({ chrom: chromId, start: s1, end: e1 }, { length: L });
            $("chromSelect").value = chromId;
            d.setLocusBox();
          }
        }
        if (!d.state.overviewDrag.navigate) return;
        const hit = hitOverviewLayout(canvas, ev.clientX);
        if (!hit || hit.block.chrom.id !== d.state.overviewDrag.chrom) return;
        const span = d.state.overviewDrag.span;
        const L = d.state.overviewDrag.length;
        const half = Math.floor(span / 2);
        let s2 = Math.max(0, hit.pos - half);
        let e2 = Math.min(L, s2 + span);
        if (e2 - s2 < span) s2 = Math.max(0, e2 - span);
        global.AsmLensViewport.set({ start: s2, end: e2 }, { length: L });
        d.setLocusBox();
        drawChromOverview();
        return;
      }
      // hover highlight (floating)
      const hit = hitOverviewLayout(canvas, ev.clientX);
      const next = hit ? { genome: canvas._genome, id: hit.block.chrom.id } : null;
      const same = (!!d.state.overviewHover === !!next)
        && d.state.overviewHover?.genome === next?.genome
        && d.state.overviewHover?.id === next?.id;
      if (!same) {
        d.state.overviewHover = next;
        drawChromOverview();
      }
    });

    canvas.addEventListener("pointerleave", () => {
      if (d.state.overviewHover?.genome === canvas._genome) {
        d.state.overviewHover = null;
        drawChromOverview();
      }
    });

    canvas.addEventListener("pointerup", () => {
      if (!d.state.overviewDrag) return;
      const drag = d.state.overviewDrag;
      d.state.overviewDrag = null;
      if (!moved && pickPending && !drag.navigate) {
        // Click without drag → toggle pick highlight (stay in full-chrom layout)
        toggleOverviewPick(pickPending.genome, pickPending.chromId);
        drawChromOverview();
        const nq = d.state.overviewPicked.query.length;
        const nr = d.state.overviewPicked.ref.length;
        status(
          nq || nr
            ? `已高亮 组装[${d.state.overviewPicked.query.join(",") || "—"}] × 参考[${d.state.overviewPicked.ref.join(",") || "—"}] · 点「确定」查看共线`
            : "已取消高亮"
        );
        pickPending = null;
        return;
      }
      pickPending = null;
      d.renderAll();
      if (moved) status(`视图 ${vp().chrom}:${fmt(vp().start + 1)}-${fmt(vp().end)}`);
    });

    canvas.addEventListener("pointercancel", () => {
      d.state.overviewDrag = null;
      pickPending = null;
    });
  }

  function legendKeyForType(t) {
    if (t === "GAP_Q" || t === "GAP_R") return "gap";
    if (t.startsWith("ZERO")) return "zero";
    if (t === "LOW_Q" || t === "LOW_R" || t === "LOW_COV") return "low";
    if (d.craqTypes.has(t) || t === "LOW_QV" || t === "CRAQ_LOWCOV") return "craq";
    if (t === "SYRI_INV" || t === "INV") return "inv";
    if (t === "SYRI_TRANS" || t === "TRANS") return "trans";
    if (t === "SYRI_DUP" || t === "DUP") return "dup";
    if (t.startsWith("SYRI") || t === "COLLINEAR" || t === "NOTAL") return "syn";
    if (t === "ATTR_Q" || t === "ATTR_R") return "low";
    return "syn";
  }

  function legendOn(key) {
    return d.state.ovLegendOn[key] === true;
  }

  function overviewMarkColor(p) {
    const t = p.type || "";
    if (t === "GAP_Q" || t === "GAP_R") return "#2c3e50";
    if (t === "SYRI_INV" || t === "INV") return "#d9822b";
    if (t === "SYRI_TRANS" || t === "TRANS") return "#c0392b";
    if (t === "SYRI_DUP" || t === "DUP") return "#16a085";
    if (t.startsWith("SYRI")) return "#7f8c8d";
    if (t === "ZERO_COV" || t === "ZERO_Q" || t === "ZERO_R") return d.flagColors.zero;
    if (d.craqTypes.has(t) && t !== "CRAQ_LOWCOV") return d.flagColors.craq;
    if (t === "CRAQ_LOWCOV" || t === "LOW_QV") return d.flagColors.craq;
    if (t === "LOW_COV" || t === "LOW_Q" || t === "LOW_R") return d.flagColors.low;
    if (t === "ATTR_Q" || t === "ATTR_R") return d.flagColors.attr;
    return "#1a1f24";
  }

  function overviewMarkTrackSpecs(genome) {
    if (genome === "ref") {
      return [
        { match: (t) => t.id === "ref_zero_coverage" || t.kind === "ZERO_R", color: d.flagColors.zero },
        { match: (t) => t.id === "ref_low_coverage" || t.kind === "LOW_R", color: d.flagColors.low },
        { match: (t) => d.trackGenome(t) === "ref" && (d.craqTypes.has(t.kind) || t.kind === "LOW_QV" || /craq/i.test(t.id || "")), color: d.flagColors.craq },
      ];
    }
    return [
      { match: (t) => t.id === "query_zero_coverage" || t.kind === "ZERO_Q" || t.id === "zero_coverage", color: d.flagColors.zero },
      { match: (t) => t.id === "query_low_coverage" || t.kind === "LOW_Q" || t.id === "low_coverage", color: d.flagColors.low },
      { match: (t) => d.trackGenome(t) === "query" && (d.craqTypes.has(t.kind) || t.kind === "LOW_QV" || /craq/i.test(t.id || "")), color: d.flagColors.craq },
    ];
  }

  function overviewMarkSpecsForFeatures(genome) {
    const all = overviewMarkTrackSpecs(genome);
    const out = [];
    if (d.state.features.coverage) {
      const lv = d.state.lowcovLevel || "zero";
      out.push(...all.filter((s) => s.color === d.flagColors.zero));
      if (lv !== "zero") out.push(...all.filter((s) => s.color === d.flagColors.low));
    }
    if (d.state.features.craq) {
      out.push(...all.filter((s) => s.color === d.flagColors.craq));
    }
    return out;
  }

  async function loadOverviewMarkTracks(genome, chrom, length) {
    const lv = d.state.lowcovLevel || "zero";
    const minLen = d.state.lowcovMinLen ?? 1000;
    const featKey = `c${d.state.features.coverage ? 1 : 0}q${d.state.features.craq ? 1 : 0}|${lv}|L${minLen}`;
    const key = `${genome}:${chrom}:${featKey}`;
    if (d.state.overviewMarkCache[key]) return d.state.overviewMarkCache[key];
    const out = [];
    const tracks = d.state.project?.tracks || [];
    const specs = overviewMarkSpecsForFeatures(genome);
    if (!specs.length) {
      d.state.overviewMarkCache[key] = out;
      return out;
    }
    await Promise.all(specs.map(async (spec) => {
      const tr = tracks.find(spec.match);
      if (!tr || tr.type === "bedgraph") return;
      try {
        const data = await d.api(
          `/api/tracks/${encodeURIComponent(tr.id)}?chrom=${encodeURIComponent(chrom)}&start=0&end=${length || 1}&limit=20000`
        );
        (data.features || []).forEach((f) => {
          const len = Math.max(1, (f.end || 0) - (f.start || 0));
          if (len < minLen) return;
          out.push({ start: f.start, end: f.end, color: spec.color });
        });
      } catch (_) { /* skip */ }
    }));
    d.state.overviewMarkCache[key] = out;
    return out;
  }

  function overviewHasFocus() {
    return (d.state.overviewApplied.query.length + d.state.overviewApplied.ref.length) > 0;
  }

  function applyChromOrder(list, genome) {
    const order = d.state.chromOrder && d.state.chromOrder[genome];
    if (!order || !order.length) return list;
    const rank = new Map(order.map((id, i) => [id, i]));
    return list.slice().sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id) : 1e9;
      const rb = rank.has(b.id) ? rank.get(b.id) : 1e9;
      return ra - rb;
    });
  }

  function chromOrderKey() {
    return `asmlens.chromOrder.${d.state.project?.name || "project"}`;
  }

  function loadChromOrder() {
    try {
      const raw = window.AsmLensStorage.get(chromOrderKey(), null);
      d.state.chromOrder = raw && typeof raw === "object" ? raw : {};
    } catch (_) { d.state.chromOrder = {}; }
  }

  function saveChromOrder() {
    try { window.AsmLensStorage.set(chromOrderKey(), d.state.chromOrder); } catch (_) {}
  }

  function overviewVisibleChroms(genome) {
    if (d.state.ovDrag && d.state.ovDrag.genome === genome && d.state.ovDrag.order) {
      const all = d.chromListOf(genome);
      const byId = new Map(all.map((c) => [c.id, c]));
      const ordered = d.state.ovDrag.order.map((id) => byId.get(id)).filter(Boolean);
      const rest = all.filter((c) => !d.state.ovDrag.order.includes(c.id));
      return ordered.concat(rest);
    }
    const skip = genome === "ref"
      ? new Set((d.state.project && d.state.project.organelles && d.state.project.organelles.ref) || [])
      : new Set();
    if (skip.size) {
      const all = d.activeChromList(genome);
      const kept = all.filter((c) => !skip.has(c.id));
      if (kept.length) return applyChromOrder(kept, genome);
    }

    const all = d.chromListOf(genome);
    // Only filter AFTER 确定 (applied). While picking, always show all chroms.
    const sel = d.state.overviewApplied[genome] || [];
    if (!sel.length) return applyChromOrder(all, genome);
    const set = new Set(sel);
    const picked = all.filter((c) => set.has(c.id));
    return applyChromOrder(picked.length ? picked : all, genome);
  }

  function inferTelomereInfo() {
    d.state.telomereInfo = {};
    d.chromListOf("query").concat(d.chromListOf("ref")).forEach((c) => {
      const id = String(c.id || "");
      const isScaf = /^scaffold/i.test(id) || /^contig/i.test(id) || /^utg/i.test(id);
      const isChr = /^chr/i.test(id);
      d.state.telomereInfo[c.id] = {
        left: !isScaf && isChr,
        right: !isScaf && isChr,
      };
    });
  }

  function telomereEnds(chromId) {
    return d.state.telomereInfo[chromId] || { left: false, right: false };
  }

  async function ensureTelomereInfo(chromIds) {
    inferTelomereInfo();
    const teloTracks = (d.state.project?.tracks || []).filter(
      (t) => /telo/i.test(t.id || "") || /telo/i.test(t.name || "") || t.kind === "TELO"
    );
    if (!teloTracks.length) return;
    const scope = chromIds && chromIds.length
      ? chromIds
      : d.detailChromScope();
    if (!scope.length) return; // whole-genome: name heuristic only, no track scan
    const scopeSet = new Set(scope);
    const jobs = [];
    for (const genome of ["query", "ref"]) {
      for (const c of d.chromListOf(genome)) {
        if (!scopeSet.has(c.id)) continue;
        for (const tr of teloTracks) {
          if (d.trackGenome(tr) !== genome && teloTracks.length > 1) continue;
          jobs.push((async () => {
            try {
              const data = await d.api(
                `/api/tracks/${encodeURIComponent(tr.id)}?chrom=${encodeURIComponent(c.id)}&start=0&end=${c.length}&limit=500`
              );
              if ((data.features || []).length) {
                const pad = Math.max(1000, Math.floor(c.length * 0.002));
                let left = false;
                let right = false;
                data.features.forEach((f) => {
                  if (f.start <= pad) left = true;
                  if (f.end >= c.length - pad) right = true;
                });
                d.state.telomereInfo[c.id] = { left, right };
              }
            } catch (_) { /* skip */ }
          })());
        }
      }
    }
    if (jobs.length) await Promise.all(jobs);
  }

  function toggleOverviewPick(genome, chromId) {
    const list = (d.state.overviewPicked[genome] || []).slice();
    const i = list.indexOf(chromId);
    if (i >= 0) list.splice(i, 1);
    else list.push(chromId);
    d.state.overviewPicked[genome] = list;
    updateOverviewSelChips();
  }

  function updateOverviewSelChips() {
    const paint = (elId, genome) => {
      const el = $(elId);
      if (!el) return;
      el.classList.toggle("is-ref", genome === "ref");
      const chips = el.querySelector(".chips");
      if (!chips) return;
      const sel = d.state.overviewPicked[genome] || [];
      if (!sel.length) {
        chips.textContent = "未选";
        return;
      }
      chips.innerHTML = sel.map((id) => `<span class="chip">${id}</span>`).join("");
    };
    paint("overviewSelQuery", "query");
    paint("overviewSelRef", "ref");
  }

  async function applyOverviewPick() {
    const q = (d.state.overviewPicked.query || []).slice();
    const r = (d.state.overviewPicked.ref || []).slice();
    if (!q.length && !r.length) {
      status("请先点击选择染色体，再点确定");
      return;
    }
    d.state.overviewApplied = { query: q, ref: r };
    updateOverviewSelChips();
    status("已选定染色体，正在按功能区加载标注…");
    await ensureTelomereInfo([...q, ...r]);
    await d.ensureDetailData();
    d.renderProblemLists();
    await drawChromOverview();
    status(
      `已应用：组装[${q.join(",") || "—"}] × 参考[${r.join(",") || "—"}] · 勾选功能区可继续加载`
    );
  }

  async function clearOverviewSelection() {
    d.state.overviewPicked = { query: [], ref: [] };
    d.state.overviewApplied = { query: [], ref: [] };
    updateOverviewSelChips();
    d.renderProblemLists();
    await drawChromOverview();
    status("已恢复全基因组概览（仅共线）");
  }

  function installOverviewResize(dlg) {
    if (!dlg || dlg._rzBound) return;
    dlg._rzBound = true;
    const dirs = [
      ["n", "ns-resize"], ["s", "ns-resize"], ["e", "ew-resize"], ["w", "ew-resize"],
    ];
    dirs.forEach(([dir, cursor]) => {
      const h = document.createElement("div");
      h.className = `ovp-rz ovp-rz-${dir}`;
      h.style.cursor = cursor;
      h.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const r = dlg.getBoundingClientRect();
        const start = { x: ev.clientX, y: ev.clientY, w: r.width, h: r.height, l: r.left, t: r.top };
        h.setPointerCapture(ev.pointerId);
        const onMove = (e) => {
          let w = start.w, hh = start.h, l = start.l, t = start.t;
          if (dir.includes("e")) w = Math.max(720, start.w + (e.clientX - start.x));
          if (dir.includes("s")) hh = Math.max(420, start.h + (e.clientY - start.y));
          if (dir.includes("w")) {
            const nw = Math.max(720, start.w - (e.clientX - start.x));
            l = start.l + (start.w - nw); w = nw;
          }
          if (dir.includes("n")) {
            const nh = Math.max(420, start.h - (e.clientY - start.y));
            t = start.t + (start.h - nh); hh = nh;
          }
          dlg.style.position = "fixed";
          dlg.style.margin = "0";
          dlg.style.width = `${w}px`;
          dlg.style.height = `${hh}px`;
          dlg.style.left = `${l}px`;
          dlg.style.top = `${t}px`;
          drawChromOverview();
        };
        const onUp = () => {
          h.removeEventListener("pointermove", onMove);
          h.removeEventListener("pointerup", onUp);
          try {
            window.AsmLensStorage.set("asmlens.ovpSize", {
              w: dlg.style.width, h: dlg.style.height, l: dlg.style.left, t: dlg.style.top,
            });
          } catch (_) {}
        };
        h.addEventListener("pointermove", onMove);
        h.addEventListener("pointerup", onUp);
      });
      dlg.appendChild(h);
    });
  }

  function restoreOverviewSize(dlg) {
    try {
      const saved = window.AsmLensStorage.get("asmlens.ovpSize", null);
      if (!saved || !saved.w) return;
      dlg.style.position = "fixed";
      dlg.style.margin = "0";
      dlg.style.width = saved.w;
      dlg.style.height = saved.h;
      if (saved.l) dlg.style.left = saved.l;
      if (saved.t) dlg.style.top = saved.t;
    } catch (_) {}
  }

  function ensureGhost() {
    return null;
    let g = document.getElementById("ovpGhost");
    if (!g) {
      g = document.createElement("div");
      g.id = "ovpGhost";
      g.className = "ovp-ghost";
      g.hidden = true;
      document.body.appendChild(g);
    }
    return g;
  }

  function openOverviewPage() {
    const dlg = $("overviewPage");
    const host = $("overviewPageHost");
    const ov = $("chromOverview");
    if (!dlg || !host || !ov) return;
    if (!overviewHome) overviewHome = { parent: ov.parentElement, next: ov.nextSibling };
    host.appendChild(ov);
    d.state.overviewPageOpen = true;
    d.state.overviewReorder = true;
    if ($("btnOvReorder")) $("btnOvReorder").textContent = "\u91cd\u6392\uff1a\u5f00";
    if (d.state.ovpOnly) {
      dlg.style.width = "100vw";
      dlg.style.height = "100vh";
    }
    installOverviewResize(dlg);
    const head = dlg.querySelector("#ovpDragbar");
    if (head && !head._dragBound) {
      head._dragBound = true;
      head.addEventListener("pointerdown", (ev) => {
        if (ev.target.closest("button, select, input, label")) return;
        const r = dlg.getBoundingClientRect();
        const sx = ev.clientX, sy = ev.clientY, sl = r.left, st = r.top;
        head.setPointerCapture(ev.pointerId);
        const mv = (e) => {
          dlg.style.position = "fixed";
          dlg.style.margin = "0";
          dlg.style.left = `${sl + (e.clientX - sx)}px`;
          dlg.style.top = `${st + (e.clientY - sy)}px`;
        };
        const up = () => {
          head.removeEventListener("pointermove", mv);
          head.removeEventListener("pointerup", up);
        };
        head.addEventListener("pointermove", mv);
        head.addEventListener("pointerup", up);
      });
    }
    restoreOverviewSize(dlg);
    if (!dlg.open) {
      if (d.state.ovpOnly) dlg.show(); else dlg.showModal();
    }
    const st = $("ovpStats");
    if (st) st.textContent = overviewStatsText();
    drawChromOverview();
  }

  function closeOverviewPage() {
    const dlg = $("overviewPage");
    const ov = $("chromOverview");
    if (overviewHome && ov) {
      overviewHome.parent.insertBefore(ov, overviewHome.next);
    }
    d.state.overviewPageOpen = false;
    if (dlg && dlg.open) dlg.close();
    drawChromOverview();
  }

  function overviewStatsText() {
    const qc = (d.state.qc && d.state.qc.qc) || {};
    const c = qc.contiguity || {};
    const acc = qc.accuracy || {};
    const cov = qc.coverage || {};
    const parts = [];
    if (c.total_length) parts.push(`组装 ${(c.total_length/1e6).toFixed(1)} Mb`);
    if (c.n50) parts.push(`N50 ${(c.n50/1e6).toFixed(2)} Mb`);
    if (c.gap_count !== undefined) parts.push(`Gap ${c.gap_count}`);
    if (acc.qv) parts.push(`QV ${acc.qv}`);
    if (cov.zero_pct !== undefined) parts.push(`零覆盖 ${cov.zero_pct}%`);
    return parts.join(" · ");
  }

  function buildOverviewExportScene() {
    const qChroms = overviewVisibleChroms("query");
    const rChroms = overviewVisibleChroms("ref");
    if (!qChroms.length || !rChroms.length) return null;
    const qc = $("overviewQuery");
    const plotW = Math.max(900, qc ? qc.clientWidth : 1200);
    const pad = 16, labelW = 48, rowH = 26, synH = 84;
    const width = plotW + labelW + pad * 2;
    const height = pad + 26 + rowH + synH + rowH + pad + 16;
    const qLayout = buildOverviewLayout(qChroms, plotW);
    const rLayout = buildOverviewLayout(rChroms, plotW);
    const qY = pad + 26;
    const rY = qY + rowH + synH + 10;
    const items = [];
    items.push({ t: "text", x: pad, y: pad + 12, text: "AsmLens \u00b7 \u5168\u57fa\u56e0\u7ec4\u5171\u7ebf", size: 13, fill: "#20262c" });
    const drawRow = (layout, y, label) => {
      items.push({ t: "text", x: pad, y: y + 17, text: label, size: 11, fill: "#5b6672" });
      layout.forEach((b) => {
        items.push({ t: "rect", x: labelW + b.x, y, w: b.w, h: rowH, fill: "#dfe8f0", stroke: "#aebfcd" });
        if (b.w > 36) {
          items.push({ t: "text", x: labelW + b.x + 4, y: y + 17, text: b.chrom.id, size: 9, fill: "#33414d" });
        }
      });
    };
    drawRow(qLayout, qY, "\u7ec4\u88c5");
    drawRow(rLayout, rY, "\u53c2\u8003");
    const qMap = new Map(qLayout.map((b) => [b.chrom.id, b]));
    const rMap = new Map(rLayout.map((b) => [b.chrom.id, b]));
    const yTop = qY + rowH;
    const yBot = rY;
    (d.state.syntenyLinks || []).forEach((L) => {
      const qb = qMap.get(L.qChrom);
      const rb = rMap.get(L.rChrom);
      if (!qb || !rb) return;
      const qx1 = labelW + qb.x + (L.qStart / qb.chrom.length) * qb.w;
      const qx2 = labelW + qb.x + (L.qEnd / qb.chrom.length) * qb.w;
      const rx1 = labelW + rb.x + (L.rStart / rb.chrom.length) * rb.w;
      const rx2 = labelW + rb.x + (L.rEnd / rb.chrom.length) * rb.w;
      const pts = [];
      const N = 14;
      for (let i = 0; i <= N; i += 1) {
        const t = i / N;
        pts.push([qx1 + (rx1 - qx1) * t, yTop + (yBot - yTop) * t]);
      }
      for (let i = N; i >= 0; i -= 1) {
        const t = i / N;
        pts.push([qx2 + (rx2 - qx2) * t, yTop + (yBot - yTop) * t]);
      }
      items.push({
        t: "poly", pts, stroke: "none",
        fill: L.qChrom === L.rChrom ? "#c9d8e4" : "#e2c9a8",
      });
    });
    return { width, height, items };
  }

  async function exportOverviewPng() {
    if (d.state.ovMode === "circos") {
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
      return;
    }
    const q = $("overviewQuery"), syn = $("overviewSynteny"), r = $("overviewRef");
    if (!q || !r) return;
    const pad = 16, labelW = 46, gap = 8;
    const w = Math.max(800, q.clientWidth + labelW + pad * 2);
    const heights = [q.clientHeight, syn && !$("overviewSynRow").hidden ? syn.clientHeight : 0, r.clientHeight];
    const height = pad * 2 + heights.reduce((a, b) => a + b + gap, 0) + 20;
    const canvas = document.createElement("canvas");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * dpr; canvas.height = height * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, height);
    ctx.fillStyle = "#232a30"; ctx.font = "bold 13px sans-serif";
    ctx.fillText(`AsmLens · 全基因组共线 · ${d.state.project?.name || ""}`, pad, pad + 12);
    let y = pad + 24;
    [["组装", q], [syn && !$("overviewSynRow").hidden ? "共线" : "", syn], ["参考", r]].forEach(([label, cv]) => {
      if (!cv || !label) return;
      ctx.fillStyle = "#5b6672"; ctx.font = "11px sans-serif";
      ctx.fillText(label, pad, y + cv.clientHeight / 2 + 4);
      ctx.drawImage(cv, pad + labelW, y, cv.clientWidth, cv.clientHeight);
      y += cv.clientHeight + gap;
    });
    const fmt = ($("ovpFormat") && $("ovpFormat").value) || "png";
    const base = `asmlens_overview_${d.state.project?.name || "genome"}`;
    if (fmt === "png" || fmt === "jpeg") {
      const mime = fmt === "png" ? "image/png" : "image/jpeg";
      const blob = await new Promise((res) => canvas.toBlob(res, mime, 0.92));
      const name = await d.saveBlobAs(blob, `${base}.${fmt === "png" ? "png" : "jpg"}`, mime);
      status(`已导出概览图 → ${name}`);
      return;
    }
    const scene = buildOverviewExportScene();
    if (!scene) { status("没有可导出的共线数据"); return; }
    if (fmt === "svg") {
      const name = await d.saveBlobAs(
        new Blob([d.sceneToSvg(scene)], { type: "image/svg+xml;charset=utf-8" }),
        `${base}.svg`, "image/svg+xml",
      );
      status(`已导出矢量 SVG → ${name}`);
      return;
    }
    const bytes = d.sceneToPdf(scene);
    const name = await d.saveBlobAs(new Blob([bytes], { type: "application/pdf" }), `${base}.pdf`, "application/pdf");
    status(`已导出矢量 PDF → ${name}`);
  }
  global.AsmLensOverview = {
    install,
    drawChromOverview,
    overviewViewportFor,
    buildOverviewLayout,
    chromBodyPath,
    drawChromBody,
    drawOverviewCanvas,
    parseSyntenyName,
    ensureSyntenyLinks,
    drawOverviewSynteny,
    hitOverviewLayout,
    bindOverviewInteract,
    legendKeyForType,
    legendOn,
    overviewMarkColor,
    overviewMarkTrackSpecs,
    overviewMarkSpecsForFeatures,
    loadOverviewMarkTracks,
    overviewHasFocus,
    applyChromOrder,
    chromOrderKey,
    loadChromOrder,
    saveChromOrder,
    overviewVisibleChroms,
    inferTelomereInfo,
    telomereEnds,
    ensureTelomereInfo,
    toggleOverviewPick,
    updateOverviewSelChips,
    applyOverviewPick,
    clearOverviewSelection,
    installOverviewResize,
    restoreOverviewSize,
    ensureGhost,
    openOverviewPage,
    closeOverviewPage,
    overviewStatsText,
    buildOverviewExportScene,
    exportOverviewPng,
  };
})(window);
