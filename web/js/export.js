/**
 * AsmLens main-view export: SVG scene builder, vector (SVG/PDF) writers,
 * canvas composite for PNG/JPEG, the save-file helper and the export dialog hook.
 *
 * The overview page has its own vector exporter in overview.js; the two share
 * only saveBlobAs / sceneToSvg / sceneToPdf, which are injected from here.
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

  function fmt(n) {
    return global.AsmLensUtil.fmt(n);
  }

  function escapeXml(s) {
    return global.AsmLensUtil.escapeXml(s);
  }

  /**
   * Wire the export layer to app.js internals.
   *
   * @param {object} deps
   *   state            global state object
   *   flagColors       FLAG_COLORS map (overlay fallback colors)
   *   statusColors     STATUS_COLOR map (attribution fills)
   *   niceStep         ruler tick step
   *   statusFromName   attribution status → key
   *   isEmptyProject   true while no bundle is open
   */
  function install(deps) {
    d = deps || {};
  }

  function buildSvgString() {
    const labelW = 150;
    const trackGap = 8;
    const rulerH = 28;
    const pad = 12;
    const widths = d.state.lastTrackData.map((t) => (t.width || 600) + labelW + pad * 2);
    const width = Math.max(640, ...(widths.length ? widths : [640]));
    const plotW = width - labelW - pad * 2;
    let y = pad;
    const parts = [];
    const span = Math.max(1, d.state.end - d.state.start);
    parts.push(`<g transform="translate(${pad + labelW},${y})">`);
    parts.push(`<rect x="0" y="0" width="${plotW}" height="${rulerH}" fill="#fff" stroke="#d5dde5"/>`);
    parts.push(`<text x="6" y="14" font-size="12" fill="#5c6b7a" font-family="monospace">${escapeXml(d.state.chrom || "")}</text>`);
    const nice = d.niceStep(span / 8);
    const first = Math.ceil(d.state.start / nice) * nice;
    for (let x = first; x <= d.state.end; x += nice) {
      const px = ((x - d.state.start) / span) * plotW;
      parts.push(`<line x1="${px}" y1="18" x2="${px}" y2="28" stroke="#c5d0da"/>`);
      parts.push(`<text x="${px + 3}" y="14" font-size="11" fill="#1a1f24" font-family="monospace">${fmt(x + 1)}</text>`);
    }
    parts.push(`</g>`);
    y += rulerH + trackGap;

    d.state.lastTrackData.forEach((td) => {
      const h = td.height || 36;
      const tr = td.track;
      const data = td.data || {};
      // 对侧窗口（双基因组覆盖轨 / ratio、same_bp 模式）有自己的 locus，
      // 导出时必须按各自的窗口换算像素，否则参考轨会整体错位。
      const loc = td.locus || data.locus || {
        chrom: d.state.chrom,
        start: d.state.start,
        end: d.state.end,
        genome: d.state.genome,
      };
      const tSpan = Math.max(1, loc.end - loc.start);
      const locusTxt = `${loc.chrom || ""}:${fmt(loc.start + 1)}-${fmt(loc.end)}`
        + (loc.genome && loc.genome !== d.state.genome ? ` [${loc.genome}]` : "");
      parts.push(`<text x="${pad}" y="${y + 13}" font-size="12" fill="#1a1f24" font-family="sans-serif">${escapeXml(tr.name)}</text>`);
      parts.push(`<text x="${pad}" y="${y + Math.min(26, h + 2)}" font-size="10" fill="#5c6b7a" font-family="monospace">${escapeXml(locusTxt)}</text>`);
      parts.push(`<g transform="translate(${pad + labelW},${y})">`);
      parts.push(`<rect x="0" y="0" width="${plotW}" height="${h}" fill="#fafcfd" stroke="#d5dde5"/>`);
      const feats = data.features || [];
      if (data.type === "bedgraph") {
        const vmax = data.vmax || 1;
        const color = data.color || "#0b6e99";
        const bandH = data.bandH || 14;
        const plotH = data.plotH || (h - bandH);
        feats.forEach((f) => {
          const x1 = ((f.start - loc.start) / tSpan) * plotW;
          const x2 = ((f.end - loc.start) / tSpan) * plotW;
          const barH = ((f.value || 0) / vmax) * (plotH - 4);
          parts.push(
            `<rect x="${x1}" y="${plotH - barH}" width="${Math.max(1, x2 - x1)}" height="${barH}" fill="${color}" opacity="0.75"/>`
          );
        });
        (data.overlays || []).forEach((f) => {
          const x1 = ((f.start - loc.start) / tSpan) * plotW;
          const x2 = ((f.end - loc.start) / tSpan) * plotW;
          parts.push(
            `<rect x="${x1}" y="${plotH + 3}" width="${Math.max(2, x2 - x1)}" height="${bandH - 4}" fill="${f.color || d.flagColors.low}" opacity="0.9"/>`
          );
        });
      } else {
        feats.forEach((f) => {
          const x1 = ((f.start - loc.start) / tSpan) * plotW;
          const x2 = ((f.end - loc.start) / tSpan) * plotW;
          let fill = data.color || tr.color || "#0b6e99";
          if (data.attribution) {
            const st = d.statusFromName(f.name);
            if (st) fill = d.statusColors[st];
          }
          if (data.gap) fill = "#2c3e50";
          parts.push(
            `<rect x="${x1}" y="6" width="${Math.max(2, x2 - x1)}" height="${h - 12}" fill="${fill}" opacity="0.9"/>`
          );
        });
      }
      parts.push(`</g>`);
      y += h + trackGap;
    });

    const height = y + pad;
    const title = escapeXml(`${d.state.project?.name || "AsmLens"} | ${d.state.chrom}:${d.state.start + 1}-${d.state.end}`);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n`
      + `<title>${title}</title>\n`
      + `<rect width="100%" height="100%" fill="#ffffff"/>\n`
      + parts.join("\n")
      + `\n</svg>\n`;
    return { svg, width, height };
  }

  function exportBaseName() {
    return `asmlens_${d.state.genome}_${d.state.chrom || "view"}_${d.state.start + 1}_${d.state.end}`;
  }

  function svgToCanvas(svg, width, height) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(width);
        canvas.height = Math.ceil(height);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        resolve(canvas);
      };
      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(e || new Error("SVG 渲染失败"));
      };
      img.src = url;
    });
  }

  function jpegToPdf(jpegBytes, width, height) {
    const enc = (s) => new TextEncoder().encode(s);
    const parts = [];
    const offsets = [0];
    const push = (chunk) => {
      if (typeof chunk === "string") chunk = enc(chunk);
      parts.push(chunk);
    };
    const lenSoFar = () => parts.reduce((n, p) => n + p.length, 0);
    push("%PDF-1.4\n");
    offsets[1] = lenSoFar();
    push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    offsets[2] = lenSoFar();
    push("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
    offsets[3] = lenSoFar();
    push(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] `
      + `/Contents 4 0 R /Resources << /XObject << /Im0 5 0 R >> >> >>\nendobj\n`
    );
    const content = `q ${width} 0 0 ${height} 0 0 cm /Im0 Do Q\n`;
    offsets[4] = lenSoFar();
    push(`4 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);
    offsets[5] = lenSoFar();
    push(
      `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} `
      + `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    push(jpegBytes);
    push("\nendstream\nendobj\n");
    const xrefAt = lenSoFar();
    push(`xref\n0 6\n0000000000 65535 f \n`);
    for (let i = 1; i <= 5; i++) push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
    push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);
    const total = lenSoFar();
    const out = new Uint8Array(total);
    let off = 0;
    for (const p of parts) {
      out.set(p, off);
      off += p.length;
    }
    return out;
  }

  async function saveBlobAs(blob, filename, mime) {
    if (window.showSaveFilePicker) {
      const ext = filename.includes(".") ? "." + filename.split(".").pop() : "";
      const handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{
          description: "AsmLens export",
          accept: { [mime]: ext ? [ext] : [] },
        }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return handle.name || filename;
    }
    // fallback: browser download (user picks folder in save dialog of browser)
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
    return filename;
  }

  function mixColor(hex, alpha) {
    const h = String(hex || "#8aa").replace("#", "");
    const full = h.length === 3 ? h.split("").map((ch) => ch + ch).join("") : h;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    const a = Math.max(0, Math.min(1, Number(alpha)));
    const to = (v) => Math.round(v * a + 255 * (1 - a));
    return `#${[to(r), to(g), to(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  }

  function pdfLabel(text) {
    const raw = String(text || "");
    for (const [zh, en] of PDF_LABELS) {
      if (raw.includes(zh)) return en;
    }
    return raw.replace(/[^\x20-\x7e]/g, "").trim() || "track";
  }

  function buildExportScene() {
    const pad = 12;
    const gap = 8;
    const headerH = 46;
    const labelW = 150;
    const rows = (d.state.lastTrackData || []).filter((td) => td && td.track);
    if (!rows.length) return null;
    let plotW = 600;
    rows.forEach((td) => { plotW = Math.max(plotW, td.width || 600); });
    const width = pad * 2 + labelW + plotW;
    const height = headerH + rows.reduce((sum, td) => sum + (td.height || 36) + gap, 0) + pad;
    const items = [];
    const plotX = pad + labelW;
    items.push({ t: "text", x: pad, y: 18, text: String(d.state.project?.name || "AsmLens"), size: 14, fill: "#20262c" });
    items.push({
      t: "text", x: pad, y: 38, size: 11, fill: "#5b6672",
      text: `${d.state.genome === "ref" ? "Ref" : "Asm"} ${d.state.chrom}:${d.state.start + 1}-${d.state.end}`,
    });
    let y = headerH;
    rows.forEach((td) => {
      const h = td.height || 36;
      const loc = td.locus || (td.data && td.data.locus)
        || { chrom: d.state.chrom, start: d.state.start, end: d.state.end, genome: d.state.genome };
      const span = Math.max(1, loc.end - loc.start);
      const X = (bp) => plotX + ((bp - loc.start) / span) * plotW;
      items.push({ t: "text", x: pad, y: y + 14, text: String(td.track.name || "").slice(0, 32), size: 11, fill: "#20262c" });
      items.push({ t: "rect", x: plotX, y, w: plotW, h, fill: "#fbfcfd", stroke: "#e3e9ee" });
      const tdData = td.data || {};
      if (tdData.coverageLayers) {
        const peakH = tdData.peakH || Math.max(40, h - (tdData.lanesH || 0) - (tdData.bandH || 12) - 6);
        const vmax = Math.max(1, tdData.vmax || 1);
        const useLog = !!tdData.useLog;
        const valY = (v) => y + peakH - ((useLog ? Math.log10(1 + v) / Math.log10(1 + vmax)
          : Math.min(v, vmax) / vmax) * (peakH - 10));
        (tdData.coverageLayers || []).forEach((L) => {
          const feats = L.feats || [];
          if (!feats.length) return;
          const pts = [[X(feats[0].start), y + peakH]];
          feats.forEach((f) => {
            pts.push([X(f.start), valY(f.value || 0)]);
            pts.push([X(f.end), valY(f.value || 0)]);
          });
          pts.push([X(feats[feats.length - 1].end), y + peakH]);
          items.push({ t: "poly", pts, fill: mixColor(L.color, 0.22) });
          items.push({ t: "poly", pts, fill: "none", stroke: L.color });
        });
        if (tdData.reads) {
          const laneTop = y + peakH + 4;
          const lanesH = tdData.lanesH || 30;
          const groupH = lanesH / Math.max(1, (tdData.coverageLayers || []).length);
          (tdData.coverageLayers || []).forEach((L, gi) => {
            const reads = (tdData.reads || {})[L.type];
            if (!Array.isArray(reads) || !reads.length) return;
            const top = laneTop + gi * groupH;
            const maxRows = Math.max(1, Math.min(tdData.requestedRows || 8, Math.floor((groupH - 12) / 2)));
            const rowH = Math.max(1.4, (groupH - 12) / maxRows);
            const rowEnds = [];
            reads.forEach((r) => {
              let ok = false;
              for (let i = 0; i < rowEnds.length; i++) {
                if (rowEnds[i] <= r.s) { rowEnds[i] = r.e; r._row = i; ok = true; break; }
              }
              if (!ok && rowEnds.length < maxRows) { rowEnds.push(r.e); r._row = rowEnds.length - 1; }
            });
            reads.forEach((r) => {
              if (r._row === undefined) return;
              items.push({
                t: "rect", x: X(r.s), y: top + r._row * rowH,
                w: Math.max(0.6, X(r.e) - X(r.s)), h: Math.max(0.6, rowH - 0.7),
                fill: mixColor(L.color, r.r ? 0.34 : 0.58),
              });
            });
          });
        }
        const flagH = tdData.bandH || 12;
        const flagTop = y + h - flagH;
        items.push({ t: "rect", x: plotX, y: flagTop, w: plotW, h: flagH, fill: "#f1f4f7" });
        (tdData.overlays || []).forEach((f) => {
          items.push({
            t: "rect", x: X(f.start), y: flagTop + 2,
            w: Math.max(1.5, X(f.end) - X(f.start)), h: flagH - 4, fill: f.color || "#c08a4e",
          });
        });
        if (tdData.snp && tdData.snp.values && tdData.snp.values.length) {
          let mx = 1;
          tdData.snp.values.forEach((v) => { mx = Math.max(mx, v.value || 0); });
          const pts = [];
          tdData.snp.values.forEach((v) => {
            const yv = y + peakH - ((v.value || 0) / mx) * (peakH - 6);
            pts.push([X(v.start), yv]);
            pts.push([X(v.end), yv]);
          });
          items.push({ t: "poly", pts, fill: "none", stroke: "#8a6f8f" });
        }
      } else if (tdData.density) {
        const feats = tdData.features || [];
        if (feats.length) {
          let vmax = 1;
          feats.forEach((f) => { vmax = Math.max(vmax, f.value || 0); });
          const plotH = tdData.plotH || h - 16;
          const pts = [[X(feats[0].start), y + plotH]];
          feats.forEach((f) => {
            const yv = y + plotH - ((f.value || 0) / vmax) * (plotH - 4);
            pts.push([X(f.start), yv]);
            pts.push([X(f.end), yv]);
          });
          pts.push([X(feats[feats.length - 1].end), y + plotH]);
          items.push({ t: "poly", pts, fill: mixColor(tdData.color || "#6d8b74", 0.35) });
        }
      } else {
        (tdData.features || []).forEach((f) => {
          items.push({
            t: "rect", x: X(f.start), y: y + 4,
            w: Math.max(1, X(f.end) - X(f.start)), h: h - 8,
            fill: f.color || tdData.color || "#6f8fa8",
          });
        });
      }
      y += h + gap;
    });
    return { width, height, items };
  }

  function sceneToSvg(scene) {
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const body = scene.items.map((it) => {
      if (it.t === "rect") {
        const stroke = it.stroke ? ` stroke="${it.stroke}"` : "";
        return `<rect x="${it.x.toFixed(2)}" y="${it.y.toFixed(2)}" width="${it.w.toFixed(2)}" height="${it.h.toFixed(2)}" fill="${it.fill || "none"}"${stroke}/>`;
      }
      if (it.t === "poly") {
        const pts = it.pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");
        const fill = it.fill || "none";
        const stroke = it.stroke ? ` stroke="${it.stroke}" stroke-width="1"` : "";
        return `<polygon points="${pts}" fill="${fill}"${stroke}/>`;
      }
      if (it.t === "line") {
        return `<line x1="${it.x1}" y1="${it.y1}" x2="${it.x2}" y2="${it.y2}" stroke="${it.stroke}" stroke-width="${it.w || 1}"/>`;
      }
      return `<text x="${it.x.toFixed(2)}" y="${it.y.toFixed(2)}" font-size="${it.size || 11}" fill="${it.fill || "#20262c"}" font-family="Helvetica, Arial, sans-serif">${esc(it.text)}</text>`;
    }).join("\n");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}"`
      + ` viewBox="0 0 ${scene.width} ${scene.height}">\n<rect width="100%" height="100%" fill="#ffffff"/>\n`
      + body + "\n</svg>\n";
  }

  function sceneToPdf(scene) {
    const { width, height, items } = scene;
    const num = (v) => (Math.round(v * 100) / 100).toString();
    const rgb = (hex) => {
      const h = String(hex || "#000").replace("#", "");
      const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
      return [0, 2, 4].map((i) => (parseInt(full.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");
    };
    const esc = (t) => String(t).replace(/[\\()]/g, "\\$&").replace(/[^\x20-\x7e]/g, "");
    const ops = [];
    items.forEach((it) => {
      if (it.t === "rect") {
        if (it.fill && it.fill !== "none") {
          ops.push(`${rgb(it.fill)} rg`);
          ops.push(`${num(it.x)} ${num(height - it.y - it.h)} ${num(it.w)} ${num(it.h)} re f`);
        }
      } else if (it.t === "poly") {
        const pts = it.pts || [];
        if (!pts.length) return;
        if (it.fill && it.fill !== "none") {
          ops.push(`${rgb(it.fill)} rg`);
          pts.forEach((p, i) => {
            ops.push(`${num(p[0])} ${num(height - p[1])} ${i === 0 ? "m" : "l"}`);
          });
          ops.push("h f");
        }
        if (it.stroke) {
          ops.push(`${rgb(it.stroke)} RG 0.8 w`);
          pts.forEach((p, i) => {
            ops.push(`${num(p[0])} ${num(height - p[1])} ${i === 0 ? "m" : "l"}`);
          });
          ops.push("S");
        }
      } else if (it.t === "text") {
        const text = esc(it.text);
        if (!text.trim()) return;
        ops.push(`BT /F1 ${num(it.size || 11)} Tf ${rgb(it.fill || "#20262c")} rg`
          + ` ${num(it.x)} ${num(height - it.y)} Td (${text}) Tj ET`);
      }
    });
    const content = ops.join("\n");
    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(width)} ${num(height)}]`
        + " /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    objects.forEach((obj, i) => {
      offsets.push(pdf.length);
      pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
    });
    const xrefPos = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i += 1) {
      pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i += 1) bytes[i] = pdf.charCodeAt(i) & 0xff;
    return bytes;
  }

  function composeMainViewCanvas() {
    const host = $("tracks");
    const rows = host ? [...host.querySelectorAll(".track-row")] : [];
    const items = [];
    let labelW = 150;
    rows.forEach((row) => {
      const c = row.querySelector("canvas");
      if (!c) return;
      const label = row.querySelector(".track-label");
      if (label) {
        labelW = Math.max(labelW, Math.min(260, Math.round(label.getBoundingClientRect().width)));
      }
      const r = c.getBoundingClientRect();
      items.push({
        canvas: c,
        w: Math.max(50, Math.round(r.width)),
        h: Math.max(20, Math.round(r.height)),
        label: label ? label.innerText.replace(/\s+/g, " ").trim() : "",
      });
    });
    if (!items.length) return null;
    const pad = 12;
    const gap = 8;
    const headerH = 46;
    const width = Math.max(640, Math.round(items[0].w + labelW + pad * 2));
    const height = headerH + items.reduce((sum, it) => sum + it.h + gap, 0) + pad;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#1a1f24";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText(String(d.state.project?.name || "AsmLens"), pad, 20);
    ctx.fillStyle = "#5c6b7a";
    ctx.font = "12px ui-monospace, Consolas, monospace";
    ctx.fillText(
      `${d.state.genome === "ref" ? "参考" : "组装"} · ${d.state.chrom}:${fmt(d.state.start + 1)}-${fmt(d.state.end)}`,
      pad,
      38,
    );
    let y = headerH;
    const plotX = pad + labelW;
    items.forEach((it) => {
      ctx.fillStyle = "#1a1f24";
      ctx.font = "12px sans-serif";
      const first = it.label.split("  ")[0] || "";
      ctx.fillText(first.slice(0, 30), pad, y + 14);
      ctx.drawImage(it.canvas, plotX, y, it.w, it.h);
      y += it.h + gap;
    });
    return canvas;
  }

  async function exportImage(format) {
    if (d.isEmptyProject() || !d.state.chrom) {
      status("请先打开交付包再导出");
      return;
    }
    const canvas = composeMainViewCanvas();
    if (!canvas) {
      status("当前视图没有可导出的轨道");
      return;
    }
    const base = exportBaseName();
    try {
      if (format === "svg" || format === "pdf") {
        const scene = buildExportScene();
        if (!scene) {
          status("当前视图没有可导出的矢量内容");
          return;
        }
        if (format === "svg") {
          const name = await saveBlobAs(
            new Blob([sceneToSvg(scene)], { type: "image/svg+xml;charset=utf-8" }),
            `${base}.svg`,
            "image/svg+xml"
          );
          status(`已导出矢量 SVG → ${name}`);
          return;
        }
        const name = await saveBlobAs(
          new Blob([sceneToPdf(scene)], { type: "application/pdf" }),
          `${base}.pdf`,
          "application/pdf"
        );
        status(`已导出矢量 PDF → ${name}`);
        return;
      }
      if (format === "png") {
        const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
        const name = await saveBlobAs(blob, `${base}.png`, "image/png");
        status(`已导出 PNG → ${name}`);
        return;
      }
      if (format === "jpeg") {
        const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.92));
        const name = await saveBlobAs(blob, `${base}.jpg`, "image/jpeg");
        status(`已导出 JPEG → ${name}`);
        return;
      }
      status(`不支持的格式：${format}`);
    } catch (e) {
      if (e && e.name === "AbortError") {
        status("已取消导出");
        return;
      }
      status(`导出失败：${e.message || e}`);
      console.error(e);
    }
  }

  const PDF_LABELS = [
    ["组装覆盖", "Asm coverage"], ["参考覆盖", "Ref coverage"],
    ["组装 Gap (N)", "Asm gaps"], ["组装 Gap", "Asm gaps"],
    ["共线性 (组装)", "Synteny (asm)"], ["共线性 (参考)", "Synteny (ref)"],
    ["零覆盖（叠图）", "zero coverage"], ["覆盖偏低（叠图）", "low coverage"],
    ["SNP 密度", "SNP density"], ["重复序列（TE 密度）", "TE density"],
  ];

  /** Export dialog: on 导出, run the chosen format. */
  function bindExportDialog() {
    $("exportDialog")?.addEventListener("close", () => {
      if ($("exportDialog").returnValue !== "export") return;
      const fmt = document.querySelector('input[name="exportFmt"]:checked')?.value || "png";
      exportImage(fmt);
    });
  }

  bindExportDialog();

  global.AsmLensExport = {
    install,
    exportImage,
    saveBlobAs,
    sceneToSvg,
    sceneToPdf,
    buildExportScene,
    composeMainViewCanvas,
    buildSvgString,
    exportBaseName,
    mixColor,
    pdfLabel,
    svgToCanvas,
    jpegToPdf,
  };
})(window);
