"""Browser smoke test for the AsmLens frontend (used by docs/frontend-split-progress.md).

Every split of web/app.js must keep the UI identical. This script:

1. serves ``examples/demo_project`` with the real FastAPI app;
2. loads the app in headless Edge/Chrome together with an injected assertion
   harness (``web/_smoke.html``, written and removed on the fly) that opens the
   dialogs, toggles the feature bar, runs menu actions and records JS errors;
3. screenshots the new UI and the newest ``dist/versions/*/_internal/web`` build
   and pixel-diffs them.

Usage::

    python tools/ui_smoke.py                                   # demo 工程
    python tools/ui_smoke.py --project <交付包 project 目录>    # 真实工程（有参考/共线）
    python tools/ui_smoke.py --tag real --dom-budget 90000     # 真实工程较慢，给足预算
    python tools/ui_smoke.py --keep                            # 保留 _smoke.html 与 profile

Exit code 0 means every assertion passed and the screenshots match.
Requires Edge or Chrome for headless rendering (set ``ASMLENS_EDGE`` to override
the browser path); on Windows the DSH file sandbox blocks Chromium's IPC pipes,
so run it with the workspace-write/danger-full-access sandbox exemption.
"""

from __future__ import annotations

import argparse
import http.server
import os
import re
import shutil
import socketserver
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
WEB = REPO / "web"
DEMO = REPO / "examples" / "demo_project"
OUT = REPO / "dist" / "ui_smoke"
API_PORT = 8770
BASE_PORT = 8771

EDGE_CANDIDATES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
]

HARNESS_HEAD = """<script>
window.__smokeErrs = [];
window.addEventListener('error', function (e) {
  window.__smokeErrs.push('error: ' + (e.message || '') + ' @' + String(e.filename || '').split('/').pop() + ':' + (e.lineno || 0));
});
window.addEventListener('unhandledrejection', function (e) {
  window.__smokeErrs.push('reject: ' + ((e.reason && e.reason.message) || e.reason));
});
</script>
"""

HARNESS_BODY = """<script>
// Placeholder first: the result <pre> always exists and is the last body child, so a
// truncated run shows up as "(running)" instead of being mistaken for the script source.
const __smokePre = document.createElement('pre');
__smokePre.id = 'smoke';
__smokePre.textContent = '\\n@@SMOKE@@\\n(running)\\n@@END@@\\n';
document.body.appendChild(__smokePre);
(async () => {
  const out = [];
  const ok = (name, cond, extra) => out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' :: ' + extra : ''));
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const closeAll = () => ['themeDialog', 'projectsDialog', 'cacheDialog', 'exportDialog', 'aboutDialog']
    .forEach((id) => { const d = $(id); if (d && d.open) d.close(); });
  try {
    await sleep(4000);
    const UI = window.AsmLensUI;
    const S = window.AsmLens && window.AsmLens.state;
    const fns = ['install', 'openThemeDialog', 'openProjectsDialog', 'openCacheDialog', 'openExportDialog',
      'initFeatureBar', 'rebuildSideFeatures', 'syncFeatureMenu', 'updateFeatureStatus', 'runAction'];
    ok('ui exports', !!(UI && fns.every((k) => typeof UI[k] === 'function')),
      fns.filter((k) => !(UI && typeof UI[k] === 'function')).join(','));
    ok('project loaded', !!(S && S.project), S && S.project && S.project.name);
    ok('chrom set', !!(S && S.chrom), S && S.chrom);
    ok('tracks rendered', !!(S && S.lastTrackData && S.lastTrackData.length), S && S.lastTrackData && S.lastTrackData.length);
    ok('feature bar items', document.querySelectorAll('#sideFeatures input[data-feature]').length > 0,
      document.querySelectorAll('#sideFeatures input[data-feature]').length);
    ok('sbFeatures text', /\\u529f\\u80fd\\uff1a/.test($('sbFeatures').textContent), $('sbFeatures').textContent);

    UI.status('\\u5192\\u70df\\u6d4b\\u8bd5');
    ok('status()', $('status').textContent === '\\u5192\\u70df\\u6d4b\\u8bd5', $('status').textContent);

    document.querySelector('button[data-action="theme"]').click();
    await sleep(250);
    ok('menu theme -> dialog', $('themeDialog').open);
    ok('theme presets', $('themePresets').children.length === 4, $('themePresets').children.length);
    ok('theme swatches', document.querySelectorAll('#themeCustom input[type=color]').length === 13,
      document.querySelectorAll('#themeCustom input[type=color]').length);
    const ocean = document.querySelector('#themePresets .theme-preset[data-theme="ocean"]');
    ocean.click();
    await sleep(400);
    const onPreset = document.querySelector('#themePresets .theme-preset.is-on');
    ok('theme switch', S.theme === 'ocean' && onPreset && onPreset.dataset.theme === 'ocean', S.theme);
    closeAll();

    document.querySelector('button[data-action="manage-projects"]').click();
    await sleep(1500);
    ok('menu projects -> dialog', $('projectsDialog').open);
    ok('projects list filled', $('projectsList').textContent.length > 0,
      $('projectsList').textContent.replace(/\\s+/g, ' ').slice(0, 70));
    closeAll();

    document.querySelector('button[data-action="clear-cache"]').click();
    await sleep(1500);
    ok('menu cache -> dialog', $('cacheDialog').open);
    ok('cache stats filled', $('cacheStats').textContent.indexOf('\\u6570\\u636e\\u76ee\\u5f55') >= 0,
      $('cacheStats').textContent.replace(/\\s+/g, ' ').slice(0, 50));
    closeAll();

    UI.runAction('export-image');
    await sleep(250);
    ok('export dialog', $('exportDialog').open);

    // ---- export module: scene/SVG builders + the dialog → save path ----
    const Exp = window.AsmLensExport;
    ok('export module', !!Exp && typeof Exp.exportImage === 'function');
    if (Exp) {
      const svgDoc = Exp.buildSvgString();
      ok('export buildSvgString', !!(svgDoc && svgDoc.svg && svgDoc.svg.indexOf('<svg') === 0),
        svgDoc && svgDoc.svg.length);
      const scene = Exp.buildExportScene();
      ok('export scene', !!(scene && scene.items && scene.items.length > 5), scene && scene.items.length);
      const svgStr = scene ? Exp.sceneToSvg(scene) : '';
      ok('export sceneToSvg', svgStr.indexOf('<svg') === 0 && svgStr.length > 500, svgStr.length);
      // headless has showSaveFilePicker but no user gesture → stub it so the save path completes
      window.showSaveFilePicker = async (opts) => ({
        name: (opts && opts.suggestedName) || 'file',
        createWritable: async () => ({ write: async () => {}, close: async () => {} }),
      });
      const fmtSvg = document.querySelector('input[name="exportFmt"][value="svg"]');
      if (fmtSvg) fmtSvg.checked = true;
      $('btnExportConfirm').click();   // the real user path: submit → close('export')
      await sleep(600);
      ok('export dialog closes with export', !$('exportDialog').open
        && $('exportDialog').returnValue === 'export', $('exportDialog').returnValue);
      // headless does not deliver the close event for form submissions, so fire it by hand to
      // exercise the handler that a real browser triggers (export.js: bindExportDialog)
      $('exportDialog').dispatchEvent(new Event('close'));
      await sleep(2200);
      ok('export dialog -> svg saved', ($('status').textContent || '').indexOf('SVG') >= 0,
        $('status').textContent);
      Exp.exportImage('png');
      await sleep(2500);
      ok('export png', ($('status').textContent || '').indexOf('PNG') >= 0, $('status').textContent);
      UI.status('');
    }
    closeAll();

    // ---- coverage toolbar: read-type chips, log scale, density, lane rows, pane splitter ----
    const covBar = document.querySelector('#tracks .cov-toolbar');
    ok('coverage toolbar', !!covBar);
    if (covBar) {
      const chips = () => Array.from(document.querySelectorAll('#tracks .cov-chip'));
      if (chips().length) {
        ok('coverage chips', true, chips().map((c) => c.dataset.type).join(','));
        const target = chips().find((c) => !c.classList.contains('is-on')) || chips()[0];
        const nBefore = (S.covTypes || []).length;
        target.click();
        await sleep(1800);
        ok('coverage chip toggles', (S.covTypes || []).length !== nBefore, JSON.stringify(S.covTypes));
      } else {
        out.push('SKIP coverage chips (bundle has no per-read-type coverage tracks)');
      }
      const logBox = document.querySelector('#covLog');
      if (logBox) {
        logBox.click();
        await sleep(1500);
        ok('coverage log scale', S.covLog === true);
        const back = document.querySelector('#covLog');
        if (back) { back.click(); await sleep(1500); }
      } else { ok('coverage log scale', false, 'no #covLog'); }
      const densBox = document.querySelector('#readDensity');
      if (densBox) {
        densBox.click();
        await sleep(1800);
        ok('coverage density mode', S.readDensity === true);
        const back = document.querySelector('#readDensity');
        if (back) { back.click(); await sleep(1500); }
      } else { ok('coverage density mode', false, 'no #readDensity'); }
      const laneNum = document.querySelector('#laneRowsNum');
      if (laneNum) {
        laneNum.value = '12';
        laneNum.dispatchEvent(new Event('change', { bubbles: true }));
        await sleep(1800);
        ok('coverage lane rows', S.laneRows === 12, S.laneRows);
        const back = document.querySelector('#laneRowsNum');
        if (back) {
          back.value = '8';
          back.dispatchEvent(new Event('change', { bubbles: true }));
          await sleep(1500);
        }
      } else { ok('coverage lane rows', false, 'no #laneRowsNum'); }
    }
    // dual panes only exist when the bundle ships a reference
    const splitter = document.querySelector('#tracks .pane-splitter');
    if (splitter) {
      splitter.setPointerCapture = () => {};
      const qPane = () => document.querySelector('#tracks .genome-pane[data-genome="query"]');
      const before = qPane().getBoundingClientRect().height;
      const r = splitter.getBoundingClientRect();
      const at = (dy) => ({
        clientX: r.left + 6, clientY: r.top + r.height / 2 + dy,
        button: 0, bubbles: true, cancelable: true, pointerId: 3,
      });
      splitter.dispatchEvent(new PointerEvent('pointerdown', at(0)));
      splitter.dispatchEvent(new PointerEvent('pointermove', at(80)));
      splitter.dispatchEvent(new PointerEvent('pointerup', at(80)));
      await sleep(2000);
      const after = qPane().getBoundingClientRect().height;
      ok('coverage pane splitter', Math.abs(after - before) > 20, Math.round(before) + ' -> ' + Math.round(after));
      ok('coverage pane share saved', S.paneShare > 0.25 && S.paneShare <= 0.75, S.paneShare);
    } else {
      out.push('SKIP coverage pane splitter (no reference genome in this bundle)');
    }

    const cov = document.querySelector('#sideFeatures input[data-feature="coverage"]');
    cov.checked = true;
    cov.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(2000);
    ok('feature on', S.features.coverage === true);
    ok('feature status text', $('sbFeatures').textContent.indexOf('\\u8986\\u76d6\\u95ee\\u9898') >= 0, $('sbFeatures').textContent);
    UI.syncFeatureMenu();
    ok('feature checkbox synced', cov.checked === true);
    cov.checked = false;
    cov.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(1500);
    ok('feature off', S.features.coverage === false, $('sbFeatures').textContent);

    // ---- track interactions: pan (bindTrackInteract) + rubber band (initRubberBand) ----
    const craqBox = document.querySelector('#sideFeatures input[data-feature="craq"]');
    craqBox.checked = true;
    craqBox.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(2500);
    // any project: zoom in first so there is room to pan both ways
    UI.runAction('zoom-in');
    await sleep(1200);
    let rows = document.querySelectorAll('#tracks .track-row');
    ok('track rows rendered', rows.length > 0, rows.length);
    let cv = rows.length ? rows[0].querySelector('canvas') : null;
    if (cv) {
      cv.setPointerCapture = () => {}; // synthetic pointer events have no capture target
      const r = cv.getBoundingClientRect();
      const at = (fx, extra) => Object.assign({
        clientX: r.left + r.width * fx, clientY: r.top + Math.max(2, Math.min(10, r.height / 2)),
        button: 0, bubbles: true, cancelable: true, pointerId: 1,
      }, extra || {});
      const startBefore = S.start;
      const spanBefore = S.end - S.start;
      cv.dispatchEvent(new PointerEvent('pointerdown', at(0.5, { shiftKey: true })));
      ok('pan: drag armed', !!S.drag);
      cv.dispatchEvent(new PointerEvent('pointermove', at(0.2, { shiftKey: true })));
      ok('pan: viewport followed', S.start > startBefore, startBefore + ' -> ' + S.start);
      cv.dispatchEvent(new PointerEvent('pointerup', at(0.2, { shiftKey: true })));
      await sleep(800);
      ok('pan: span kept', Math.abs((S.end - S.start) - spanBefore) <= 1, (S.end - S.start) + ' vs ' + spanBefore);
      ok('pan: drag released', !S.drag);

      rows = document.querySelectorAll('#tracks .track-row');
      cv = rows.length ? rows[0].querySelector('canvas') : null;
      if (cv) {
        const r2 = cv.getBoundingClientRect();
        const at2 = (fx) => ({
          clientX: r2.left + r2.width * fx, clientY: r2.top + Math.max(2, Math.min(10, r2.height / 2)),
          button: 0, bubbles: true, cancelable: true, pointerId: 1,
        });
        cv.dispatchEvent(new PointerEvent('pointerdown', at2(0.3)));
        cv.dispatchEvent(new PointerEvent('pointermove', at2(0.7)));
        ok('rubber band box', !!document.querySelector('#tracks .rb-box'));
        cv.dispatchEvent(new PointerEvent('pointerup', at2(0.7)));
        await sleep(800);
        ok('rubber band selected', !!(S.selection && S.selection.source === 'rubber'),
          S.selection && S.selection.key);
        ok('rubber band box removed', !document.querySelector('#tracks .rb-box'));
        cv.dispatchEvent(new PointerEvent('pointermove', at2(0.5)));
        cv.dispatchEvent(new PointerEvent('pointerleave', at2(0.5)));
        await sleep(200);
        ok('hover cleaned up', S.hover === null);
      } else {
        ok('track interaction: second canvas', false);
      }
    } else {
      ok('track interaction: canvas', false);
    }

    const span0 = S.end - S.start;
    UI.runAction('zoom-in');
    await sleep(500);
    ok('zoom-in', S.end - S.start < span0, (S.end - S.start) + ' vs ' + span0);
    UI.runAction('fit-chr');
    await sleep(500);
    ok('fit-chr', S.start === 0 && S.end > 0, S.start + '-' + S.end);

    UI.runAction('about');
    await sleep(200);
    ok('about dialog', $('aboutDialog').open);
    closeAll();

    UI.runAction('filter-reset');
    await sleep(800);
    ok('filter-reset', S.problemGenomeFilter === 'view', S.problemGenomeFilter);

    // ---- overview: pick / apply / clear + overview page (drawChromOverview + bindOverviewInteract) ----
    const ovq = $('overviewQuery');
    if (ovq && ovq._layout && ovq._layout.length) {
      ovq.setPointerCapture = () => {};
      // reorder mode is on by default → switch to select mode so a click picks a chromosome
      if (S.overviewReorder) { $('btnOvReorder').click(); await sleep(200); }
      const r = ovq.getBoundingClientRect();
      const at = () => ({
        clientX: r.left + r.width * 0.15, clientY: r.top + r.height / 2,
        button: 0, bubbles: true, cancelable: true, pointerId: 2,
      });
      ovq.dispatchEvent(new PointerEvent('pointerdown', at()));
      ovq.dispatchEvent(new PointerEvent('pointerup', at()));
      await sleep(500);
      const picked = S.overviewPicked.query || [];
      ok('overview pick', picked.length === 1, picked.join(','));
      ok('overview chip text', ($('overviewSelQuery').textContent || '').indexOf(picked[0] || '@@') >= 0,
        $('overviewSelQuery').textContent);
      $('btnOvApply').click();
      await sleep(2000);
      ok('overview apply', (S.overviewApplied.query || []).length === 1,
        (S.overviewApplied.query || []).join(','));
      ok('overview filtered to picked',
        (ovq._layout || []).every((b) => b.chrom.id === picked[0]),
        (ovq._layout || []).map((b) => b.chrom.id).join(','));
      $('btnOvClearSel').click();
      await sleep(1500);
      ok('overview clear', (S.overviewApplied.query || []).length === 0);
      UI.runAction('overview-page');
      await sleep(800);
      const page = $('overviewPage');
      ok('overview page opens', !!(page && page.open));
      ok('overview page hosts canvas', !!$('overviewPageHost').querySelector('#chromOverview'));
      $('btnOvpClose').click();
      await sleep(600);
      ok('overview page closes', !(page && page.open));
      ok('overview back home', !!$('chromOverview') && !$('overviewPageHost').contains($('chromOverview')));
    } else {
      ok('overview layout available', false);
    }

    // ---- circular view: toggle inside the overview page, rings, zoom, toggle back ----
    UI.runAction('overview-page');
    await sleep(800);
    const modeBtn = $('btnOvpMode');
    if (modeBtn && $('overviewPage').open) {
      modeBtn.click();
      await sleep(3000);
      ok('circos mode on', S.ovMode === 'circos', S.ovMode);
      ok('circos wrap visible', $('circosWrap').hidden === false);
      const csvg = $('circosSvg');
      ok('circos svg drawn', !!csvg && csvg.childElementCount > 2, csvg && csvg.childElementCount);
      ok('circos ring panel', document.querySelectorAll('#circosPanel .ring-row').length === 12,
        document.querySelectorAll('#circosPanel .ring-row').length);
      const ribbonPaths = Array.from(csvg.querySelectorAll('path')).filter((p) => {
        const f = p.getAttribute('fill') || '';
        return f.indexOf('rgba(63,111,158') === 0 || f.indexOf('rgba(192,127,67') === 0;
      });
      if (ribbonPaths.length) ok('circos ribbons', true, ribbonPaths.length);
      else out.push('SKIP circos ribbons (bundle has no collinear track)');
      const ringBox = document.querySelector('#circosPanel .ring-row [data-ring-on]');
      const wasOn = ringBox.checked;
      ringBox.click();
      await sleep(1800);
      ok('circos ring toggle', S.circosRings[0].on === !wasOn, S.circosRings[0].on);
      ringBox.click();
      await sleep(1800);
      const radiusEl = $('circosRadius');
      if (radiusEl) {
        radiusEl.value = '0.7';
        radiusEl.dispatchEvent(new Event('input', { bubbles: true }));
        await sleep(1800);
        ok('circos diameter', S.circosRadius === 0.7, S.circosRadius);
      }
      const cr = csvg.getBoundingClientRect();
      csvg.dispatchEvent(new WheelEvent('wheel', {
        clientX: cr.left + cr.width / 2, clientY: cr.top + cr.height / 2,
        deltaY: -120, bubbles: true, cancelable: true,
      }));
      await sleep(1800);
      ok('circos zoom', S.circosView.scale > 1, S.circosView.scale);
      csvg.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await sleep(1800);
      ok('circos reset view', S.circosView.scale === 1, S.circosView.scale);
      modeBtn.click();
      await sleep(1500);
      ok('circos back to linear', S.ovMode === 'linear' && $('circosWrap').hidden === true, S.ovMode);
    } else {
      ok('circos mode button', false, 'overview page or #btnOvpMode missing');
    }
    $('btnOvpClose').click();
    await sleep(500);
  } catch (e) {
    out.push('FAIL exception :: ' + ((e && e.stack) || e));
  }
  if (window.__smokeErrs.length) out.push('JSERRORS :: ' + window.__smokeErrs.join(' | '));
  __smokePre.textContent = '\\n@@SMOKE@@\\n' + out.join('\\n') + '\\n@@END@@\\n';
})();
</script>
"""


def find_browser() -> Path | None:
    override = os.environ.get("ASMLENS_EDGE")
    if override and Path(override).is_file():
        return Path(override)
    for cand in EDGE_CANDIDATES:
        if Path(cand).is_file():
            return Path(cand)
    for name in ("msedge", "chrome", "chromium", "google-chrome"):
        found = shutil.which(name)
        if found:
            return Path(found)
    return None


def make_harness() -> Path:
    html = (WEB / "index.html").read_text(encoding="utf-8")
    html = html.replace("<head>", "<head>\n" + HARNESS_HEAD, 1)
    html = html.replace("</body>", HARNESS_BODY + "</body>", 1)
    path = WEB / "_smoke.html"
    path.write_text(html, encoding="utf-8")
    return path


def edge_env() -> dict:
    """Keep the browser profile/temp inside the repo (sandboxes often deny TEMP)."""
    env = dict(os.environ)
    tmp = OUT / "_edge_tmp"
    tmp.mkdir(parents=True, exist_ok=True)
    env["TEMP"] = env["TMP"] = str(tmp)
    return env


def edge_run(browser: Path, args: list[str], timeout: int) -> subprocess.CompletedProcess:
    return subprocess.run(
        [str(browser), "--headless=new", "--disable-gpu", "--no-first-run",
         "--no-default-browser-check", *args],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
        timeout=timeout, env=edge_env(),
    )


def edge_shot(browser: Path, url: str, out: Path, profile: Path, budget: int = 20000) -> None:
    res = edge_run(browser, [f"--user-data-dir={profile}", "--hide-scrollbars", "--window-size=1500,1000",
                             f"--virtual-time-budget={budget}", f"--screenshot={out}", url], timeout=240)
    if not out.is_file():
        print("edge stderr:", (res.stderr or "")[-1200:])


def edge_dom(browser: Path, url: str, profile: Path, budget: int = 40000) -> str:
    res = edge_run(browser, [f"--user-data-dir={profile}", f"--virtual-time-budget={budget}", "--dump-dom", url],
                   timeout=300)
    if not res.stdout:
        print("edge dom stderr:", (res.stderr or "")[-1200:])
    return res.stdout


class ProxyHandler(http.server.SimpleHTTPRequestHandler):
    """Serve a static web dir, proxying /api/* to the live AsmLens server."""

    def __init__(self, *a, directory: str, **kw):
        super().__init__(*a, directory=directory, **kw)

    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path.startswith("/api"):
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{API_PORT}{self.path}", timeout=120) as r:
                    data = r.read()
                    self.send_response(r.status)
                    self.send_header("Content-Type", r.headers.get("Content-Type", "application/json"))
                    self.send_header("Content-Length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
            except Exception as exc:  # noqa: BLE001
                self.send_response(502)
                self.end_headers()
                self.wfile.write(str(exc).encode())
            return
        if self.path.startswith("/static/"):
            self.path = self.path[len("/static"):]
        return super().do_GET()


def version_key(path: Path) -> tuple[int, ...]:
    """AsmLens-1.1.10-20261201-1646 -> (1, 1, 10) so 1.1.10 sorts after 1.1.9."""
    m = re.match(r"AsmLens-(\d+)\.(\d+)\.(\d+)", path.name)
    return tuple(int(x) for x in m.groups()) if m else (0, 0, 0)


def prepare_baseline() -> Path | None:
    """Copy the newest versioned build's web dir for screenshot comparison.

    1.1.7 shipped with the ``initRubberBand`` function missing (only its call
    survived), which aborted app.js before the project loaded. Restore it from
    the current sources when the baseline build lacks it, so the diff isolates
    the change under test.
    """
    versions = sorted((REPO / "dist" / "versions").glob("AsmLens-*"), key=version_key)
    src = next((v / "_internal" / "web" for v in reversed(versions)
                if (v / "_internal" / "web" / "index.html").is_file()), None)
    if src is None:
        return None
    dst = OUT / "_baseline_web"
    shutil.rmtree(dst, ignore_errors=True)
    shutil.copytree(src, dst)
    cur = (WEB / "app.js").read_text(encoding="utf-8")
    m = re.search(r"  /\*\* Left-drag on the tracks draws a rubber-band box.*?\n  \}\n", cur, re.S)
    base_path = dst / "app.js"
    base = base_path.read_text(encoding="utf-8")
    if m and "function initRubberBand" not in base:
        base = base.replace("  function bindTrackInteract(",
                            m.group(0) + "\n  function bindTrackInteract(", 1)
        base_path.write_text(base, encoding="utf-8")
        print(f"baseline patched with initRubberBand ({src.parent.parent.name})")
    print("baseline web:", src)
    return dst


def pixel_diff(a: Path, b: Path, diff_path: Path | None = None) -> str:
    from PIL import Image, ImageChops

    ia, ib = Image.open(a).convert("RGB"), Image.open(b).convert("RGB")
    if ia.size != ib.size:
        return f"SIZE {ia.size} vs {ib.size}"
    diff = ImageChops.difference(ia, ib)
    gray = diff.convert("L")
    data = gray.tobytes()
    worst = max(data) if data else 0
    changed = sum(1 for v in data if v > 8)
    if changed == 0:
        # canvas 重绘的亚像素抖动（≤8/255）不算改版
        faint = sum(1 for v in data if v)
        return "IDENTICAL" if not faint else f"IDENTICAL (抖动≤{worst}/255, {faint} px)"
    diff.save(diff_path or (OUT / "ui_diff.png"))
    bbox = gray.getbbox()
    return (f"bbox={bbox} changed_px={changed} "
            f"({changed * 100.0 / (ia.size[0] * ia.size[1]):.3f}%) worst={worst}")


def main() -> int:
    ap = argparse.ArgumentParser(description="AsmLens 前端截图冒烟（拆分回归用）")
    ap.add_argument("--project", default=str(DEMO), help="工程目录（默认 examples/demo_project）")
    ap.add_argument("--keep", action="store_true", help="保留 web/_smoke.html 与浏览器 profile")
    ap.add_argument("--tag", default="", help="输出文件名后缀，如 --tag real → ui_new_real.png")
    ap.add_argument("--dom-budget", type=int, default=90000, help="断言页虚拟时间预算（ms）")
    ap.add_argument("--shot-budget", type=int, default=20000, help="截图页虚拟时间预算（ms）")
    args = ap.parse_args()
    keep = args.keep
    tag = f"_{args.tag}" if args.tag else ""
    project = Path(args.project)
    if not project.is_dir():
        print(f"project not found: {project}")
        return 2

    browser = find_browser()
    if browser is None:
        print("no Edge/Chrome found; set ASMLENS_EDGE to the browser executable")
        return 2
    OUT.mkdir(parents=True, exist_ok=True)
    print("project:", project)

    env = dict(os.environ)
    env["PYTHONPATH"] = str(REPO / "server")
    api = subprocess.Popen(
        [sys.executable, "-m", "asmlens", "serve", "-p", str(project), "--host", "127.0.0.1", "--port", str(API_PORT)],
        cwd=str(REPO), env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    harness = None
    httpd = None
    profiles = [OUT / "_edge_profile_smoke", OUT / "_edge_profile_shot", OUT / "_edge_profile_base"]
    try:
        for i in range(80):
            time.sleep(0.5)
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{API_PORT}/api/health", timeout=2) as r:
                    print("health", r.read().decode())
                    break
            except Exception:
                if i == 79:
                    print("server never became healthy")
                    return 2

        harness = make_harness()
        for p in profiles:
            shutil.rmtree(p, ignore_errors=True)
            p.mkdir(parents=True, exist_ok=True)

        dom = edge_dom(browser, f"http://127.0.0.1:{API_PORT}/static/_smoke.html?t={int(time.time())}",
                       profiles[0], budget=args.dom_budget)
        # the harness source also contains the markers; the <pre> is always the last body child
        hits = re.findall(r"@@SMOKE@@(.*?)@@END@@", dom, re.S)
        text = hits[-1].strip() if hits else f"NO SMOKE OUTPUT (dom bytes {len(dom)})"
        if text and "PASS " not in text and "FAIL" not in text:
            text = f"NO SMOKE OUTPUT (harness did not finish: {text!r})"
        print("--- smoke ---")
        print(text)

        new_png = OUT / f"ui_new{tag}.png"
        edge_shot(browser, f"http://127.0.0.1:{API_PORT}/?t=1", new_png, profiles[1], budget=args.shot_budget)
        print("shot new", new_png.is_file(), new_png.stat().st_size if new_png.is_file() else 0)

        base_web = prepare_baseline()
        diff = "NO BASELINE"
        if base_web is not None:
            handler = lambda *a, **kw: ProxyHandler(*a, directory=str(base_web), **kw)  # noqa: E731
            httpd = socketserver.ThreadingTCPServer(("127.0.0.1", BASE_PORT), handler)
            threading.Thread(target=httpd.serve_forever, daemon=True).start()
            base_png = OUT / f"ui_base{tag}.png"
            edge_shot(browser, f"http://127.0.0.1:{BASE_PORT}/?t=1", base_png, profiles[2],
                      budget=args.shot_budget)
            print("shot base", base_png.is_file(), base_png.stat().st_size if base_png.is_file() else 0)
            if base_png.is_file() and new_png.is_file():
                diff = pixel_diff(base_png, new_png, OUT / f"ui_diff{tag}.png")
                print("pixel diff:", diff)
    finally:
        if httpd is not None:
            httpd.shutdown()
        api.terminate()
        try:
            api.wait(timeout=10)
        except Exception:
            api.kill()
        if harness is not None and harness.exists() and not keep:
            harness.unlink()
        if not keep:
            for p in profiles:
                shutil.rmtree(p, ignore_errors=True)
            shutil.rmtree(OUT / "_baseline_web", ignore_errors=True)

    failed = [ln for ln in text.splitlines() if ln.startswith("FAIL") or ln.startswith("JSERRORS")
              or ln.startswith("NO SMOKE")]
    if failed or not (diff.startswith("IDENTICAL") or diff == "NO BASELINE"):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
