(() => {
  // pure helpers extracted to /static/js/util.js (window.AsmLensUtil)
  const { fmt, formatBpPerPx, escapeHtml, escapeXml, fmtBytes } = window.AsmLensUtil;
const TYPE_ZH = window.AsmLensLabels.TYPE_ZH;
  const STATUS_ZH = {
    both_lowcov: "组装与参考均覆盖异常",
    mapped_not_lowcov: "组装覆盖异常（参考对应区正常）",
    unmapped: "组装低覆盖区无法映射到参考",
  };
  const STATUS_ZH_REF = {
    both_lowcov: "组装与参考均覆盖异常",
    mapped_not_lowcov: "参考覆盖异常（组装对应区正常）",
    unmapped: "参考低覆盖区无法映射到组装",
  };
  const STATUS_COLOR = {
    both_lowcov: "#c0392b",
    mapped_not_lowcov: "#d68910",
    unmapped: "#7f8c8d",
  };
  const THEMES = {
    default: {
      label: "默认 · 低饱和",
      css: { "--bg": "#eef1f3", "--panel": "#fdfdfc", "--line": "#d7dde2", "--ink": "#232a30", "--muted": "#66727c", "--accent": "#4c7d86" },
      cov: { illumina: "#7e9bbf", hifi: "#4f8f8a", ont: "#c29062", clr: "#9182ab", all: "#6f8fa8" },
      flags: { zero: "#b5544f", low: "#c08a4e", attr: "#a8894e", craq: "#8b6b9e", syn: "#5e8a63" },
      syn: { q: "#5b8c6a", r: "#6d84a8" },
      snp: "#8a6f8f",
    },
    ocean: {
      label: "冷色 · 海洋",
      css: { "--bg": "#eaf0f4", "--panel": "#fbfdfe", "--line": "#cfd9e2", "--ink": "#1f2a33", "--muted": "#5e6f7e", "--accent": "#3f7381" },
      cov: { illumina: "#7b98bb", hifi: "#3f7f8c", ont: "#5f8aa8", clr: "#7f86a8", all: "#5f7f98" },
      flags: { zero: "#a3565f", low: "#b08050", attr: "#948a52", craq: "#74699e", syn: "#4f7f84" },
      syn: { q: "#4f8480", r: "#5f7aa8" },
      snp: "#6f76a0",
    },
    sand: {
      label: "暖色 · 米砂",
      css: { "--bg": "#f2efea", "--panel": "#fdfbf7", "--line": "#e0d8cd", "--ink": "#2a2622", "--muted": "#6f665c", "--accent": "#8a6f4f" },
      cov: { illumina: "#9a8f7a", hifi: "#5f8a6f", ont: "#b07f4f", clr: "#8f7f9e", all: "#7f8a76" },
      flags: { zero: "#a85a4f", low: "#b08040", attr: "#8f7f3f", craq: "#7f6f9e", syn: "#5f7f5f" },
      syn: { q: "#5f8460", r: "#8a7f6a" },
      snp: "#8f6f6f",
    },
    contrast: {
      label: "高对比",
      css: { "--bg": "#e6e9ec", "--panel": "#ffffff", "--line": "#b9c2ca", "--ink": "#101417", "--muted": "#4a555e", "--accent": "#1f5f6e" },
      cov: { illumina: "#3b6ea5", hifi: "#1f7a6b", ont: "#c26a1f", clr: "#6a4fa5", all: "#2f5f7a" },
      flags: { zero: "#c0392b", low: "#d68910", attr: "#a08010", craq: "#7d3c98", syn: "#1e7a3c" },
      syn: { q: "#1e7a3c", r: "#2f5fa5" },
      snp: "#7d3c98",
    },
  };

  const FLAG_COLORS = {
    zero: "#b5544f",
    low: "#c08a4e",
    attr: "#a8894e",
    craq: "#8b6b9e",
    syn: "#5e8a63",
    insp: "#a9825b",
    inspSmall: "#c8b08c",
    hover: "#d8c690",
    select: "#b07d4a",
  };

  /** Reads-layer styling: theme data (applyTheme mutates the colors in place). */
  const READ_TYPE_STYLE = {
    all: { label: "全部", color: "#6f8fa8" },
    illumina: { label: "二代", color: "#7e9bbf" },
    hifi: { label: "HiFi", color: "#4f8f8a" },
    ont: { label: "ONT", color: "#c29062" },
    clr: { label: "CLR", color: "#9182ab" },
  };

  function loadThemePrefs() {
    try {
      const theme = window.AsmLensStorage.get("asmlens.theme", "default");
      if (THEMES[theme]) state.theme = theme;
      const custom = window.AsmLensStorage.get("asmlens.customColors", null);
      if (custom && typeof custom === "object") state.customColors = custom;
    } catch (_) { /* ignore */ }
  }

  function saveThemePrefs() {
    try {
      window.AsmLensStorage.set("asmlens.theme", state.theme || "default");
      window.AsmLensStorage.set("asmlens.customColors", state.customColors || {});
    } catch (_) { /* ignore */ }
  }

  function applyTheme() {
    const base = THEMES[state.theme] || THEMES.default;
    const custom = state.customColors || {};
    const cov = { ...base.cov, ...(custom.cov || {}) };
    const flags = { ...base.flags, ...(custom.flags || {}) };
    const syn = { ...base.syn, ...(custom.syn || {}) };
    state.palette = { cov, flags, syn, snp: custom.snp || base.snp };
    Object.entries(cov).forEach(([key, color]) => {
      READ_TYPE_STYLE[key] = { ...(READ_TYPE_STYLE[key] || { label: key }), color };
    });
    Object.assign(FLAG_COLORS, flags);
    Object.entries(base.css || {}).forEach(([key, value]) => {
      document.documentElement.style.setProperty(key, value);
    });
    saveThemePrefs();
  }

  /** Dialog body lives in /static/js/ui.js (window.AsmLensUI). */
  function openThemeDialog() {
    return UI.openThemeDialog();
  }
  /** BED kinds that fold into the single coverage track (not shown as separate tracks). */
  const OVERLAY_KINDS = new Set([
    "ZERO_COV", "LOW_COV", "ZERO_Q", "LOW_Q", "ZERO_R", "LOW_R",
    "ATTR_Q", "ATTR_R", "CRAQ_LOWCOV", "GAP_Q", "GAP_R",
  ]);
  const LOWCOV_TYPES = new Set([
    "ZERO_COV", "LOW_COV", "CRAQ_LOWCOV", "ZERO_Q", "LOW_Q", "ZERO_R", "LOW_R",
  ]);
  const CRAQ_TYPES = new Set(["CRE", "CSE", "CRH", "CSH", "CRAQ_LOWCOV", "LOW_QV"]);
  const REFMAP_STATUSES = new Set(["both_lowcov", "mapped_not_lowcov", "unmapped"]);

  const BUILTIN_FEATURES = [
    { id: "coverage", label: "覆盖问题", panel: "coverage", defaultOn: false },
    { id: "craq", label: "CRAQ 错误", panel: "craq", defaultOn: false },
    { id: "refmap", label: "映射问题", panel: "refmap", defaultOn: false },
    { id: "synteny", label: "共线性 / 变异", panel: "synteny", defaultOn: false },
    { id: "inspector", label: "Inspector 结构错误", panel: "inspector", defaultOn: false },
    { id: "inspector_small", label: "Inspector 小规模错误", panel: "inspector_small", defaultOn: false },
  ];

  /** Keep in sync with server PROBLEM_CATEGORY_TYPES */
  const CATEGORY_TYPES = {
    lowcov: ["ZERO_COV", "LOW_COV", "ZERO_Q", "LOW_Q", "ZERO_R", "LOW_R", "CRAQ_LOWCOV"],
    craq: ["CRE", "CRAQ_LOWCOV", "LOW_QV"],
    refmap: ["ATTR_Q", "ATTR_R"],
    synteny: [
      "COLLINEAR", "INV", "TRANS", "DUP", "NOTAL",
      "SYRI_SYN", "SYRI_INV", "SYRI_TRANS", "SYRI_DUP", "SYRI_NOTAL",
      "SYRI_INVTR", "SYRI_INVDP", "SYRI_CPG", "SYRI_CPL", "SYRI_TDM", "SYRI_HDR",
    ],
  };
  const OVERVIEW_MARK_CAP = 600;
  const PROBLEMS_PER_CAT_LIMIT = 8000;

const state = window.AsmLensState.create();

  function loadFeaturePrefs() {
    try {
      return window.AsmLensStorage.get("asmlens.features", {}) || {};
    } catch (_) {
      return {};
    }
  }

  function saveFeaturePrefs() {
    const out = {};
    state.featureDefs.forEach((f) => { out[f.id] = !!state.features[f.id]; });
    window.AsmLensStorage.set("asmlens.features", out);
  }

  function emit(hook, ...args) {
    window.AsmLens.plugins.forEach((p) => {
      if (typeof p[hook] === "function") {
        try { p[hook](...args); } catch (e) { console.warn("plugin", p.id || p.name, hook, e); }
      }
    });
  }

  window.AsmLens = {
    state,
    plugins: [],
    features: BUILTIN_FEATURES.slice(),
    /**
     * Plugin contract:
     *   id, name, version?
     *   feature?: { id, label, panel?, defaultOn?, renderPanel?(el, api) }
     *   contributeTracks?(project) -> track metas (optional overlays)
     *   onRegister(api), onProjectLoaded(project), onViewRendered(view),
     *   onFeatureToggle?(id, on), onSelection?(sel)
     */
    registerPlugin(plugin) {
      if (!plugin || typeof plugin !== "object") return;
      this.plugins.push(plugin);
      if (plugin.feature && plugin.feature.id) {
        const exists = this.features.some((f) => f.id === plugin.feature.id);
        if (!exists) this.features.push({ ...plugin.feature, plugin: true });
      }
      if (typeof plugin.onRegister === "function") plugin.onRegister(this);
      if (state.featureDefs.length) initFeatureBar();
    },
    registerFeature(def) {
      if (!def || !def.id) return;
      if (!this.features.some((f) => f.id === def.id)) this.features.push(def);
      if (state.featureDefs.length) initFeatureBar();
    },
    isFeatureOn(id) { return !!state.features[id]; },
    setFeature(id, on) { setFeature(id, on); },
    gotoRegion(chrom, start0, end0, flank) {
      gotoRegion(chrom, start0, end0, flank);
    },
    status(msg) { status(msg); },
    selectFeature(feat) { selectFeature(feat); },
    getSelection() { return state.selection; },
    refresh() { renderAll(); renderProblemLists(); syncDockPanels(); },
    /** Plugin API: add a small button to the overview toolbar */
    addToolbarButton(btn) {
      const host = document.getElementById("pluginBar");
      if (!host || !btn) return null;
      const el = document.createElement("button");
      el.type = "button";
      el.className = "linkish";
      el.id = "plugin-btn-" + (btn.id || host.children.length);
      el.textContent = btn.label || "插件";
      if (btn.title) el.title = btn.title;
      el.addEventListener("click", () => {
        try { if (btn.onClick) btn.onClick(); } catch (e) { console.warn("plugin button", e); }
      });
      host.appendChild(el);
      return el;
    },
  };

  // DOM helpers, dialogs, feature bar and menu actions live in /static/js/ui.js
  const $ = window.AsmLensUI.$;
  const status = window.AsmLensUI.status;
  const UI = window.AsmLensUI;
  // request wrapper lives in /static/js/api.js
  const api = window.AsmLensApi.json;
  // export layer (scenes / vector writers / save dialog) — other modules borrow its helpers
  const Export = window.AsmLensExport;

  // ui.js owns the DOM side only; everything below stays in app.js.
  // All of these are hoisted function declarations, so the order here is safe.
  UI.install({
    state,
    themes: THEMES,
    escapeHtml,
    applyTheme,
    renderAll,
    loadProject,
    zoom,
    chromLength,
    ensureDetailData,
    renderProblemLists,
    setAttrOnly,
    resetFilters,
    openOverviewPage,
    checkUpdates,
    isEmptyProject,
    loadFeaturePrefs,
    renderTypeFilters,
    refreshProjectsDialog,
    refreshCacheDialog,
  });

  // track layer (type detection, row rendering, pan/hover/click/rubber band)
  const Tracks = window.AsmLensTracks;
  Tracks.install({
    state,
    typeLabels: TYPE_ZH,
    overlayKinds: OVERLAY_KINDS,
    craqTypes: CRAQ_TYPES,
    drawTrack,
    buildOverlayFeatures,
    renderAll,
    updateSelectionBar,
    hideHoverTip,
    showHoverTip,
    hitTest,
    redrawCanvasQuick,
    chromLengthOf,
    clampView,
    drawRuler,
    selectFeature,
    setLinkedRefFromAttr,
    attrFor,
    problemGenome,
    currentAttribution,
    gotoRegion,
    renderProblemLists,
    scrollProblemListToActive,
    fillChromSelect,
    emit,
  });

  // whole-genome overview (bars, synteny ribbons, marks, pick/apply, overview page)
  const Overview = window.AsmLensOverview;
  Overview.install({
    state,
    api,
    flagColors: FLAG_COLORS,
    craqTypes: CRAQ_TYPES,
    overviewMarkCap: OVERVIEW_MARK_CAP,
    trackGenome,
    chromListOf,
    activeChromList,
    detailChromScope,
    viewLocusFor,
    loadGapsForChrom,
    problemsForGenome,
    categorizeProblem,
    featureAllowsCategory,
    lowcovPasses,
    ensureDetailData,
    renderProblemLists,
    renderAll,
    attrFor,
    problemGenome,
    setLinkedRefFromAttr,
    selectFeature,
    gotoRegion,
    showDetail,
    scrollProblemListToActive,
    fillChromSelect,
    setLocusBox,
    saveBlobAs: Export.saveBlobAs,
    sceneToSvg: Export.sceneToSvg,
    sceneToPdf: Export.sceneToPdf,
  });

  // coverage layer (peaks, read ribbons/density, toolbar, dual panes)
  const Coverage = window.AsmLensCoverage;
  Coverage.install({
    state,
    api,
    flagColors: FLAG_COLORS,
    readTypeStyles: READ_TYPE_STYLE,
    trackGenome,
    isCoverageTrackMeta,
    buildOverlayFeatures,
    bindTrackInteract,
    loadRealMap,
    renderAll,
    scheduleRender,
    viewLocusFor,
    pairedChrom,
    chromLengthOf,
  });

  // circular genome view (arcs, rings, ribbons, zoom/pan, linear⇄circular toggle)
  const Circos = window.AsmLensCircos;
  Circos.install({
    state,
    api,
    overviewVisibleChroms,
    loadGapsForChrom,
    // the synteny link list lives in overview.js (app.js no longer has a wrapper for it)
    ensureSyntenyLinks: Overview.ensureSyntenyLinks,
    drawChromOverview,
    saveBlobAs: Export.saveBlobAs,
  });

  // main-view export (SVG/PDF scenes, PNG/JPEG composite, save dialog)
  Export.install({
    state,
    flagColors: FLAG_COLORS,
    statusColors: STATUS_COLOR,
    niceStep,
    statusFromName,
    isEmptyProject,
  });

  function initFeatureBar() {
    return UI.initFeatureBar();
  }

  function rebuildSideFeatures() {
    return UI.rebuildSideFeatures();
  }

  function syncFeatureMenu() {
    return UI.syncFeatureMenu();
  }

  async function setFeature(id, on) {
    state.features[id] = !!on;
    saveFeaturePrefs();
    syncFeatureMenu();
    updateFeatureStatus();
    if (on) status(`正在加载「${labelForFeature(id)}」标注…`);
    await ensureDetailData();
    renderProblemLists();
    await renderAll();
    emit("onFeatureToggle", id, !!on);
    if (on) status(`已加载「${labelForFeature(id)}」`);
  }

  function labelForFeature(id) {
    return state.featureDefs.find((f) => f.id === id)?.label || id;
  }

  const TYPE_FILTER_GROUPS = {
    lowcov: ["ZERO_Q", "LOW_Q", "ZERO_R", "LOW_R"],
    craq: ["CRE", "CSE", "CRH", "CSH", "CRAQ_LOWCOV"],
    inspector: ["INSPECTOR_INVERSION", "INSPECTOR_COLLAPSE", "INSPECTOR_EXPANSION", "INSPECTOR_HAPLOTYPE"],
    inspector_small: ["INSPECTOR_SMALL"],
    synteny: ["SYRI_SYN", "SYRI_INV", "SYRI_TRANS", "SYRI_DUP", "SYRI_NOTAL", "SYRI_TDM", "SYRI_HDR", "SYRI_CPG", "SYRI_CPL"],
    refmap: ["ATTR_Q", "ATTR_R"],
  };

  function typeFilterOn(t) {
    return state.typeFilter[t] !== false;
  }

  function renderTypeFilters() {
    const host = $("typeFilters");
    if (!host) return;
    const cats = enabledCategories();
    const lines = [];
    cats.forEach((cat) => {
      const types = TYPE_FILTER_GROUPS[cat] || [];
      if (!types.length) return;
      lines.push(`<details class="type-filter-group" data-cat="${cat}"><summary>${cat} ? ${types.length}</summary><div class="type-filter-row">`);
      types.forEach((t) => {
        const on = typeFilterOn(t);
        lines.push(`<label class="type-check"><input type="checkbox" data-type="${t}"${on ? " checked" : ""}>`
          + `${escapeHtml(typeLabel(t))} <code>${escapeHtml(t.replace("INSPECTOR_", ""))}</code></label>`);
      });
      lines.push("</div></details>");
    });
    host.innerHTML = lines.join("") || "";
    host.querySelectorAll("input[data-type]").forEach((el) => {
      el.addEventListener("change", () => {
        state.typeFilter[el.dataset.type] = el.checked;
        renderAll();
      });
    });
  }

  function enabledCategories() {
    const cats = [];
    if (state.features.coverage) cats.push("lowcov");
    if (state.features.craq) cats.push("craq");
    if (state.features.refmap) cats.push("refmap");
    if (state.features.synteny) cats.push("synteny");
    if (state.features.inspector) cats.push("inspector");
    if (state.features.inspector_small) cats.push("inspector_small");
    return cats;
  }

  /** Chromosomes that may receive annotation payloads (not whole-genome dump). */
  function detailChromScope() {
    if (overviewHasFocus()) {
      return [...new Set([
        ...(state.overviewApplied.query || []),
        ...(state.overviewApplied.ref || []),
      ])];
    }
    // Main view: current chromosome + its homologous counterpart (names may differ)
    if (!state.chrom) return [];
    const scope = [state.chrom];
    const peer = pairedChrom(state.chrom, state.genome);
    if (peer && peer !== state.chrom) scope.push(peer);
    return scope;
  }

  function problemKey(p) {
    return `${p.chrom}:${p.start}-${p.end}:${p.type || ""}:${p.label || ""}`;
  }

  function mergeProblems(rows) {
    if (!rows || !rows.length) return 0;
    const seen = new Set(state.problems.map(problemKey));
    let n = 0;
    rows.forEach((p) => {
      const k = problemKey(p);
      if (seen.has(k)) return;
      seen.add(k);
      state.problems.push(p);
      n += 1;
    });
    return n;
  }

  function problemMatchesCategory(p, cat) {
    const types = CATEGORY_TYPES[cat];
    if (!types) return true;
    if (types.includes(p.type)) return true;
    if (cat === "synteny") {
      const t = p.type || "";
      return t.startsWith("SYN") || t.startsWith("SYRI");
    }
    if (cat === "lowcov" || cat === "refmap") {
      // attribution-backed rows may only appear after table load
      return false;
    }
    return false;
  }

  async function ensureProblemsLoaded(chroms, categories) {
    if (!chroms.length || !categories.length) return;
    const jobs = [];
    const minLen = Math.max(0, state.lowcovMinLen ?? 1000);
    chroms.forEach((chrom) => {
      categories.forEach((cat) => {
        const levelTag = cat === "lowcov" ? `|${state.lowcovLevel || "zero"}|L${minLen}` : "";
        const key = `${chrom}|${cat}${levelTag}`;
        if (state.problemLoadKeys[key]) return;
        jobs.push((async () => {
          try {
            let url = `/api/problems?chrom=${encodeURIComponent(chrom)}`
              + `&category=${encodeURIComponent(cat)}&limit=${PROBLEMS_PER_CAT_LIMIT}`;
            if (cat === "lowcov") {
              const types = lowcovTypesForLevel(state.lowcovLevel).join(",");
              url += `&types=${encodeURIComponent(types)}`;
            }
            const rows = await api(url);
            const all = rows || [];
            let matched = all.filter((p) => problemMatchesCategory(p, cat));
            if (cat === "lowcov") matched = matched.filter(lowcovPasses);
            if (matched.length < all.length && cat !== "lowcov") {
              // Old server ignored category → keep full chrom dump once
              mergeProblems(all);
              Object.keys(CATEGORY_TYPES).forEach((c2) => {
                state.problemLoadKeys[`${chrom}|${c2}`] = true;
              });
            } else {
              mergeProblems(matched);
              state.problemLoadKeys[key] = true;
            }
          } catch (e) {
            console.warn("ensureProblemsLoaded", chrom, cat, e);
          }
        })());
      });
    });
    const batch = 6;
    for (let i = 0; i < jobs.length; i += batch) {
      await Promise.all(jobs.slice(i, i + batch));
    }
  }

  async function ensureAttributionForChroms(chroms) {
    if (!chroms.length) return;
    const tables = state.project?.tables || {};
    const specs = [
      { name: tables.query_lowcov_map_to_ref, genome: "query", keyPrefix: "q" },
      { name: tables.ref_lowcov_map_to_query, genome: "ref", keyPrefix: "r" },
    ].filter((s) => s.name);

    if (!specs.length) {
      chroms.forEach((c) => { state.attrLoadKeys[c] = true; });
      return;
    }

    await Promise.all(specs.map(async (spec) => {
      const need = chroms.filter((c) => !state.attrLoadKeys[`${spec.keyPrefix}:${c}`]);
      if (!need.length) return;
      try {
        const rows = await api(
          `/api/tables/${encodeURIComponent(spec.name)}`
          + `?chroms=${encodeURIComponent(need.join(","))}&limit=50000`
        );
        (rows || []).forEach((r) => {
          const row = { ...r, _genome: spec.genome };
          const k = `${r.chrom}:${r.start}-${r.end}`;
          // Prefer side-specific key; keep region_id lookup
          state.attribution[`${spec.genome}:${k}`] = row;
          state.attribution[k] = row;
          if (r.region_id) state.attribution[r.region_id] = row;
          if (r.chrom) state.attrLoadKeys[`${spec.keyPrefix}:${r.chrom}`] = true;
        });
        $("attrLegend").hidden = false;
      } catch (e) {
        console.warn("attribution lazy load", spec.name, e);
      }
      need.forEach((c) => { state.attrLoadKeys[`${spec.keyPrefix}:${c}`] = true; });
    }));
  }

  /** Overlay BED tracks → problem rows (ref lowcov often only lives here, not in problems.tsv). */
  function trackProblemSpecs(category) {
    if (category === "lowcov") {
      const zero = [
        { match: (t) => t.id === "query_zero_coverage" || t.kind === "ZERO_Q" || t.id === "zero_coverage", type: "ZERO_Q", genome: "query" },
        { match: (t) => t.id === "ref_zero_coverage" || t.kind === "ZERO_R", type: "ZERO_R", genome: "ref" },
      ];
      const low = [
        { match: (t) => t.id === "query_low_coverage" || t.kind === "LOW_Q" || t.id === "low_coverage", type: "LOW_Q", genome: "query" },
        { match: (t) => t.id === "ref_low_coverage" || t.kind === "LOW_R", type: "LOW_R", genome: "ref" },
      ];
      // Default zero-only: do not fetch bulky low-coverage beds until user asks
      if ((state.lowcovLevel || "zero") === "zero") return zero;
      return zero.concat(low);
    }
    if (category === "refmap") {
      return [
        { match: (t) => t.id === "query_lowcov_attribution" || t.kind === "ATTR_Q", type: "ATTR_Q", genome: "query" },
        { match: (t) => t.id === "ref_lowcov_attribution" || t.kind === "ATTR_R", type: "ATTR_R", genome: "ref" },
      ];
    }
    if (category === "craq") {
      return ["CRE", "CSE", "CRH", "CSH", "CRAQ_LOWCOV"].map((kind) => ({
        match: (t) => String(t.kind || "").toUpperCase() === kind,
        type: kind,
        genome: "query",
      }));
    }
    if (category === "inspector") {
      return [{
        match: (t) => {
          const k = String(t.kind || "").toUpperCase();
          return k.startsWith("INSPECTOR_") && k !== "INSPECTOR_SMALL";
        },
        type: "INSPECTOR",
        genome: "query",
      }];
    }
    if (category === "inspector_small") {
      return [{
        match: (t) => String(t.kind || "").toUpperCase() === "INSPECTOR_SMALL",
        type: "INSPECTOR_SMALL",
        genome: "query",
      }];
    }
    return [];
  }

  async function ensureTrackProblemsForChroms(chroms, categories) {
    if (!chroms.length || !categories.length) return;
    const tracks = state.project?.tracks || [];
    const jobs = [];
    const minLen = Math.max(0, state.lowcovMinLen ?? 1000);
    chroms.forEach((chrom) => {
      categories.forEach((cat) => {
        if (cat === "synteny") return;
        const levelTag = cat === "lowcov" ? `|${state.lowcovLevel || "zero"}|L${minLen}` : "";
        const key = `track|${chrom}|${cat}${levelTag}`;
        if (state.problemLoadKeys[key]) return;
        jobs.push((async () => {
          try {
            for (const spec of trackProblemSpecs(cat)) {
              const tr = tracks.find(spec.match);
              if (!tr || tr.type === "bedgraph") continue;
              const L = chromLengthOf(chrom, spec.genome) || chromLengthOf(chrom, "query") || chromLengthOf(chrom, "ref");
              if (!L) continue;
              const data = await api(
                `/api/tracks/${encodeURIComponent(tr.id)}?chrom=${encodeURIComponent(chrom)}&start=0&end=${L}&limit=${PROBLEMS_PER_CAT_LIMIT}`
              );
              const rows = (data.features || []).map((f) => {
                const start1 = (f.start || 0) + 1;
                const end1 = f.end || start1;
                const typ = (spec.type === "INSPECTOR" && tr.kind) ? tr.kind : (spec.type || tr.kind || "REGION");
                return {
                  chrom,
                  start: start1,
                  end: end1,
                  length: Math.max(1, end1 - start1 + 1),
                  type: typ,
                  label: f.name || `${typ}:${chrom}:${start1}-${end1}`,
                };
              }).filter((p) => cat !== "lowcov" || lowcovPasses(p));
              mergeProblems(rows);
            }
            state.problemLoadKeys[key] = true;
          } catch (e) {
            console.warn("ensureTrackProblems", chrom, cat, e);
          }
        })());
      });
    });
    const batch = 6;
    for (let i = 0; i < jobs.length; i += batch) {
      await Promise.all(jobs.slice(i, i + batch));
    }
  }

  async function ensureGapsForChroms(chromsByGenome) {
    const jobs = [];
    ["query", "ref"].forEach((genome) => {
      (chromsByGenome[genome] || []).forEach((id) => {
        jobs.push(loadGapsForChrom(id, genome));
      });
    });
    if (jobs.length) await Promise.all(jobs);
  }

  /**
   * Hierarchical detail load: only for focused / current chroms + enabled feature categories.
   * Whole-genome overview stays synteny-only until 确定.
   */
  async function ensureDetailData() {
    const scope = detailChromScope();
    const cats = enabledCategories();
    if (!scope.length || !cats.length) return;
    // Always pull both genomes' overlay BEDs for the scoped chrom names —
    // reference problems often exist only as tracks, not in problems.tsv.
    if (cats.includes("refmap")) await ensureAttributionForChroms(scope);
    await Promise.all([
      ensureProblemsLoaded(scope, cats),
      ensureTrackProblemsForChroms(scope, cats),
    ]);
    if (overviewHasFocus()) {
      await ensureGapsForChroms({
        query: state.overviewApplied.query || [],
        ref: state.overviewApplied.ref || [],
      });
    } else if (state.chrom) {
      // Load gaps for both sides using paired chromosome names (may differ)
      const jobs = [];
      const qChrom = state.genome === "query" ? state.chrom : pairedChrom(state.chrom, "ref");
      const rChrom = state.genome === "ref" ? state.chrom : pairedChrom(state.chrom, "query");
      if (qChrom && chromLengthOf(qChrom, "query")) jobs.push(loadGapsForChrom(qChrom, "query"));
      if (rChrom && chromLengthOf(rChrom, "ref")) jobs.push(loadGapsForChrom(rChrom, "ref"));
      if (jobs.length) await Promise.all(jobs);
    }
  }

  function syncDockPanels() {
    /* sidebar is a single panel; visibility controlled by View → 显示/隐藏侧栏 */
  }

  function updateFeatureStatus() {
    return UI.updateFeatureStatus();
  }

  function setFeatureCount(_id, _n) {
    /* counts shown in unified side panel */
  }

  /** Track-layer helpers live in /static/js/tracks.js (window.AsmLensTracks). */
  function typeLabel(t) {
    return Tracks.typeLabel(t);
  }

  /** Collapse legacy ZERO_COV/LOW_COV into side-specific types for display/dedup. */
  function normalizeProblemType(p) {
    const t = p.type || "";
    const g = problemGenome(p);
    if (t === "ZERO_COV") return g === "ref" ? "ZERO_R" : "ZERO_Q";
    if (t === "LOW_COV") return g === "ref" ? "LOW_R" : "LOW_Q";
    return t;
  }

  /** Family used to merge duplicate annotations of the same interval. */
  function problemFamily(p) {
    const t = normalizeProblemType(p);
    // 「零覆盖」与「覆盖偏低」是同一区间的两种严重度：LOW 区间本身包含零覆盖段，
    // 若分成两族会导致同一段在列表里出现两行。合并为 cov 族，由 problemSpecificity
    // 保留更严重的那条（zero > low）。
    if (t === "ZERO_Q" || t === "ZERO_R" || t === "ZERO_COV"
      || t === "LOW_Q" || t === "LOW_R" || t === "LOW_COV") return "cov";
    if (t === "CRAQ_LOWCOV") return "low";
    if (t === "ATTR_Q" || t === "ATTR_R") return "attr";
    if (CRAQ_TYPES.has(t) || t === "LOW_QV") return "craq";
    if (
      t.startsWith("SYN") || t.startsWith("SYRI") || t === "INV" || t === "TRANS"
      || t === "DUP" || t === "NOTAL" || t === "COLLINEAR"
    ) return "syn";
    return t || "other";
  }

  function problemDedupKey(p) {
    return `${problemGenome(p)}|${p.chrom}|${p.start}|${p.end}|${problemFamily(p)}`;
  }

  /** Prefer side-specific labels (组装零覆盖) over generic 零覆盖. */
  function problemSpecificity(p) {
    const t = p.type || "";
    if (isZeroCovType(t)) return 3; // 零覆盖比「覆盖偏低」更严重，同区间优先保留
    if (t.endsWith("_Q") || t.endsWith("_R")) return 2;
    if (t === "ZERO_COV" || t === "LOW_COV") return 1;
    return 0;
  }

  function dedupeProblemList(list) {
    const best = new Map();
    list.forEach((p) => {
      const k = problemDedupKey(p);
      const prev = best.get(k);
      if (!prev || problemSpecificity(p) > problemSpecificity(prev)) best.set(k, p);
    });
    return [...best.values()];
  }

  function loadPairScalePrefs() {
    try {
      const raw = window.AsmLensStorage.get("asmlens.pairScale", {}) || {};
      if (raw.mode === "mapped" || raw.mode === "same_bp" || raw.mode === "ratio") {
        state.pairScaleMode = raw.mode;
      }
      const r = parseFloat(raw.ratio);
      if (Number.isFinite(r) && r > 0) state.pairScaleRatio = r;
    } catch (_) { /* ignore */ }
  }

  function savePairScalePrefs() {
    window.AsmLensStorage.set("asmlens.pairScale", {
      mode: state.pairScaleMode,
      ratio: state.pairScaleRatio,
    });
  }

  function loadLowcovPrefs() {
    try {
      const raw = window.AsmLensStorage.get("asmlens.lowcov", {}) || {};
      if (raw.level === "zero" || raw.level === "low" || raw.level === "all") {
        state.lowcovLevel = raw.level;
      }
      const n = parseInt(raw.minLen, 10);
      if (Number.isFinite(n) && n >= 0) state.lowcovMinLen = n;
      const cov = window.AsmLensStorage.get("asmlens.covPrefs", {}) || {};
      if (Array.isArray(cov.types) && cov.types.length) state.covTypes = cov.types;
      if (typeof cov.snp === "boolean") state.snpOverlay = cov.snp;
      const win = parseInt(cov.window, 10);
      if (Number.isFinite(win) && win > 0) state.snpWindow = win;
      if (typeof cov.log === "boolean") state.snpLog = cov.log;
      if (typeof cov.covLog === "boolean") state.covLog = cov.covLog;
      const rows = parseInt(cov.laneRows, 10);
      if (Number.isFinite(rows) && rows >= 2 && rows <= 200) state.laneRows = rows;
      const share = Number(cov.share);
      if (Number.isFinite(share) && share >= 0.2 && share <= 0.8) state.paneShare = share;
      if (typeof cov.realMap === "boolean") state.realMap = cov.realMap;
      if (typeof cov.readDensity === "boolean") state.readDensity = cov.readDensity;
    } catch (_) { /* ignore */ }
    syncLowcovFilterUI();
  }

  function saveLowcovPrefs() {
    window.AsmLensStorage.set("asmlens.lowcov", {
      level: state.lowcovLevel,
      minLen: state.lowcovMinLen,
    });
  }

  function syncLowcovFilterUI() {
    const levelEl = $("lowcovLevel");
    const minEl = $("lowcovMinLen");
    const menuMin = $("minLenFilter");
    if (levelEl) levelEl.value = state.lowcovLevel || "zero";
    if (minEl) minEl.value = String(state.lowcovMinLen ?? 1000);
    if (menuMin) menuMin.value = String(state.lowcovMinLen ?? 1000);
  }

  function isZeroCovType(t) {
    return t === "ZERO_COV" || t === "ZERO_Q" || t === "ZERO_R";
  }

  function isLowCovType(t) {
    return t === "LOW_COV" || t === "LOW_Q" || t === "LOW_R" || t === "CRAQ_LOWCOV";
  }

  function lowcovTypesForLevel(level) {
    const lv = level || state.lowcovLevel || "zero";
    if (lv === "zero") return ["ZERO_COV", "ZERO_Q", "ZERO_R"];
    if (lv === "low") {
      return ["ZERO_COV", "ZERO_Q", "ZERO_R", "LOW_COV", "LOW_Q", "LOW_R", "CRAQ_LOWCOV"];
    }
    return CATEGORY_TYPES.lowcov.slice();
  }

  function lowcovPasses(p) {
    const t = normalizeProblemType(p);
    const len = p.length || Math.max(0, (p.end || 0) - (p.start || 0) + 1);
    const minLen = Math.max(0, state.lowcovMinLen ?? 1000);
    if (len < minLen) return false;
    const lv = state.lowcovLevel || "zero";
    if (lv === "zero") return isZeroCovType(t);
    if (lv === "low") return isZeroCovType(t) || isLowCovType(t);
    return isZeroCovType(t) || isLowCovType(t) || LOWCOV_TYPES.has(p.type || "");
  }

  function invalidateLowcovCaches() {
    Object.keys(state.problemLoadKeys).forEach((k) => {
      if (k.includes("|lowcov") || k.includes("|lowcov|") || /\|lowcov$/.test(k) || k.includes("track|") && k.includes("lowcov")) {
        delete state.problemLoadKeys[k];
      }
      // also clear category keys like Chr01|lowcov
      if (k.endsWith("|lowcov") || k.includes("|lowcov|")) delete state.problemLoadKeys[k];
    });
    // Drop cached overview marks so severity change redraws
    state.overviewMarkCache = {};
  }

  async function applyLowcovFiltersFromUI() {
    const levelEl = $("lowcovLevel");
    const minEl = $("lowcovMinLen");
    state.lowcovLevel = levelEl?.value || "zero";
    const n = parseInt(minEl?.value || "1000", 10);
    state.lowcovMinLen = Number.isFinite(n) && n >= 0 ? n : 1000;
    if ($("minLenFilter")) $("minLenFilter").value = String(state.lowcovMinLen);
    saveLowcovPrefs();
    invalidateLowcovCaches();
    status("正在按覆盖筛选重新加载…");
    await ensureDetailData();
    renderProblemLists();
    await renderAll();
    status(
      state.lowcovLevel === "zero"
        ? `覆盖筛选：仅零覆盖 · ≥${fmt(state.lowcovMinLen)} bp`
        : state.lowcovLevel === "low"
          ? `覆盖筛选：零覆盖+偏低 · ≥${fmt(state.lowcovMinLen)} bp`
          : `覆盖筛选：全部 · ≥${fmt(state.lowcovMinLen)} bp`
    );
  }

  function statusLabel(status, genome) {
    if (!status) return "";
    if (genome === "ref") return STATUS_ZH_REF[status] || STATUS_ZH[status] || status;
    return STATUS_ZH[status] || status;
  }

  function problemSideLabel(p) {
    return problemGenome(p) === "ref" ? "参考" : "组装";
  }

  function activeChromList() {
    if (!state.project) return [];
    if (state.genome === "ref") return state.project.ref_chromosomes || [];
    return state.project.chromosomes || [];
  }

  function chromListOf(genome) {
    if (!state.project) return [];
    if (genome === "ref") return state.project.ref_chromosomes || [];
    return state.project.chromosomes || [];
  }

  function chromLengthOf(id, genome) {
    const c = chromListOf(genome).find((x) => x.id === id);
    return c ? c.length : 0;
  }

  function chromLength(id) {
    return chromLengthOf(id, state.genome);
  }

  function problemGenome(p) {
    const t = p.type || "";
    if (t.endsWith("_R") || t === "ATTR_R" || t === "GAP_R") return "ref";
    if (t.endsWith("_Q") || t === "ATTR_Q" || t === "GAP_Q") return "query";
    // CRAQ / QV default to query unless chrom only exists on ref
    if (CRAQ_TYPES.has(t) || t === "LOW_QV") {
      const inQ = chromListOf("query").some((c) => c.id === p.chrom);
      if (inQ) return "query";
      if (chromListOf("ref").some((c) => c.id === p.chrom)) return "ref";
      return "query";
    }
    // ambiguous types: prefer query if chrom exists there
    const inQ = chromListOf("query").some((c) => c.id === p.chrom);
    const inR = chromListOf("ref").some((c) => c.id === p.chrom);
    if (inQ && !inR) return "query";
    if (inR && !inQ) return "ref";
    return "query";
  }

  function problemsForGenome(genome) {
    return (state.problems || []).filter((p) => problemGenome(p) === genome);
  }

  function currentAttribution() {
    if (!state.selection) return null;
    const p = {
      chrom: state.selection.chrom,
      start: state.selection.start1,
      end: state.selection.end1,
      label: state.selection.name,
    };
    return attrFor(p);
  }

  /** Center a window of given span around mid on chrom of genome; clamp to length. */
  function clampWindow(chrom, genome, mid, span) {
    const L = chromLengthOf(chrom, genome) || 1;
    const width = Math.max(50, Math.floor(span));
    let s = Math.floor(mid - width / 2);
    let e = s + width;
    if (s < 0) { s = 0; e = Math.min(L, width); }
    if (e > L) { e = L; s = Math.max(0, e - width); }
    return { chrom, start: s, end: Math.max(s + 50, e), genome };
  }

  /**
   * Natural mapped peer window (before user scale override).
   * Returns { chrom, start, end, genome, linked?, mapKind }.
   */
  /** Chromosome name with any ChrN pattern normalised, e.g. "filled_Chr1_RagTag" -> "chr1". */
  function chromNorm(name) {
    const m = /chr(?:omosome)?[\s_-]*(\d+)/i.exec(String(name || ""));
    return m ? `chr${parseInt(m[1], 10)}` : null;
  }

  /**
   * Homologous chromosome on the other genome.
   * Prefers the alignment-derived `chrom_pairs` from project.json, then falls
   * back to a ChrN heuristic, then to an identical name.
   */
  function pairedChrom(chrom, fromGenome) {
    if (!chrom) return null;
    const pairs = state.project && state.project.chrom_pairs;
    if (pairs) {
      const key = fromGenome === "ref" ? "ref_to_query" : "query_to_ref";
      const hit = (pairs[key] || {})[chrom];
      if (hit) return hit;
    }
    const target = fromGenome === "ref" ? chromListOf("query") : chromListOf("ref");
    if (!target.length) return null;
    if (target.some((c) => c.id === chrom)) return chrom;
    const norm = chromNorm(chrom);
    if (norm) {
      const found = target.find((c) => chromNorm(c.id) === norm);
      if (found) return found.id;
    }
    return null;
  }

  function naturalPeerLocus(genome) {
    if (state.linkedRef && state.linkedRef.chrom
      && (!state.linkedRef.genome || state.linkedRef.genome === genome)) {
      const L = chromLengthOf(state.linkedRef.chrom, genome) || 1;
      if (L > 0) {
        let s = state.linkedRef.start || 0;
        let e = state.linkedRef.end || s + 1;
        if (state.linkedRef.mode !== "window") {
          const f = state.project?.defaults?.flank_bp || 50000;
          s = Math.max(0, s - f);
          e = Math.min(L, e + f);
        } else {
          s = Math.max(0, s);
          e = Math.min(L, Math.max(s + 50, e));
        }
        return {
          chrom: state.linkedRef.chrom,
          start: s,
          end: e,
          genome,
          linked: true,
          mapKind: "linked",
        };
      }
    }
    const peerChrom = pairedChrom(state.chrom, state.genome);
    const Lq = chromLengthOf(state.chrom, state.genome) || 1;
    const Lr = peerChrom ? chromLengthOf(peerChrom, genome) : 0;
    if (!Lr) return null;
    const s = Math.floor((state.start / Lq) * Lr);
    const e = Math.max(s + 50, Math.ceil((state.end / Lq) * Lr));
    return {
      chrom: peerChrom,
      start: s,
      end: Math.min(Lr, e),
      genome,
      linked: false,
      mapKind: "proportional",
    };
  }

  /** Locus shown for a genome strip (main view dual coverage). */
  function viewLocusFor(genome) {
    if (state.genome === genome) {
      return {
        chrom: state.chrom,
        start: state.start,
        end: state.end,
        genome,
        mapKind: "primary",
      };
    }
    const natural = naturalPeerLocus(genome);
    if (!natural) return null;

    const primarySpan = Math.max(50, state.end - state.start);
    const mid = (natural.start + natural.end) / 2;
    const mode = state.pairScaleMode || "mapped";

    if (mode === "same_bp") {
      return {
        ...clampWindow(natural.chrom, genome, mid, primarySpan),
        linked: !!natural.linked,
        mapKind: natural.mapKind,
        scaleMode: "same_bp",
      };
    }
    if (mode === "ratio") {
      const ratio = Math.max(0.05, Math.min(50, Number(state.pairScaleRatio) || 1));
      return {
        ...clampWindow(natural.chrom, genome, mid, primarySpan * ratio),
        linked: !!natural.linked,
        mapKind: natural.mapKind,
        scaleMode: "ratio",
        scaleRatio: ratio,
      };
    }
    // mapped: keep natural window (may differ in bp span / bp/px)
    return { ...natural, scaleMode: "mapped" };
  }

  function pairScaleSummary(qLoc, rLoc, widthPx) {
    if (!qLoc || !rLoc) return "";
    const qSpan = Math.max(1, qLoc.end - qLoc.start);
    const rSpan = Math.max(1, rLoc.end - rLoc.start);
    const ratio = rSpan / qSpan;
    const mapTxt = rLoc.linked ? "映射对应区" : (rLoc.mapKind === "proportional" ? "同源比例映射" : "映射");
    return {
      qSpan,
      rSpan,
      ratio,
      qRes: formatBpPerPx(qSpan, widthPx),
      rRes: formatBpPerPx(rSpan, widthPx),
      mapTxt,
      equal: Math.abs(ratio - 1) < 0.02,
    };
  }

  function setLinkedRefFromAttr(a, sourceGenome) {
    if (a && a.primary_other_chrom) {
      const s = parseInt(a.primary_other_start, 10);
      const e = parseInt(a.primary_other_end, 10);
      // primary_other_* 一定落在「对侧」基因组。记下它属于哪一侧，
      // 否则切换主基因组后会把对侧坐标当成当前基因组的坐标画框。
      const side = sourceGenome === "ref" ? "query" : (sourceGenome === "query" ? "ref" : null);
      Selection.setLinked({
        chrom: String(a.primary_other_chrom),
        start: (Number.isFinite(s) ? s : 1) - 1,
        end: Number.isFinite(e) ? e : 0,
        mode: "core",
        genome: side,
      });
    } else {
      Selection.setLinked(null);
    }
  }

  function isEmptyProject() {
    if (!state.project) return true;
    const chroms = state.project.chromosomes;
    return !(Array.isArray(chroms) && chroms.length > 0);
  }

  function setEmptyState(show) {
    const el = $("emptyState");
    if (!el) return;
    el.hidden = !show;
    el.classList.toggle("is-hidden", !show);
  }

  function trackGenome(tr) {
    if (tr.genome === "ref" || tr.genome === "query") return tr.genome;
    const id = String(tr.id || "");
    const kind = String(tr.kind || "");
    if (id.startsWith("ref_") || kind.endsWith("_R") || kind === "ATTR_R") return "ref";
    return "query";
  }

  function clampView() {
    if (!state.chrom) return;
    const L = chromLength(state.chrom);
    let s0 = Math.max(0, Math.floor(state.start));
    let e0 = Math.min(L, Math.ceil(state.end));
    if (e0 - s0 < 50) e0 = Math.min(L, s0 + 50);
    Viewport.set({ start: s0, end: e0 }, { length: L });
  }

  function setLocusBox() {
    if (!state.chrom) {
      $("locusInput").value = "";
      $("sbLocus").textContent = "区间：—";
      return;
    }
    $("locusInput").value = `${state.chrom}:${state.start + 1}-${state.end}`;
    const g = state.genome === "ref" ? "参考" : "组装";
    $("sbLocus").textContent = `区间：[${g}] ${state.chrom}:${fmt(state.start + 1)}-${fmt(state.end)}`;
  }

  function parseLocus(text) {
    const m = String(text).trim().match(/^([^:]+):([\d,]+)\s*-\s*([\d,]+)$/);
    if (!m) return null;
    return {
      chrom: m[1],
      start: parseInt(m[2].replace(/,/g, ""), 10) - 1,
      end: parseInt(m[3].replace(/,/g, ""), 10),
    };
  }

  function gotoRegion(chrom, start0, end0, flank) {
    const L = chromLength(chrom);
    if (!L) {
      // maybe chrom belongs to other genome
      const inRef = (state.project.ref_chromosomes || []).some((c) => c.id === chrom);
      if (inRef && state.genome !== "ref") {
        Viewport.set({ genome: "ref" });
        $("genomeSelect").value = "ref";
        fillChromSelect();
      }
    }
    const len = chromLength(chrom);
    const f = flank ?? (state.project.defaults?.flank_bp || 50000);
    let s = Math.max(0, start0 - f);
    let e = Math.min(len, end0 + f);
    if (e <= s) e = Math.min(len, s + Math.max(1000, end0 - start0 + 2 * f));
    Viewport.set({ chrom, start: s, end: e }, { length: len });
    $("chromSelect").value = chrom;
    setLocusBox();
    renderAll();
  }

  function attrKey(p) {
    return `${p.chrom}:${p.start}-${p.end}`;
  }

  function attrFor(p) {
    const g = problemGenome(p);
    const k = attrKey(p);
    return state.attribution[`${g}:${k}`]
      || state.attribution[k]
      || state.attribution[p.label]
      || null;
  }

  function selectedAttrStatuses() {
    return [...document.querySelectorAll('#attrChecks input[name="attr"]:checked')].map((el) => el.value);
  }

  function baseFilter(p) {
    const statuses = selectedAttrStatuses();
    // Prefer sidebar lowcovMinLen; keep menu minLenFilter in sync as global floor
    const menuMin = Math.max(0, parseInt($("minLenFilter")?.value || "0", 10) || 0);
    const minLen = Math.max(menuMin, Math.max(0, state.lowcovMinLen ?? 0));
    if ((p.length || 0) < minLen) return false;
    if (categorizeProblem(p) === "lowcov" && !lowcovPasses(p)) return false;
    const a = attrFor(p);
    if (a && a.status && statuses.length && !statuses.includes(a.status)) return false;
    return true;
  }

  function categorizeProblem(p) {
    const t = p.type || "";
    const a = attrFor(p);
    if (t.startsWith("SYN") || t.startsWith("SYRI") || t === "INV" || t === "TRANS" || t === "DUP" || t === "NOTAL") {
      return "synteny";
    }
    if (t === "INSPECTOR_SMALL") return "inspector_small";
    if (t.startsWith("INSPECTOR")) return "inspector";
    if (CRAQ_TYPES.has(t) && t !== "CRAQ_LOWCOV") return "craq";
    if (t === "CRAQ_LOWCOV") return "craq";
    if (LOWCOV_TYPES.has(t)) return "lowcov";
    if (a && REFMAP_STATUSES.has(a.status)) return "refmap";
    if (t === "ATTR_Q" || t === "ATTR_R") return "refmap";
    if (t === "LOW_QV") return "craq";
    return "lowcov";
  }

  function featureAllowsCategory(cat) {
    if (cat === "lowcov") return !!state.features.coverage;
    if (cat === "craq") return !!state.features.craq;
    if (cat === "refmap") return !!state.features.refmap;
    if (cat === "synteny") return !!state.features.synteny;
    if (cat === "inspector") return !!state.features.inspector;
    if (cat === "inspector_small") return !!state.features.inspector_small;
    return true;
  }

  async function loadAttribution() {
    /* Deprecated full-table load — use ensureAttributionForChroms (lazy by chrom). */
    state.attribution = {};
    state.attrLoadKeys = {};
    $("attrLegend").hidden = true;
  }

  async function loadGapsForChrom(chrom, genome = "query") {
    const key = `${genome}:${chrom}`;
    if (state.gapCache[key]) {
      if (genome === "query") state.gaps = state.gapCache[key];
      return state.gapCache[key];
    }
    const gapTrack = (state.project.tracks || []).find((t) => {
      if (genome === "ref") return t.id === "ref_gaps" || t.kind === "GAP_R";
      return t.id === "query_gaps" || t.kind === "GAP_Q";
    });
    if (!gapTrack) {
      state.gapCache[key] = [];
      if (genome === "query") state.gaps = [];
      return [];
    }
    try {
      const L = chromLengthOf(chrom, genome) || 0;
      const data = await api(
        `/api/tracks/${encodeURIComponent(gapTrack.id)}?chrom=${encodeURIComponent(chrom)}&start=0&end=${L || 1}&limit=50000`
      );
      const feats = data.features || [];
      state.gapCache[key] = feats;
      if (genome === "query") state.gaps = feats;
      return feats;
    } catch (e) {
      state.gapCache[key] = [];
      if (genome === "query") state.gaps = [];
      return [];
    }
  }

  function overviewHasFocus() {
    return Overview.overviewHasFocus();
  }

  function loadChromOrder() {
    return Overview.loadChromOrder();
  }

  function overviewVisibleChroms(genome) {
    return Overview.overviewVisibleChroms(genome);
  }

  function inferTelomereInfo() {
    return Overview.inferTelomereInfo();
  }

  function updateOverviewSelChips() {
    return Overview.updateOverviewSelChips();
  }

  async function applyOverviewPick() {
    return Overview.applyOverviewPick();
  }

  async function clearOverviewSelection() {
    return Overview.clearOverviewSelection();
  }

  // ---- QC summary card (qc.json from the analysis pipeline) ----
  function fmtBp(n) {
    const v = Number(n);
    if (!Number.isFinite(v) || v <= 0) return "—";
    if (v >= 1e9) return `${(v / 1e9).toFixed(2)} Gb`;
    if (v >= 1e6) return `${(v / 1e6).toFixed(2)} Mb`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(1)} kb`;
    return `${Math.round(v)} bp`;
  }

  function qcPct(v, digits = 1) {
    const n = Number(v);
    return Number.isFinite(n) ? `${n.toFixed(digits)}%` : "—";
  }

  function renderQc() {
    const panel = $("qcPanel");
    if (!panel) return;
    const payload = state.qc;
    if (!payload || !payload.available || !payload.qc) {
      panel.hidden = true;
      return;
    }
    const qc = payload.qc;
    const steps = Array.isArray(qc.steps) ? qc.steps : [];
    const okSteps = steps.filter((s) => s.status === "ok").length;
    panel.hidden = false;
    // Collapsed by default: the workspace stays quiet until the user asks for numbers.
    let qcOpen = false;
    try { qcOpen = window.AsmLensStorage.getRaw("asmlens.qcOpen", "0") === "1"; } catch (_) { /* ignore */ }
    panel.classList.toggle("is-collapsed", !qcOpen);
    if ($("qcToggle")) $("qcToggle").textContent = qcOpen ? "收起" : "展开";
    if ($("qcSub")) $("qcSub").textContent = `已运行 ${okSteps}/${steps.length} 项`;
    const body = $("qcBody");
    if (!body) return;
    body.textContent = "";
    const add = (key, text, status, title) => {
      const row = document.createElement("div");
      row.className = "qc-row" + (status === "missing" ? " is-missing" : "");
      const k = document.createElement("div");
      k.className = "qc-key";
      k.textContent = key;
      const v = document.createElement("div");
      v.className = "qc-val";
      if (status === "ok" || status === "fail" || status === "skip") {
        const dot = document.createElement("span");
        dot.className = `qc-dot ${status}`;
        v.appendChild(dot);
      }
      v.appendChild(document.createTextNode(text || "—"));
      if (title) row.title = title;
      row.appendChild(k);
      row.appendChild(v);
      body.appendChild(row);
    };

    const c = qc.contiguity || {};
    const contigBits = [];
    if (c.n50) contigBits.push(`N50 ${fmtBp(c.n50)}`);
    if (c.l50) contigBits.push(`L50 ${fmt(c.l50)}`);
    if (c.contigs) contigBits.push(`${fmt(c.contigs)} 条`);
    if (c.total_bp) contigBits.push(fmtBp(c.total_bp));
    if (c.gaps !== undefined) contigBits.push(`Gap ${fmt(c.gaps)}`);
    add(
      "连续性",
      contigBits.length ? contigBits.join(" · ") : "无统计",
      contigBits.length ? "ok" : "missing",
      `来源：${c.source || "chrom.sizes"}${c.misassemblies !== undefined ? ` · 错拼 ${c.misassemblies}` : ""}`
    );

    const busco = (qc.completeness || {}).busco || {};
    if (busco.complete !== undefined) {
      add(
        "完整性",
        `BUSCO C ${qcPct(busco.complete)}（S ${qcPct(busco.single)} / D ${qcPct(busco.duplicated)}）· M ${qcPct(busco.missing)}`,
        "ok",
        `谱系：${busco.lineage || "—"} · n=${busco.n || "—"}`
      );
    } else {
      add("完整性", "未运行 BUSCO", "missing");
    }

    const acc = qc.accuracy || {};
    const accBits = [];
    if (acc.qv !== undefined) accBits.push(`QV ${acc.qv}`);
    if (acc.kmer_completeness !== undefined) accBits.push(`k-mer 完整 ${qcPct(acc.kmer_completeness)}`);
    if (acc.low_qv_regions !== undefined) accBits.push(`低 QV 区间 ${fmt(acc.low_qv_regions)}`);
    add(
      "准确性",
      accBits.length ? accBits.join(" · ") : "未运行 Merqury / 无 QV 数据",
      accBits.length ? "ok" : "missing"
    );

    const syri = (qc.synteny || {}).syri || {};
    const synKeys = Object.keys(syri);
    add(
      "结构",
      synKeys.length ? synKeys.map((k) => `${k.toUpperCase()} ${fmt(syri[k])}`).join(" · ") : "未运行 SyRI",
      synKeys.length ? "ok" : "missing"
    );

    const variants = qc.variants || {};
    if (variants.snp !== undefined && variants.snp !== null) {
      add("变异", `SNP ${fmt(variants.snp)} 个`, "ok", variants.tool ? `工具：${variants.tool}` : "");
    } else {
      add("变异", "未统计 SNP", "missing");
    }

    const craq = (qc.assembly_errors || {}).craq || {};
    const craqKeys = Object.keys(craq);
    add(
      "组装错误",
      craqKeys.length ? craqKeys.map((k) => `${k.toUpperCase()} ${fmt(craq[k])}`).join(" · ") : "未运行 CRAQ",
      craqKeys.length ? "ok" : "missing"
    );

    const cen = qc.centromere || {};
    add(
      "着丝粒",
      cen.candidates_total !== undefined
        ? `候选 ${fmt(cen.candidates_total)} 个 · 采用 ${fmt(cen.picked || 0)} 个`
        : "未运行 CentroMiner",
      cen.candidates_total !== undefined ? "ok" : "missing",
      cen.note || ""
    );

    const tel = qc.telomere || {};
    add(
      "端粒",
      tel.ends !== undefined
        ? `${fmt(tel.ends)} 个末端 · ${fmt(tel.chromosomes || 0)} 条染色体`
        : "未运行 TeloExplorer",
      tel.ends !== undefined ? "ok" : "missing",
      tel.monomer ? `重复单元：${tel.monomer}` : ""
    );

    const rep = qc.repeats || {};
    add(
      "重复序列",
      rep.te_pct !== undefined || rep.te_features !== undefined
        ? `TE ${rep.te_pct !== undefined ? qcPct(rep.te_pct) : "—"} · ${fmt(rep.te_features || 0)} 个区间`
        : "未运行 EDTA（--repeat 开启）",
      rep.te_pct !== undefined || rep.te_features !== undefined ? "ok" : "missing",
      rep.tool ? `工具：${rep.tool}` : ""
    );

    const off = steps.filter((s) => s.status === "skipped").map((s) => s.name);
    const bad = steps.filter((s) => s.status === "failed").map((s) => s.name);
    if (off.length || bad.length) {
      const note = document.createElement("div");
      note.className = "qc-steps";
      const bits = [];
      if (bad.length) bits.push(`失败：${bad.join(", ")}`);
      if (off.length) bits.push(`跳过：${off.join(", ")}`);
      note.textContent = bits.join(" · ");
      body.appendChild(note);
    }
  }

  async function loadQc() {
    try {
      state.qc = await api("/api/qc");
    } catch (e) {
      console.warn("loadQc", e);
      state.qc = null;
    }
    renderQc();
  }

  async function loadAppInfo() {
    try {
      state.appInfo = await api("/api/version");
      const ver = state.appInfo.version || "1.0.0";
      $("sbVersion").textContent = `AsmLens ${ver}`;
      $("aboutVersion").textContent = ver;
      $("aboutMeaning").textContent = state.appInfo.meaning || "";
      if (state.appInfo.github) $("aboutGithub").href = state.appInfo.github;
      document.title = `AsmLens ${ver}`;
    } catch (e) {
      console.warn(e);
    }
  }

  function showUpdateStatus(info) {
    const sb = $("sbUpdate");
    if (!info || info.error || !info.update_available) {
      sb.textContent = info?.update_available === false ? "更新：已是最新" : "更新：—";
      return;
    }
    const url = info.download_url || info.html_url || "#";
    sb.innerHTML = `有新版本 <a href="${url}" target="_blank" rel="noopener">${info.latest}</a>`;
  }

  async function checkUpdates(manual) {
    if (manual) $("sbUpdate").textContent = "更新：检查中…";
    try {
      const info = await api("/api/updates/check");
      state.updateInfo = info;
      showUpdateStatus(info);
      if (manual) {
        if (info.error) status(`检查更新失败：${info.error}`);
        else if (info.update_available) status(`发现新版本 ${info.latest}`);
        else status(`已是最新版本 ${info.current}`);
      }
    } catch (e) {
      $("sbUpdate").textContent = "更新：—";
      if (manual) status(`检查更新失败：${e.message || e}`);
    }
  }

  function fillChromSelect() {
    const sel = $("chromSelect");
    sel.innerHTML = "";
    activeChromList().forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = `${c.id}（${fmt(c.length)} bp）`;
      sel.appendChild(opt);
    });
    const hasRef = !!(state.project?.has_ref || (state.project?.ref_chromosomes || []).length);
    $("genomeSelect").disabled = !hasRef;
    if (!hasRef) {
      Viewport.set({ genome: "query" });
      $("genomeSelect").value = "query";
    }
    $("overviewRefRow").hidden = !hasRef;
  }

  async function loadProject() {
    status("正在加载工程…");
    state.project = await api("/api/project");
    loadChromOrder();
    state.gapCache = {};
    Coverage.clearCaches();
    Selection.clear();
    updateSelectionBar();
    const empty = isEmptyProject();
    setEmptyState(empty);
    document.title = empty ? "AsmLens" : `AsmLens — ${state.project.name || "工程"}`;
    $("sbProject").textContent = `工程：${empty ? "未打开" : (state.project.name || "—")}`;

    fillChromSelect();
    const firstChrom = activeChromList()[0]?.id || null;
    if (firstChrom) {
      const L0 = chromLength(firstChrom);
      Viewport.set({ chrom: firstChrom, start: 0, end: Math.min(L0, 500000) }, { length: L0 });
    } else {
      Viewport.set({ chrom: null, start: 0, end: 0 });
    }
    if (state.chrom) setLocusBox();
    else {
      $("locusInput").value = "";
      $("sbLocus").textContent = "区间：—";
    }

    // Hierarchical load: do NOT pull all problems / gaps / attribution up front.
    state.problems = [];
    state.problemLoadKeys = {};
    state.attribution = {};
    state.attrLoadKeys = {};
    state.syntenyLinks = null;
    state.syntenyLoading = false;
    state.overviewMarkCache = {};
    Selection.setLinked(null);
    state.overviewPicked = { query: [], ref: [] };
    state.overviewApplied = { query: [], ref: [] };
    state.overviewHover = null;
    if (!empty) {
      inferTelomereInfo();
      updateOverviewSelChips();
      $("attrLegend").hidden = true;
    } else {
      state.telomereInfo = {};
      $("attrLegend").hidden = true;
    }

    renderProblemLists();
    if (empty) {
      await renderAll();
      status("请通过「文件 → 打开交付包」加载工程");
    } else {
      status("全基因组概览：加载共线关系…");
      await renderAll(); // chrom bars + synteny only (no annotation dump)
      // Warm detail for the initial locus chrom only (main view), not whole genome
      await ensureDetailData();
      renderProblemLists();
      const n = state.project.problem_count || 0;
      status(
        `共约 ${fmt(n)} 个问题 · 概览仅共线 · 选定染色体并勾选功能区后加载标注`
      );
    }
    await loadQc();
    emit("onProjectLoaded", state.project);
    if (!isEmptyProject()) {
      const w = $("welcomePage");
      if (w) w.hidden = true;
      
    }
  }

  function fillProblemChromFilter(problems) {
    const sel = $("problemChromFilter");
    if (!sel) return;
    const prev = state.problemChromFilter || sel.value || "all";
    const chroms = [...new Set(problems.map((p) => p.chrom).filter(Boolean))].sort();
    sel.innerHTML = '<option value="all">全部染色体</option>';
    chroms.forEach((id) => {
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = id;
      sel.appendChild(opt);
    });
    if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
    else sel.value = "all";
    state.problemChromFilter = sel.value;
  }

  function listFilterPass(p) {
    const g = problemGenome(p);
    const src = state.problemGenomeFilter || "view";
    // "view" follows the main view genome, so the list never fights the canvas
    if (src === "view" && g !== state.genome) return false;
    if (src === "query" && g !== "query") return false;
    if (src === "ref" && g !== "ref") return false;
    if (state.problemChromFilter && state.problemChromFilter !== "all" && p.chrom !== state.problemChromFilter) {
      return false;
    }
    const t = normalizeProblemType(p);
    if (!typeFilterOn(t)) return false;
    // CRAQ breakpoints are 0-1 bp by design: never apply the length filter
    if (CRAQ_TYPES.has(t)) return true;
    // one shared length threshold for every feature category
    if (!(isZeroCovType(t) || isLowCovType(t) || LOWCOV_TYPES.has(t))) {
      const len = p.length || Math.max(0, (p.end || 0) - (p.start || 0) + 1);
      if (len < Math.max(0, state.lowcovMinLen ?? 1000)) return false;
    }
    return true;
  }

  function makeProblemButton(p, listBox) {
    const a = attrFor(p);
    const g = problemGenome(p);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.problemKey = `${p.chrom}:${p.start}-${p.end}`;
    btn.dataset.problemLabel = p.label || "";
    const selKey = state.selection?.key;
    const isActive = state.activeProblem === p.label
      || selKey === `${p.chrom}:${p.start}-${p.end}`;
    btn.className = "problem-item" + (isActive ? " active" : "") + (g === "ref" ? " is-ref" : " is-query");
    const statusHtml = a && a.status
      ? `<div class="s ${a.status}">${statusLabel(a.status, g)}</div>`
      : "";
    btn.innerHTML = `<div class="t"><span class="side">${problemSideLabel(p)}</span> ${typeLabel(normalizeProblemType(p))} <code class="type-code">${normalizeProblemType(p).replace("INSPECTOR_", "")}</code></div>
      <div class="c">${p.chrom}:${fmt(p.start)}-${fmt(p.end)}</div>
      <div class="m">${fmt(p.length)} bp</div>${statusHtml}`;
    btn.addEventListener("click", () => {
      if (state.genome !== g) {
        Viewport.set({ genome: g });
        $("genomeSelect").value = g;
        fillChromSelect();
      }
      state.activeProblem = p.label;
      setLinkedRefFromAttr(a, g);
      selectFeature({
        chrom: p.chrom,
        start: p.start - 1,
        end: p.end,
        name: p.label,
        type: p.type,
        source: "sidebar",
      });
      gotoRegion(p.chrom, p.start - 1, p.end);
      showDetail(p, a);
      renderProblemLists();
      scrollProblemListToActive();
    });
    listBox.appendChild(btn);
  }

  function scrollProblemListToActive() {
    const box = $("listAll");
    if (!box) return;
    const active = box.querySelector(".problem-item.active");
    if (active) {
      active.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  function renderProblemLists() {
    const box = $("listAll");
    const count = $("countAll");
    const scope = detailChromScope();
    const cats = enabledCategories();

    if (box && !cats.length) {
      box.innerHTML = '<div class="m" style="padding:0.55rem">请勾选侧栏「功能区」以加载对应标注</div>';
      if (count) count.textContent = "0";
      return;
    }

    if (box && !scope.length) {
      box.innerHTML = '<div class="m" style="padding:0.55rem">请在概览多选染色体并点「确定」，再按功能区加载问题列表</div>';
      if (count) count.textContent = "0";
      return;
    }

    const scopeSet = new Set(scope);
    const buckets = { lowcov: [], craq: [], refmap: [], synteny: [], inspector: [], inspector_small: [] };
    state.problems.filter(baseFilter).forEach((p) => {
      if (!scopeSet.has(p.chrom)) return;
      const cat = categorizeProblem(p);
      if (!buckets[cat]) buckets[cat] = [];
      buckets[cat].push(p);
    });
    Object.entries(state.attribution).forEach(([key, a]) => {
      // Prefer genome-prefixed cache keys to avoid double-counting bare duplicates
      if (!key.startsWith("query:") && !key.startsWith("ref:")) return;
      if (!a || !a.status || !a.chrom) return;
      if (!scopeSet.has(a.chrom)) return;
      if (!REFMAP_STATUSES.has(a.status)) return;
      const side = (a._genome === "ref" || key.startsWith("ref:")) ? "ATTR_R" : "ATTR_Q";
      const already = buckets.refmap.some(
        (p) => p.chrom === a.chrom && p.start === a.start && p.end === a.end && p.type === side
      );
      if (already) return;
      if (a.region_id && buckets.refmap.some((p) => p.label === a.region_id)) return;
      const fake = {
        chrom: a.chrom,
        start: a.start,
        end: a.end,
        length: a.length || (a.end - a.start + 1),
        type: side,
        label: a.region_id || `${side}:${a.chrom}:${a.start}-${a.end}`,
      };
      if (!baseFilter(fake)) return;
      buckets.refmap.push(fake);
    });

    const mergedAll = [];
    ["lowcov", "craq", "refmap", "synteny", "inspector", "inspector_small"].forEach((key) => {
      if (!featureAllowsCategory(key)) return;
      buckets[key].forEach((p) => mergedAll.push(p));
    });
    fillProblemChromFilter(mergedAll.length ? mergedAll : scope.map((id) => ({ chrom: id })));
    const merged = dedupeProblemList(mergedAll.filter(listFilterPass));

    if (box) {
      box.innerHTML = "";
      const byChrom = new Map();
      merged.slice(0, 3000).forEach((p) => {
        if (!byChrom.has(p.chrom)) byChrom.set(p.chrom, []);
        byChrom.get(p.chrom).push(p);
      });
      if (count) count.textContent = String(merged.length);
      if (!merged.length) {
        const hint = overviewHasFocus()
          ? "当前选定染色体暂无匹配项 · 可切换功能区类型"
          : "当前染色体暂无已加载标注 · 可在概览多选后点「确定」批量加载";
        box.innerHTML = `<div class="m" style="padding:0.55rem">${hint}</div>`;
      } else {
        [...byChrom.keys()].sort().forEach((chrom) => {
          const head = document.createElement("div");
          head.className = "problem-chrom-head";
          head.textContent = chrom;
          box.appendChild(head);
          byChrom.get(chrom).forEach((p) => makeProblemButton(p, box));
        });
        if (merged.length >= 3000) {
          const more = document.createElement("div");
          more.className = "m";
          more.style.padding = "0.45rem";
          more.textContent = `列表已截断显示前 3000 条（共 ${merged.length}）`;
          box.appendChild(more);
        }
      }
      scrollProblemListToActive();
    }
    [["Lowcov", "lowcov"], ["Craq", "craq"], ["Refmap", "refmap"]].forEach(([name, key]) => {
      const c = $(`count${name}`);
      if (c) c.textContent = String(buckets[key].length);
    });
    $("sbFilter").textContent =
      `列表：${merged.length}（覆盖${buckets.lowcov.length} / CRAQ${buckets.craq.length} / 映射${buckets.refmap.length} / 共线${buckets.synteny.length}）`;
  }

  function showDetail(p, a) {
    const panel = $("detailPanel");
    const body = $("detailBody");
    panel.hidden = false;
    const g = problemGenome(p);
    const lines = [
      `来源: ${g === "ref" ? "参考基因组" : "组装基因组"}`,
      `类型: ${typeLabel(p.type)} (${p.type})`,
      `坐标: ${p.chrom}:${p.start}-${p.end}  (1-based)`,
      `BED: ${p.chrom}:${p.start - 1}-${p.end}  (0-based)`,
      `长度: ${fmt(p.length)} bp`,
      `标签: ${p.label || "—"}`,
    ];
    if (a) {
      lines.push(`映射问题类型: ${statusLabel(a.status, g)}`);
      lines.push(`映射比例: ${a.mapped_frac ?? "-"}`);
      if (a.primary_other_chrom) {
        const otherName = g === "ref" ? "组装对应区" : "参考对应区";
        lines.push(
          `${otherName}: ${a.primary_other_chrom}:${a.primary_other_start}-${a.primary_other_end}`
            + ` (${a.primary_strand || ""}, id=${a.primary_identity || "-"})`
        );
      }
    }
    body.textContent = lines.join("\n");
  }

  function selectFeature(feat) {
    if (!feat) {
      Selection.clear();
      updateSelectionBar();
      return;
    }
    const start1 = (feat.start || 0) + 1;
    const end1 = feat.end || 0;
    const p = state.problems.find(
      (x) => x.chrom === feat.chrom && x.start === start1 && x.end === end1
    ) || {
      chrom: feat.chrom,
      start: start1,
      end: end1,
      length: end1 - start1 + 1,
      type: feat.type || "REGION",
      label: feat.name || "",
    };
    Selection.set({
      key: `${feat.chrom}:${start1}-${end1}`,
      chrom: feat.chrom,
      start0: feat.start,
      end: feat.end,
      start1,
      end1,
      name: feat.name || "",
      type: feat.type || "",
      source: feat.source || "track",
      sourceGenome: feat.sourceGenome || problemGenome(p),
    });
    updateSelectionBar();
    loadRealMap();
    const a = attrFor(p);
    if (feat.source === "sidebar" || feat.source === "coverage-overlay" || feat.source === "overview") {
      setLinkedRefFromAttr(a, problemGenome(p));
    }
    showDetail(p, a);
    emit("onSelection", state.selection);
  }

  function updateSelectionBar() {
    const bar = $("selectionBar");
    if (!state.selection) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    const s = state.selection;
    $("selectionText").textContent =
      `${s.chrom}:${fmt(s.start1)}-${fmt(s.end1)}  (${fmt(s.end1 - s.start1 + 1)} bp)`
      + (s.name ? `  · ${s.name}` : "");
  }

  function niceStep(raw) {
    const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
    const n = raw / pow;
    let m = 1;
    if (n > 5) m = 10;
    else if (n > 2) m = 5;
    else if (n > 1) m = 2;
    return m * pow;
  }

  function statusFromName(name) {
    if (!name) return null;
    if (name.startsWith("both_lowcov")) return "both_lowcov";
    if (name.startsWith("mapped_not_lowcov")) return "mapped_not_lowcov";
    if (name.startsWith("unmapped")) return "unmapped";
    return null;
  }

  function drawRuler() {
    const canvas = $("ruler");
    const w = canvas.parentElement.clientWidth;
    canvas.width = w * devicePixelRatio;
    canvas.height = 28 * devicePixelRatio;
    canvas.style.width = w + "px";
    canvas.style.height = "28px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, w, 28);
    ctx.fillStyle = "#1a1f24";
    ctx.font = "12px ui-monospace, Consolas, monospace";
    const span = Math.max(1, state.end - state.start);
    const nice = niceStep(span / 8);
    const first = Math.ceil(state.start / nice) * nice;
    // Reserve the left label area so tick labels never collide with it.
    const label = `${state.genome === "ref" ? "参考" : "组装"} · ${state.chrom}`;
    const labelW = Math.min(w * 0.45, ctx.measureText(label).width + 16);
    for (let x = first; x <= state.end; x += nice) {
      const px = ((x - state.start) / span) * w;
      ctx.strokeStyle = "#c5d0da";
      ctx.beginPath();
      ctx.moveTo(px, 18);
      ctx.lineTo(px, 28);
      ctx.stroke();
      const txt = fmt(x + 1);
      const tw = ctx.measureText(txt).width;
      if (px < labelW + 8 || px + tw > w - 4) continue;
      ctx.fillText(txt, px + 3, 14);
    }
    // label chip drawn last so it stays on top of the tick marks
    ctx.fillStyle = "#eef3f7";
    ctx.fillRect(0, 0, labelW, 20);
    ctx.fillStyle = "#42505c";
    ctx.fillText(label, 6, 14);
    // right boundary marker
    ctx.strokeStyle = "#9aabb8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w - 1, 0);
    ctx.lineTo(w - 1, 28);
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  async function drawChromOverview() {
    return Overview.drawChromOverview();
  }

  /** Path for chromosome body: elliptical ends if telomere, else square. */

  function bindOverviewInteract(canvas) {
    return Overview.bindOverviewInteract(canvas);
  }

  function trackSection(tr) {
    return Tracks.trackSection(tr);
  }

  function coverageDisplayName(tr) {
    if (state.genome === "ref") return "Reads 覆盖（参考）";
    return "Reads 覆盖（组装）";
  }

  function problemsInView(locus) {
    const loc = locus || { chrom: state.chrom, start: state.start, end: state.end, genome: state.genome };
    const g = loc.genome || state.genome;
    return problemsForGenome(g).filter((p) => {
      if (p.chrom !== loc.chrom) return false;
      const s0 = (p.start || 1) - 1;
      const e0 = p.end || 0;
      return e0 > loc.start && s0 < loc.end;
    });
  }

  function flagKind(p) {
    const t = p.type || "";
    if (t === "ZERO_COV" || t === "ZERO_Q" || t === "ZERO_R") return "zero";
    if (CRAQ_TYPES.has(t) && t !== "CRAQ_LOWCOV") return "craq";
    if (t === "INSPECTOR_SMALL") return "inspSmall";
    if (t.startsWith("INSPECTOR")) return "insp";
    if (t.startsWith("SYRI") || t === "INV" || t === "TRANS" || t === "DUP"
      || t === "NOTAL" || t === "COLLINEAR") return "syn";
    if (t === "ATTR_Q" || t === "ATTR_R") return "attr";
    return "low";
  }

  function flagColor(p) {
    const a = attrFor(p);
    if (a && a.status && STATUS_COLOR[a.status]) return STATUS_COLOR[a.status];
    return FLAG_COLORS[flagKind(p)] || FLAG_COLORS.low;
  }

  function buildOverlayFeatures(locus) {
    const out = [];
    problemsInView(locus).forEach((p) => {
      const t = p.type || "";
      const isCraq = CRAQ_TYPES.has(t);
      const isSyn = t.startsWith("SYRI") || t === "INV" || t === "TRANS"
        || t === "DUP" || t === "NOTAL" || t === "COLLINEAR";
      const isInsp = t === "INSPECTOR_MISASSEMBLY";
      const isInspSmall = t === "INSPECTOR_SMALL";
      // 功能区开关决定是否把这类问题画成色带
      if (!typeFilterOn(t)) return;
      if (isCraq && !state.features.craq) return;
      if (isSyn && !state.features.synteny) return;
      if (isInsp && !state.features.inspector) return;
      if (isInspSmall && !state.features.inspector_small) return;
      if (!isCraq && !isSyn && !isInsp && !isInspSmall && !LOWCOV_TYPES.has(t) && t !== "ATTR_Q" && t !== "ATTR_R") return;
      if ((isZeroCovType(t) || isLowCovType(t) || LOWCOV_TYPES.has(t)) && !lowcovPasses(p)) return;
      out.push({
        start: (p.start || 1) - 1,
        end: p.end,
        name: p.label || typeLabel(t),
        type: t,
        color: flagColor(p),
        problem: p,
      });
    });
    return out;
  }

  function isCoverageTrackMeta(tr) {
    return Tracks.isCoverageTrackMeta(tr);
  }

  async function renderAll() {
    if (!state.project || isEmptyProject() || !state.chrom) {
      setEmptyState(true);
      const host = $("tracks");
      if (host) host.innerHTML = "";
      state.lastTrackData = [];
      hideHoverTip();
      return;
    }
    setEmptyState(false);
    clampView();
    setLocusBox();
    // Lazy: pull annotations only for current / focused chroms + enabled features
    await ensureDetailData();
    await drawChromOverview();
    drawRuler();

    const host = $("tracks");
    host.innerHTML = "";
    state.lastTrackData = [];

    let tracks = (state.project.tracks || []).filter((tr) => trackGenome(tr) === state.genome);
    // plugin-contributed tracks
    window.AsmLens.plugins.forEach((p) => {
      if (typeof p.contributeTracks === "function") {
        try {
          const extra = p.contributeTracks(state.project) || [];
          tracks = tracks.concat(extra.filter((tr) => trackGenome(tr) === state.genome));
        } catch (e) { console.warn(e); }
      }
    });

    const hasRef = !!(state.project.has_ref || (state.project.ref_chromosomes || []).length);
    const groups = [
      // cyto/quartet section removed
      { id: "coverage", title: "Reads 覆盖" },
      { id: "synteny", title: "共线性 / 结构变异" },
      { id: "craq", title: "CRAQ / QV" },
      { id: "repeat", title: "重复序列（TE 密度）" },
      { id: "features", title: "其他标注" },
    ];
    for (const g of groups) {
      if (g.id === "craq" && !state.features.craq) continue;
      if (g.id === "synteny" && !state.features.synteny) continue;

      // Dual coverage: assembly (top) + reference (bottom) at once
      if (g.id === "coverage" && hasRef) {
        await Coverage.renderCoveragePanes(host);
        continue;
      }

      if (g.id === "coverage") {
        await Coverage.renderCoverageSingle(host, g.title);
        continue;
      }
      const list = tracks.filter((tr) => trackSection(tr) === g.id);
      if (!list.length) continue;
      const head = document.createElement("div");
      head.className = "track-section-head";
      head.textContent = g.title;
      host.appendChild(head);
      await Tracks.renderTrackRows(host, list);
    }
    emit("onViewRendered", { chrom: state.chrom, start: state.start, end: state.end, genome: state.genome });
  }

  async function drawTrack(canvas, tr, height, overlays, locus) {
    const loc = locus || { chrom: state.chrom, start: state.start, end: state.end };
    const w = Math.max(100, canvas.parentElement.clientWidth - 4);
    const dpr = window.devicePixelRatio || 1;
    const pxW = Math.round(w * dpr);
    const pxH = Math.round(height * dpr);
    // Reallocating the backing store is expensive (GPU churn) — only on real size changes.
    if (canvas.width !== pxW) canvas.width = pxW;
    if (canvas.height !== pxH) canvas.height = pxH;
    canvas.style.width = w + "px";
    canvas.style.height = height + "px";
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, height);
    canvas._locus = loc;
    ctx.fillStyle = "#fafcfd";
    ctx.fillRect(0, 0, w, height);

    const q = `/api/tracks/${encodeURIComponent(tr.id)}?chrom=${encodeURIComponent(loc.chrom)}&start=${loc.start}&end=${loc.end}&limit=20000`;
    let data;
    try {
      data = await api(q);
    } catch (e) {
      ctx.fillStyle = "#c0392b";
      ctx.fillText(String(e.message || e), 8, 18);
      return { features: [], overlays: [], type: tr.type, error: String(e.message || e), locus: loc };
    }
    const span = Math.max(1, loc.end - loc.start);
    const synPal = (state.palette && state.palette.syn) || { q: "#5b8c6a", r: "#6d84a8" };
    const SYN_TRACK_COLORS = { query: synPal.q, ref: synPal.r };
    const color = (tr.kind === "COLLINEAR" && SYN_TRACK_COLORS[trackGenome(tr)]) || tr.color || "#0b6e99";
    const feats = data.features || [];

    if ((tr.kind || "") === "TE_DENSITY" || (tr.kind || "") === "SNP_DENSITY") {
      const label = (tr.kind || "") === "SNP_DENSITY"
        ? "SNP 数（每窗口）"
        : "TE 覆盖比例（每窗口）";
      const drawn = drawDensityTrack(ctx, feats, w, height, span, color, loc, label);
      drawn.locus = loc;
      return drawn;
    }

    if (tr.type === "bedgraph" || tr.style === "igv_coverage") {
      // temporarily align drawIgvCoverage selection math to this locus via state snapshot
      const snap = { chrom: state.chrom, start: state.start, end: state.end };
      state.chrom = loc.chrom;
      state.start = loc.start;
      state.end = loc.end;
      const drawn = drawIgvCoverage(ctx, feats, w, height, span, color, overlays || [], loc);
      state.chrom = snap.chrom;
      state.start = snap.start;
      state.end = snap.end;
      drawn.locus = loc;
      return drawn;
    }

    const isAttr = (tr.kind || "").startsWith("ATTR") || (tr.id || "").includes("attribution");
    const isGap = tr.kind === "GAP_Q" || tr.id === "query_gaps";
    feats.forEach((f) => {
      const x1 = ((f.start - loc.start) / span) * w;
      const x2 = ((f.end - loc.start) / span) * w;
      let fill = color;
      if (isAttr) {
        const st = statusFromName(f.name);
        if (st) fill = STATUS_COLOR[st];
      }
      if (isGap) fill = "#2c3e50";
      paintRegion(ctx, f, x1, x2, height, fill, isGap, loc);
    });
    paintSelectionOwnBox(ctx, w, height, span, loc);
    paintMappedRefBox(ctx, w, height, span, loc);
    return { features: feats, overlays: [], type: "bed", color, attribution: isAttr, gap: isGap, locus: loc };
  }

  function paintRegion(ctx, f, x1, x2, height, fill, isGap, loc) {
    return Coverage.paintRegion(ctx, f, x1, x2, height, fill, isGap, loc);
  }

  /**
   * Density profile (0..1 per window) — used by the optional EDTA repeat track.
   * Kept separate from drawIgvCoverage so the axis label is not "Coverage ×".
   */
  function drawDensityTrack(ctx, feats, w, height, span, color, loc, label) {
    return Coverage.drawDensityTrack(ctx, feats, w, height, span, color, loc, label);
  }

  // ---------------------------------------------------------------- coverage

  // Small padded cache: pan/zoom inside the cached range reuses data, no requests.

  /**
   * Overlapping coverage peaks for one or more read types (shared y scale),
   * optional SNP line on a secondary scale, problem flags at the bottom.
   */
  // Peak height is fixed: changing lane rows must not rescale the coverage peaks.

  function drawCoverageLayers(ctx, layers, w, height, span, overlays, loc, snp, readsByType) {
    return Coverage.drawCoverageLayers(ctx, layers, w, height, span, overlays, loc, snp, readsByType);
  }

  function drawIgvCoverage(ctx, feats, w, height, span, color, overlays, loc) {
    return Coverage.drawIgvCoverage(ctx, feats, w, height, span, color, overlays, loc);
  }

  /**
   * Counterpart interval on the other genome for the current selection.
   * Query selection → mapped region on ref; ref selection → mapped region on query.
   */

  /** Solid frame on the genome where the selection itself lives. */
  function paintSelectionOwnBox(ctx, w, height, span, loc) {
    return Coverage.paintSelectionOwnBox(ctx, w, height, span, loc);
  }

  /**
   * Dashed frame on the counterpart genome strip.
   * Query selection → dashed on ref; ref selection → dashed on query.
   */
  function paintMappedRefBox(ctx, w, height, span, loc) {
    return Coverage.paintMappedRefBox(ctx, w, height, span, loc);
  }

  function hitTest(feats, canvas, clientX, locus) {
    const loc = locus || { start: state.start, end: state.end };
    const rect = canvas.getBoundingClientRect();
    const frac = (clientX - rect.left) / rect.width;
    const pos = loc.start + frac * (loc.end - loc.start);
    let best = null;
    let bestW = Infinity;
    (feats || []).forEach((f) => {
      if (pos >= f.start && pos < f.end) {
        const ww = f.end - f.start;
        if (ww < bestW) {
          best = f;
          bestW = ww;
        }
      }
    });
    return best;
  }

  function showHoverTip(text, clientX, clientY) {
    const tip = $("hoverTip");
    if (!tip) return;
    tip.hidden = false;
    tip.textContent = text;
    const viewer = $("viewer");
    const rect = viewer.getBoundingClientRect();
    tip.style.left = `${clientX - rect.left}px`;
    tip.style.top = `${clientY - rect.top}px`;
  }

  function hideHoverTip() {
    const tip = $("hoverTip");
    if (tip) tip.hidden = true;
    state.hover = null;
  }

  async function loadRealMap() {
    const info = $("realMapInfo");
    const setInfo = (t) => { if (info) info.textContent = t; };
    if (!state.realMap) {
      Selection.setRealMap(null);
      setInfo("");
      return;
    }
    const sel = state.selection && state.selection.chrom
      ? state.selection
      : (state.chrom ? {
        chrom: state.chrom, start0: state.start, end: state.end,
        sourceGenome: state.genome, key: `${state.genome}:${state.chrom}:${state.start}-${state.end}`,
      } : null);
    if (!sel) { setInfo(""); return; }
    const selG = sel.sourceGenome || "query";
    const frm = selG;
    const to = selG === "query" ? "ref" : "query";
    try {
      const data = await api(`/api/map_interval?chrom=${encodeURIComponent(sel.chrom)}`
        + `&start=${sel.start0}&end=${sel.end}&frm=${frm}&to=${to}`);
      Selection.setRealMap(data && data.ok
        ? { key: sel.key, interval: { chrom: data.chrom, start: data.start, end: data.end, genome: to,
          kind: "alignment" } }
        : null);
      if (state.realMapInterval) {
        const iv = state.realMapInterval.interval;
        setInfo(`真实映射：${sel.chrom}:${fmt(sel.start0)}-${fmt(sel.end)} → ${iv.chrom}:${fmt(iv.start)}-${fmt(iv.end)}`);
      } else {
        setInfo("真实映射：当前区间无比对块");
      }
    } catch (err) {
      Selection.setRealMap(null);
      setInfo("真实映射：查询失败");
    }
    renderAll();
  }

  function initRubberBand() {
    return Tracks.initRubberBand();
  }

  function bindTrackInteract(canvas, tr, drawn, height, locus) {
    return Tracks.bindTrackInteract(canvas, tr, drawn, height, locus);
  }

  async function redrawCanvasQuick(canvas, tr, drawn, height, locus) {
    const loc = locus || drawn.locus || { chrom: state.chrom, start: state.start, end: state.end };
    const w = canvas.clientWidth;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, w, height);
    ctx.fillStyle = "#fafcfd";
    ctx.fillRect(0, 0, w, height);
    const span = Math.max(1, loc.end - loc.start);
    if (drawn.coverageLayers) {
      drawCoverageLayers(
        ctx,
        drawn.coverageLayers,
        w,
        height,
        span,
        drawn.overlays || [],
        loc,
        drawn.snp || null,
        drawn.reads || null,
      );
      return;
    }
    if (drawn.density) {
      drawDensityTrack(
        ctx,
        drawn.features || [],
        w,
        height,
        span,
        drawn.color || "#6d4c41",
        loc,
        drawn.densityLabel,
      );
      return;
    }
    if (drawn.type === "bedgraph") {
      const snap = { chrom: state.chrom, start: state.start, end: state.end };
      state.chrom = loc.chrom;
      state.start = loc.start;
      state.end = loc.end;
      drawIgvCoverage(ctx, drawn.features || [], w, height, span, drawn.color || "#377eb8", drawn.overlays || []);
      state.chrom = snap.chrom;
      state.start = snap.start;
      state.end = snap.end;
    } else {
      const isGap = !!drawn.gap;
      const isAttr = !!drawn.attribution;
      (drawn.features || []).forEach((f) => {
        const x1 = ((f.start - loc.start) / span) * w;
        const x2 = ((f.end - loc.start) / span) * w;
        let fill = drawn.color || "#0b6e99";
        if (isAttr) {
          const st = statusFromName(f.name);
          if (st) fill = STATUS_COLOR[st];
        }
        if (isGap) fill = "#2c3e50";
        paintRegion(ctx, f, x1, x2, height, fill, isGap);
      });
    }
  }

  let renderTimer = null;
  /** Coalesce rapid view changes (wheel zoom, drag) into one render. */
  function scheduleRender(delay = 70) {
    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
      renderTimer = null;
      renderAll();
    }, delay);
  }

  function zoomAt(factor, clientX, canvas) {
    if (!state.chrom) return;
    const span = state.end - state.start;
    const rect = canvas.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const center = state.start + span * frac;
    const newSpan = Math.max(50, Math.min(chromLength(state.chrom), span * factor));
    Viewport.set({ start: center - newSpan * frac, end: center - newSpan * frac + newSpan },
      { length: chromLength(state.chrom) });
    clampView();
    scheduleRender();
  }

  function zoom(factor) {
    if (!state.chrom) return;
    const span = state.end - state.start;
    const mid = (state.start + state.end) / 2;
    const L = chromLength(state.chrom);
    const newSpan = Math.max(50, Math.min(L, span * factor));
    Viewport.set({ start: mid - newSpan / 2, end: mid + newSpan / 2 }, { length: L });
    renderAll();
  }

  // ---- export ----

  function openExportDialog() {
    return UI.openExportDialog();
  }

  // ---------------------------------------------------------------- vector export

  /** Compose the visible main view (label column + every track canvas) into one bitmap. */

  function setAttrOnly(st) {
    document.querySelectorAll('#attrChecks input[name="attr"]').forEach((el) => {
      el.checked = el.value === st;
    });
    renderProblemLists();
  }

  function resetFilters() {
    document.querySelectorAll('#attrChecks input[name="attr"]').forEach((el) => { el.checked = true; });
    $("minLenFilter").value = String(state.lowcovMinLen ?? 1000);
    syncLowcovFilterUI();
    renderProblemLists();
  }

  function fmtWhen(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString();
  }

  async function fetchWorkspace() {
    const res = await fetch("/api/workspace");
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `${res.status}`);
    }
    return res.json();
  }

  async function showWelcome() {
    const host = $("welcomePage");
    if (!host) return;
    host.hidden = false;
    const box = $("welcomeRecent");
    if (!box) return;
    box.innerHTML = '<div class="welcome-empty">正在读取本地工作区…</div>';
    try {
      const data = await fetchWorkspace();
      console.info('[welcome] workspace', data.project_count, (data.projects||[]).length);
      const projects = (data.projects || []).slice(0, 8);
      if (!projects.length) {
        box.innerHTML = '<div class="welcome-empty">还没有打开过交付包。点「打开交付包…」选择 zip。</div>';
        return;
      }
      box.innerHTML = projects.map((p) => `<button type="button" class="welcome-item" data-id="${escapeHtml(p.id)}">
        <span class="wi-name">${escapeHtml(p.name || p.id)}</span>
        <span class="wi-meta">${escapeHtml(p.source_name || "")} ? ${escapeHtml(fmtWhen(p.opened_at))}</span>
      </button>`).join("");
      box.querySelectorAll(".welcome-item").forEach((el) => {
        el.addEventListener("click", async () => {
          try {
            await openSavedProject(el.dataset.id);
            $("welcomePage").hidden = true;
            openOverviewPage();
          } catch (e) {
            status(`打开失败：${e.message || e}`);
          }
        });
      });
    } catch (e) {
      box.innerHTML = '<div class="welcome-empty">读取工作区失败，请用「打开交付包…」。</div>';
    }
  }

  $("welcomeOpen")?.addEventListener("click", () => $("bundleInput")?.click());
  $("welcomeProjects")?.addEventListener("click", () => $("projectsDialog")?.showModal());

  async function refreshProjectsDialog() {
    const data = await fetchWorkspace();
    const list = $("projectsList");
    const meta = $("projectsMeta");
    if (meta) {
      meta.textContent =
        `本地工作区：${data.data_dir || "—"} · 工程 ${data.project_count || 0} 个 · ` +
        `缓存 ${fmtBytes(data.imports_bytes)} · 临时 ${fmtBytes(data.temp_bytes)}`;
    }
    if (!list) return data;
    const projects = data.projects || [];
    const current = data.current_path || "";
    if (!projects.length) {
      list.innerHTML = '<div class="ws-empty">暂无已导入工程。请先「打开交付包…」。</div>';
      return data;
    }
    list.innerHTML = projects.map((p) => {
      const isCur = current && p.project_dir && String(p.project_dir) === String(current);
      const src = p.source_name || p.source_path || "";
      return `<div class="ws-item${isCur ? " is-current" : ""}" data-id="${escapeHtml(p.id)}">
        <div>
          <p class="ws-item-title">${escapeHtml(p.name || p.id)}${isCur ? "（当前）" : ""}</p>
          <p class="ws-item-meta">来源：${escapeHtml(src || "—")}<br/>
            打开：${escapeHtml(fmtWhen(p.opened_at))} · 大小：${fmtBytes(p.size_bytes)}<br/>
            ${escapeHtml(p.project_dir || "")}</p>
        </div>
        <div class="ws-item-actions">
          <button type="button" data-ws="open" data-id="${escapeHtml(p.id)}" ${isCur ? "disabled" : ""}>打开</button>
          <button type="button" data-ws="delete" data-id="${escapeHtml(p.id)}">删除</button>
        </div>
      </div>`;
    }).join("");
    return data;
  }

  async function openProjectsDialog() {
    return UI.openProjectsDialog();
  }

  async function refreshCacheDialog() {
    const data = await fetchWorkspace();
    const box = $("cacheStats");
    if (box) {
      box.innerHTML =
        `<div>数据目录：${escapeHtml(data.data_dir || "—")}</div>` +
        `<div>工程缓存：${fmtBytes(data.imports_bytes)}（${data.project_count || 0} 个工程）</div>` +
        `<div>临时目录：${fmtBytes(data.temp_bytes)}（${data.temp_count || 0} 项）</div>` +
        `<div>当前工程：${escapeHtml(data.current_path || "—")}</div>`;
    }
    return data;
  }

  async function openCacheDialog() {
    return UI.openCacheDialog();
  }

  async function openSavedProject(projectId) {
    status("正在打开本地工程…");
    const res = await fetch(`/api/workspace/open/${encodeURIComponent(projectId)}`, { method: "POST" });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `${res.status}`);
    }
    const info = await res.json();
    status(`已打开本地工程：${info.name || projectId}`);
    $("projectsDialog")?.close();
    await loadProject();
  }

  async function deleteSavedProject(projectId) {
    if (!window.confirm("确定删除该本地工程缓存？删除后需重新导入交付包才能打开。")) return;
    const res = await fetch(`/api/workspace/projects/${encodeURIComponent(projectId)}`, { method: "DELETE" });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `${res.status}`);
    }
    const info = await res.json();
    status(`已删除本地工程（释放 ${fmtBytes(info.removed_bytes)}）`);
    if (info.switched_to_empty) await loadProject();
    await refreshProjectsDialog();
  }

  async function clearWorkspaceCache(mode) {
    const label = mode === "all" ? "未打开的本地工程缓存（保留当前工程）" : "临时缓存";
    if (!window.confirm(`确定清理${label}？`)) return;
    status(`正在清理${label}…`);
    const res = await fetch(`/api/workspace/cache/clear?mode=${encodeURIComponent(mode)}`, { method: "POST" });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `${res.status}`);
    }
    const info = await res.json();
    status(`清理完成：释放 ${fmtBytes(info.bytes_freed)}（${info.removed || 0} 项）`);
    await refreshCacheDialog();
  }

  function runAction(action) {
    return UI.runAction(action);
  }

  // menus
  document.querySelectorAll(".menu-btn").forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const menu = btn.parentElement;
      const open = menu.classList.contains("open");
      document.querySelectorAll(".menu").forEach((m) => m.classList.remove("open"));
      if (!open) menu.classList.add("open");
    });
  });
  document.querySelectorAll(".menu-panel button[data-action]").forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      if (btn.dataset.action === "toggle-feature" && btn.dataset.feature) {
        ev.stopPropagation();
        setFeature(btn.dataset.feature, !state.features[btn.dataset.feature]);
        return;
      }
      document.querySelectorAll(".menu").forEach((m) => m.classList.remove("open"));
      runAction(btn.dataset.action);
    });
  });
  document.addEventListener("click", () => {
    document.querySelectorAll(".menu").forEach((m) => m.classList.remove("open"));
  });

  $("btnGo").addEventListener("click", () => {
    const loc = parseLocus($("locusInput").value);
    if (!loc) {
      status("区间格式：Chr:start-end");
      return;
    }
    Viewport.set({ chrom: loc.chrom, start: loc.start, end: loc.end },
      { length: chromLength(loc.chrom) });
    $("chromSelect").value = loc.chrom;
    renderAll();
  });
  $("locusInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") $("btnGo").click();
  });
  $("chromSelect").addEventListener("change", async () => {
    const picked = $("chromSelect").value;
    const Lp = chromLength(picked);
    Viewport.set({ chrom: picked, start: 0, end: Math.min(Lp, 500000) }, { length: Lp });
    await renderAll();
    renderProblemLists();
  });
  $("genomeSelect").addEventListener("change", async () => {
    Viewport.set({ genome: $("genomeSelect").value });
    fillChromSelect();
    const g0 = activeChromList()[0]?.id || null;
    if (g0) {
      const Lg = chromLength(g0);
      Viewport.set({ chrom: g0, start: 0, end: Math.min(Lg, 500000) }, { length: Lg });
    } else {
      Viewport.set({ chrom: null, start: 0, end: 0 });
    }
    Selection.clear();
    updateSelectionBar();
    await renderAll();
    renderProblemLists();
  });
  $("btnZoomIn").addEventListener("click", () => zoom(0.5));
  $("btnZoomOut").addEventListener("click", () => zoom(2));
  $("btnFit").addEventListener("click", () => {
    if (!state.chrom) return;
    const Lf = chromLength(state.chrom);
    Viewport.set({ start: 0, end: Lf }, { length: Lf });
    renderAll();
  });
  $("btnExport").addEventListener("click", openExportDialog);
  // exportDialog 的「导出」回调在 /static/js/export.js（bindExportDialog）
  $("btnClearSel").addEventListener("click", () => {
    Selection.clear();
    state.activeProblem = null;
    Selection.setLinked(null);
    $("detailPanel").hidden = true;
    updateSelectionBar();
    renderAll();
    renderProblemLists();
  });
  $("attrChecks").addEventListener("change", renderProblemLists);
  $("minLenFilter").addEventListener("change", () => {
    const n = parseInt($("minLenFilter").value || "1000", 10);
    state.lowcovMinLen = Number.isFinite(n) && n >= 0 ? n : 1000;
    if ($("lowcovMinLen")) $("lowcovMinLen").value = String(state.lowcovMinLen);
    saveLowcovPrefs();
    invalidateLowcovCaches();
    ensureDetailData().then(() => {
      renderProblemLists();
      renderAll();
    });
  });
  $("lowcovLevel")?.addEventListener("change", () => applyLowcovFiltersFromUI());
  $("lowcovMinLen")?.addEventListener("change", () => applyLowcovFiltersFromUI());
  $("problemGenomeFilter")?.addEventListener("change", async () => {
    state.problemGenomeFilter = $("problemGenomeFilter").value;
    // Switching 来源 to 参考 must pull ref overlay BEDs / attribution
    status(state.problemGenomeFilter === "ref" ? "正在加载参考侧问题…" : "正在刷新问题列表…");
    await ensureDetailData();
    renderProblemLists();
    await renderAll();
    status("");
  });
  $("problemChromFilter")?.addEventListener("change", async () => {
    state.problemChromFilter = $("problemChromFilter").value;
    await ensureDetailData();
    renderProblemLists();
  });
  window.addEventListener("resize", () => scheduleRender(150));

  // Wheel zoom ONLY inside diagram area; never zoom the page/chrome
  const viewer = $("viewer");
  viewer.addEventListener("wheel", (ev) => {
    const onDiagram = ev.target.closest("#tracks, #ruler, #chromOverview, .track-canvas, .chrom-overview");
    if (!onDiagram) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (!state.chrom) return;
    const canvas = ev.target.closest("canvas") || $("ruler");
    const factor = ev.deltaY < 0 ? 0.8 : 1.25;
    zoomAt(factor, ev.clientX, canvas);
  }, { passive: false });

  // Block ctrl/meta+wheel page zoom anywhere in the app window
  document.addEventListener("wheel", (ev) => {
    if (ev.ctrlKey || ev.metaKey) {
      ev.preventDefault();
    }
  }, { passive: false });

  bindOverviewInteract($("overviewQuery"));
  bindOverviewInteract($("overviewRef"));
  loadThemePrefs();
  applyTheme();
  setTimeout(() => { if (isEmptyProject()) showWelcome(); }, 400);
  initRubberBand();

  $("btnOvApply")?.addEventListener("click", () => applyOverviewPick());
  $("btnOvClearSel")?.addEventListener("click", () => clearOverviewSelection());
  $("btnOvShowAll")?.addEventListener("click", () => clearOverviewSelection());
  $("btnOpenOvpPage")?.addEventListener("click", () => openOverviewPage());
  $("btnOvFit")?.addEventListener("click", () => $("btnFit")?.click());
  $("btnOvMode")?.addEventListener("click", () => {
    state.overviewReorder = !state.overviewReorder;
    const b = $("btnOvMode");
    if (b) b.textContent = state.overviewReorder ? "模式：重排" : "模式：选择";
  });

  $("sideFeatures")?.addEventListener("change", (ev) => {
    const t = ev.target;
    if (!(t instanceof HTMLInputElement) || !t.dataset.feature) return;
    setFeature(t.dataset.feature, t.checked);
  });

  // Resizable sidebar (width)
  (() => {
    const splitter = $("sidebarSplitter");
    const sidebar = $("sidebar");
    if (!splitter || !sidebar) return;
    const saved = window.AsmLensStorage.getRaw("asmlens.sidebarWidth", null);
    if (saved) {
      const w = parseInt(saved, 10);
      if (w >= 180 && w <= 900) sidebar.style.width = `${w}px`;
    }
    let dragging = false;
    splitter.addEventListener("mousedown", (ev) => {
      if (document.querySelector(".main")?.classList.contains("sidebar-collapsed")) return;
      if (document.querySelector(".main")?.classList.contains("no-dock")) return;
      dragging = true;
      splitter.classList.add("dragging");
      ev.preventDefault();
    });
    window.addEventListener("mousemove", (ev) => {
      if (!dragging) return;
      const main = $("mainPane");
      const left = main.getBoundingClientRect().left;
      const w = Math.max(200, Math.min(window.innerWidth * 0.7, ev.clientX - left));
      sidebar.style.width = `${Math.round(w)}px`;
    });
    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      splitter.classList.remove("dragging");
      window.AsmLensStorage.setRaw("asmlens.sidebarWidth", parseInt(sidebar.style.width, 10) || 320);
      renderAll();
    });
  })();

  // Magnetic dock panel height splitters
  (() => {
    let active = null;
    document.querySelectorAll(".dock-splitter").forEach((sp) => {
      sp.addEventListener("mousedown", (ev) => {
        const before = document.querySelector(`.dock-panel[data-panel="${sp.dataset.before}"]`);
        const after = document.querySelector(`.dock-panel[data-panel="${sp.dataset.after}"]`);
        if (!before || !after || before.hidden || after.hidden) return;
        active = {
          sp,
          before,
          after,
          y: ev.clientY,
          bh: before.getBoundingClientRect().height,
          ah: after.getBoundingClientRect().height,
        };
        sp.classList.add("dragging");
        ev.preventDefault();
      });
    });
    window.addEventListener("mousemove", (ev) => {
      if (!active) return;
      const dy = ev.clientY - active.y;
      let nb = active.bh + dy;
      let na = active.ah - dy;
      const minH = 72;
      if (nb < minH) { na -= (minH - nb); nb = minH; }
      if (na < minH) { nb -= (minH - na); na = minH; }
      // magnetic snap near equal / 1:2 / 2:1
      const total = nb + na;
      const ratios = [0.5, 1 / 3, 2 / 3];
      ratios.forEach((r) => {
        const target = total * r;
        if (Math.abs(nb - target) < 14) nb = target;
      });
      na = total - nb;
      active.before.style.flex = `0 0 ${Math.round(nb)}px`;
      active.after.style.flex = `0 0 ${Math.round(na)}px`;
    });
    window.addEventListener("mouseup", () => {
      if (!active) return;
      active.sp.classList.remove("dragging");
      active = null;
    });
  })();

  loadPairScalePrefs();
  loadLowcovPrefs();
  initFeatureBar();

  $("bundleInput").addEventListener("change", async () => {
    const input = $("bundleInput");
    const file = input.files && input.files[0];
    if (!file) return;
    status(`正在加载交付包：${file.name}…`);
    try {
      const fd = new FormData();
      fd.append("file", file, file.name);
      const res = await fetch("/api/open_bundle", { method: "POST", body: fd });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `${res.status}`);
      }
      const info = await res.json();
      status(
        info.reused
          ? `已复用本地缓存：${info.name || file.name}`
          : `已导入并加载：${info.name || file.name}`
      );
      await loadProject();
    } catch (e) {
      status(`打开失败：${e.message || e}`);
      console.error(e);
    } finally {
      input.value = "";
    }
  });

  $("qcToggle")?.addEventListener("click", () => {
    const panel = $("qcPanel");
    if (!panel) return;
    const collapsed = panel.classList.toggle("is-collapsed");
    $("qcToggle").textContent = collapsed ? "展开" : "收起";
    try { window.AsmLensStorage.setRaw("asmlens.qcOpen", collapsed ? "0" : "1"); } catch (_) { /* ignore */ }
  });

  $("themeReset")?.addEventListener("click", () => {
    state.customColors = {};
    state.theme = "default";
    applyTheme();
    openThemeDialog();
    renderAll();
  });

  // ---- standalone whole-genome collinearity page ----
  // overview page / bars / ribbons live in /static/js/overview.js (window.AsmLensOverview)

  window.__setOvpMode = function () {
    state.ovpOnly = true;
    document.body.classList.add("ovp-only");
  };

  function openOverviewPage() {
    return Overview.openOverviewPage();
  }
  function closeOverviewPage() {
    return Overview.closeOverviewPage();
  }

  // ---- circular genome plot (Circos-style) ----

  async function exportOverviewPng() {
    return Overview.exportOverviewPng();
  }

  $("btnOvpClose")?.addEventListener("click", closeOverviewPage);
  document.querySelectorAll(".ov-legend input[data-legend]").forEach((box) => {
    box.addEventListener("change", () => {
      state.ovLegendOn[box.dataset.legend] = box.checked;
      drawChromOverview();
    });
  });

  $("btnOvReorder")?.addEventListener("click", () => {
    state.overviewReorder = !state.overviewReorder;
    $("btnOvReorder").textContent = `重排：${state.overviewReorder ? "开" : "关"}`;
    document.querySelectorAll("#overviewQuery, #overviewRef").forEach((c) => {
      c.style.cursor = state.overviewReorder ? "grab" : "pointer";
    });
    status(state.overviewReorder ? "重排模式：拖动染色体到目标位置" : "已退出重排模式");
  });
  if (!!window.opener || new URLSearchParams(location.search).has("ovp")) {
    state.ovpOnly = true;
    document.body.classList.add("ovp-only");
  
  }
  $("btnOvpExport")?.addEventListener("click", () => exportOverviewPng().catch((e) => status(String(e.message || e))));
  $("btnOvpEnter")?.addEventListener("click", () => {
    applyOverviewPick();
    closeOverviewPage();
  });
  window.addEventListener("resize", () => {
    if ($("overviewPage")?.open) drawChromOverview();
  });

  $("btnProjectsClose")?.addEventListener("click", () => $("projectsDialog")?.close());
  $("btnProjectsRefresh")?.addEventListener("click", () => {
    refreshProjectsDialog().catch((e) => status(String(e.message || e)));
  });
  $("projectsList")?.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-ws]");
    if (!btn) return;
    const id = btn.dataset.id;
    if (!id) return;
    const op = btn.dataset.ws;
    const run = op === "open" ? openSavedProject(id) : deleteSavedProject(id);
    run.catch((e) => {
      status(`${op === "open" ? "打开" : "删除"}失败：${e.message || e}`);
      console.error(e);
    });
  });
  $("btnCacheClose")?.addEventListener("click", () => $("cacheDialog")?.close());
  $("btnClearTemp")?.addEventListener("click", () => {
    clearWorkspaceCache("temp").catch((e) => status(`清理失败：${e.message || e}`));
  });
  $("btnClearAll")?.addEventListener("click", () => {
    clearWorkspaceCache("all").catch((e) => status(`清理失败：${e.message || e}`));
  });

  Promise.all([
    loadAppInfo(),
    loadProject(),
    checkUpdates(false),
  ]).catch((e) => {
    status(String(e.message || e));
    console.error(e);
  });
})();
