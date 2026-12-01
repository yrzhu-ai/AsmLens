from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR

W, H = 13.333, 7.5
INK = RGBColor(0x23, 0x2A, 0x30)
MUTED = RGBColor(0x6B, 0x77, 0x83)
TEAL = RGBColor(0x2F, 0x6E, 0x7A)
TEAL_L = RGBColor(0xE3, 0xEF, 0xF1)
ORANGE = RGBColor(0xC0, 0x7F, 0x43)
ORANGE_L = RGBColor(0xF6, 0xE9, 0xDC)
GREY = RGBColor(0xF2, 0xF5, 0xF7)
GREY_LINE = RGBColor(0xD7, 0xDF, 0xE6)

prs = Presentation()
prs.slide_width = Inches(W)
prs.slide_height = Inches(H)
BLANK = prs.slide_layouts[6]


def slide():
    return prs.slides.add_slide(BLANK)


def text(s, x, y, w, h, content, size=14, color=INK, bold=False, align=PP_ALIGN.LEFT,
         anchor=MSO_ANCHOR.TOP, spacing=1.15):
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    for m in ("margin_left", "margin_right", "margin_top", "margin_bottom"):
        setattr(tf, m, 0)
    lines = content if isinstance(content, list) else [content]
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = spacing
        r = p.add_run()
        r.text = line
        r.font.size = Pt(size)
        r.font.bold = bold
        r.font.color.rgb = color
        r.font.name = "Microsoft YaHei"
    return tb


def box(s, x, y, w, h, title, body="", fill=GREY, line=GREY_LINE, tcolor=INK, bcolor=MUTED,
        tsize=12, bsize=10):
    shp = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    shp.fill.solid(); shp.fill.fore_color.rgb = fill
    shp.line.color.rgb = line; shp.line.width = Pt(1)
    try:
        shp.adjustments[0] = 0.08
    except Exception:
        pass
    tf = shp.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.12); tf.margin_right = Inches(0.10)
    tf.margin_top = Inches(0.08); tf.margin_bottom = Inches(0.06)
    tf.vertical_anchor = MSO_ANCHOR.TOP
    p = tf.paragraphs[0]
    r = p.add_run(); r.text = title
    r.font.size = Pt(tsize); r.font.bold = True; r.font.color.rgb = tcolor
    r.font.name = "Microsoft YaHei"
    if body:
        for line in (body if isinstance(body, list) else body.split("\n")):
            p2 = tf.add_paragraph(); p2.space_before = Pt(2)
            r2 = p2.add_run(); r2.text = line
            r2.font.size = Pt(bsize); r2.font.color.rgb = bcolor
            r2.font.name = "Microsoft YaHei"
    return shp


def arrow(s, x1, y1, x2, y2, color=TEAL, width=1.6, dash=False):
    from pptx.enum.dml import MSO_LINE_DASH_STYLE
    c = s.shapes.add_connector(1, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    c.line.color.rgb = color
    c.line.width = Pt(width)
    if dash:
        c.line.dash_style = MSO_LINE_DASH_STYLE.DASH
    return c


def header(s, kicker, title, sub=""):
    text(s, 0.65, 0.42, 11.9, 0.32, kicker, size=11, color=TEAL, bold=True)
    text(s, 0.65, 0.72, 12.0, 0.62, title, size=27, color=INK, bold=True)
    if sub:
        text(s, 0.65, 1.38, 11.9, 0.4, sub, size=12, color=MUTED)
    line = s.shapes.add_connector(1, Inches(0.65), Inches(1.33), Inches(12.65), Inches(1.33))
    line.line.color.rgb = GREY_LINE
    line.line.width = Pt(1)


# 1 cover
s = slide()
bg = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Inches(W), Inches(H))
bg.fill.solid(); bg.fill.fore_color.rgb = RGBColor(0xF7, 0xF9, 0xFA); bg.line.fill.background()
band = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Inches(0.28), Inches(H))
band.fill.solid(); band.fill.fore_color.rgb = TEAL; band.line.fill.background()
text(s, 1.1, 1.5, 9.6, 0.4, "STATUS REVIEW · 2026-12-01", size=12, color=TEAL, bold=True)
text(s, 1.1, 1.9, 11.2, 1.0, "AsmLens 现状与后续开发", size=42, color=INK, bold=True)
text(s, 1.1, 2.95, 10.8, 0.6, "版本 1.1.7 · 前端模块化进度 · 插件化开发 · 风险与注意事项", size=16, color=MUTED)
text(s, 1.1, 5.8, 10.8, 0.8,
     ["本地 Windows 桌面 / Linux 服务器两条运行线",
      "本文件用于团队沟通，不对外发布"], size=12, color=MUTED)

# 2 what it is
s = slide()
header(s, "01 · 现在是什么", "一个桌面壳 + 本地服务 + 离线交付包", "不是网页应用，数据与界面都在本机")
box(s, 0.65, 1.85, 3.85, 1.5, "桌面壳（Windows）",
    ["PySide6 主窗口", "QtWebEngine 渲染界面", "打开 / 浏览 / 导出"], TEAL_L, TEAL)
box(s, 4.75, 1.85, 3.85, 1.5, "本地服务（同机子进程）",
    ["FastAPI + uvicorn", "读写工程目录", "/api/* 数据"], TEAL_L, TEAL)
box(s, 8.85, 1.85, 3.85, 1.5, "交付包 .zip",
    ["project.json / qc.json", "tracks / bins / reads", "离线可复现"], ORANGE_L, ORANGE)
arrow(s, 4.5, 2.6, 4.75, 2.6, ORANGE)
arrow(s, 8.6, 2.6, 8.85, 2.6, ORANGE)
text(s, 0.65, 3.75, 12.0, 0.35, "服务器只负责算，桌面只负责看", size=13, color=TEAL, bold=True)
text(s, 0.85, 4.15, 11.9, 2.2,
     ["• 服务器：conda 环境 + asmlens CLI，跑比对、QC、CRAQ、SyRI，产出 zip",
      "• 桌面：双击 exe → 导入 zip → 看概览 / 覆盖 / reads / 共线 → 导出图片",
      "• 两条线通过 zip 解耦：服务器不需要 GUI，桌面不需要算力"], size=12.5, color=INK, spacing=1.5)

# 3 product capability
s = slide()
header(s, "02 · 产品能力", "1.1.7 已经能做什么", "从“能跑流程”到“能出图”")
cols = [
    ("数据与流程", ["导入交付包（缓存复用）", "项目管理 / 清理缓存", "服务器流水线 + Slurm 提交"], TEAL_L, TEAL),
    ("QC 展示", ["N50 / QV / BUSCO 摘要", "覆盖峰图与问题标注", "zero / low / CRAQ 叠加"], TEAL_L, TEAL),
    ("基因组视图", ["全基因组共线（线性）", "组装 ↔ 参考双行", "真实映射（比对块）"], ORANGE_L, ORANGE),
    ("Reads 与交互", ["分层条带 / 密度模式", "框选区间、拖动条", "导出 PNG / SVG"], ORANGE_L, ORANGE),
]
y = 1.8
for i, (t, items, fill, line) in enumerate(cols):
    x = 0.65 + (i % 2) * 6.1
    yy = 1.8 + (i // 2) * 2.15
    box(s, x, yy, 5.8, 1.85, t, items, fill, line, tsize=13, bsize=10.5)

# 4 frontend status
s = slide()
header(s, "03 · 前端现状", "模块化：地基完成，绘制层待拆", "app.js 从 6332 行降到约 6170 行")
mods = [
    ("storage.js", "localStorage 统一封装", "✅"),
    ("api.js", "fetch 封装", "✅"),
    ("state.js", "全局状态数据", "✅"),
    ("labels.js", "类型 → 中文", "✅"),
    ("util.js", "纯函数", "✅"),
    ("ui.js", "DOM 基础（对话框待搬）", "◐"),
    ("tracks.js", "轨道渲染", "⬜"),
    ("overview.js", "共线绘制", "⬜"),
    ("coverage.js", "覆盖/reads", "⬜"),
]
x = 0.65
for i, (name, desc, mark) in enumerate(mods):
    col = i % 3
    row = i // 3
    x = 0.65 + col * 4.1
    yy = 1.8 + row * 1.5
    fill = TEAL_L if mark == "✅" else (ORANGE_L if mark == "◐" else GREY)
    box(s, x, yy, 3.85, 1.25, name, [desc, mark], fill, GREY_LINE, tsize=12, bsize=10)
text(s, 0.65, 6.55, 12.0, 0.5, "已完成约 350 行 + 数据表；剩余约 2500–3000 行集中在绘制与交互层。", size=12, color=MUTED)

# 5 plugin mechanism
s = slide()
header(s, "04 · 插件机制", "以后加功能，优先写插件", "不改 app.js 内部，只调用公开 API")
code = (
    "window.AsmLens.registerPlugin({\n"
    "  id: \"gc-track\", name: \"GC 含量\",\n"
    "  feature: { id: \"gc\", label: \"GC\", panel: \"gc\",\n"
    "    renderPanel(el, api) { /* 画自己的面板 */ } },\n"
    "  onRegister(api) {\n"
    "    api.addToolbarButton({ id: \"gc\", label: \"GC\",\n"
    "      onClick() { api.status(\"GC\"); } });\n"
    "  },\n"
    "  onViewRendered(view) { /* 取数并绘制 */ },\n"
    "});"
)
cbox = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.65), Inches(1.8), Inches(7.2), Inches(4.3))
cbox.fill.solid(); cbox.fill.fore_color.rgb = RGBColor(0x1E, 0x26, 0x2C)
cbox.line.color.rgb = RGBColor(0x1E, 0x26, 0x2C)
tf = cbox.text_frame; tf.word_wrap = True
tf.margin_left = Inches(0.18); tf.margin_top = Inches(0.16)
p = tf.paragraphs[0]
r = p.add_run(); r.text = code
r.font.size = Pt(10.5); r.font.name = "Consolas"; r.font.color.rgb = RGBColor(0xE6, 0xEF, 0xF2)

box(s, 8.15, 1.8, 4.55, 2.0, "公开 API",
    ["registerPlugin / registerFeature", "addToolbarButton", "gotoRegion / getSelection", "status / refresh / setFeature"],
    GREY, GREY_LINE, tsize=12, bsize=10)
box(s, 8.15, 4.0, 4.55, 2.1, "生命周期钩子",
    ["onProjectLoaded", "onViewRendered", "onSelection", "onFeatureToggle"],
    GREY, GREY_LINE, tsize=12, bsize=10)
text(s, 0.65, 6.3, 12.0, 0.5, "加载方式：插件放 web/plugins/，在 MANIFEST.json 登记，重开生效。", size=12, color=MUTED)

# 6 coupling risks
s = slide()
header(s, "05 · 耦合与风险", "真正难的不是文件大，是这四处焊死", "拆文件只能让搜索变快，解耦要动接口")
items = [
    ("共享可变状态", "谁都能改 state.chrom/start/end", "先抽 viewport.js"),
    ("隐式渲染顺序", "renderAll 里一长串调用，谁依赖谁不清", "抽 renderer.js 注册表"),
    ("坐标与绘制混写", "drawCoverageLayers 里既算坐标又画", "坐标换算进 viewport"),
    ("DOM id 硬编码", "模块直接 $(\"viewer\")", "ui.js 提供查找接口"),
]
y = 1.75
for i, (t, d, fix) in enumerate(items):
    box(s, 0.65, y, 4.0, 0.95, t, [d], ORANGE_L, ORANGE, tsize=12, bsize=9.5)
    arrow(s, 4.75, y + 0.47, 5.15, y + 0.47, TEAL, 1.4)
    box(s, 5.2, y, 3.5, 0.95, "解耦方向", [fix], TEAL_L, TEAL, tsize=11, bsize=9.5)
    y += 1.15
text(s, 0.65, 6.5, 12.0, 0.45, "优先级：viewport.js 收益最大，先做它，其他两处随后。", size=12, color=MUTED)

# 7 roadmap
s = slide()
header(s, "06 · 后续开发", "先接缝，再搬模块，最后冻结", "不推倒重来，一次只动一个 seam")
phases = [
    ("第 1 步", ["抽 viewport.js", "统一坐标/缩放"], TEAL_L, TEAL),
    ("第 2 步", ["抽 selection.js", "选择/联动收敛"], TEAL_L, TEAL),
    ("第 3 步", ["拆 ui.js 对话框", "拆 tracks.js"], ORANGE_L, ORANGE),
    ("第 4 步", ["renderer 注册表", "overview/coverage 可选"], ORANGE_L, ORANGE),
]
x = 0.65
for t, items, fill, line in phases:
    box(s, x, 1.85, 2.95, 1.9, t, items, fill, line, tsize=13, bsize=10)
    x += 3.12
text(s, 0.65, 4.1, 12.0, 0.35, "完成标准", size=13, color=TEAL, bold=True)
text(s, 0.85, 4.5, 11.9, 2.4,
     ["• app.js < 1500 行，只负责启动与组装",
      "• 每个模块可单独语法检查、单独改动",
      "• 新功能默认走插件，不改绘制层",
      "• 主链路冒烟测试：打开工程 → 画概览 → 切区间 → 导出"], size=12.5, color=INK, spacing=1.5)

# 8 cautions
s = slide()
header(s, "07 · 注意事项", "开发时的纪律", "这些是踩过的坑")
left = [
    "一次只动一个模块 / 一个 seam",
    "只搬代码不改逻辑；改逻辑单独提交",
    "每次改动后打包 + 启动 + 截图对比",
    "版本号只改一处来源（VERSION）",
]
right = [
    "新功能优先插件，不往 app.js 塞",
    "不要为“好看”重写前端框架",
    "不要主动结束用户正在用的进程",
    "未确认前不推送 GitHub",
]
box(s, 0.65, 1.8, 5.9, 4.1, "要做", left, TEAL_L, TEAL, tsize=14, bsize=11)
box(s, 6.75, 1.8, 5.9, 4.1, "不要做", right, ORANGE_L, ORANGE, tsize=14, bsize=11)
text(s, 0.65, 6.15, 12.0, 0.6, "检验标准：拆完后，改一个功能只需要打开一个文件，并且能说清影响范围。", size=12.5, color=MUTED)

# 9 process
s = slide()
header(s, "08 · 发布流程", "改代码到交付的固定路径", "每一步都可回退")
steps = [
    ("改代码", "本地 1.1.x"),
    ("语法检查", "node --check"),
    ("打包", "PyInstaller"),
    ("启动自测", "/api/health"),
    ("截图对比", "主链路"),
    ("打快照", "dist/versions"),
    ("按需发布", "GitHub tag"),
]
x = 0.55
for i, (t, d) in enumerate(steps):
    box(s, x, 2.2, 1.65, 1.15, t, [d], GREY, GREY_LINE, tsize=11, bsize=8.5)
    if i < len(steps) - 1:
        arrow(s, x + 1.65, 2.77, x + 1.8, 2.77, TEAL, 1.2)
    x += 1.8
text(s, 0.65, 3.9, 12.0, 0.35, "当前状态", size=13, color=TEAL, bold=True)
text(s, 0.85, 4.3, 11.9, 2.0,
     ["• 本地最新：1.1.7（快照 AsmLens-1.1.7-20261201-1618）",
      "• GitHub：1.0.2（1.1.x 未推送，等确认）",
      "• 服务器：环境未动，仍可直接跑流水线"], size=12.5, color=INK, spacing=1.5)

# 10 closing
s = slide()
bg = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Inches(W), Inches(H))
bg.fill.solid(); bg.fill.fore_color.rgb = RGBColor(0xF7, 0xF9, 0xFA); bg.line.fill.background()
band = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Inches(0.28), Inches(H))
band.fill.solid(); band.fill.fore_color.rgb = TEAL; band.line.fill.background()
text(s, 1.1, 1.5, 10.5, 0.4, "下一步 · 三个动作", size=12, color=TEAL, bold=True)
text(s, 1.1, 1.95, 11.0, 0.8, "把耦合降到可维护，而不是追求零耦合", size=28, color=INK, bold=True)
rows = [
    ("1", "抽 viewport.js", "坐标/缩放集中，绘制模块只读"),
    ("2", "拆 ui.js 对话框", "菜单、项目、缓存、导出"),
    ("3", "立插件规矩", "新功能 = 插件 + MANIFEST 登记"),
]
y = 3.3
for num, t, d in rows:
    box(s, 1.1, y, 0.65, 0.65, num, "", TEAL, TEAL, tcolor=RGBColor(0xFF, 0xFF, 0xFF), tsize=16)
    text(s, 1.95, y + 0.02, 4.2, 0.4, t, size=16, color=INK, bold=True)
    text(s, 6.1, y + 0.05, 6.0, 0.4, d, size=12.5, color=MUTED)
    y += 0.95
text(s, 1.1, 6.4, 10.5, 0.5, "详细步骤见 docs/frontend-split-progress.md", size=11, color=MUTED)

out = r"D:\cursor_workspace\AsmLens\docs\AsmLens现状与后续开发_1.1.7.pptx"
prs.save(out)
print("saved", out, "slides", len(prs.slides))
