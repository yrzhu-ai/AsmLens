(() => {
  const TYPE_ZH = {
    ZERO_COV: "零覆盖",
    LOW_COV: "覆盖偏低",
    CRE: "CRAQ 区域错误",
    CSE: "CRAQ 结构错误",
    CRH: "CRAQ 单倍型区域",
    CSH: "CRAQ 单倍型结构",
    INSPECTOR_SMALL: "Inspector 小规模错误",
    INSPECTOR_MISASSEMBLY: "Inspector 结构错误",
    INSPECTOR_INVERSION: "Inspector 倒位",
    INSPECTOR_COLLAPSE: "Inspector 塔缩",
    INSPECTOR_EXPANSION: "Inspector 扩张",
    INSPECTOR_HAPLOTYPE: "Inspector 单倍型错误",
    CRAQ_LOWCOV: "CRAQ 覆盖异常",
    LOW_QV: "低 QV",
    ATTR_Q: "组装映射问题",
    ATTR_R: "参考映射问题",
    GAP_Q: "组装 Gap",
    GAP_R: "参考 Gap",
    ZERO_Q: "组装零覆盖",
    LOW_Q: "组装覆盖偏低",
    ZERO_R: "参考零覆盖",
    LOW_R: "参考覆盖偏低",
    COV_Q: "Reads 覆盖",
    COV_R: "Reads 覆盖",
    COV: "Reads 覆盖",
    REGION: "区间",
    COLLINEAR: "共线性",
    INV: "倒位",
    TRANS: "易位",
    DUP: "重复",
    NOTAL: "无比对",
    SYRI_SYN: "SyRI 共线",
    SYRI_INV: "SyRI 倒位",
    SYRI_TRANS: "SyRI 易位",
    SYRI_DUP: "SyRI 重复",
    SYRI_NOTAL: "SyRI 无比对",
    SYRI_INVTR: "SyRI 倒位易位",
    SYRI_INVDP: "SyRI 倒位重复",
    SYRI_CPG: "SyRI 拷贝增加",
    SYRI_CPL: "SyRI 拷贝丢失",
    SYRI_TDM: "SyRI 串联重复",
    SYRI_HDR: "SyRI 高分歧区",
  };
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

  function loadThemePrefs() {
    try {
      const theme = localStorage.getItem("asmlens.theme") || "default";
      if (THEMES[theme]) state.theme = theme;
      const custom = JSON.parse(localStorage.getItem("asmlens.customColors") || "null");
      if (custom && typeof custom === "object") state.customColors = custom;
    } catch (_) { /* ignore */ }
  }

  function saveThemePrefs() {
    try {
      localStorage.setItem("asmlens.theme", state.theme || "default");
      localStorage.setItem("asmlens.customColors", JSON.stringify(state.customColors || {}));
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

  function openThemeDialog() {
    const presets = $("themePresets");
    const customHost = $("themeCustom");
    if (!presets || !customHost) return;
    presets.innerHTML = Object.entries(THEMES).map(([id, t]) =>
      `<button type="button" class="theme-preset${id === state.theme ? " is-on" : ""}" data-theme="${id}">`
      + `<span class="tp-chips">${Object.values(t.cov).slice(0, 4).map((c) => `<i style="background:${c}"></i>`).join("")}</span>`
      + `${escapeHtml(t.label)}</button>`
    ).join("");
    const colorRow = (group, key, label) => {
      const current = (group === "cov" ? state.palette.cov[key]
        : group === "flags" ? state.palette.flags[key]
          : group === "syn" ? state.palette.syn[key] : state.palette.snp);
      return `<label class="theme-color"><input type="color" data-group="${group}" data-key="${key}" value="${current}"> ${escapeHtml(label)}</label>`;
    };
    const covLabels = { illumina: "二代", hifi: "HiFi", ont: "ONT", clr: "CLR", all: "合并" };
    const flagLabels = { zero: "零覆盖", low: "覆盖偏低", attr: "映射问题", craq: "CRAQ", syn: "结构变异" };
    customHost.innerHTML = `<div class="theme-group-title">覆盖层</div>`
      + Object.keys(state.palette.cov).map((k) => colorRow("cov", k, covLabels[k] || k)).join("")
      + `<div class="theme-group-title">问题色带</div>`
      + Object.keys(state.palette.flags).map((k) => colorRow("flags", k, flagLabels[k] || k)).join("")
      + `<div class="theme-group-title">其他</div>`
      + colorRow("syn", "q", "共线（组装）")
      + colorRow("syn", "r", "共线（参考）")
      + colorRow("snp", "snp", "SNP 折线");
    presets.querySelectorAll(".theme-preset").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.theme = btn.dataset.theme;
        state.customColors = {};
        applyTheme();
        openThemeDialog();
        renderAll();
      });
    });
    customHost.querySelectorAll('input[type="color"]').forEach((input) => {
      input.addEventListener("input", () => {
        const group = input.dataset.group;
        const key = input.dataset.key;
        state.customColors = state.customColors || {};
        if (group === "snp") {
          state.customColors.snp = input.value;
        } else {
          state.customColors[group] = state.customColors[group] || {};
          state.customColors[group][key] = input.value;
        }
        applyTheme();
        renderAll();
      });
    });
    const dlg = $("themeDialog");
    if (dlg && !dlg.open) dlg.showModal();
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

  const state = {
    project: null,
    qc: null,
    appInfo: null,
    genome: "query",
    chrom: null,
    start: 0,
    end: 0,
    problems: [],
    /** `${chrom}|${category}` → true after fetch */
    problemLoadKeys: {},
    attribution: {},
    /** chrom → true after attribution rows for that chrom loaded */
    attrLoadKeys: {},
    gaps: [],
    activeProblem: null,
    selection: null,
    /** Linked reference window for dual-coverage (from attribution / click). */
    linkedRef: null,
    hover: null,
    drag: null,
    overviewDrag: null,
    lastTrackData: [],
    updateInfo: null,
    gapCache: {},
    overviewMarkCache: {},
    syntenyLinks: null,
    syntenyLoading: false,
    detailLoading: false,
    /** Overview: pick (highlight only) → 确定 applies filter. */
    overviewPicked: { query: [], ref: [] },
    overviewApplied: { query: [], ref: [] },
    overviewHover: null,
    problemGenomeFilter: "view",
    problemChromFilter: "all",
    /** chromId -> { left: bool, right: bool } */
    telomereInfo: {},
    features: {},
    featureDefs: [],
    /**
     * Dual-coverage peer window scaling:
     *  mapped  — use linked/proportional mapped window (may differ in bp span)
     *  same_bp — force peer window to same base-pair width as primary (equal bp/px)
     *  ratio   — peer_span = primary_span * pairScaleRatio
     */
    pairScaleMode: "mapped",
    pairScaleRatio: 1,
    /** Coverage severity: zero (default) | low | all */
    lowcovLevel: "zero",
    /** Min length (bp) for coverage problems — default 1000 to avoid flooding */
    lowcovMinLen: 1000,
    /** Reads coverage layers (multi-select, default HiFi); no "merged" option */
    covTypes: ["hifi"],
    covLog: false,
    laneRows: 8,
    /** Reads density mode: paint all alignments as translucent overlay instead of strips */
    readDensity: false,
    /** height share of the assembly pane in the two-pane coverage view */
    paneShare: 0.55,
    realMap: false,
    typeFilter: {},
    chromOrder: {},
    overviewReorder: true,
    ovLegendOn: {},
    ovDrag: null,
    ovpOnly: false,
    theme: "default",
    customColors: {},
    palette: null,
    /** SNP density line over the coverage peaks (off by default) */
    snpOverlay: false,
    snpWindow: 100000,
    snpLog: false,
  };

  function loadFeaturePrefs() {
    try {
      return JSON.parse(localStorage.getItem("asmlens.features") || "{}") || {};
    } catch (_) {
      return {};
    }
  }

  function saveFeaturePrefs() {
    const out = {};
    state.featureDefs.forEach((f) => { out[f.id] = !!state.features[f.id]; });
    localStorage.setItem("asmlens.features", JSON.stringify(out));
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
  };

  const $ = (id) => document.getElementById(id);
  const status = (msg) => { $("status").textContent = msg || ""; };

  function initFeatureBar() {
    const prefs = loadFeaturePrefs();
    state.featureDefs = window.AsmLens.features.slice();
    state.featureDefs.forEach((f) => {
      if (typeof state.features[f.id] === "boolean") return;
      if (typeof prefs[f.id] === "boolean") state.features[f.id] = prefs[f.id];
      else state.features[f.id] = !!f.defaultOn;
    });
    rebuildSideFeatures();
    syncFeatureMenu();
    renderTypeFilters();
    updateFeatureStatus();
  }

  function rebuildSideFeatures() {
    const host = $("sideFeatures");
    if (!host) return;
    host.innerHTML = '<div class="side-features-label">功能区</div>';
    state.featureDefs.forEach((f) => {
      const lab = document.createElement("label");
      lab.className = "feat-check";
      lab.innerHTML =
        `<input type="checkbox" data-feature="${f.id}" ${state.features[f.id] ? "checked" : ""} /> ${f.label}`;
      host.appendChild(lab);
    });
  }

  function syncFeatureMenu() {
    document.querySelectorAll(".menu-check[data-feature]").forEach((btn) => {
      const id = btn.dataset.feature;
      btn.classList.toggle("is-on", !!state.features[id]);
    });
    document.querySelectorAll("#sideFeatures input[data-feature]").forEach((el) => {
      el.checked = !!state.features[el.dataset.feature];
    });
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
    const on = state.featureDefs.filter((f) => state.features[f.id]).map((f) => f.label);
    const sb = $("sbFeatures");
    if (sb) sb.textContent = `功能：${on.length ? on.join("、") : "无"}`;
  }

  function setFeatureCount(_id, _n) {
    /* counts shown in unified side panel */
  }

  async function api(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    return res.json();
  }

  function fmt(n) {
    return Number(n).toLocaleString("zh-CN");
  }

  function typeLabel(t) {
    return TYPE_ZH[t] || t;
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
      const raw = JSON.parse(localStorage.getItem("asmlens.pairScale") || "{}") || {};
      if (raw.mode === "mapped" || raw.mode === "same_bp" || raw.mode === "ratio") {
        state.pairScaleMode = raw.mode;
      }
      const r = parseFloat(raw.ratio);
      if (Number.isFinite(r) && r > 0) state.pairScaleRatio = r;
    } catch (_) { /* ignore */ }
  }

  function savePairScalePrefs() {
    localStorage.setItem("asmlens.pairScale", JSON.stringify({
      mode: state.pairScaleMode,
      ratio: state.pairScaleRatio,
    }));
  }

  function loadLowcovPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem("asmlens.lowcov") || "{}") || {};
      if (raw.level === "zero" || raw.level === "low" || raw.level === "all") {
        state.lowcovLevel = raw.level;
      }
      const n = parseInt(raw.minLen, 10);
      if (Number.isFinite(n) && n >= 0) state.lowcovMinLen = n;
      const cov = JSON.parse(localStorage.getItem("asmlens.covPrefs") || "{}") || {};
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
    localStorage.setItem("asmlens.lowcov", JSON.stringify({
      level: state.lowcovLevel,
      minLen: state.lowcovMinLen,
    }));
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

  function formatBpPerPx(span, widthPx) {
    const w = Math.max(1, widthPx || 1);
    const bpp = span / w;
    if (bpp >= 1000) return `${(bpp / 1000).toFixed(1)} kb/px`;
    if (bpp >= 10) return `${bpp.toFixed(0)} bp/px`;
    return `${bpp.toFixed(1)} bp/px`;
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
      state.linkedRef = {
        chrom: String(a.primary_other_chrom),
        start: (Number.isFinite(s) ? s : 1) - 1,
        end: Number.isFinite(e) ? e : 0,
        mode: "core",
        genome: side,
      };
    } else {
      state.linkedRef = null;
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
    state.start = Math.max(0, Math.floor(state.start));
    state.end = Math.min(L, Math.ceil(state.end));
    if (state.end - state.start < 50) {
      state.end = Math.min(L, state.start + 50);
    }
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
        state.genome = "ref";
        $("genomeSelect").value = "ref";
        fillChromSelect();
      }
    }
    const len = chromLength(chrom);
    const f = flank ?? (state.project.defaults?.flank_bp || 50000);
    let s = Math.max(0, start0 - f);
    let e = Math.min(len, end0 + f);
    if (e <= s) e = Math.min(len, s + Math.max(1000, end0 - start0 + 2 * f));
    state.chrom = chrom;
    state.start = s;
    state.end = e;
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

  function legendKeyForType(t) {
    if (t === "GAP_Q" || t === "GAP_R") return "gap";
    if (t.startsWith("ZERO")) return "zero";
    if (t === "LOW_Q" || t === "LOW_R" || t === "LOW_COV") return "low";
    if (CRAQ_TYPES.has(t) || t === "LOW_QV" || t === "CRAQ_LOWCOV") return "craq";
    if (t === "SYRI_INV" || t === "INV") return "inv";
    if (t === "SYRI_TRANS" || t === "TRANS") return "trans";
    if (t === "SYRI_DUP" || t === "DUP") return "dup";
    if (t.startsWith("SYRI") || t === "COLLINEAR" || t === "NOTAL") return "syn";
    if (t === "ATTR_Q" || t === "ATTR_R") return "low";
    return "syn";
  }
  function legendOn(key) {
    return state.ovLegendOn[key] === true;
  }

  function overviewMarkColor(p) {
    const t = p.type || "";
    if (t === "GAP_Q" || t === "GAP_R") return "#2c3e50";
    if (t === "SYRI_INV" || t === "INV") return "#d9822b";
    if (t === "SYRI_TRANS" || t === "TRANS") return "#c0392b";
    if (t === "SYRI_DUP" || t === "DUP") return "#16a085";
    if (t.startsWith("SYRI")) return "#7f8c8d";
    if (t === "ZERO_COV" || t === "ZERO_Q" || t === "ZERO_R") return FLAG_COLORS.zero;
    if (CRAQ_TYPES.has(t) && t !== "CRAQ_LOWCOV") return FLAG_COLORS.craq;
    if (t === "CRAQ_LOWCOV" || t === "LOW_QV") return FLAG_COLORS.craq;
    if (t === "LOW_COV" || t === "LOW_Q" || t === "LOW_R") return FLAG_COLORS.low;
    if (t === "ATTR_Q" || t === "ATTR_R") return FLAG_COLORS.attr;
    return "#1a1f24";
  }

  function overviewMarkTrackSpecs(genome) {
    if (genome === "ref") {
      return [
        { match: (t) => t.id === "ref_zero_coverage" || t.kind === "ZERO_R", color: FLAG_COLORS.zero },
        { match: (t) => t.id === "ref_low_coverage" || t.kind === "LOW_R", color: FLAG_COLORS.low },
        { match: (t) => trackGenome(t) === "ref" && (CRAQ_TYPES.has(t.kind) || t.kind === "LOW_QV" || /craq/i.test(t.id || "")), color: FLAG_COLORS.craq },
      ];
    }
    return [
      { match: (t) => t.id === "query_zero_coverage" || t.kind === "ZERO_Q" || t.id === "zero_coverage", color: FLAG_COLORS.zero },
      { match: (t) => t.id === "query_low_coverage" || t.kind === "LOW_Q" || t.id === "low_coverage", color: FLAG_COLORS.low },
      { match: (t) => trackGenome(t) === "query" && (CRAQ_TYPES.has(t.kind) || t.kind === "LOW_QV" || /craq/i.test(t.id || "")), color: FLAG_COLORS.craq },
    ];
  }

  function overviewMarkSpecsForFeatures(genome) {
    const all = overviewMarkTrackSpecs(genome);
    const out = [];
    if (state.features.coverage) {
      const lv = state.lowcovLevel || "zero";
      out.push(...all.filter((s) => s.color === FLAG_COLORS.zero));
      if (lv !== "zero") out.push(...all.filter((s) => s.color === FLAG_COLORS.low));
    }
    if (state.features.craq) {
      out.push(...all.filter((s) => s.color === FLAG_COLORS.craq));
    }
    return out;
  }

  async function loadOverviewMarkTracks(genome, chrom, length) {
    const lv = state.lowcovLevel || "zero";
    const minLen = state.lowcovMinLen ?? 1000;
    const featKey = `c${state.features.coverage ? 1 : 0}q${state.features.craq ? 1 : 0}|${lv}|L${minLen}`;
    const key = `${genome}:${chrom}:${featKey}`;
    if (state.overviewMarkCache[key]) return state.overviewMarkCache[key];
    const out = [];
    const tracks = state.project?.tracks || [];
    const specs = overviewMarkSpecsForFeatures(genome);
    if (!specs.length) {
      state.overviewMarkCache[key] = out;
      return out;
    }
    await Promise.all(specs.map(async (spec) => {
      const tr = tracks.find(spec.match);
      if (!tr || tr.type === "bedgraph") return;
      try {
        const data = await api(
          `/api/tracks/${encodeURIComponent(tr.id)}?chrom=${encodeURIComponent(chrom)}&start=0&end=${length || 1}&limit=20000`
        );
        (data.features || []).forEach((f) => {
          const len = Math.max(1, (f.end || 0) - (f.start || 0));
          if (len < minLen) return;
          out.push({ start: f.start, end: f.end, color: spec.color });
        });
      } catch (_) { /* skip */ }
    }));
    state.overviewMarkCache[key] = out;
    return out;
  }

  function overviewHasFocus() {
    return (state.overviewApplied.query.length + state.overviewApplied.ref.length) > 0;
  }

  function applyChromOrder(list, genome) {
    const order = state.chromOrder && state.chromOrder[genome];
    if (!order || !order.length) return list;
    const rank = new Map(order.map((id, i) => [id, i]));
    return list.slice().sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id) : 1e9;
      const rb = rank.has(b.id) ? rank.get(b.id) : 1e9;
      return ra - rb;
    });
  }

  function chromOrderKey() {
    return `asmlens.chromOrder.${state.project?.name || "project"}`;
  }
  function loadChromOrder() {
    try {
      const raw = JSON.parse(localStorage.getItem(chromOrderKey()) || "null");
      state.chromOrder = raw && typeof raw === "object" ? raw : {};
    } catch (_) { state.chromOrder = {}; }
  }
  function saveChromOrder() {
    try { localStorage.setItem(chromOrderKey(), JSON.stringify(state.chromOrder)); } catch (_) {}
  }

  function overviewVisibleChroms(genome) {
    if (state.ovDrag && state.ovDrag.genome === genome && state.ovDrag.order) {
      const all = chromListOf(genome);
      const byId = new Map(all.map((c) => [c.id, c]));
      const ordered = state.ovDrag.order.map((id) => byId.get(id)).filter(Boolean);
      const rest = all.filter((c) => !state.ovDrag.order.includes(c.id));
      return ordered.concat(rest);
    }
    const skip = genome === "ref"
      ? new Set((state.project && state.project.organelles && state.project.organelles.ref) || [])
      : new Set();
    if (skip.size) {
      const all = activeChromList(genome);
      const kept = all.filter((c) => !skip.has(c.id));
      if (kept.length) return applyChromOrder(kept, genome);
    }

    const all = chromListOf(genome);
    // Only filter AFTER 确定 (applied). While picking, always show all chroms.
    const sel = state.overviewApplied[genome] || [];
    if (!sel.length) return applyChromOrder(all, genome);
    const set = new Set(sel);
    const picked = all.filter((c) => set.has(c.id));
    return applyChromOrder(picked.length ? picked : all, genome);
  }

  function inferTelomereInfo() {
    state.telomereInfo = {};
    chromListOf("query").concat(chromListOf("ref")).forEach((c) => {
      const id = String(c.id || "");
      const isScaf = /^scaffold/i.test(id) || /^contig/i.test(id) || /^utg/i.test(id);
      const isChr = /^chr/i.test(id);
      state.telomereInfo[c.id] = {
        left: !isScaf && isChr,
        right: !isScaf && isChr,
      };
    });
  }

  function telomereEnds(chromId) {
    return state.telomereInfo[chromId] || { left: false, right: false };
  }

  async function ensureTelomereInfo(chromIds) {
    inferTelomereInfo();
    const teloTracks = (state.project?.tracks || []).filter(
      (t) => /telo/i.test(t.id || "") || /telo/i.test(t.name || "") || t.kind === "TELO"
    );
    if (!teloTracks.length) return;
    const scope = chromIds && chromIds.length
      ? chromIds
      : detailChromScope();
    if (!scope.length) return; // whole-genome: name heuristic only, no track scan
    const scopeSet = new Set(scope);
    const jobs = [];
    for (const genome of ["query", "ref"]) {
      for (const c of chromListOf(genome)) {
        if (!scopeSet.has(c.id)) continue;
        for (const tr of teloTracks) {
          if (trackGenome(tr) !== genome && teloTracks.length > 1) continue;
          jobs.push((async () => {
            try {
              const data = await api(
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
                state.telomereInfo[c.id] = { left, right };
              }
            } catch (_) { /* skip */ }
          })());
        }
      }
    }
    if (jobs.length) await Promise.all(jobs);
  }

  function toggleOverviewPick(genome, chromId) {
    const list = (state.overviewPicked[genome] || []).slice();
    const i = list.indexOf(chromId);
    if (i >= 0) list.splice(i, 1);
    else list.push(chromId);
    state.overviewPicked[genome] = list;
    updateOverviewSelChips();
  }

  function updateOverviewSelChips() {
    const paint = (elId, genome) => {
      const el = $(elId);
      if (!el) return;
      el.classList.toggle("is-ref", genome === "ref");
      const chips = el.querySelector(".chips");
      if (!chips) return;
      const sel = state.overviewPicked[genome] || [];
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
    const q = (state.overviewPicked.query || []).slice();
    const r = (state.overviewPicked.ref || []).slice();
    if (!q.length && !r.length) {
      status("请先点击选择染色体，再点确定");
      return;
    }
    state.overviewApplied = { query: q, ref: r };
    updateOverviewSelChips();
    status("已选定染色体，正在按功能区加载标注…");
    await ensureTelomereInfo([...q, ...r]);
    await ensureDetailData();
    renderProblemLists();
    await drawChromOverview();
    status(
      `已应用：组装[${q.join(",") || "—"}] × 参考[${r.join(",") || "—"}] · 勾选功能区可继续加载`
    );
  }

  async function clearOverviewSelection() {
    state.overviewPicked = { query: [], ref: [] };
    state.overviewApplied = { query: [], ref: [] };
    updateOverviewSelChips();
    renderProblemLists();
    await drawChromOverview();
    status("已恢复全基因组概览（仅共线）");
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
    try { qcOpen = localStorage.getItem("asmlens.qcOpen") === "1"; } catch (_) { /* ignore */ }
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
      state.genome = "query";
      $("genomeSelect").value = "query";
    }
    $("overviewRefRow").hidden = !hasRef;
  }

  async function loadProject() {
    status("正在加载工程…");
    state.project = await api("/api/project");
    loadChromOrder();
    state.gapCache = {};
    trackFeatureCache.clear();
    readCache.clear();
    state.selection = null;
    updateSelectionBar();
    const empty = isEmptyProject();
    setEmptyState(empty);
    document.title = empty ? "AsmLens" : `AsmLens — ${state.project.name || "工程"}`;
    $("sbProject").textContent = `工程：${empty ? "未打开" : (state.project.name || "—")}`;

    fillChromSelect();
    state.chrom = activeChromList()[0]?.id || null;
    state.start = 0;
    state.end = state.chrom ? Math.min(chromLength(state.chrom), 500000) : 0;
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
    state.linkedRef = null;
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
      setTimeout(() => openOverviewPage(), 300);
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
        state.genome = g;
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
      state.selection = null;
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
    state.selection = {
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
    };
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

  function overviewViewportFor(genome) {
    const loc = viewLocusFor(genome);
    if (loc) return loc;
    if (genome === state.genome) {
      return { chrom: state.chrom, start: state.start, end: state.end };
    }
    return null;
  }

  async function drawChromOverview() {
    const hasRef = !!(state.project.has_ref || (state.project.ref_chromosomes || []).length);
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

  /** Path for chromosome body: elliptical ends if telomere, else square. */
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
    const selected = new Set(state.overviewPicked[genome] || []);
    const hoverId = state.overviewHover?.genome === genome ? state.overviewHover.id : null;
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
      if (state.ovDrag) {
        if (state.ovDrag.from === c.id) {
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.fillRect(x, barY, cw, barH);
        }
        if (state.ovDrag.hover === c.id && state.ovDrag.from !== c.id) {
          ctx.strokeStyle = "#c05621";
          ctx.lineWidth = 3;
          ctx.strokeRect(x - 1, barY - 1, cw + 2, barH + 2);
          ctx.lineWidth = 1;
        }
      }

      // Whole-genome mode: chrom bodies + synteny only (no annotation flood).
      // After 确定: paint marks for enabled feature categories on focused chroms.
      const showMarks = overviewHasFocus() || state.overviewPageOpen;
      if (showMarks) {
        ctx.save();
        chromBodyPath(ctx, x, barY, cw, barH, telo);
        ctx.clip();

        let gaps = state.gapCache[`${genome}:${c.id}`];
        if (!gaps) gaps = await loadGapsForChrom(c.id, genome);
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
            const selKey = state.selection?.key;
            const isSelMark = state.activeProblem === problem.label
              || selKey === `${problem.chrom}:${problem.start}-${problem.end}`;
            if (isSelMark) {
              ctx.strokeStyle = FLAG_COLORS.select;
              ctx.lineWidth = 2;
              ctx.strokeRect(gx1 - 1, barY - 2, bw + 2, barH + 4);
              ctx.lineWidth = 1;
            }
          }
        };

        const chromProblems = problemsForGenome(genome).filter((p) => {
          if (p.chrom !== c.id) return false;
          const cat = categorizeProblem(p);
          if (!featureAllowsCategory(cat)) return false;
          if (cat === "lowcov" && !lowcovPasses(p)) return false;
          return true;
        });
        const stepP = chromProblems.length > OVERVIEW_MARK_CAP
          ? Math.ceil(chromProblems.length / OVERVIEW_MARK_CAP) : 1;
        for (let i = 0; i < chromProblems.length; i += stepP) {
          const p = chromProblems[i];
          if (!legendOn(legendKeyForType(p.type || ""))) continue;
          paintMark((p.start || 1) - 1, p.end || p.start, overviewMarkColor(p), p);
        }

        if (state.features.coverage || state.features.craq) {
          const markFeats = await loadOverviewMarkTracks(genome, c.id, c.length);
          const stepM = markFeats.length > OVERVIEW_MARK_CAP
            ? Math.ceil(markFeats.length / OVERVIEW_MARK_CAP) : 1;
          for (let i = 0; i < markFeats.length; i += stepM) {
            const m = markFeats[i];
            const mk = m.color === FLAG_COLORS.zero ? "zero"
              : m.color === FLAG_COLORS.low ? "low"
                : m.color === FLAG_COLORS.craq ? "craq"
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
    if (state.syntenyLinks) return state.syntenyLinks;
    if (state.syntenyLoading) {
      // Wait briefly for in-flight load
      for (let i = 0; i < 100 && state.syntenyLoading; i++) {
        await new Promise((r) => setTimeout(r, 50));
      }
      if (state.syntenyLinks) return state.syntenyLinks;
    }
    const tr = (state.project.tracks || []).find(
      (t) => t.id === "synteny_query"
        || (t.kind === "COLLINEAR" && trackGenome(t) === "query")
        || ((t.id || "").includes("synteny") && trackGenome(t) === "query")
    );
    const links = [];
    if (!tr) {
      state.syntenyLinks = links;
      return links;
    }
    state.syntenyLoading = true;
    try {
      const chroms = chromListOf("query");
      const batchSize = 8;
      for (let i = 0; i < chroms.length; i += batchSize) {
        const batch = chroms.slice(i, i + batchSize);
        await Promise.all(batch.map(async (c) => {
          try {
            const data = await api(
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
        state.syntenyLinks = links.filter((_, i) => i % step === 0);
      } else {
        state.syntenyLinks = links;
      }
    } finally {
      state.syntenyLoading = false;
    }
    return state.syntenyLinks;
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
    const qSel = state.overviewApplied.query || [];
    const rSel = state.overviewApplied.ref || [];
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
      if (state.overviewReorder) {
        const startId = chromId;
        state.ovDrag = {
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
          const finalOrder = (state.ovDrag && state.ovDrag.order) ? state.ovDrag.order.slice() : null;
          state.ovDrag = null;
          if (ghost) ghost.hidden = true;
          const target = hitOverviewLayout(canvas, upEv.clientX);
          if (!target) return;
          const order = finalOrder || overviewVisibleChroms(genome).map((c) => c.id);
          state.chromOrder[genome] = order;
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
          if (!state.ovDrag || state.ovDrag.hover === hover) return;
          state.ovDrag.hover = hover;
          const fromIdx = state.ovDrag.order.indexOf(startId);
          const toIdx = hover ? state.ovDrag.order.indexOf(hover) : -1;
          if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
            state.ovDrag.order.splice(toIdx, 0, state.ovDrag.order.splice(fromIdx, 1)[0]);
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
        const a = attrFor(p);
        if (state.genome !== genome) {
          state.genome = genome;
          $("genomeSelect").value = genome;
          fillChromSelect();
        }
        state.activeProblem = p.label;
        setLinkedRefFromAttr(a, problemGenome(p));
        selectFeature({
          chrom: p.chrom,
          start: (p.start || 1) - 1,
          end: p.end,
          name: p.label,
          type: p.type,
          source: "overview",
        });
        gotoRegion(p.chrom, (p.start || 1) - 1, p.end);
        showDetail(p, a);
        renderProblemLists();
        scrollProblemListToActive();
        return;
      }

      // Default click = multi-pick highlight only (no filter until 确定).
      // Drag = navigate orange viewport. Alt+click also starts drag immediately.
      pickPending = { genome, chromId };
      canvas.setPointerCapture(ev.pointerId);
      const span = Math.max(50, state.end - state.start);
      state.overviewDrag = {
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
        state.genome = genome;
        $("genomeSelect").value = state.genome;
        fillChromSelect();
        state.chrom = chromId;
        const half = Math.floor(span / 2);
        state.start = Math.max(0, hit.pos - half);
        state.end = Math.min(hit.block.chrom.length, state.start + span);
        if (state.end - state.start < span) {
          state.start = Math.max(0, state.end - span);
        }
        $("chromSelect").value = state.chrom;
        setLocusBox();
        drawChromOverview();
      }
    });

    canvas.addEventListener("pointermove", (ev) => {
      if (state.overviewDrag) {
        if (Math.abs(ev.clientX - state.overviewDrag.originX) > 4) {
          moved = true;
          // First drag movement → switch from pick to navigate
          if (!state.overviewDrag.navigate) {
            state.overviewDrag.navigate = true;
            const genome = state.overviewDrag.genome;
            const chromId = state.overviewDrag.chrom;
            state.genome = genome;
            $("genomeSelect").value = state.genome;
            fillChromSelect();
            state.chrom = chromId;
            $("chromSelect").value = state.chrom;
            const half = Math.floor(state.overviewDrag.span / 2);
            state.start = Math.max(0, state.overviewDrag.pos0 - half);
            state.end = Math.min(state.overviewDrag.length, state.start + state.overviewDrag.span);
            if (state.end - state.start < state.overviewDrag.span) {
              state.start = Math.max(0, state.end - state.overviewDrag.span);
            }
            setLocusBox();
          }
        }
        if (!state.overviewDrag.navigate) return;
        const hit = hitOverviewLayout(canvas, ev.clientX);
        if (!hit || hit.block.chrom.id !== state.overviewDrag.chrom) return;
        const span = state.overviewDrag.span;
        const half = Math.floor(span / 2);
        state.start = Math.max(0, hit.pos - half);
        state.end = Math.min(state.overviewDrag.length, state.start + span);
        if (state.end - state.start < span) {
          state.start = Math.max(0, state.end - span);
        }
        setLocusBox();
        drawChromOverview();
        return;
      }
      // hover highlight (floating)
      const hit = hitOverviewLayout(canvas, ev.clientX);
      const next = hit ? { genome: canvas._genome, id: hit.block.chrom.id } : null;
      const same = (!!state.overviewHover === !!next)
        && state.overviewHover?.genome === next?.genome
        && state.overviewHover?.id === next?.id;
      if (!same) {
        state.overviewHover = next;
        drawChromOverview();
      }
    });

    canvas.addEventListener("pointerleave", () => {
      if (state.overviewHover?.genome === canvas._genome) {
        state.overviewHover = null;
        drawChromOverview();
      }
    });

    canvas.addEventListener("pointerup", () => {
      if (!state.overviewDrag) return;
      const drag = state.overviewDrag;
      state.overviewDrag = null;
      if (!moved && pickPending && !drag.navigate) {
        // Click without drag → toggle pick highlight (stay in full-chrom layout)
        toggleOverviewPick(pickPending.genome, pickPending.chromId);
        drawChromOverview();
        const nq = state.overviewPicked.query.length;
        const nr = state.overviewPicked.ref.length;
        status(
          nq || nr
            ? `已高亮 组装[${state.overviewPicked.query.join(",") || "—"}] × 参考[${state.overviewPicked.ref.join(",") || "—"}] · 点「确定」查看共线`
            : "已取消高亮"
        );
        pickPending = null;
        return;
      }
      pickPending = null;
      renderAll();
      if (moved) status(`视图 ${state.chrom}:${fmt(state.start + 1)}-${fmt(state.end)}`);
    });

    canvas.addEventListener("pointercancel", () => {
      state.overviewDrag = null;
      pickPending = null;
    });
  }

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
    if (OVERLAY_KINDS.has(kind) || tr.ui === "overlay" || tr.hidden) return "overlay";
    if (
      kind.startsWith("SYN") || kind.startsWith("SYRI") || kind === "INV" || kind === "TRANS"
      || kind === "DUP" || kind === "NOTAL" || kind === "COLLINEAR"
      || id.includes("syri") || id.includes("synteny") || id.includes("genomesyn")
    ) {
      return "synteny";
    }
    if (CRAQ_TYPES.has(kind) || kind === "LOW_QV") return "craq";
    return "features";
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
    const kind = tr.kind || "";
    // density tracks are bedGraph too — never mistake them for reads coverage
    if (kind === "TE_DENSITY" || kind === "SNP_DENSITY") return false;
    if (tr.style === "igv_coverage" || kind.startsWith("COV")) return true;
    return tr.type === "bedgraph" && !kind; // legacy coverage bedGraph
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
      + `<label class="cov-snp"><input type="checkbox" id="covLog"${state.covLog ? " checked" : ""}> 峰图对数</label>`
      + `<label class="cov-snp" title="密度模式：reads 全部叠加为半透明层，重叠越多颜色越深；关闭时为分层条带"><input type="checkbox" id="readDensity"${state.readDensity ? " checked" : ""}> 密度</label>`
      + `<label class="cov-snp" title="每层显示的行数；行数越多画布越高（最多 200）">条带 `
      + `<input id="laneRows" type="range" min="2" max="200" step="1" value="${state.laneRows || 8}"> `
      + `<input id="laneRowsNum" type="number" min="2" max="200" step="1" value="${state.laneRows || 8}" class="lane-num"> 行</label>`
      + `<span class="cov-sep"></span>`
      + `<label class="cov-snp"><input type="checkbox" id="snpOverlay"${state.snpOverlay ? " checked" : ""}> SNP 折线</label>`
      + `<label class="cov-snp"><input type="checkbox" id="realMap"` + (state.realMap ? " checked" : "") + `> 真实映射框</label>`
      + `<select id="snpWindow" title="SNP 统计窗口">`
      + wins.map(([v, l]) => `<option value="${v}"${v === state.snpWindow ? " selected" : ""}>${l}</option>`).join("")
      + `</select>`
      + `<label class="cov-snp"><input type="checkbox" id="snpLog"${state.snpLog ? " checked" : ""}> 对数</label>`;
    bar.querySelectorAll(".cov-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.dataset.type;
        const cur = new Set(selectedCovTypes());
        if (cur.has(t) && cur.size > 1) cur.delete(t);
        else cur.add(t);
        state.covTypes = [...cur];
        saveCovPrefs();
        renderAll();
      });
    });
    const realMapEl = bar.querySelector("#realMap");
    if (realMapEl) {
      realMapEl.addEventListener("change", () => {
        state.realMap = realMapEl.checked;
        saveCovPrefs();
        loadRealMap();
      });
    }
    const covLogEl = bar.querySelector("#covLog");
    if (covLogEl) {
      covLogEl.addEventListener("change", () => {
        state.covLog = covLogEl.checked;
        saveCovPrefs();
        renderAll();
      });
    }
    const laneRowsEl = bar.querySelector("#laneRows");
    const densEl = bar.querySelector("#readDensity");
    if (densEl) {
      densEl.addEventListener("change", () => {
        state.readDensity = densEl.checked;
        saveCovPrefs();
        renderAll();
      });
    }
    const laneNumEl = bar.querySelector("#laneRowsNum");
    const setRows = (value) => {
      const n = Math.max(2, Math.min(200, parseInt(value, 10) || 8));
      state.laneRows = n;
      if (laneRowsEl) laneRowsEl.value = String(n);
      if (laneNumEl) laneNumEl.value = String(n);
      saveCovPrefs();
      scheduleRender(150);
    };
    if (laneRowsEl) laneRowsEl.addEventListener("input", () => setRows(laneRowsEl.value));
    if (laneNumEl) laneNumEl.addEventListener("change", () => setRows(laneNumEl.value));
    const snpEl = bar.querySelector("#snpOverlay");
    if (snpEl) {
      snpEl.addEventListener("change", () => {
        state.snpOverlay = snpEl.checked;
        saveCovPrefs();
        renderAll();
      });
    }
    const winEl = bar.querySelector("#snpWindow");
    if (winEl) {
      winEl.addEventListener("change", () => {
        state.snpWindow = parseInt(winEl.value, 10) || 100000;
        saveCovPrefs();
        renderAll();
      });
    }
    const logEl = bar.querySelector("#snpLog");
    if (logEl) {
      logEl.addEventListener("change", () => {
        state.snpLog = logEl.checked;
        saveCovPrefs();
        renderAll();
      });
    }
    host.appendChild(bar);
  }

  function saveCovPrefs() {
    try {
      localStorage.setItem("asmlens.covPrefs", JSON.stringify({
        types: state.covTypes,
        snp: state.snpOverlay,
        window: state.snpWindow,
        log: state.snpLog,
        covLog: state.covLog,
        laneRows: state.laneRows,
        readDensity: state.readDensity,
        share: state.paneShare,
        realMap: state.realMap,
      }));
    } catch (_) { /* ignore */ }
  }

  function findCoverageTrack(genome) {
    for (const t of selectedCovTypes()) {
      const tr = findCoverageTrackByType(genome, t);
      if (tr) return tr;
    }
    return (state.project.tracks || []).find(
      (tr) => trackGenome(tr) === genome && isCoverageTrackMeta(tr)
    ) || null;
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
        const head = document.createElement("div");
        head.className = "track-section-head";
        head.textContent = "Reads 覆盖（组装上 / 参考下）";
        host.appendChild(head);
        appendCoverageToolbar(host);
        const legend = document.createElement("div");
        legend.className = "cov-legend";
        legend.innerHTML =
          `<span><i style="background:${FLAG_COLORS.zero}"></i>零覆盖</span>`
          + `<span><i style="background:${FLAG_COLORS.low}"></i>覆盖偏低</span>`
          + `<span><i style="background:${FLAG_COLORS.attr}"></i>映射问题</span>`
          + (state.features.craq ? `<span><i style="background:${FLAG_COLORS.craq}"></i>CRAQ</span>` : "")
          + (state.features.synteny ? `<span><i style="background:${FLAG_COLORS.syn}"></i>结构变异</span>` : "")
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
          + `<div class="genome-pane" data-genome="ref" style="height:${rH}px"></div>`;
        host.appendChild(panes);
        const qPane = panes.querySelector('[data-genome="query"]');
        const rPane = panes.querySelector('[data-genome="ref"]');
        for (const [genome, pane, ph] of [["query", qPane, qH], ["ref", rPane, rH]]) {
          const loc = viewLocusFor(genome);
          if (!loc) {
            pane.innerHTML = '<div class="cov-missing">无对应窗口</div>';
            continue;
          }
          await renderCoverageRow(pane, genome, loc, approxW, Math.max(90, ph - 8));
        }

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
          scheduleRender(60);
        };
        splitter.addEventListener("pointerup", endSplit);
        splitter.addEventListener("pointercancel", endSplit);
        continue;
      }

      let list = tracks.filter((tr) => trackSection(tr) === g.id);
      if (g.id === "coverage") {
        const chosen = findCoverageTrack(state.genome);
        list = chosen ? [chosen] : [];
      }
      if (g.id === "coverage") {
        const headEl = document.createElement("div");
        headEl.className = "track-section-head";
        headEl.textContent = g.title;
        host.appendChild(headEl);
        appendCoverageToolbar(host);
        const loc = { chrom: state.chrom, start: state.start, end: state.end, genome: state.genome };
        const rows = Math.max(2, Math.min(200, Number(state.laneRows) || 8));
        const layerN = Math.max(1, selectedCovTypes().length);
        const canvasH = Math.max(190, Math.min(2600, COV_PEAK_H + 46 + rows * 14 * layerN));
        await renderCoverageRow(host, state.genome, loc, Math.max(100, (host.clientWidth || 800) - 120), canvasH);
        continue;
      }
      if (!list.length) continue;
      const head = document.createElement("div");
      head.className = "track-section-head";
      head.textContent = g.title;
      host.appendChild(head);
      const overlays = buildOverlayFeatures();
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
        const drawn = await drawTrack(canvas, tr, h, null);
        state.lastTrackData.push({ track: tr, height: h, width: canvas.clientWidth, data: drawn });
        bindTrackInteract(canvas, tr, drawn, h);
      }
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
    const chrom = loc?.chrom || state.chrom;
    const locG = loc?.genome || state.genome;
    const selG = state.selection?.sourceGenome || state.genome;
    const sel = state.selection
      && state.selection.chrom === chrom
      && selG === locG
      && f.start === state.selection.start0
      && f.end === state.selection.end;
    const hov = state.hover
      && state.hover.chrom === chrom
      && f.start === state.hover.start
      && f.end === state.hover.end;
    const y = isGap ? 4 : 6;
    const bh = isGap ? height - 8 : height - 12;
    ctx.fillStyle = fill;
    ctx.globalAlpha = hov ? 1 : 0.88;
    ctx.fillRect(x1, y, Math.max(2, x2 - x1), bh);
    if (hov) {
      ctx.strokeStyle = FLAG_COLORS.hover;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x1 - 1, y - 1, Math.max(2, x2 - x1) + 2, bh + 2);
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = FLAG_COLORS.hover;
      ctx.fillRect(x1, 0, Math.max(2, x2 - x1), height);
      ctx.globalAlpha = 1;
    }
    if (sel) {
      ctx.strokeStyle = FLAG_COLORS.select;
      ctx.lineWidth = 2;
      ctx.strokeRect(x1, y, Math.max(2, x2 - x1), bh);
      ctx.lineWidth = 1;
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Density profile (0..1 per window) — used by the optional EDTA repeat track.
   * Kept separate from drawIgvCoverage so the axis label is not "Coverage ×".
   */
  function drawDensityTrack(ctx, feats, w, height, span, color, loc, label) {
    const start = loc ? loc.start : state.start;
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

  // ---------------------------------------------------------------- coverage
  const READ_TYPE_STYLE = {
    all: { label: "全部", color: "#6f8fa8" },
    illumina: { label: "二代", color: "#7e9bbf" },
    hifi: { label: "HiFi", color: "#4f8f8a" },
    ont: { label: "ONT", color: "#c29062" },
    clr: { label: "CLR", color: "#9182ab" },
  };
  const READ_TYPE_ORDER = ["illumina", "hifi", "ont", "clr"];

  function availableReadTypes() {
    const seen = new Set();
    (state.project?.tracks || []).forEach((tr) => {
      const rt = tr && tr.read_type;
      if (rt && rt !== "all" && String(tr.kind || "").startsWith("COV")) seen.add(rt);
    });
    const ordered = READ_TYPE_ORDER.filter((t) => seen.has(t));
    return ordered.concat([...seen].filter((t) => !READ_TYPE_ORDER.includes(t)));
  }

  function selectedCovTypes() {
    const avail = availableReadTypes();
    if (!avail.length) return [];
    const picked = (state.covTypes || []).filter((t) => avail.includes(t));
    if (picked.length) return picked;
    return [avail.includes("hifi") ? "hifi" : avail[0]];
  }

  function readTypeStyle(t) {
    return READ_TYPE_STYLE[t] || { label: String(t || "").toUpperCase(), color: "#7e9bbf" };
  }

  // Small padded cache: pan/zoom inside the cached range reuses data, no requests.
  const trackFeatureCache = new Map();
  const readCache = new Map();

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
      const bins = await api(`/api/bins?track=${encodeURIComponent(tr.id)}`
        + `&chrom=${encodeURIComponent(chrom)}&start=${qs}&end=${qe}`);
      const bin = bins.bin || 1000;
      feats = (bins.values || []).map((v, i) => ({
        start: bins.start + i * bin,
        end: bins.start + (i + 1) * bin,
        value: v,
      }));
    } else {
      const data = await api(`/api/tracks/${encodeURIComponent(tr.id)}?chrom=${encodeURIComponent(chrom)}`
        + `&start=${qs}&end=${qe}&limit=40000`);
      feats = data.features || [];
    }
    trackFeatureCache.set(key, { chrom, start: qs, end: qe, features: feats, ts: now });
    return feats.filter((f) => f.end > start && f.start < end);
  }

  function findCoverageTrackByType(genome, readType) {
    return (state.project.tracks || []).find((tr) => trackGenome(tr) === genome
      && String(tr.kind || "").startsWith("COV") && (tr.read_type || "all") === readType) || null;
  }

  async function getSnpSeries(genome, loc) {
    const tr = (state.project.tracks || []).find(
      (t) => t.kind === "SNP_DENSITY" && trackGenome(t) === genome
    );
    if (!tr) return null;
    const feats = await getTrackFeatures(tr, loc.chrom, loc.start, loc.end);
    if (!feats.length) return { window: state.snpWindow, values: [] };
    const win = Math.max(1000, state.snpWindow || 100000);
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
    const data = await api(`/api/reads?genome=${encodeURIComponent(genome)}`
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
    const useLog = !!state.snpLog;
    const norm = (v) => (useLog ? Math.log10(1 + v) / Math.log10(1 + maxV) : v / maxV);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, baseY);
    ctx.clip();
    ctx.strokeStyle = (state.palette && state.palette.snp) || "#8a6f8f";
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
    ctx.fillStyle = (state.palette && state.palette.snp) || "#8a6f8f";
    ctx.font = "10px sans-serif";
    ctx.fillText(`SNP${useLog ? " (log)" : ""} max ${maxV}/窗口`, Math.max(6, w - 150), 12);
    ctx.restore();
    return maxV;
  }

  /**
   * Overlapping coverage peaks for one or more read types (shared y scale),
   * optional SNP line on a secondary scale, problem flags at the bottom.
   */
  // Peak height is fixed: changing lane rows must not rescale the coverage peaks.
  const COV_PEAK_H = 128;

  function drawCoverageLayers(ctx, layers, w, height, span, overlays, loc, snp, readsByType) {
    const start = loc ? loc.start : state.start;
    const flagH = 12;
    const peakH = Math.min(COV_PEAK_H, Math.max(80, height - flagH - 40));
    const lanesH = Math.max(30, height - flagH - peakH - 8);
    const baseY = peakH;
    const useLog = !!state.covLog;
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
    const requestedRows = Math.max(2, Math.min(200, Number(state.laneRows) || 8));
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
          if (state.readDensity) {
            // density mode: every alignment painted full-height, alpha accumulates on overlap
            ctx.save();
            ctx.fillStyle = color;
            ctx.globalAlpha = 0.07;
            layerReads.forEach((r) => {
              const x1 = ((r.s - start) / span) * w;
              const x2 = ((r.e - start) / span) * w;
              if (x2 < 0 || x1 > w) return;
              ctx.fillRect(x1, top + 2, Math.max(1, x2 - x1), Math.max(2, groupH - 6));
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
    const locG = loc?.genome || state.genome;
    const selG = state.selection?.sourceGenome || state.genome;
    (overlays || []).forEach((f) => {
      const x1 = ((f.start - start) / span) * w;
      const x2 = ((f.end - start) / span) * w;
      const sel = state.selection && state.selection.chrom === state.chrom
        && selG === locG && f.start === state.selection.start0 && f.end === state.selection.end;
      const hov = state.hover && state.hover.chrom === state.chrom
        && f.start === state.hover.start && f.end === state.hover.end;
      ctx.fillStyle = f.color || FLAG_COLORS.low;
      ctx.globalAlpha = hov ? 1 : 0.85;
      ctx.fillRect(x1, flagTop + 2, Math.max(3, x2 - x1), flagH - 4);
      if (hov || sel) {
        ctx.strokeStyle = hov ? FLAG_COLORS.hover : FLAG_COLORS.select;
        ctx.lineWidth = 2;
        ctx.strokeRect(x1, 1, Math.max(3, x2 - x1), height - 2);
        ctx.lineWidth = 1;
      }
      ctx.globalAlpha = 1;
    });

    const boxLoc = loc || { chrom: state.chrom, start: state.start, end: state.end, genome: state.genome };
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
      const merged = (state.project.tracks || []).find(
        (tr) => trackGenome(tr) === genome && isCoverageTrackMeta(tr)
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
    const snp = state.snpOverlay ? await getSnpSeries(genome, loc) : null;
    // Real read alignments (if the bundle ships a read pack): one bar per read.
    const readsByType = {};
    let hasReads = false;
    if (state.project?.read_pack?.manifest?.files?.length) {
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
    const overlays = buildOverlayFeatures(loc);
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
    state.lastTrackData.push({ track: layers[0].track, height: h, width: w, data: drawn, locus: loc });
    bindTrackInteract(canvas, layers[0].track, drawn, h, loc);
  }

  function drawIgvCoverage(ctx, feats, w, height, span, color, overlays, loc) {
    return drawCoverageLayers(ctx, [{ feats, color }], w, height, span, overlays, loc, null, null);
  }

  /**
   * Counterpart interval on the other genome for the current selection.
   * Query selection → mapped region on ref; ref selection → mapped region on query.
   */
  function counterpartInterval(targetGenome) {
    if (!state.selection) return null;
    if (state.realMapInterval && state.realMapInterval.key === state.selection.key) {
      return { ...state.realMapInterval.interval };
    }
    const selG = state.selection.sourceGenome || "query";
    if (!targetGenome || targetGenome === selG) return null;
    if (state.linkedRef && state.linkedRef.chrom
      && (!state.linkedRef.genome || state.linkedRef.genome === targetGenome)) {
      return {
        chrom: state.linkedRef.chrom,
        start: state.linkedRef.start || 0,
        end: Math.max((state.linkedRef.start || 0) + 1, state.linkedRef.end || 0),
      };
    }
    const srcChrom = state.selection.chrom;
    const dstChrom = pairedChrom(srcChrom, selG);
    const Lsrc = chromLengthOf(srcChrom, selG) || 1;
    const Ldst = dstChrom ? chromLengthOf(dstChrom, targetGenome) : 0;
    if (!Ldst) return null;
    const s0 = state.selection.start0;
    const e0 = state.selection.end;
    return {
      chrom: dstChrom,
      start: Math.floor((s0 / Lsrc) * Ldst),
      end: Math.max(Math.floor((s0 / Lsrc) * Ldst) + 1, Math.ceil((e0 / Lsrc) * Ldst)),
    };
  }

  /** Solid frame on the genome where the selection itself lives. */
  function paintSelectionOwnBox(ctx, w, height, span, loc) {
    if (!loc || !loc.genome || !state.selection) return;
    const selG = state.selection.sourceGenome || "query";
    if (loc.genome !== selG) return;
    if (state.selection.chrom !== loc.chrom) return;
    const x1 = ((state.selection.start0 - loc.start) / span) * w;
    const x2 = ((state.selection.end - loc.start) / span) * w;
    if (x2 < -2 || x1 > w + 2) return;
    const left = Math.max(-1, x1);
    const right = Math.min(w + 1, x2);
    ctx.save();
    ctx.setLineDash([]);
    ctx.strokeStyle = FLAG_COLORS.select;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(left, 1, Math.max(3, right - left), height - 2);
    ctx.restore();
  }

  /**
   * Dashed frame on the counterpart genome strip.
   * Query selection → dashed on ref; ref selection → dashed on query.
   */
  function paintMappedRefBox(ctx, w, height, span, loc) {
    if (!loc || !loc.genome || !state.selection) return;
    const selG = state.selection.sourceGenome || "query";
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
    ctx.strokeStyle = FLAG_COLORS.select;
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
    if (!state.realMap || !state.selection) {
      state.realMapInterval = null;
      return;
    }
    const sel = state.selection;
    const frm = sel.sourceGenome || state.genome;
    const to = frm === "query" ? "ref" : "query";
    try {
      const data = await api(`/api/map_interval?chrom=${encodeURIComponent(sel.chrom)}`
        + `&start=${sel.start0}&end=${sel.end}&frm=${frm}&to=${to}`);
      state.realMapInterval = data && data.ok
        ? { key: sel.key, interval: { chrom: data.chrom, start: data.start, end: data.end, genome: to, linked: true, mapKind: "alignment" } }
        : null;
    } catch (err) {
      state.realMapInterval = null;
    }
    renderAll();
  }

  /** Left-drag on the tracks draws a rubber-band box and selects that interval.
   *  Shift/Alt-drag keeps the old pan behaviour. */
  function initRubberBand() {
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
      const d = drag;
      drag = null;
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      if (box) {
        if (box.parentElement) box.remove();
        box = null;
      }
      const x = Number.isFinite(ev.clientX) ? ev.clientX : d.x;
      if (Math.abs(x - d.x) < 4) return; // plain click: let click handlers run
      const span = d.loc.end - d.loc.start;
      const x1 = Math.min(d.x, x);
      const x2 = Math.max(d.x, x);
      const frac1 = Math.min(1, Math.max(0, (x1 - d.rect.left) / d.rect.width));
      const frac2 = Math.min(1, Math.max(0, (x2 - d.rect.left) / d.rect.width));
      const s0 = Math.floor(d.loc.start + frac1 * span);
      const e0 = Math.ceil(d.loc.start + frac2 * span);
      if (e0 - s0 < 2) return;
      state.selection = {
        key: `${d.loc.chrom}:${s0 + 1}-${e0}`,
        chrom: d.loc.chrom,
        start0: s0,
        end: e0,
        start1: s0 + 1,
        end1: e0,
        name: "",
        type: "REGION",
        source: "rubber",
        sourceGenome: d.loc.genome || state.genome,
      };
      updateSelectionBar();
      renderAll();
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
    const locOf = () => locus || drawn.locus || { chrom: state.chrom, start: state.start, end: state.end, genome: state.genome };
    const isSecondaryRef = () => {
      const loc = locOf();
      return loc.genome === "ref" && state.genome !== "ref";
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
          hideHoverTip();
          const dx = ev.clientX - state.drag.x;
          const span = state.drag.end - state.drag.start;
          const shift = (-dx / state.drag.w) * span;
          if (state.drag.secondaryRef) {
            const L = chromLengthOf(state.drag.chrom, "ref") || state.drag.end;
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
            state.start = state.drag.start + shift;
            state.end = state.drag.end + shift;
            clampView();
            drawRuler();
          }
        }
        return;
      }
      const loc = locOf();
      const overlayHit = hitTest(drawn.overlays, canvas, ev.clientX, loc);
      const featHit = !overlayHit && drawn.type === "bed" ? hitTest(drawn.features, canvas, ev.clientX, loc) : null;
      const hit = overlayHit || featHit;
      if (hit) {
        canvas.classList.add("is-hot");
        const next = { chrom: loc.chrom, start: hit.start, end: hit.end, name: hit.name || "" };
        const changed = !state.hover
          || state.hover.start !== next.start
          || state.hover.end !== next.end
          || state.hover.chrom !== next.chrom;
        state.hover = next;
        if (changed) redrawCanvasQuick(canvas, tr, drawn, height, loc);
        const label = hit.problem
          ? `${typeLabel(hit.problem.type)}\n${loc.chrom}:${hit.start + 1}-${hit.end}`
          : `${hit.name || tr.name}\n${loc.chrom}:${hit.start + 1}-${hit.end}`;
        showHoverTip(label, ev.clientX, ev.clientY);
      } else {
        canvas.classList.remove("is-hot");
        if (state.hover) {
          state.hover = null;
          redrawCanvasQuick(canvas, tr, drawn, height, loc);
        }
        hideHoverTip();
      }
    });
    canvas.addEventListener("pointerleave", () => {
      canvas.classList.remove("is-hot", "is-panning");
      if (state.hover) {
        state.hover = null;
        redrawCanvasQuick(canvas, tr, drawn, height, locOf());
      }
      hideHoverTip();
    });
    canvas.addEventListener("pointerup", (ev) => {
      canvas.classList.remove("is-panning");
      if (!state.drag) return;
      const wasDrag = moved;
      const loc = locOf();
      state.drag = null;
      if (wasDrag) {
        renderAll();
        return;
      }
      const overlayHit = hitTest(drawn.overlays, canvas, ev.clientX, loc);
      if (overlayHit) {
        const p = overlayHit.problem;
        // switch primary genome to this strip when selecting its problem
        if (loc.genome && loc.genome !== state.genome) {
          state.genome = loc.genome;
          $("genomeSelect").value = state.genome;
          fillChromSelect();
        }
        selectFeature({
          chrom: loc.chrom,
          start: overlayHit.start,
          end: overlayHit.end,
          name: overlayHit.name,
          type: overlayHit.type || (p && p.type) || "REGION",
          source: "coverage-overlay",
        });
        if (p) setLinkedRefFromAttr(attrFor(p), problemGenome(p));
        else setLinkedRefFromAttr(currentAttribution(), state.selection?.sourceGenome || loc.genome);
        state.activeProblem = (p && p.label) || overlayHit.name || null;
        gotoRegion(loc.chrom, overlayHit.start, overlayHit.end);
        renderProblemLists();
        scrollProblemListToActive();
        status(`选中 ${loc.chrom}:${overlayHit.start + 1}-${overlayHit.end}`);
        emit("onSelection", state.selection);
        return;
      }
      if (drawn.type === "bed") {
        const hit = hitTest(drawn.features, canvas, ev.clientX, loc);
        if (hit) {
          selectFeature({
            chrom: loc.chrom,
            start: hit.start,
            end: hit.end,
            name: hit.name || tr.name,
            type: tr.kind || tr.type,
            source: "track",
          });
          state.activeProblem = hit.name || null;
          renderAll();
          renderProblemLists();
          status(`选中 ${loc.chrom}:${hit.start + 1}-${hit.end}`);
          emit("onSelection", state.selection);
        }
      } else if (drawn.type === "bedgraph") {
        const hit = hitTest(drawn.features, canvas, ev.clientX, loc);
        if (hit) {
          status(`覆盖 ${loc.chrom}:${hit.start + 1}-${hit.end} ≈ ${(hit.value || 0).toFixed(2)}×`);
        }
      }
    });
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
    state.start = center - newSpan * frac;
    state.end = state.start + newSpan;
    clampView();
    scheduleRender();
  }

  function zoom(factor) {
    if (!state.chrom) return;
    const span = state.end - state.start;
    const mid = (state.start + state.end) / 2;
    const newSpan = Math.max(50, Math.min(chromLength(state.chrom), span * factor));
    state.start = mid - newSpan / 2;
    state.end = mid + newSpan / 2;
    clampView();
    renderAll();
  }

  // ---- export ----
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

  function buildSvgString() {
    const labelW = 150;
    const trackGap = 8;
    const rulerH = 28;
    const pad = 12;
    const widths = state.lastTrackData.map((t) => (t.width || 600) + labelW + pad * 2);
    const width = Math.max(640, ...(widths.length ? widths : [640]));
    const plotW = width - labelW - pad * 2;
    let y = pad;
    const parts = [];
    const span = Math.max(1, state.end - state.start);
    parts.push(`<g transform="translate(${pad + labelW},${y})">`);
    parts.push(`<rect x="0" y="0" width="${plotW}" height="${rulerH}" fill="#fff" stroke="#d5dde5"/>`);
    parts.push(`<text x="6" y="14" font-size="12" fill="#5c6b7a" font-family="monospace">${escapeXml(state.chrom || "")}</text>`);
    const nice = niceStep(span / 8);
    const first = Math.ceil(state.start / nice) * nice;
    for (let x = first; x <= state.end; x += nice) {
      const px = ((x - state.start) / span) * plotW;
      parts.push(`<line x1="${px}" y1="18" x2="${px}" y2="28" stroke="#c5d0da"/>`);
      parts.push(`<text x="${px + 3}" y="14" font-size="11" fill="#1a1f24" font-family="monospace">${fmt(x + 1)}</text>`);
    }
    parts.push(`</g>`);
    y += rulerH + trackGap;

    state.lastTrackData.forEach((td) => {
      const h = td.height || 36;
      const tr = td.track;
      const data = td.data || {};
      // 对侧窗口（双基因组覆盖轨 / ratio、same_bp 模式）有自己的 locus，
      // 导出时必须按各自的窗口换算像素，否则参考轨会整体错位。
      const loc = td.locus || data.locus || {
        chrom: state.chrom,
        start: state.start,
        end: state.end,
        genome: state.genome,
      };
      const tSpan = Math.max(1, loc.end - loc.start);
      const locusTxt = `${loc.chrom || ""}:${fmt(loc.start + 1)}-${fmt(loc.end)}`
        + (loc.genome && loc.genome !== state.genome ? ` [${loc.genome}]` : "");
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
            `<rect x="${x1}" y="${plotH + 3}" width="${Math.max(2, x2 - x1)}" height="${bandH - 4}" fill="${f.color || FLAG_COLORS.low}" opacity="0.9"/>`
          );
        });
      } else {
        feats.forEach((f) => {
          const x1 = ((f.start - loc.start) / tSpan) * plotW;
          const x2 = ((f.end - loc.start) / tSpan) * plotW;
          let fill = data.color || tr.color || "#0b6e99";
          if (data.attribution) {
            const st = statusFromName(f.name);
            if (st) fill = STATUS_COLOR[st];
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
    const title = escapeXml(`${state.project?.name || "AsmLens"} | ${state.chrom}:${state.start + 1}-${state.end}`);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n`
      + `<title>${title}</title>\n`
      + `<rect width="100%" height="100%" fill="#ffffff"/>\n`
      + parts.join("\n")
      + `\n</svg>\n`;
    return { svg, width, height };
  }

  function exportBaseName() {
    return `asmlens_${state.genome}_${state.chrom || "view"}_${state.start + 1}_${state.end}`;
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

  function openExportDialog() {
    if (isEmptyProject() || !state.chrom) {
      status("请先打开交付包再导出");
      return;
    }
    $("exportDialog").showModal();
  }

  // ---------------------------------------------------------------- vector export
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

  const PDF_LABELS = [
    ["组装覆盖", "Asm coverage"], ["参考覆盖", "Ref coverage"],
    ["组装 Gap (N)", "Asm gaps"], ["组装 Gap", "Asm gaps"],
    ["共线性 (组装)", "Synteny (asm)"], ["共线性 (参考)", "Synteny (ref)"],
    ["零覆盖（叠图）", "zero coverage"], ["覆盖偏低（叠图）", "low coverage"],
    ["SNP 密度", "SNP density"], ["重复序列（TE 密度）", "TE density"],
  ];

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
    const rows = (state.lastTrackData || []).filter((td) => td && td.track);
    if (!rows.length) return null;
    let plotW = 600;
    rows.forEach((td) => { plotW = Math.max(plotW, td.width || 600); });
    const width = pad * 2 + labelW + plotW;
    const height = headerH + rows.reduce((sum, td) => sum + (td.height || 36) + gap, 0) + pad;
    const items = [];
    const plotX = pad + labelW;
    items.push({ t: "text", x: pad, y: 18, text: String(state.project?.name || "AsmLens"), size: 14, fill: "#20262c" });
    items.push({
      t: "text", x: pad, y: 38, size: 11, fill: "#5b6672",
      text: `${state.genome === "ref" ? "Ref" : "Asm"} ${state.chrom}:${state.start + 1}-${state.end}`,
    });
    let y = headerH;
    rows.forEach((td) => {
      const h = td.height || 36;
      const loc = td.locus || (td.data && td.data.locus)
        || { chrom: state.chrom, start: state.start, end: state.end, genome: state.genome };
      const span = Math.max(1, loc.end - loc.start);
      const X = (bp) => plotX + ((bp - loc.start) / span) * plotW;
      items.push({ t: "text", x: pad, y: y + 14, text: String(td.track.name || "").slice(0, 32), size: 11, fill: "#20262c" });
      items.push({ t: "rect", x: plotX, y, w: plotW, h, fill: "#fbfcfd", stroke: "#e3e9ee" });
      const d = td.data || {};
      if (d.coverageLayers) {
        const peakH = d.peakH || Math.max(40, h - (d.lanesH || 0) - (d.bandH || 12) - 6);
        const vmax = Math.max(1, d.vmax || 1);
        const useLog = !!d.useLog;
        const valY = (v) => y + peakH - ((useLog ? Math.log10(1 + v) / Math.log10(1 + vmax)
          : Math.min(v, vmax) / vmax) * (peakH - 10));
        (d.coverageLayers || []).forEach((L) => {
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
        if (d.reads) {
          const laneTop = y + peakH + 4;
          const lanesH = d.lanesH || 30;
          const groupH = lanesH / Math.max(1, (d.coverageLayers || []).length);
          (d.coverageLayers || []).forEach((L, gi) => {
            const reads = (d.reads || {})[L.type];
            if (!Array.isArray(reads) || !reads.length) return;
            const top = laneTop + gi * groupH;
            const maxRows = Math.max(1, Math.min(d.requestedRows || 8, Math.floor((groupH - 12) / 2)));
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
        const flagH = d.bandH || 12;
        const flagTop = y + h - flagH;
        items.push({ t: "rect", x: plotX, y: flagTop, w: plotW, h: flagH, fill: "#f1f4f7" });
        (d.overlays || []).forEach((f) => {
          items.push({
            t: "rect", x: X(f.start), y: flagTop + 2,
            w: Math.max(1.5, X(f.end) - X(f.start)), h: flagH - 4, fill: f.color || "#c08a4e",
          });
        });
        if (d.snp && d.snp.values && d.snp.values.length) {
          let mx = 1;
          d.snp.values.forEach((v) => { mx = Math.max(mx, v.value || 0); });
          const pts = [];
          d.snp.values.forEach((v) => {
            const yv = y + peakH - ((v.value || 0) / mx) * (peakH - 6);
            pts.push([X(v.start), yv]);
            pts.push([X(v.end), yv]);
          });
          items.push({ t: "poly", pts, fill: "none", stroke: "#8a6f8f" });
        }
      } else if (d.density) {
        const feats = d.features || [];
        if (feats.length) {
          let vmax = 1;
          feats.forEach((f) => { vmax = Math.max(vmax, f.value || 0); });
          const plotH = d.plotH || h - 16;
          const pts = [[X(feats[0].start), y + plotH]];
          feats.forEach((f) => {
            const yv = y + plotH - ((f.value || 0) / vmax) * (plotH - 4);
            pts.push([X(f.start), yv]);
            pts.push([X(f.end), yv]);
          });
          pts.push([X(feats[feats.length - 1].end), y + plotH]);
          items.push({ t: "poly", pts, fill: mixColor(d.color || "#6d8b74", 0.35) });
        }
      } else {
        (d.features || []).forEach((f) => {
          items.push({
            t: "rect", x: X(f.start), y: y + 4,
            w: Math.max(1, X(f.end) - X(f.start)), h: h - 8,
            fill: f.color || d.color || "#6f8fa8",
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

  /** Compose the visible main view (label column + every track canvas) into one bitmap. */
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
    ctx.fillText(String(state.project?.name || "AsmLens"), pad, 20);
    ctx.fillStyle = "#5c6b7a";
    ctx.font = "12px ui-monospace, Consolas, monospace";
    ctx.fillText(
      `${state.genome === "ref" ? "参考" : "组装"} · ${state.chrom}:${fmt(state.start + 1)}-${fmt(state.end)}`,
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
    if (isEmptyProject() || !state.chrom) {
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

  function fmtBytes(n) {
    const v = Number(n) || 0;
    if (v < 1024) return `${v} B`;
    if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
    if (v < 1024 * 1024 * 1024) return `${(v / (1024 * 1024)).toFixed(1)} MB`;
    return `${(v / (1024 * 1024 * 1024)).toFixed(2)} GB`;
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
    const dlg = $("projectsDialog");
    if (!dlg) return;
    try {
      await refreshProjectsDialog();
      dlg.showModal();
    } catch (e) {
      status(`项目管理加载失败：${e.message || e}`);
    }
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
    const dlg = $("cacheDialog");
    if (!dlg) return;
    try {
      await refreshCacheDialog();
      dlg.showModal();
    } catch (e) {
      status(`缓存信息加载失败：${e.message || e}`);
    }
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
    switch (action) {
      case "open-bundle":
        $("bundleInput").click();
        break;
      case "manage-projects":
        openProjectsDialog();
        break;
      case "clear-cache":
        openCacheDialog();
        break;
      case "export-image":
        openExportDialog();
        break;
      case "reload":
        loadProject().catch((e) => status(String(e.message || e)));
        break;
      case "zoom-in":
        zoom(0.5);
        break;
      case "zoom-out":
        zoom(2);
        break;
      case "fit-chr":
        if (!state.chrom) break;
        state.start = 0;
        state.end = chromLength(state.chrom);
        renderAll();
        break;
      case "toggle-sidebar":
        document.querySelector(".main").classList.toggle("sidebar-collapsed");
        renderAll();
        break;
      case "toggle-feature":
        break;
      case "filter-genome-query":
        state.problemGenomeFilter = "query";
        if ($("problemGenomeFilter")) $("problemGenomeFilter").value = "query";
        ensureDetailData().then(() => { renderProblemLists(); renderAll(); });
        break;
      case "filter-genome-ref":
        state.problemGenomeFilter = "ref";
        if ($("problemGenomeFilter")) $("problemGenomeFilter").value = "ref";
        status("正在加载参考侧问题…");
        ensureDetailData().then(() => {
          renderProblemLists();
          renderAll();
          status("");
        });
        break;
      case "filter-attr-asm":
        setAttrOnly("mapped_not_lowcov");
        break;
      case "filter-attr-both":
        setAttrOnly("both_lowcov");
        break;
      case "filter-attr-unmap":
        setAttrOnly("unmapped");
        break;
      case "filter-reset":
        state.problemGenomeFilter = "view";
        state.problemChromFilter = "all";
        if ($("problemGenomeFilter")) $("problemGenomeFilter").value = "view";
        if ($("problemChromFilter")) $("problemChromFilter").value = "all";
        resetFilters();
        break;
      case "overview-page":
        openOverviewPage();
        break;
      case "theme":
        openThemeDialog();
        break;
      case "check-update":
        checkUpdates(true);
        break;
      case "about":
        $("aboutDialog").showModal();
        break;
      default:
        break;
    }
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
    state.chrom = loc.chrom;
    state.start = loc.start;
    state.end = loc.end;
    $("chromSelect").value = loc.chrom;
    renderAll();
  });
  $("locusInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") $("btnGo").click();
  });
  $("chromSelect").addEventListener("change", async () => {
    state.chrom = $("chromSelect").value;
    state.start = 0;
    state.end = Math.min(chromLength(state.chrom), 500000);
    await renderAll();
    renderProblemLists();
  });
  $("genomeSelect").addEventListener("change", async () => {
    state.genome = $("genomeSelect").value;
    fillChromSelect();
    state.chrom = activeChromList()[0]?.id || null;
    state.start = 0;
    state.end = state.chrom ? Math.min(chromLength(state.chrom), 500000) : 0;
    state.selection = null;
    updateSelectionBar();
    await renderAll();
    renderProblemLists();
  });
  $("btnZoomIn").addEventListener("click", () => zoom(0.5));
  $("btnZoomOut").addEventListener("click", () => zoom(2));
  $("btnFit").addEventListener("click", () => {
    if (!state.chrom) return;
    state.start = 0;
    state.end = chromLength(state.chrom);
    renderAll();
  });
  $("btnExport").addEventListener("click", openExportDialog);
  $("exportDialog").addEventListener("close", () => {
    if ($("exportDialog").returnValue !== "export") return;
    const fmt = document.querySelector('input[name="exportFmt"]:checked')?.value || "png";
    exportImage(fmt);
  });
  $("btnClearSel").addEventListener("click", () => {
    state.selection = null;
    state.activeProblem = null;
    state.linkedRef = null;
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
    const saved = localStorage.getItem("asmlens.sidebarWidth");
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
      localStorage.setItem("asmlens.sidebarWidth", String(parseInt(sidebar.style.width, 10) || 320));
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
    try { localStorage.setItem("asmlens.qcOpen", collapsed ? "0" : "1"); } catch (_) { /* ignore */ }
  });

  $("themeReset")?.addEventListener("click", () => {
    state.customColors = {};
    state.theme = "default";
    applyTheme();
    openThemeDialog();
    renderAll();
  });

  // ---- standalone whole-genome collinearity page ----
  let overviewHome = null;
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
            localStorage.setItem("asmlens.ovpSize", JSON.stringify({
              w: dlg.style.width, h: dlg.style.height, l: dlg.style.left, t: dlg.style.top,
            }));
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
      const saved = JSON.parse(localStorage.getItem("asmlens.ovpSize") || "null");
      if (!saved || !saved.w) return;
      dlg.style.position = "fixed";
      dlg.style.margin = "0";
      dlg.style.width = saved.w;
      dlg.style.height = saved.h;
      if (saved.l) dlg.style.left = saved.l;
      if (saved.t) dlg.style.top = saved.t;
    } catch (_) {}
  }

  window.__setOvpMode = function () {
    state.ovpOnly = true;
    document.body.classList.add("ovp-only");
    if (!isEmptyProject()) openOverviewPage();
  };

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
    state.overviewPageOpen = true;
    state.overviewReorder = true;
    if ($("btnOvReorder")) $("btnOvReorder").textContent = "\u91cd\u6392\uff1a\u5f00";
    if (state.ovpOnly) {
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
      if (state.ovpOnly) dlg.show(); else dlg.showModal();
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
    state.overviewPageOpen = false;
    if (dlg && dlg.open) dlg.close();
    drawChromOverview();
  }
  function overviewStatsText() {
    const qc = (state.qc && state.qc.qc) || {};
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
    (state.syntenyLinks || []).forEach((L) => {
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

  // ---- circular genome plot (Circos-style) ----
  const CIRCOS_COLORS = ["#5b8db8", "#7aa874", "#c78f5d", "#9a7fb5", "#b96b6b",
    "#4f9d9d", "#c2a35a", "#7b8fa3", "#a47fa0", "#6f9e6a"];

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
      const data = await api(`/api/tracks/${encodeURIComponent(trackId)}?chrom=${encodeURIComponent(chrom)}&start=0&end=${len}&limit=4000`);
      return data.features || [];
    } catch (_e) {
      return [];
    }
  }

  async function circosCoverage() {
    if (state.circosCov) return state.circosCov;
    let tracks = {};
    try {
      const data = await api("/api/circos?genome=query&level=10000");
      tracks = data.tracks || {};
    } catch (_e) { tracks = {}; }
    if (!Object.keys(tracks).length) {
      // fallback: build series straight from the coverage bedGraph tracks
      const metas = state.project?.tracks || [];
      const wanted = { cov_all: "query_coverage", cov_hifi: "query_coverage_hifi", cov_ont: "query_coverage_ont" };
      for (const [key, tid] of Object.entries(wanted)) {
        if (!metas.some((t) => t.id === tid)) continue;
        const series = {};
        for (const c of chromListOf("query")) {
          try {
            const res = await api(`/api/tracks/${encodeURIComponent(tid)}?chrom=${encodeURIComponent(c.id)}&start=0&end=${c.length}&limit=5000`);
            const feats = res.features || [];
            if (!feats.length) continue;
            const step = Math.max(1, Math.floor(feats.length / 600));
            series[c.id] = { values: feats.filter((_f, i) => i % step === 0).map((f) => f.value || 0) };
          } catch (_e) { /* skip chrom */ }
        }
        if (Object.keys(series).length) tracks[tid] = series;
      }
    }
    state.circosCov = tracks;
    return state.circosCov;
  }

  function circosView() {
    if (!state.circosView) state.circosView = { scale: 1, tx: 0, ty: 0 };
    return state.circosView;
  }

  function resetCircosView() {
    state.circosView = { scale: 1, tx: 0, ty: 0 };
    drawCircos().catch(() => {});
  }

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

  function circosRingKey() {
    return `asmlens.circosRings.${state.project?.name || "project"}`;
  }

  function circosRings() {
    if (state.circosRings) return state.circosRings;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(circosRingKey()) || "null"); } catch (_e) {}
    const valid = Array.isArray(saved) && saved.some((r) => r && r.key === "cov_all");
    state.circosRings = valid ? saved : CIRCOS_RING_DEFAULTS.map((r) => ({ ...r }));
    return state.circosRings;
  }

  function saveCircosRings() {
    try { localStorage.setItem(circosRingKey(), JSON.stringify(circosRings())); } catch (_e) {}
  }

  function renderCircosPanel() {
    const host = $("circosPanel");
    if (!host) return;
    const rows = circosRings();
    host.innerHTML = `<h3>环配置（外 → 内）</h3>
      <label class="ring-radius">直径 <input type="range" id="circosRadius" min="0.55" max="1.05" step="0.01" value="${state.circosRadius || 1}"></label>` + rows.map((r, i) => `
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
        state.circosRadius = Number(ev.target.value) || 1;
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

  const SVG_NS = "http://www.w3.org/2000/svg";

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

    const qChroms = overviewVisibleChroms("query");
    const rChroms = overviewVisibleChroms("ref");
    if (!qChroms.length || !rChroms.length) return;
    const cx = W / 2, cy = H / 2;
    const radiusScale = state.circosRadius || 1;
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
      try { links = await loadSyntenyLinks(); } catch (_e) { links = []; }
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
        const d = `M ${p0[0].toFixed(1)} ${p0[1].toFixed(1)} A ${rr.toFixed(1)} ${rr.toFixed(1)} 0 0 1 ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} `
          + `Q ${cx} ${cy} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)} A ${rr.toFixed(1)} ${rr.toFixed(1)} 0 0 0 ${p3[0].toFixed(1)} ${p3[1].toFixed(1)} `
          + `Q ${cx} ${cy} ${p0[0].toFixed(1)} ${p0[1].toFixed(1)} Z`;
        zoomGroup.appendChild(svgEl("path", {
          d, fill: L.qChrom === L.rChrom ? "rgba(63,111,158,0.16)" : "rgba(192,127,67,0.20)",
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
    const tracks = state.project?.tracks || [];
    const zeroTr = tracks.find((t) => t.id === "query_zero_coverage" || t.kind === "ZERO_Q");
    const lowTr = tracks.find((t) => t.id === "query_low_coverage" || t.kind === "LOW_Q");
    const craqTrs = tracks.filter((t) => ["CRE", "CSE", "CRH", "CSH", "CRAQ_LOWCOV"].includes(String(t.kind || "").toUpperCase()));
    const dataByChrom = new Map();
    for (const c of qChroms) {
      const gaps = (await loadGapsForChrom(c.id, "query")) || [];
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
        let d = "";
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
            d += barQuad(cx, cy, base, hh, a0, a1);
          }
        });
        zoomGroup.appendChild(svgEl("path", {
          d, fill: ring.color, stroke: "none", "fill-opacity": 0.9,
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

  (function bindCircosInteract() {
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
  })();

  function openCircos() {
    state.ovMode = state.ovMode === "circos" ? "linear" : "circos";
    const wrap = $("circosWrap");
    const host = $("overviewPageHost");
    const ov = $("chromOverview");
    const btn = $("btnOvMode");
    if (state.ovMode === "circos") {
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
      drawChromOverview();
    }
  }


  $("btnOvMode")?.addEventListener("click", openCircos);
  $("btnCircosPng")?.addEventListener("click", async () => {
    const svg = $("circosSvg");
    if (!svg) return;
    const clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const text = new XMLSerializer().serializeToString(clone);
    const name = await saveBlobAs(
      new Blob([text], { type: "image/svg+xml;charset=utf-8" }),
      `asmlens_circos_${state.project?.name || "genome"}.svg`, "image/svg+xml",
    );
    status(`已导出环形图 SVG → ${name}`);
  });
  $("circosRibbon")?.addEventListener("change", () => drawCircos());
  $("circosMarks")?.addEventListener("change", () => drawCircos());

  async function exportOverviewPng() {
    if (state.ovMode === "circos") {
      const svg = $("circosSvg");
      if (!svg) return;
      const clone = svg.cloneNode(true);
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const text = new XMLSerializer().serializeToString(clone);
      const name = await saveBlobAs(
        new Blob([text], { type: "image/svg+xml;charset=utf-8" }),
        `asmlens_circos_${state.project?.name || "genome"}.svg`, "image/svg+xml",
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
    ctx.fillText(`AsmLens · 全基因组共线 · ${state.project?.name || ""}`, pad, pad + 12);
    let y = pad + 24;
    [["组装", q], [syn && !$("overviewSynRow").hidden ? "共线" : "", syn], ["参考", r]].forEach(([label, cv]) => {
      if (!cv || !label) return;
      ctx.fillStyle = "#5b6672"; ctx.font = "11px sans-serif";
      ctx.fillText(label, pad, y + cv.clientHeight / 2 + 4);
      ctx.drawImage(cv, pad + labelW, y, cv.clientWidth, cv.clientHeight);
      y += cv.clientHeight + gap;
    });
    const fmt = ($("ovpFormat") && $("ovpFormat").value) || "png";
    const base = `asmlens_overview_${state.project?.name || "genome"}`;
    if (fmt === "png" || fmt === "jpeg") {
      const mime = fmt === "png" ? "image/png" : "image/jpeg";
      const blob = await new Promise((res) => canvas.toBlob(res, mime, 0.92));
      const name = await saveBlobAs(blob, `${base}.${fmt === "png" ? "png" : "jpg"}`, mime);
      status(`已导出概览图 → ${name}`);
      return;
    }
    const scene = buildOverviewExportScene();
    if (!scene) { status("没有可导出的共线数据"); return; }
    if (fmt === "svg") {
      const name = await saveBlobAs(
        new Blob([sceneToSvg(scene)], { type: "image/svg+xml;charset=utf-8" }),
        `${base}.svg`, "image/svg+xml",
      );
      status(`已导出矢量 SVG → ${name}`);
      return;
    }
    const bytes = sceneToPdf(scene);
    const name = await saveBlobAs(new Blob([bytes], { type: "application/pdf" }), `${base}.pdf`, "application/pdf");
    status(`已导出矢量 PDF → ${name}`);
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
    setTimeout(() => { if (!isEmptyProject()) openOverviewPage(); }, 600);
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
