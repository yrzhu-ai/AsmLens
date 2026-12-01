/**
 * AsmLens UI shell: DOM lookup, status bar, main-menu actions, dialogs
 * (项目管理 / 缓存 / 导出 / 主题) and the feature bar (功能区).
 *
 * Rendering and data logic stay in app.js. app.js injects the few functions
 * this file needs through install(deps), so ui.js only arranges the DOM.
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

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text == null ? "" : String(text);
  }

  /**
   * Wire the shell to app.js internals (all of these stay in app.js).
   *
   * @param {object} deps
   *   state                  global state object
   *   themes                 theme presets (THEMES in app.js)
   *   escapeHtml             util.escapeHtml
   *   applyTheme             re-apply CSS vars + palette
   *   renderAll              redraw everything
   *   loadProject            reload the open project
   *   zoom, chromLength      viewport helpers
   *   ensureDetailData       lazy per-chrom label loading
   *   renderProblemLists     refresh the sidebar problem lists
   *   setAttrOnly            menu filter action (映射问题)
   *   resetFilters           menu filter action (重置筛选)
   *   openOverviewPage       open the whole-genome synteny page
   *   checkUpdates           manual update check
   *   isEmptyProject         true while no bundle is open
   *   loadFeaturePrefs       read feature toggles from localStorage
   *   renderTypeFilters      refresh the type filter UI
   *   refreshProjectsDialog  fill #projectsDialog body
   *   refreshCacheDialog     fill #cacheDialog body
   */
  function install(deps) {
    d = deps || {};
  }

  // ------------------------------------------------------------------ dialogs
  function openThemeDialog() {
    const state = d.state;
    const escapeHtml = d.escapeHtml;
    const presets = $("themePresets");
    const customHost = $("themeCustom");
    if (!presets || !customHost) return;
    presets.innerHTML = Object.entries(d.themes).map(([id, t]) =>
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
        d.applyTheme();
        openThemeDialog();
        d.renderAll();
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
        d.applyTheme();
        d.renderAll();
      });
    });
    const dlg = $("themeDialog");
    if (dlg && !dlg.open) dlg.showModal();
  }

  async function openProjectsDialog() {
    const dlg = $("projectsDialog");
    if (!dlg) return;
    try {
      await d.refreshProjectsDialog();
      dlg.showModal();
    } catch (e) {
      status(`项目管理加载失败：${e.message || e}`);
    }
  }

  async function openCacheDialog() {
    const dlg = $("cacheDialog");
    if (!dlg) return;
    try {
      await d.refreshCacheDialog();
      dlg.showModal();
    } catch (e) {
      status(`缓存信息加载失败：${e.message || e}`);
    }
  }

  function openExportDialog() {
    if (d.isEmptyProject() || !d.state.chrom) {
      status("请先打开交付包再导出");
      return;
    }
    $("exportDialog").showModal();
  }

  // -------------------------------------------------------------- feature bar
  function initFeatureBar() {
    const state = d.state;
    const prefs = d.loadFeaturePrefs();
    state.featureDefs = global.AsmLens.features.slice();
    state.featureDefs.forEach((f) => {
      if (typeof state.features[f.id] === "boolean") return;
      if (typeof prefs[f.id] === "boolean") state.features[f.id] = prefs[f.id];
      else state.features[f.id] = !!f.defaultOn;
    });
    rebuildSideFeatures();
    syncFeatureMenu();
    d.renderTypeFilters();
    updateFeatureStatus();
  }

  function rebuildSideFeatures() {
    const state = d.state;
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
    const state = d.state;
    document.querySelectorAll(".menu-check[data-feature]").forEach((btn) => {
      const id = btn.dataset.feature;
      btn.classList.toggle("is-on", !!state.features[id]);
    });
    document.querySelectorAll("#sideFeatures input[data-feature]").forEach((el) => {
      el.checked = !!state.features[el.dataset.feature];
    });
  }

  function updateFeatureStatus() {
    const state = d.state;
    const on = state.featureDefs.filter((f) => state.features[f.id]).map((f) => f.label);
    const sb = $("sbFeatures");
    if (sb) sb.textContent = `功能：${on.length ? on.join("、") : "无"}`;
  }

  // -------------------------------------------------------------- menu actions
  function runAction(action) {
    const state = d.state;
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
        d.loadProject().catch((e) => status(String(e.message || e)));
        break;
      case "zoom-in":
        d.zoom(0.5);
        break;
      case "zoom-out":
        d.zoom(2);
        break;
      case "fit-chr": {
        if (!state.chrom) break;
        const L = d.chromLength(state.chrom);
        global.AsmLensViewport.set({ start: 0, end: L }, { length: L });
        d.renderAll();
        break;
      }
      case "toggle-sidebar":
        document.querySelector(".main").classList.toggle("sidebar-collapsed");
        d.renderAll();
        break;
      case "toggle-feature":
        break;
      case "filter-genome-query":
        state.problemGenomeFilter = "query";
        if ($("problemGenomeFilter")) $("problemGenomeFilter").value = "query";
        d.ensureDetailData().then(() => { d.renderProblemLists(); d.renderAll(); });
        break;
      case "filter-genome-ref":
        state.problemGenomeFilter = "ref";
        if ($("problemGenomeFilter")) $("problemGenomeFilter").value = "ref";
        status("正在加载参考侧问题…");
        d.ensureDetailData().then(() => {
          d.renderProblemLists();
          d.renderAll();
          status("");
        });
        break;
      case "filter-attr-asm":
        d.setAttrOnly("mapped_not_lowcov");
        break;
      case "filter-attr-both":
        d.setAttrOnly("both_lowcov");
        break;
      case "filter-attr-unmap":
        d.setAttrOnly("unmapped");
        break;
      case "filter-reset":
        state.problemGenomeFilter = "view";
        state.problemChromFilter = "all";
        if ($("problemGenomeFilter")) $("problemGenomeFilter").value = "view";
        if ($("problemChromFilter")) $("problemChromFilter").value = "all";
        d.resetFilters();
        break;
      case "overview-page":
        d.openOverviewPage();
        break;
      case "theme":
        openThemeDialog();
        break;
      case "check-update":
        d.checkUpdates(true);
        break;
      case "about":
        $("aboutDialog").showModal();
        break;
      default:
        break;
    }
  }

  global.AsmLensUI = {
    $, status, setText, install,
    openThemeDialog, openProjectsDialog, openCacheDialog, openExportDialog,
    initFeatureBar, rebuildSideFeatures, syncFeatureMenu, updateFeatureStatus,
    runAction,
  };
})(window);
