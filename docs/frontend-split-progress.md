# 前端拆分进度与续作指南（1.1.13）

## 已完成

| 模块 | 文件 | 说明 |
|---|---|---|
| 存储 | `web/js/storage.js` | localStorage 统一封装（get/set/getRaw/setRaw），app.js 中已无直接 localStorage |
| 请求 | `web/js/api.js` | `AsmLensApi.json/text`，app.js 内 `const api = window.AsmLensApi.json` |
| 状态 | `web/js/state.js` | 全局状态数据，`window.AsmLensState.create()` |
| 工具 | `web/js/util.js` | fmt / formatBpPerPx / escapeHtml / escapeXml / fmtBytes |
| 标注 | `web/js/labels.js` | `TYPE_ZH` + `typeLabel`，`window.AsmLensLabels` |
| 界面壳 | `web/js/ui.js` | `$` / `status` / `setText`；对话框（项目、缓存、导出、主题）；功能区；状态栏；菜单动作 `runAction` |
| 轨道层 | `web/js/tracks.js` | 轨道类型判定（`trackSection` / `isCoverageTrackMeta` / `typeLabel`）、普通轨道行渲染 `renderTrackRows`、交互 `bindTrackInteract` + `initRubberBand` |
| 概览层 | `web/js/overview.js` | 染色体条与时间刻度、共线缎带、问题标刻度；点选/确定/清除筛选；重排排序；端粒；共线页；概览导出（PNG/JPEG/SVG/PDF） |
| 覆盖层 | `web/js/coverage.js` | 峰图（共享 y 轴/对数）、reads 分层与密度、问题色带、SNP 折线、覆盖工具栏、装配/参考双面板与两条分隔条、真实映射框；`trackFeatureCache` / `readCache` 也在这里 |
| 环形图 | `web/js/circos.js` | 弧段数学、环配置面板（12 环 + 直径）、SVG 绘制（缎带/染色体/数据环/标签/图例）、滚轮缩放与拖动、线性⇄环形切换、环形图 SVG 导出 |
| 导出 | `web/js/export.js` | SVG 场景构建（`buildExportScene`/`buildSvgString`）、矢量写出（`sceneToSvg`/`sceneToPdf`）、PNG/JPEG 合成（`composeMainViewCanvas`）、`saveBlobAs`、导出对话框回调 |
| 插件 | `web/plugins/*` | `registerPlugin` + `addToolbarButton`，示例 `bookmarks.js` |

加载顺序（`index.html`，不可调换）：

```
storage.js → api.js → state.js → ui.js → labels.js → util.js
  → tracks.js → overview.js → coverage.js → circos.js → export.js → app.js → plugins/loader.js
```

app.js：约 6300 行（1.1.5）→ 1.1.6 拆出 util/state/storage/api/labels → 1.1.8 拆出 ui.js（6118 行）
→ 1.1.9 拆出 tracks.js（5881 行）→ 1.1.10 拆出 overview.js（4758 行）
→ 1.1.11 拆出 coverage.js（3900 行）→ 1.1.12 拆出 circos.js（3467 行）
→ 1.1.13 拆出 export.js 后 **2936 行**。

### 拆分模块的接法（ui / tracks / overview / coverage / circos / export 同一套）

模块只管自己那一层，不直接取数/画图；app.js 在 IIFE 顶部调用一次 `install(deps)`：

```js
const UI = window.AsmLensUI;
UI.install({ state, themes: THEMES, escapeHtml, applyTheme, renderAll, loadProject, zoom,
  chromLength, ensureDetailData, renderProblemLists, setAttrOnly, resetFilters, openOverviewPage,
  checkUpdates, isEmptyProject, loadFeaturePrefs, renderTypeFilters, refreshProjectsDialog,
  refreshCacheDialog });

const Tracks = window.AsmLensTracks;
Tracks.install({ state, typeLabels: TYPE_ZH, overlayKinds: OVERLAY_KINDS, craqTypes: CRAQ_TYPES,
  drawTrack, buildOverlayFeatures, renderAll, updateSelectionBar, hideHoverTip, showHoverTip,
  hitTest, redrawCanvasQuick, chromLengthOf, clampView, drawRuler, selectFeature,
  setLinkedRefFromAttr, attrFor, problemGenome, currentAttribution, gotoRegion,
  renderProblemLists, scrollProblemListToActive, fillChromSelect, emit });

const Export = window.AsmLensExport;   // 跨模块借用它的写出函数，必须声明在下面两个 install 之前
const Overview = window.AsmLensOverview;
Overview.install({ state, api, flagColors: FLAG_COLORS, craqTypes: CRAQ_TYPES,
  overviewMarkCap: OVERVIEW_MARK_CAP, trackGenome, chromListOf, activeChromList, detailChromScope,
  viewLocusFor, loadGapsForChrom, problemsForGenome, categorizeProblem, featureAllowsCategory,
  lowcovPasses, ensureDetailData, renderProblemLists, renderAll, attrFor, problemGenome,
  setLinkedRefFromAttr, selectFeature, gotoRegion, showDetail, scrollProblemListToActive,
  fillChromSelect, setLocusBox,
  saveBlobAs: Export.saveBlobAs, sceneToSvg: Export.sceneToSvg, sceneToPdf: Export.sceneToPdf });

const Coverage = window.AsmLensCoverage;
Coverage.install({ state, api, flagColors: FLAG_COLORS, readTypeStyles: READ_TYPE_STYLE,
  trackGenome, isCoverageTrackMeta, buildOverlayFeatures, bindTrackInteract, loadRealMap,
  renderAll, scheduleRender, viewLocusFor, pairedChrom, chromLengthOf });

const Circos = window.AsmLensCircos;
Circos.install({ state, api, overviewVisibleChroms, loadGapsForChrom,
  ensureSyntenyLinks: Overview.ensureSyntenyLinks, drawChromOverview,
  saveBlobAs: Export.saveBlobAs });

Export.install({ state, flagColors: FLAG_COLORS, statusColors: STATUS_COLOR,
  niceStep, statusFromName, isEmptyProject });
```

- 模块之间不互相 require：需要别的模块的函数时，app.js 把**模块导出的函数**直接传进去
  （例如 `ensureSyntenyLinks: Overview.ensureSyntenyLinks`）。所以 app.js 里已经把某些
  薄包装删掉时，注入要写 `Overview.xxx` 而不是同名裸标识符；

- app.js 保留同名薄包装（`function bindTrackInteract(...) { return Tracks.bindTrackInteract(...); }`），
  **所有调用点、事件绑定、插件接口都不用改**；只有 app.js 还在调用的入口才留包装
  （overview 搬完后 26 个、coverage 搬完后 14 个只被模块内部使用的函数，包装已删掉，避免死代码）；
- 跨模块共享的可变对象走注入：`READ_TYPE_STYLE`（`applyTheme` 会就地改色）留在 app.js，
  以 `readTypeStyles` 注入 coverage.js；`FLAG_COLORS` 同理以 `flagColors` 注入。
  这样「主题切颜色 → 覆盖轨跟着变」的链路不断；
- 新增依赖时：模块里写 `d.xxx`，同时在 app.js 的 `install({...})` 里补一项，并更新模块顶部
  `install()` 的注释清单；改完跑自检（缺注入、缺导出都会 FAIL）：

  ```powershell
  python tools/check_split_deps.py                 # 所有已登记模块
  python tools/check_split_deps.py web/js/tracks.js Tracks AsmLensTracks
  ```

  它检查三件事：模块里 `d.<key>` 都有注入、注入的都被用到、app.js 里 `Alias.<fn>()`
  调用都在模块导出表里（1.1.10 就靠第三条抓到了「导出漏了 30 个函数」）。

### 拆分时踩过的坑

1. **TDZ**（1.1.10）：`Overview.install({ api, ... })` 写在了 `const api = window.AsmLensApi.json;`
   之前，启动即 `Cannot access 'api' before initialization`。install 调用只能放在它用到的
   `const` 之后（函数声明有提升，不受影响）。1.1.11 拆 coverage 时同理，把
   `const READ_TYPE_STYLE` 从覆盖段落里提到了 `FLAG_COLORS` 后面；
2. **漏导出**（1.1.10）：模块只导出了 8 个函数，但 app.js 的薄包装调用了 38 个 →
   `Overview.overviewHasFocus is not a function`。现在由 `check_split_deps.py` 兜住；
3. **漏注入**（1.1.10）：`overviewViewportFor` 里用了 `viewLocusFor` 但没注入，只会在绘制时炸
   （`viewLocusFor is not defined`）。冒烟测试的 `tracks rendered` / 截图断言会立刻发现；
4. **缓存/状态搬家**：`trackFeatureCache` / `readCache` 搬进 coverage.js 后，`loadProject`
   改成调 `Coverage.clearCaches()`（原来是直接 `xxx.clear()`），否则切工程会拿到旧工程的数据；
5. **注入的是"模块导出的函数"**（1.1.12）：`Circos.install({ ensureSyntenyLinks })` 里写裸标识符，
   但 app.js 那个薄包装早在 1.1.10 就删了 → 启动即 `ensureSyntenyLinks is not defined`。
   改成 `ensureSyntenyLinks: Overview.ensureSyntenyLinks`；
6. **模块里的 `d` 是依赖对象**（1.1.13）：搬 `buildExportScene` 时原代码里有 `const d = td.data || {}`，
   和注入用的 `d` 撞名，块内 `state.xxx` 被改写成 `d.state.xxx` 后就变成 TDZ / undefined。
   把局部变量改名 `tdData`；circos 里两个表示 SVG path 的局部 `d` 也改成 `ribbonD` / `ringD`。
   `check_split_deps.py` 的「`d.<key>` 未注入」检查就是被这三处触发的。

### 拆分时顺手修掉的旧 bug

1. **1.1.8 / 1.1.7 引入**：`initRubberBand()` 只剩调用没有定义，启动即中止（见下）；
2. **1.1.12 / 一直存在**：`drawCircos` 里调的是 `loadSyntenyLinks()`（真实名字是
   `ensureSyntenyLinks`），被 `try/catch` 静静吃掉 → **环形图里的共线缎带从来没画出来过**。
   改名后真实包冒烟能看到 `circos ribbons :: 51`；
3. **1.1.12 / 一直存在**：`index.html` 里有两个 `id="btnOvMode"`（主工具条的「模式：选择」和
   共线页的「切换环形图」），`getElementById` 只认第一个 → 共线页那个按钮是死的，而且点主工具条
   那个会同时切环形图。已把共线页按钮改成 `btnOvpMode`（与 `btnOvpClose` / `btnOvpExport` 一致）。

### 1.1.8 顺手修掉的回归（1.1.7 引入）

1.1.7 拆分时把 `initRubberBand()`（轨道左键框选）的**函数体删掉、只留下调用**，于是 app.js
在 `initRubberBand();` 处抛 `ReferenceError`，**该行之后的整段启动代码再也没执行**：工程不加载、
菜单/快捷键不绑定、状态栏停在欢迎页。截图冒烟测试一跑就暴露（`project loaded :: null`）。

已按 1.0.2 原样恢复该函数，1.1.9 又把它搬进了 `tracks.js`。教训：
**拆完必须真的把页面跑起来**，`node --check` 只查语法，查不出这种「调用还在、定义没了」。

## 剩余工作

`web/js/` 已拆出 11 个模块，app.js 2936 行，剩下的主要是 `renderAll` 编排、取数与问题列表面板、
QC 卡片。可选后续（都不急）：

- `js/problems.js`：问题列表与详情面板（`renderProblemLists` / `makeProblemButton` / `showDetail` / `renderQc`，约 500 行）；
- `js/prefs.js`：偏好读写（`loadLowcovPrefs` / `loadPairScalePrefs` …，纯搬运）。

要做的话照 1.1.8–1.1.13 的流程：`install(deps)` + 薄包装 + `check_split_deps.py` + 双工程冒烟。

## 回归检查清单（每次拆分后）

1. `node --check` 所有 js 文件；
2. `python tools/check_split_deps.py`：模块里 `d.<key>` 都注入、注入的都用到、
   app.js 的 `Alias.<fn>()` 都在模块导出表里；
3. `python -m unittest discover -s tests`；
4. **跑截图冒烟**（两个工程都要跑）：

   ```powershell
   # 4.1 demo 工程：快，覆盖概览/功能区/轨道交互
   python tools/ui_smoke.py

   # 4.2 真实交付包：覆盖参考侧概览 + 共线缎带 + 双覆盖面板 + 环形图缎带（必跑）
   python tools/ui_smoke.py --project <交付包 project 目录> --tag real --dom-budget 240000 --shot-budget 60000
   ```

   退出码 0 = 断言全过 + 与 `dist/versions/*` 最新一版截图一致（`dist/ui_smoke/ui_new*.png`
   对 `ui_base*.png`，差异图 `ui_diff*.png`；canvas 亚像素抖动 ≤8/255 视为一致）。
   断言覆盖：工程加载、四个对话框、主题切换、功能区开关、`runAction`、轨道 Shift 平移、左键框选、
   hover 清理、覆盖层（reads 类型 chip、峰图对数、密度、条带行数、双面板分隔条）、
   概览点选/确定/清除、共线页开关与画布归位、环形图（切换、12 个环、环开关、直径、滚轮缩放、
   双击复位、切回线性；真实包还会数缎带路径）、导出（场景构建、SVG 字符串、对话框提交、
   SVG/PNG 走通保存流程；headless 里把 `showSaveFilePicker` 换成桩）。
   没有对应元素的断言会打印 `SKIP`（例如 demo 包没有按 read_type 分的覆盖轨、没有共线轨），
   `SKIP` 不算失败。如果断言页在虚拟时间预算内没跑完，会打印
   `NO SMOKE OUTPUT (harness did not finish…)` 并判失败（别把截断当成功）。
   Windows 下 Chromium 需要命名管道，DSH 沙箱要放行。

5. 打包并启动，`/api/health` 返回预期版本；打开一个真实交付包，检查：
   - 概览条 + 共线缎带
   - 覆盖峰图与 reads（条带 / 密度）
   - 拖分隔条（概览、上下覆盖、底部）
   - 轨道左键框选、Shift 拖动平移、hover 提示
   - 概览点选 → 确定 → 清除；重排模式拖动染色体
   - 共线页打开与重排、导出 SVG/PDF
   - 共线页 →「切换环形图」→ 缎带/12 个环渲染、滚轮缩放、双击复位、切回线性
   - 导出对话框 → 选 SVG/PDF/PNG/JPEG → 选保存位置 → 文件真的写出
6. 记录版本号与快照（`tools/snapshot_version.ps1`）。


---

## 更新（1.1.14，2026-12-01）

另一条工作线已完成主体拆分，当前实际状态：

- pp.js 约 **2936 行**（只做启动 / 组装 / 少量胶水）；
- 模块：pi、circos、coverage、export、labels、overview、state、storage、	racks、ui、util、iewport；
- 各模块通过 X.install({ ... }) 依赖注入接入。

本次新增接缝：

- js/viewport.js：唯一持有 chrom/start/end/genome，提供 get/set/toPx/toBp/subscribe；
- gotoRegion() 与 zoom() 已改走 Viewport.set(...)。

剩余接缝（按顺序）：

1. js/selection.js：选择/联动收敛（state.selection、linkedRef、
ealMapInterval）；
2. js/renderer.js：渲染注册表，
enderAll 改为遍历已注册 renderer；
3. 把各绘制模块对 state.* 的直接读写逐步替换为 Viewport/Selection。


## 更新（1.1.15）

- 新增 js/selection.js：get/set/clear + linkedRef / 
ealMapInterval 访问器 + subscribe；
- app.js 与 tracks.js 中的清空写入已改走 Selection.clear() / setLinked(null) / setRealMap(null)；
- 读取方暂时仍可直接读 state.*（同一对象，行为不变），后续按模块逐步迁移；
- 渲染钩子已存在：emit("onViewRendered", {chrom,start,end,genome})，插件可挂后处理；renderer 注册表暂不引入，避免重复。


## 更新（1.1.21）：编排层写入口收敛

app.js 中 14 组直接写入改为服务调用：

- `Viewport.set()`：clampView、gotoRegion 切换基因组、loadProject 初始视口、问题列表切换、zoomAt、坐标跳转、染色体/基因组切换、整条染色体、缩放；
- `Selection.set()` / `setLinked()` / `setRealMap()`：选区、联动、真实映射。

保留直接写入的两处（有意为之）：`drawSecondary...` 渲染快照时的临时 `state.chrom/start/end` 保存与恢复，不应触发订阅。

验证：`python tests/ui_smoke.py` 全部通过。
