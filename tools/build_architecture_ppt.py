from pptx import Presentation
from pptx.util import Inches, Pt, Emu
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
         anchor=MSO_ANCHOR.TOP, font="Microsoft YaHei", spacing=1.15):
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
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
        r.font.name = font
    return tb


def box(s, x, y, w, h, title, body="", fill=GREY, line=GREY_LINE, tcolor=INK, bcolor=MUTED,
        tsize=12, bsize=10, radius=True):
    shape = s.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE,
        Inches(x), Inches(y), Inches(w), Inches(h))
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill
    shape.line.color.rgb = line
    shape.line.width = Pt(1)
    try:
        shape.adjustments[0] = 0.08
    except Exception:
        pass
    tf = shape.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.12)
    tf.margin_right = Inches(0.10)
    tf.margin_top = Inches(0.08)
    tf.margin_bottom = Inches(0.06)
    tf.vertical_anchor = MSO_ANCHOR.TOP
    p = tf.paragraphs[0]
    r = p.add_run()
    r.text = title
    r.font.size = Pt(tsize)
    r.font.bold = True
    r.font.color.rgb = tcolor
    r.font.name = "Microsoft YaHei"
    if body:
        for line in (body if isinstance(body, list) else body.split("\n")):
            p2 = tf.add_paragraph()
            p2.space_before = Pt(2)
            r2 = p2.add_run()
            r2.text = line
            r2.font.size = Pt(bsize)
            r2.font.color.rgb = bcolor
            r2.font.name = "Microsoft YaHei"
    return shape


def arrow(s, x1, y1, x2, y2, color=TEAL, width=1.6, dash=False):
    conn = s.shapes.add_connector(1, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    conn.line.color.rgb = color
    conn.line.width = Pt(width)
    if dash:
        from pptx.enum.dml import MSO_LINE_DASH_STYLE
        conn.line.dash_style = MSO_LINE_DASH_STYLE.DASH


def header(s, kicker, title, sub=""):
    text(s, 0.65, 0.42, 11.9, 0.32, kicker, size=11, color=TEAL, bold=True)
    text(s, 0.65, 0.72, 12.0, 0.62, title, size=27, color=INK, bold=True)
    if sub:
        text(s, 0.65, 1.38, 11.9, 0.4, sub, size=12, color=MUTED)
    line = s.shapes.add_connector(1, Inches(0.65), Inches(1.33), Inches(12.65), Inches(1.33))
    line.line.color.rgb = GREY_LINE
    line.line.width = Pt(1)


# ---------------- slide 1: cover ----------------
s = slide()
bg = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Inches(W), Inches(H))
bg.fill.solid()
bg.fill.fore_color.rgb = RGBColor(0xF7, 0xF9, 0xFA)
bg.line.fill.background()
band = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Inches(0.28), Inches(H))
band.fill.solid()
band.fill.fore_color.rgb = TEAL
band.line.fill.background()

text(s, 1.1, 1.55, 9.6, 0.4, "ARCHITECTURE REVIEW · 2026-12-01", size=12, color=TEAL, bold=True)
text(s, 1.1, 1.95, 11.0, 1.0, "AsmLens 架构解读", size=44, color=INK, bold=True)
text(s, 1.1, 3.0, 10.6, 0.6, "基因组组装质量检测的桌面工具：现在是什么结构，哪里清楚，哪里该改", size=17, color=MUTED)
text(s, 1.1, 5.7, 10.0, 0.8,
     ["版本 1.0.8 ｜ Python + FastAPI + PySide6/QtWebEngine + 原生 JS 画布",
      "本地 Windows 桌面 / Linux 服务器两条运行线"], size=12, color=MUTED)

# ---------------- slide 2: positioning ----------------
s = slide()
header(s, "01 · 定位", "一句话说清 AsmLens 是什么", "它不是一个网页应用，而是「桌面壳 + 本地服务 + 离线交付包」的组合")
box(s, 0.65, 1.85, 3.85, 1.55, "桌面壳（Windows）",
    ["PySide6 主窗口", "QtWebEngine 渲染网页", "负责打开、浏览、导出"], TEAL_L, TEAL)
box(s, 4.75, 1.85, 3.85, 1.55, "本地服务（同机）",
    ["FastAPI + uvicorn", "读写工程目录", "提供 /api/* 数据"], TEAL_L, TEAL)
box(s, 8.85, 1.85, 3.85, 1.55, "交付包（.zip）",
    ["project.json / qc.json", "tracks / bins / reads", "离线可复现"], ORANGE_L, ORANGE)

arrow(s, 4.5, 2.62, 4.75, 2.62, ORANGE)
arrow(s, 8.6, 2.62, 8.85, 2.62, ORANGE)

text(s, 0.65, 3.85, 12.0, 0.35, "两条运行线", size=13, color=TEAL, bold=True)
box(s, 0.65, 4.25, 6.0, 1.55, "A. 本地看图（用户日常）",
    ["双击 exe → 起本地服务 → 打开上次工程", "或「文件 → 打开交付包」导入 zip", "所有数据留在本机"], GREY, GREY_LINE)
box(s, 6.85, 4.25, 5.85, 1.55, "B. 服务器跑检测（算力所在）",
    ["conda 环境 + asmlens CLI", "比对、QC、CRAQ、SyRI、打包", "产出 zip 给本地打开"], GREY, GREY_LINE)
text(s, 0.65, 6.35, 12.0, 0.5, "两者通过「交付包」解耦：服务器不需要 GUI，桌面端不需要算力。", size=12, color=MUTED)

# ---------------- slide 3: overall architecture ----------------
s = slide()
header(s, "02 · 总体架构", "一张图看全貌", "左侧是本地，右侧是服务器；中间靠 zip 传递")
# local panel
lp = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.55), Inches(1.65), Inches(6.25), Inches(4.9))
lp.fill.solid(); lp.fill.fore_color.rgb = RGBColor(0xFB, 0xFD, 0xFD)
lp.line.color.rgb = TEAL; lp.line.width = Pt(1.2)
text(s, 0.8, 1.78, 5.6, 0.3, "本地 Windows（用户机器）", size=12, color=TEAL, bold=True)

box(s, 0.8, 2.2, 5.75, 0.95, "Qt 桌面壳  PySide6 + QWebEngineView",
    ["单窗口 · 菜单 · 文件选择 · 下载/导出"], TEAL_L, TEAL, tsize=11, bsize=9)
box(s, 0.8, 3.35, 5.75, 0.95, "网页界面  web/index.html + app.js + style.css",
    ["概览画布、轨道画布、侧栏、对话框、选区"], TEAL_L, TEAL, tsize=11, bsize=9)
box(s, 0.8, 4.5, 5.75, 0.95, "本地 FastAPI 服务（子进程）",
    ["静态资源 + /api/*，端口 8765"], TEAL_L, TEAL, tsize=11, bsize=9)
box(s, 0.8, 5.62, 5.75, 0.72, "本地工程缓存  AppData/Local/AsmLens/imports",
    ["解压后的交付包 + 最近打开列表"], GREY, GREY_LINE, tsize=10, bsize=9)

arrow(s, 3.67, 3.15, 3.67, 3.35)
arrow(s, 3.67, 4.30, 3.67, 4.50)
arrow(s, 3.67, 5.45, 3.67, 5.62)

# server panel
rp = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(7.05), Inches(1.65), Inches(5.75), Inches(4.9))
rp.fill.solid(); rp.fill.fore_color.rgb = RGBColor(0xFF, 0xFC, 0xF8)
rp.line.color.rgb = ORANGE; rp.line.width = Pt(1.2)
text(s, 7.3, 1.78, 5.2, 0.3, "Linux 服务器（HPC，算力所在）", size=12, color=ORANGE, bold=True)

box(s, 7.3, 2.2, 5.25, 0.95, "asmlens CLI",
    ["run / agent / report / bundle"], ORANGE_L, ORANGE, tsize=11, bsize=9)
box(s, 7.3, 3.35, 5.25, 0.95, "流水线  pipeline.py",
    ["比对 → 覆盖 → QC → CRAQ / SyRI → 打包"], ORANGE_L, ORANGE, tsize=11, bsize=9)
box(s, 7.3, 4.5, 5.25, 0.95, "外部工具",
    ["minimap2 · samtools · QUAST · Merqury · CRAQ · SyRI · Inspector"], ORANGE_L, ORANGE, tsize=11, bsize=9)
box(s, 7.3, 5.62, 5.25, 0.72, "输出：asmlens_bundle_*.zip",
    ["project/ + qc.json + tracks + bins + reads pack"], GREY, GREY_LINE, tsize=10, bsize=9)

arrow(s, 9.92, 3.15, 9.92, 3.35)
arrow(s, 9.92, 4.30, 9.92, 4.50)
arrow(s, 9.92, 5.45, 9.92, 5.62)

# zip transfer (caption only, avoids crossing the panels)
text(s, 0.65, 6.72, 12.0, 0.32, "交付包 .zip：服务器产出 → 本地导入（离线可复现）", size=11, color=ORANGE, bold=True)

# ---------------- slide 4: data flow ----------------
s = slide()
header(s, "03 · 运行时", "打开一个交付包，发生了什么", "从文件选择到画布像素的完整链路")
steps = [
    ("1  选择 zip", "文件选择框\n（隐藏 input）"),
    ("2  POST 上传", "/api/open_bundle\n解压 / 复用缓存"),
    ("3  读工程", "/api/project\n染色体 · 轨道清单"),
    ("4  按需取数", "/api/tracks\n/api/bins /api/reads"),
    ("5  画布渲染", "overview + tracks\ncanvas 2D"),
    ("6  交互", "缩放 / 框选\n联动 / 导出"),
]
x = 0.62
for i, (t, b) in enumerate(steps):
    box(s, x, 2.05, 1.92, 1.35, t, b.split("\n"), GREY, GREY_LINE, tsize=11, bsize=9)
    if i < len(steps) - 1:
        arrow(s, x + 1.92, 2.72, x + 2.12, 2.72, TEAL, 1.4)
    x += 2.12

text(s, 0.65, 3.85, 12.0, 0.35, "关键点：数据是「分层按需」加载的，不是一次性全读", size=13, color=TEAL, bold=True)
bullets = [
    "首屏只读 project.json（染色体、轨道清单、QC 摘要）——大基因组也不会卡住",
    "共线段、覆盖、reads 分别走 /api/tracks、/api/bins、/api/reads，按当前选区取",
    "bins / read pack 是预处理过的二进制/分块格式，避免前端解析巨大 BED",
    "交付包解压后缓存到本机，二次打开直接复用（不重复上传）",
]
text(s, 0.85, 4.3, 11.9, 2.2, ["• " + b for b in bullets], size=12.5, color=INK, spacing=1.5)

# ---------------- slide 5: frontend ----------------
s = slide()
header(s, "04 · 前端", "三个文件，一个全局状态", "优点：零构建、打开即用；代价：单文件膨胀")
box(s, 0.65, 1.75, 3.85, 1.3, "index.html", ["页面骨架", "菜单 / 对话框 / 画布容器"], TEAL_L, TEAL, tsize=12, bsize=10)
box(s, 4.72, 1.75, 3.85, 1.3, "style.css", ["布局与主题", "工具条 / 轨道 / 弹窗"], TEAL_L, TEAL, tsize=12, bsize=10)
box(s, 8.8, 1.75, 3.9, 1.3, "app.js ≈ 240 KB", ["全部交互与绘制", "≈ 6300 行，单文件"], ORANGE_L, ORANGE, tsize=12, bsize=10)

arrow(s, 4.5, 2.4, 4.72, 2.4, ORANGE)
arrow(s, 8.57, 2.4, 8.8, 2.4, ORANGE)

text(s, 0.65, 3.45, 12.0, 0.35, "app.js 内部分层（事实上是分块的）", size=13, color=TEAL, bold=True)
layers = [
    ("状态", "state 全局对象\n视图 / 选择 / 缓存"),
    ("取数", "api() + 各类 cache\n按需加载"),
    ("渲染", "overview / coverage / track\ncanvas 2D 绘制"),
    ("交互", "缩放 / 拖动 / 框选\n快捷键 / 菜单动作"),
]
x = 0.65
for t, b in layers:
    box(s, x, 3.9, 2.95, 1.15, t, b.split("\n"), GREY, GREY_LINE, tsize=12, bsize=9.5)
    x += 3.12
text(s, 0.65, 5.3, 12.0, 1.4,
     ["没有打包器、没有框架、没有 TypeScript：改完刷新即生效，这是它能快速迭代到今天的原因。",
      "但所有逻辑共用一个作用域，任何一处改动都可能影响其他面板——这也是最近 UI 反复出问题的根源。"],
     size=12.5, color=MUTED, spacing=1.5)

# ---------------- slide 6: backend ----------------
s = slide()
header(s, "05 · 后端", "模块边界相对清楚", "API 层薄，领域逻辑在独立模块里")
rows = [
    ("api.py", "FastAPI 路由、静态资源、参数校验"),
    ("project.py", "工程清单、染色体长度、路径解析"),
    ("pipeline.py", "流水线编排：比对 → 覆盖 → QC"),
    ("qc_tools.py", "QUAST / Merqury / BUSCO / CRAQ / SyRI 封装"),
    ("binpack.py", "多分辨率覆盖分箱（大基因组性能关键）"),
    ("readpack.py", "reads 压缩包，供前端按区间读取"),
    ("align_genomes.py", "基因组间比对块（真实映射的基础）"),
    ("cli.py", "命令行入口、桌面启动、打包/报告"),
]
y = 1.65
for i, (m, d) in enumerate(rows):
    fill = TEAL_L if i % 2 == 0 else GREY
    box(s, 0.65, y, 2.75, 0.55, m, "", fill, GREY_LINE, tsize=10.5)
    text(s, 3.55, y + 0.12, 9.0, 0.4, d, size=11.5, color=INK)
    y += 0.62
text(s, 0.65, 6.75, 12.0, 0.4, "后端是本项目最健康的部分：每个文件职责单一，可以单独测试和替换。", size=11.5, color=MUTED)

# ---------------- slide 7: data contract ----------------
s = slide()
header(s, "06 · 数据契约", "交付包里到底有什么", "前端只认这些文件，服务器只产出这些文件")
box(s, 0.65, 1.8, 3.7, 1.25, "project.json", ["工程名、染色体、轨道清单", "默认视图参数"], ORANGE_L, ORANGE, tsize=11, bsize=9)
box(s, 4.55, 1.8, 3.7, 1.25, "qc.json", ["N50 / QV / BUSCO / 覆盖", "各检测项结果"], ORANGE_L, ORANGE, tsize=11, bsize=9)
box(s, 8.45, 1.8, 4.25, 1.25, "tracks/*.bed", ["共线、Gap、CRAQ、SyRI", "零/低覆盖区段"], ORANGE_L, ORANGE, tsize=11, bsize=9)
box(s, 0.65, 3.3, 5.9, 1.25, "bins/", ["多分辨率覆盖分箱", "前端画峰图用"], GREY, GREY_LINE, tsize=11, bsize=9)
box(s, 6.7, 3.3, 6.0, 1.25, "reads/（read pack）", ["按区间取 reads", "密度模式 / 条带模式的数据源"], GREY, GREY_LINE, tsize=11, bsize=9)
text(s, 0.65, 4.9, 12.0, 1.6,
     ["这个契约是整个系统解耦的关键：",
      "• 服务器不知道前端长什么样；前端不知道工具怎么跑。",
      "• 只要 zip 里文件不变，两边可以独立升级。",
      "• 也是「离线可复现」的基础：同一个 zip 任何人打开看到的都一样。"],
     size=12.5, color=INK, spacing=1.45)

# ---------------- slide 8: deployment ----------------
s = slide()
header(s, "07 · 交付", "怎么发布和维护", "一条本地 exe 线，一条服务器环境线")
box(s, 0.65, 1.8, 5.9, 1.5, "本地：PyInstaller（onedir）",
    ["dist/AsmLens/AsmLens.exe + _internal/", "版本快照、回滚、GitHub 源码"], TEAL_L, TEAL, tsize=12, bsize=10)
box(s, 6.75, 1.8, 5.9, 1.5, "服务器：conda 环境",
    ["asmlens_full / syri_full / quartet_full", "Slurm 作业脚本（HPC-HT 分区）"], ORANGE_L, ORANGE, tsize=12, bsize=10)
text(s, 0.65, 3.65, 12.0, 0.35, "当前节奏", size=13, color=TEAL, bold=True)
text(s, 0.85, 4.05, 11.9, 1.6,
     ["• 小步改 UI → 本地打包 → 自测 → 版本号递增（1.0.x）",
      "• 稳定版本打 tag 推 GitHub，交付包单独发给合作者",
      "• 服务器环境一次装好，流程更新只改源码不动环境"],
     size=12.5, color=INK, spacing=1.5)

# ---------------- slide 9: honest assessment ----------------
s = slide()
header(s, "08 · 评估", "诚实地说：整体不乱，前端是债", "后端模块化良好；前端是单文件巨石")
box(s, 0.65, 1.8, 5.9, 2.55, "做得好的",
    ["✔ 边界清楚：桌面壳 / API / 流水线 / 数据契约",
     "✔ 后端一文件一职责，可单独测试",
     "✔ 数据分层按需加载，扛得住大基因组",
     "✔ 离线交付包，可复现、可归档",
     "✔ 无构建链，改完即用"], TEAL_L, TEAL, tsize=13, bsize=10.5)
box(s, 6.75, 1.8, 5.9, 2.55, "明显的债",
    ["✘ app.js 6300 行单文件，全局 state",
     "✘ 没有构建/类型/组件化，改 A 崩 B",
     "✘ UI 回归靠人眼，缺自动化测试",
     "✘ 桌面壳与网页耦合在 cli.py 里",
     "✘ 文档与代码不同步（版本号多处维护）"], ORANGE_L, ORANGE, tsize=13, bsize=10.5)
text(s, 0.65, 4.55, 12.0, 0.35, "结论", size=13, color=TEAL, bold=True)
text(s, 0.85, 4.95, 11.9, 1.8,
     ["这不是「架构混乱」，而是「一个能跑的原型长成了产品」的典型状态。",
      "真正的风险不在后端，而在前端：任何新功能都在同一片代码里叠加，边际成本越来越高。"],
     size=15, color=INK, spacing=1.5)

# ---------------- slide 10: roadmap ----------------
s = slide()
header(s, "09 · 演进", "接下来怎么走", "不推倒重来，先把边界划出来")
phases = [
    ("现在 1.x", ["冻结功能，只修 bug", "保证论文/交付可用"], TEAL_L, TEAL),
    ("第一步", ["抽 api client 与渲染模块", "把 app.js 拆成 4–6 个文件"], GREY, GREY_LINE),
    ("第二步", ["引入构建（vite/esbuild）", "版本号单一来源"], GREY, GREY_LINE),
    ("2.0", ["状态中心 + 面板组件", "桌面壳与网页解耦"], ORANGE_L, ORANGE),
]
x = 0.65
for t, items, fill, line in phases:
    box(s, x, 1.85, 2.95, 2.2, t, items, fill, line, tsize=13, bsize=10)
    x += 3.12
text(s, 0.65, 4.45, 12.0, 0.35, "原则", size=13, color=TEAL, bold=True)
text(s, 0.85, 4.85, 11.9, 1.7,
     ["1. 不为了「好看」重写：每次只搬一个模块，搬完能对比行为。",
      "2. 先加测试再动结构：至少覆盖「打开工程 → 画概览 → 切区间」这条主链路。",
      "3. 版本与交付解耦：代码可以快，交付包必须可复现。"],
     size=12.5, color=INK, spacing=1.5)

out = r"D:\cursor_workspace\AsmLens\docs\AsmLens架构解读_1.0.8.pptx"
prs.save(out)
print("saved", out, "slides", len(prs.slides))
