# AGENTS.md — AsmLens 智能体操作手册

> 给任何具备“执行命令 + 读写文件”能力的智能体（Claude / Cursor / DSH / 自建 agent）看。
> 目标：用户只说需求，你负责在**服务器**上找数据、跑检测，在**本地 Windows** 上打开
> 图形界面、验证结果、交付报告。全程不需要用户进命令行。

---

## 0. 先理解两台机器

| | 本地（用户的 Windows） | 服务器（Linux，算力所在） |
|---|---|---|
| 有什么 | 桌面版 AsmLens（exe，图形界面）、浏览器、`ssh` 客户端 | conda 环境、`asmlens` 命令、测序数据、比对/检测软件 |
| 你在这做什么 | 下载交付包、打开 GUI、导出图片、生成/查看报告 | 扫描数据、跑流水线、产出交付包与 `qc.json` |
| 谁认证 | 用户自己的 OpenSSH（密钥在 `~/.ssh`） | 无需额外账号体系 |

**所有远程命令都形如** `ssh <host-alias> "<command>"`；`<host-alias>` 来自用户的
`~/.ssh/config`（例如 `asmlens-server`）。不要把 IP/用户名硬编码进脚本。

---

## 1. 硬性规则（违反即失败）

1. **永不索取或传递**密码、私钥内容、token、`authorized_keys` 内容。认证只走用户本机
   已配置好的 SSH 密钥。需要建密钥时，让用户自己执行 `asmlens agent ssh-check` 打印的命令。
2. **不要 `sshpass` / 明文密码**，也不要建议用户把密码贴进聊天。
3. 启动任何 `cost=slow` 的步骤（CRAQ / SyRI / 着丝粒 / EDTA）前，**先向用户确认**，
   并说明预计耗时。
4. **不要删除/覆盖**已有的输出目录或交付包；新任务用新的 `out`。
5. 同一 `OUT` 同时只能有一个 job（`agent run` 会拒绝）。
6. 所有命令的 stdout 是**一个 JSON 对象**，日志在文件里；不要靠解析人类输出。
7. 报告里的数字必须来自 `qc.json` / `project/` 里的文件，**不要估算或编造**；
   缺失的项要写明“未运行”。

---

## 2. 标准流程（照着做）

### 步骤 0 · 确认环境

```bash
ssh asmlens-server "asmlens --version && python -c 'import sys;print(sys.version)'"
```

如果是仓库 checkout（而不是 pip 安装），先跑一次自检（只用标准库，无需外部软件）：

```bash
cd /path/to/AsmLens && python -m unittest discover -s tests -v
```

本地若没有密钥，先让用户执行：

```bash
asmlens agent ssh-check          # 本机执行；只打印公钥与命令，从不读私钥
```

它返回 `how_to_setup` 里 4 条命令（生成密钥 → 装公钥 → 写 config → 验证）。等用户确认
`ssh asmlens-server "hostname"` 能免密登录后再继续。

### 步骤 1 · 找数据（服务器）

```bash
ssh asmlens-server "asmlens agent scan --root /data --root /home/USER --depth 3"
```

返回：

```json
{"ok": true, "counts": {"fasta": 12, "reads": 30, "bam": 6, "craq_dirs": 1, "qv": 2, "projects": 0},
 "data": {"fasta": [{"path": "/data/asm.fa", "size_mb": 520.1, "hint": "likely_assembly"}],
          "reads": [{"path": "/data/hifi.fq.gz", "size_mb": 18000.0}], "...": []},
 "tools": {"quast": "/opt/conda/bin/quast.py", "busco": null, "...": null},
 "disk": {"/data": {"free_gb": 900.0, "total_gb": 2000.0}}}
```

`hint` 只是猜测（`likely_assembly` / `likely_reference`），**必须让用户确认**。

### 步骤 2 · 问清楚 3 件事

| 问题 | 用途 |
|---|---|
| 哪个 FASTA 是待评估组装、哪个是参考？ | `query` / `ref` |
| 有哪些测序数据（HiFi / ONT / CLR / Illumina / 已有 BAM）？ | 覆盖、Merqury、CRAQ |
| 要跑哪些检测？有没有已经跑好的 CRAQ / QV 结果？ | `qc` / `skip` / `craq_dir` / `qv_*` |

用 `scan` 的结果 + 文件大小给用户选项，不要一次抛十个问题。

### 步骤 3 · 写 spec（本地或服务器均可）

```json
{
  "query": "/data/asm.fa",
  "ref": "/data/ref.fa",
  "reads": {"hifi": ["/data/hifi.fq.gz"], "clr": [], "ont": [], "illumina": []},
  "bam": {"query": [], "ref": []},
  "craq_dir": null,
  "out": "/data/asmlens_out_20261114",
  "threads": 32,
  "name": "Triticum assembly QC",
  "qc": null,
  "skip": "",
  "repeat": false,
  "busco_lineage": "embryophyta_odb10",
  "merqury_k": 21,
  "clade": "plant"
}
```

- `qc: null` = 默认七组（coverage / contiguity / completeness / accuracy / error / synteny / centromere）；
- `repeat: true` 才跑 EDTA（慢）；
- 路径必须是**服务器上的绝对路径**。

### 步骤 4 · 先 plan，再要授权

```bash
ssh asmlens-server "asmlens agent plan --spec /data/spec.json"
```

返回里重点看：

| 字段 | 含义 | 你要做什么 |
|---|---|---|
| `ok` | spec 是否合法 | `false` 时把 `issues` 原样转述给用户，别自己猜路径 |
| `plan.will_run` | 真会跑的步骤 | 告诉用户“要跑这 7 项” |
| `plan.will_skip` | 缺工具的步骤 | 告诉用户“缺 busco，这步会跳过” |
| `plan.slow_steps` | 慢步骤 | **必须**先问用户是否接受 |
| `equivalent_command` | 等价的 CLI | 用户想看“到底跑什么”时给他 |

### 步骤 5 · 运行

```bash
ssh asmlens-server "asmlens agent run --spec /data/spec.json --background"
```

返回 `job_file` / `pid` / `state`。之后每 30–60 秒：

```bash
ssh asmlens-server "asmlens agent status --out /data/asmlens_out_20261114"
```

`state` 取值：`running` / `done` / `failed`。`failed` 时把 `error` 和 `log_tail` 给用户，
不要自己重跑；修好 spec/数据后再跑。`stale: true` 表示可能卡住，先查 `logs/agent_run.log`。

### 步骤 6 · 取交付包并打开

```bash
ssh asmlens-server "asmlens agent bundle --out /data/asmlens_out_20261114"
# 用返回的 bundle.path / size_mb / sha256 下载到本地
scp asmlens-server:/data/asmlens_out_20261114/asmlens_bundle_*.zip .
```

然后让用户：**双击桌面版 AsmLens → 文件 → 打开交付包** 选刚下载的 zip。
（桌面端也可以直接 `AsmLens.exe <zip 路径>`。）

### 步骤 7 · 生成论文用报告

优先在**服务器**生成（数据全在那边）：

```bash
ssh asmlens-server "asmlens report -p /data/asmlens_out_20261114/project \
  --lang both -o /data/asmlens_out_20261114/report"
```

产出：`report.md`、`report.html`、`report.docx`（装了 python-docx 时）、
`tables/table1..8*.csv`、`methods_zh.txt`、`methods_en.txt`。
把 `report.docx` 和 `tables/` 一起下载给用户即可直接放进论文。

如果本地已经打开了某个交付包（工程目录在本地），也可以本地跑：

```bash
asmlens report -p "C:\Users\<user>\AppData\Local\AsmLens\imports\<id>\extracted\..." --lang both
```

---

## 3. JSON 契约速查

| 命令 | 关键返回字段 |
|---|---|
| `agent describe` | `commands`、`spec_schema`、`steps[]`、`tools`、`tool_versions`、`guards` |
| `agent scan` | `counts`、`data.{fasta,reads,bam,craq_dirs,qv,projects}`、`tools`、`disk`、`truncated` |
| `agent ssh-check` | `public_keys`、`how_to_setup[]`、`rules[]` |
| `agent plan` | `ok`、`issues[]`、`warnings[]`、`plan.{groups,enabled_steps,missing_tools,slow_steps,rows}`、`equivalent_command` |
| `agent run` | `job_file`、`pid`、`state`、`next` |
| `agent status` | `state`、`stale`、`elapsed_seconds`、`error`、`artifacts`、`log_tail[]` |
| `agent bundle` | `bundle.{path,size_mb,sha256}`、`project`、`qc_json` |
| `report` | `files[]`、`tables[]`、`docx`、`docx_skipped_reason` |

退出码：`0` 成功；`2` 失败（读 `error`）。所有 `not ok` 的返回都带 `error` 字段。

完整字段说明见 [`docs/agent-protocol.md`](docs/agent-protocol.md)。

---

## 4. 常见异常怎么处理

| 现象 | 处理 |
|---|---|
| `plan.ok = false`，`issues` 说文件不存在 | 回到 `scan`，把候选列表给用户重选；**不要**猜路径 |
| `issues` 里 `field = tools.coverage` | 服务器没装 `samtools`（覆盖统计是必需步骤），先装再跑，不能靠 `skip` 绕过 |
| `will_skip` 里有步骤 | 告诉用户缺哪个软件 + 一行 conda 安装命令；或建议 `skip` 掉 |
| `run` 返回“已有正在运行的 job” | 让用户确认旧任务是否结束；换新 `out` 或等 `status` 变 `done` |
| `status.state = failed` | 给出 `error` + `log_tail`；常见是磁盘满 / 内存不足 / BAM 未排序 |
| `stale = true` | 查 `OUT/logs/agent_run.log` 最后 50 行；必要时让用户决定是否终止 |
| 需要重跑 | **新目录**，别覆盖旧 `OUT`（旧交付包可能已经发给合作者） |

---

## 5. 你可以替用户做的 / 不能做的

**能**

- 扫描目录、按扩展名与文件大小给建议；
- 写 spec、跑 plan、跑 run、轮询状态；
- 下载 zip、用 `AsmLens.exe <zip>` 打开；
- 生成并下载报告、把表格整理成清单；
- 用 `asmlens report` 的中英文方法段直接填进论文草稿。

**不能**

- 不能读/传私钥、密码、token；
- 不能替用户确认“这确实是参考基因组”这类生物学判断；
- 不能编造 QV / BUSCO / N50 等数字（只能引用 `qc.json`）；
- 不能自动删除服务器上的数据或旧交付包；
- 不能在没有用户同意时启动 CRAQ / SyRI / 着丝粒这类慢步骤。

---

## 6. 一段最短的对话示例

> 用户：帮我把 /data 里的小麦组装跑一下质量检测，参考也在 /data，HiFi 是 hifi.fq.gz。
>
> 智能体：
> 1. `ssh srv "asmlens agent scan --root /data --depth 2"` → 找到 `asm.fa`、`ref.fa`、`hifi.fq.gz`；
> 2. 确认：`asm.fa` 是组装、`ref.fa` 是参考、HiFi 用于覆盖/Merqury/CRAQ？
> 3. 写 spec → `agent plan` → 报告 7 项将运行，其中 CRAQ/SyRI/着丝粒为慢步骤；
> 4. 用户同意 → `agent run --background` → 每 45 秒 `agent status`；
> 5. `done` → `agent bundle` → `scp` 下载 → 让用户双击导入；
> 6. `asmlens report -p .../project --lang both` → 把 docx + csv 下载给用户。

---

## 7. 相关文档

- [`docs/agent-protocol.md`](docs/agent-protocol.md)：字段级契约、示例 JSON、安全模型
- [`docs/质量指标与软件对照.md`](docs/质量指标与软件对照.md)：每个检测项的含义与依赖
- [`README.md`](README.md)：人工使用方式
