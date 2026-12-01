# AsmLens 前端结构说明（1.1.13）

> 目标：让后来的人（包括 AI）能在 10 分钟内知道「代码在哪、状态在哪、新功能加在哪」。

## 1. 文件与职责

| 文件 | 职责 | 不要放什么 |
|---|---|---|
| `web/index.html` | 页面骨架：菜单、工具条、对话框、画布容器、面板容器 | 业务逻辑 |
| `web/style.css` | 布局、主题、轨道/面板样式 | 计算逻辑 |
| `web/app.js` | 单页应用：状态、取数、渲染、交互 | 新的独立功能（用插件） |
| `web/js/*.js` | 拆出的基础设施：storage / api / state / util / labels / ui（DOM 壳、对话框、功能区）/ tracks（轨道判定、行渲染、交互）/ overview（概览条、缎带、筛选、共线页）/ coverage（峰图、reads、工具栏、双面板）/ circos（环形图）/ export（场景、矢量写出、保存） | 渲染与取数逻辑（仍在 app.js） |
| `web/plugins/loader.js` | 读取 `MANIFEST.json`，逐个加载插件脚本 | 具体功能 |
| `web/plugins/*.js` | 插件：功能区、面板、工具栏按钮、钩子 | 修改 app.js 内部 |
| `server/asmlens/api.py` | 静态资源 + `/api/*` | 前端逻辑 |

## 2. app.js 内部区块（按出现顺序）

| 区块 | 大致内容 | 关键函数 |
|---|---|---|
| 常量与 `state` | 视图、选择、缓存、偏好 | `state.*` |
| 偏好读写 | localStorage | `loadFeaturePrefs / saveCovPrefs` |
| 插件 API | `window.AsmLens` | `registerPlugin / addToolbarButton` |
| 概览（共线） | 已移到 `web/js/overview.js`：染色体条、缎带、问题标刻度、点选/确定、重排、共线页 | `AsmLensOverview.*`（app.js 只留还在用的薄包装） |
| 覆盖轨道 | 已移到 `web/js/coverage.js`：峰图、分层 reads / 密度、问题色带、SNP 折线、工具栏、双面板 | `AsmLensCoverage.*`（app.js 保留 `drawCoverageLayers` 等入口薄包装） |
| 轨道与交互 | 已移到 `web/js/tracks.js`：类型判定、普通轨道行、平移/悬停/点击/框选 | `AsmLensTracks.*`（app.js 保留同名薄包装） |
| 面板与对话框 | 已移到 `web/js/ui.js`：功能区、主题/项目/缓存/导出对话框、`runAction` | `AsmLensUI.*`（app.js 保留同名薄包装） |
| 启动 | `loadProject → renderAll` | `loadProject` |

> 约定：**新功能不要直接改这些区块**，优先走第 4 节的插件接口。

## 3. 状态与数据

- 全局只有一个 `state` 对象（`window.AsmLens.state`）；
- 所有网络请求集中走 `api(path)`，返回 JSON；
- 大对象（覆盖、reads）有独立缓存：`trackFeatureCache`、`readCache`，不要把大数组放进 `state`；
- 偏好统一写 `localStorage`，键名以 `asmlens.` 开头。

## 4. 插件开发（推荐方式）

### 4.1 最小插件

```js
window.AsmLens.registerPlugin({
  id: "my-plugin",
  name: "我的插件",
  version: "0.1.0",

  // 可选：在左侧「功能区」加一个开关 + 一个面板
  feature: {
    id: "my-panel",
    label: "我的功能",
    panel: "my-panel",
    defaultOn: false,
    renderPanel(el, api) {
      el.textContent = "hello";
    },
  },

  // 可选：工具栏按钮（共线工具条右侧）
  onRegister(api) {
    api.addToolbarButton({
      id: "my-btn",
      label: "我的按钮",
      title: "提示文字",
      onClick() { api.status("clicked"); },
    });
  },

  // 生命周期钩子（都可选）
  onProjectLoaded(project) {},
  onViewRendered({ chrom, start, end, genome }) {},
  onSelection(selection) {},
  onFeatureToggle(id, on) {},
});
```

### 4.2 公开 API（`window.AsmLens`）

| API | 作用 |
|---|---|
| `registerPlugin(p)` | 注册插件 |
| `registerFeature(def)` | 只加一个功能区开关 |
| `isFeatureOn(id)` / `setFeature(id,on)` | 读写开关 |
| `addToolbarButton({id,label,title,onClick})` | 在共线工具条加按钮 |
| `gotoRegion(chrom,start0,end0)` | 跳转区间 |
| `getSelection()` | 当前选区 |
| `status(msg)` | 状态栏文字 |
| `refresh()` | 重新渲染 |
| `state` | 只读访问全局状态（不要直接改） |

### 4.3 加载方式

1. 把 `my-plugin.js` 放进 `web/plugins/`；
2. 在 `web/plugins/MANIFEST.json` 数组里加文件名；
3. 重开应用（或刷新页面）。

内置示例：`plugins/bookmarks.js`（区域书签）——演示功能区面板 + 工具栏按钮 + 选区读写。

## 5. 加功能的决策表

| 需求 | 做法 |
|---|---|
| 新检测项 / 新轨道 | 后端产出 `tracks/*.bed`，前端加一个轨道类型（插件贡献 track 元数据） |
| 新面板 / 新筛选 | 插件 `feature` + `renderPanel` |
| 工具栏小动作 | 插件 `addToolbarButton` |
| 改绘图细节 | 改 `app.js` 渲染区块（需回归测试） |
| 改 API | `server/asmlens/api.py`，保持 JSON 兼容 |

## 6. 当前技术债（明确记录）

1. `app.js` 仍是单文件（≈2900 行），已拆出的模块见第 7 节；
2. 无构建链，插件只能挂全局 `window.AsmLens`；
3. 前端自动化只有截图冒烟（`tools/ui_smoke.py`），其余 UI 回归靠人眼；
4. 桌面壳与网页耦合在 `cli.py`（启动、下载、端口）。

## 7. 拆分进度

- 已完成：web/js/util.js（fmt / formatBpPerPx / escapeHtml / escapeXml / fmtBytes），app.js 通过 window.AsmLensUtil 引用；
- 已完成：web/js/state.js（全局 state 数据，app.js 用 window.AsmLensState.create() 创建）
- 已完成：web/js/storage.js（localStorage 统一封装，app.js 里剩余的直接 localStorage 读取待逐步迁移）
- 已完成：web/js/api.js（`AsmLensApi.json/text`）
- 已完成：web/js/labels.js（TYPE_ZH 中文标注）
- 已完成：web/js/ui.js（DOM 查询、状态栏、四个对话框、功能区、菜单动作；app.js 用
  `AsmLensUI.install(deps)` 注入渲染/取数函数，原函数保留为薄包装）
- 已完成：web/js/tracks.js（`trackSection` / `isCoverageTrackMeta` / `typeLabel`、普通轨道行渲染
  `renderTrackRows`、交互 `bindTrackInteract` + `initRubberBand`；同样走 `install(deps)`）
- 已完成：web/js/overview.js（概览条/缎带/标刻度、点选-确定-清除、重排、端粒、共线页、概览导出；
  同样走 `install(deps)`，38 个函数整体搬迁）
- 已完成：web/js/coverage.js（峰图/reads/密度/SNP/问题色带、覆盖工具栏、装配-参考双面板与分隔条、
  `trackFeatureCache` / `readCache`；同样走 `install(deps)`）
- 已完成：web/js/circos.js（弧段数学、环配置面板、SVG 绘制、缩放拖动、线性⇄环形切换；
  同样走 `install(deps)`，事件绑定在模块内自注册）
- 已完成：web/js/export.js（SVG 场景与矢量写出、PNG/JPEG 合成、`saveBlobAs`、导出对话框回调；
  同样走 `install(deps)`，overview/circos 借用它的 `saveBlobAs` / `sceneToSvg` / `sceneToPdf`）
- 可选后续：problems.js（问题列表/详情/QC 卡片）、prefs.js（偏好读写）。

进度细节、依赖清单与回归步骤见 [`frontend-split-progress.md`](frontend-split-progress.md)，
截图冒烟脚本见 `tools/ui_smoke.py`。

## 8. 下一步（前端梳理）

1. 把 `app.js` 里剩下的区块（overview / coverage）继续按第 2 节拆出去（不改逻辑，只搬代码）；
2. 插件 API 增加 `addPanelTab` / `addContextMenu`；
3. 主链路加冒烟测试：打开工程 → 画概览 → 切区间 → 导出。
