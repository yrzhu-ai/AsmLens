# AsmLens Agent Protocol v1

面向“会执行命令的智能体”的字段级契约。人类使用方式见 [`README.md`](../README.md)，
操作手册见 [`AGENTS.md`](../AGENTS.md)。

- **入口**：`asmlens agent <command>` 与 `asmlens report`
- **传输**：stdout 输出**恰好一个 JSON 对象**；日志写文件；stderr 只放人类提示
- **编码**：stdout 固定 **UTF-8**（即使中文 Windows 的默认管道编码是 GBK）
- **退出码**：`0` = `ok: true`；`2` = `ok: false`（读 `error`）
- **协议版本**：`spec_version = 1`（`agent describe` 里返回）

---

## 1. 命令一览

| 命令 | 是否耗算力 | 作用 |
|---|---|---|
| `asmlens agent describe [--no-versions]` | 否 | 能力清单、spec 字段、QC 步骤、工具可用性、约束 |
| `asmlens agent scan [--root DIR]... [--depth N] [--max-files N]` | 否（只 stat） | 找 FASTA / reads / BAM / CRAQ / QV / 已有工程 |
| `asmlens agent ssh-check` | 否 | 检查本机 SSH 公钥与 config，打印配置命令（**不读私钥**） |
| `asmlens agent plan --spec SPEC` | 否 | 校验路径与参数、解析 QC 计划、给出等价 CLI |
| `asmlens agent run --spec SPEC [--background]` | **是** | 执行流水线；写 `OUT/agent_job.json` |
| `asmlens agent status --out OUT` | 否 | 轮询状态、耗时、错误、日志尾部 |
| `asmlens agent bundle --out OUT` | 否（要算 sha256） | 最新交付包路径 / 大小 / sha256 |
| `asmlens report -p PROJECT [-o DIR] [--lang zh\|en\|both] [--no-docx]` | 否 | 论文用统计报告 |

---

## 2. spec 文件

`agent plan` / `agent run` 只接受 JSON 文件（`--spec path`）。字段：

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `query` | string | — | **必填**，组装 FASTA |
| `ref` | string\|null | null | 参考 FASTA；没有则不跑 SyRI/归因 |
| `reads.hifi` / `.clr` / `.ont` / `.illumina` | string[] | [] | 原始读段（fq/fq.gz） |
| `bam.query` | string[] | [] | 已比对到组装的 BAM（可多个，自动 merge） |
| `bam.ref` | string[] | [] | 已比对到参考的 BAM |
| `craq_dir` | string\|null | null | 已有 CRAQ 的 `runAQI_out`；给了就**不再运行** CRAQ |
| `qv_bed` / `qv_tsv` | string\|null | null | 已有低 QV BED / 窗口 QV 表 |
| `out` | string | `asmlens_out` | **必填（建议）**，输出目录；同目录只能有一个运行中的 job |
| `threads` | int | 8 | 线程数（1–256） |
| `name` | string | `AsmLens run` | 工程显示名（进 `project.json` / 报告标题） |
| `qc` | string\|null | null | 逗号分隔的检测组；`null` = 默认七组；`all` / `none` 也可 |
| `skip` | string | `""` | 跳过的步骤或组：`quast,busco,merqury,craq,syri,telomere,centromere,repeat,coverage` |
| `repeat` | bool | false | 是否跑 EDTA（慢） |
| `busco_lineage` | string | `embryophyta_odb10` | BUSCO 谱系 |
| `merqury_k` | int | 21 | Merqury k-mer |
| `clade` | enum | `plant` | `plant\|animal\|other`，决定端粒重复基序 |
| `repeat_species` | string | `others` | EDTA `--species` |
| `align_mode` | enum\|null | null | `minimap2\|nucmer\|null`（null 时：有 ref 且 syri 可用 → nucmer） |
| `min_length` | int | 100 | 问题区间最短长度 |
| `low_max_depth` | int | 5 | 低覆盖深度阈值 |
| `depth_window` | int | 1000 | 覆盖 bedGraph 窗口 |
| `mapq` | int | 20 | 比对质量过滤 |
| `max_qv` | float | 30.0 | `qv_tsv` 的 QV 截断 |
| `keep_bam` | bool | false | 保留中间 BAM |
| `map_reads_to_ref` | bool | true | 是否把 reads 也比对到参考 |

未知字段会被忽略并出现在 `warnings` 里；路径会被解析为绝对路径后再执行（后台子进程
的工作目录不同，这一点很重要）。

**最小合法 spec**

```json
{"query": "/data/asm.fa", "reads": {"hifi": ["/data/hifi.fq.gz"]}, "out": "/data/out1"}
```

---

## 3. 各命令的输出

### 3.1 `agent describe`

```json
{
  "ok": true,
  "name": "AsmLens",
  "version": "1.0.0",
  "protocol": {"spec_version": 1, "transport": "stdout: one JSON object; logs: files under OUT/logs",
                "exit_code": "0 = ok, 2 = not ok (see .error)"},
  "commands": {"describe": "...", "scan": "...", "run": "...", "...": "..."},
  "spec_schema": {"query": "path (required) assembly FASTA", "...": "..."},
  "qc_groups": {"coverage": ["coverage"], "contiguity": ["quast"], "...": []},
  "default_groups": "coverage,contiguity,completeness,accuracy,error,synteny,centromere",
  "steps": [{"step": "quast", "group": "contiguity", "label": "连续性统计（QUAST）",
             "cost": "medium", "tool": "/opt/conda/bin/quast.py", "tool_found": true,
             "default_on": true}],
  "tools": {"quast": "/opt/conda/bin/quast.py", "busco": null, "...": null},
  "tool_versions": {"quast": "QUAST v5.3.0", "...": null},
  "outputs": {"project": "OUT/project", "bundle": "OUT/asmlens_bundle_*.zip", "...": "..."},
  "guards": ["never pass passwords or private keys in a spec or chat message", "..."]
}
```

### 3.2 `agent scan`

```json
{
  "ok": true,
  "roots": ["/data"],
  "depth": 3,
  "truncated": false,
  "counts": {"fasta": 12, "reads": 30, "bam": 6, "craq_dirs": 1, "qv": 2, "projects": 0},
  "data": {
    "fasta": [{"path": "/data/asm.fa", "size_mb": 520.1, "modified": "2026-11-01T09:12:00",
               "hint": "likely_assembly"}],
    "reads": [{"path": "/data/hifi.fq.gz", "size_mb": 18000.0, "modified": "..."}],
    "bam":   [{"path": "/data/asm.sorted.bam", "size_mb": 400.2, "indexed": true}],
    "craq_dirs": [{"path": "/data/CRAQ/runAQI_out"}],
    "qv":    [{"path": "/data/merqury/asm.qv", "size_mb": 0.01}],
    "projects": [{"path": "/data/old/project", "name": "old run"}]
  },
  "disk": {"/data": {"free_gb": 900.0, "total_gb": 2000.0}},
  "tools": {"quast": "...", "syri": null, "...": null},
  "next": "让用户从 fasta 里指定 query / ref，..."
}
```

- `hint` 只是文件名猜测，**不是结论**；
- `truncated: true` 表示触到 `--max-files` / 内部目录上限，建议缩小 `--root` 或加 `--depth`；
- 同一棵 CRAQ 目录树只保留**最深**的一层（`runAQI_out` 优先于它的父目录），避免同一份结果出现两个入口。

### 3.3 `agent ssh-check`

```json
{
  "ok": true,
  "ssh_installed": true,
  "ssh_keygen_installed": true,
  "public_keys": ["C:\\Users\\me\\.ssh\\asmlens_ed25519.pub"],
  "ssh_config_present": true,
  "first_public_key": "ssh-ed25519 AAAAC3Nza... asmlens",
  "how_to_setup": ["# 1) 在本机生成专用密钥 ...", "ssh-keygen -t ed25519 ...", "..."],
  "rules": ["永远不要把私钥内容、密码、token 放进 spec 或聊天消息", "..."]
}
```

### 3.4 `agent plan`

```json
{
  "ok": true,
  "spec": {"query": "/data/asm.fa", "out": "/data/out1", "...": "..."},
  "issues": [],
  "warnings": ["threads > 256，可能超过机器核数"],
  "plan": {
    "groups": ["coverage", "contiguity", "completeness", "accuracy", "error", "synteny", "centromere"],
    "enabled_steps": ["coverage", "quast", "busco", "syri", "telomere", "centromere"],
    "missing_tools": ["merqury", "craq"],
    "slow_steps": ["syri", "centromere"],
    "rows": [{"step": "syri", "group": "synteny", "label": "结构变异（SyRI）",
              "cost": "slow", "tool": "/opt/conda/bin/syri", "enabled": true}],
    "will_run": ["..."], "will_skip": ["..."], "disabled": ["..."]
  },
  "equivalent_command": "asmlens -q /data/asm.fa -ref /data/ref.fa ...",
  "next": "确认后调用 asmlens agent run --spec <file>"
}
```

失败时（`ok: false`）一定带 `error`，并尽量带 `issues`：

```json
{"ok": false, "error": "spec 校验失败",
 "issues": [{"field": "reads.hifi", "message": "文件不存在: /data/hifi.fq.gz"}]}
```

特例：`field = "tools.coverage"` 表示**服务器没有 samtools**。覆盖统计是流水线的必需步骤，
`skip` 不能绕过它，必须先安装再重试。

### 3.5 `agent run`（前台）

```json
{"ok": true, "job_file": "/data/out1/agent_job.json",
 "job": {"state": "done", "pid": 12345, "started_at": "...", "finished_at": "...",
         "artifacts": {"bundle": {"path": ".../asmlens_bundle_20261114_112233.zip",
                                  "size_mb": 210.5, "sha256": "…", "modified": "..."},
                       "project": "/data/out1/project", "qc_json": "/data/out1/project/qc.json"}}}
```

### 3.6 `agent run --background`

```json
{"ok": true, "job_file": "/data/out1/agent_job.json", "pid": 23456,
 "log": "/data/out1/logs/agent_run.log", "state": "running",
 "next": "轮询 asmlens agent status --out /data/out1"}
```

限制：需要 Python 环境（服务器端）。桌面 exe（frozen）会直接返回错误。

### 3.7 `agent status`

```json
{
  "ok": true,
  "out": "/data/out1",
  "state": "running",
  "stale": false,
  "elapsed_seconds": 1834.2,
  "started_at": "2026-11-14T11:22:33",
  "finished_at": null,
  "error": null,
  "artifacts": null,
  "current_artifacts": null,
  "log_tail": ["[run] depth on query ...", "[qc] steps : coverage,quast,busco"],
  "next": "继续轮询（建议 30–60 秒一次）"
}
```

`state=done` 时 `artifacts` / `current_artifacts` 有值；`state=failed` 时 `error` 有值。
`stale=true`（running 超过 6 小时）只是提醒，不代表进程已死。

### 3.8 `agent bundle`

```json
{
  "ok": true,
  "out": "/data/out1",
  "project": "/data/out1/project",
  "qc_json": "/data/out1/project/qc.json",
  "bundle": {"path": "/data/out1/asmlens_bundle_20261114_112233.zip",
             "size_mb": 210.5, "sha256": "9f2c…", "modified": "2026-11-14T12:01:02"},
  "next": "用 scp/rsync 把 bundle.path 下载到本地，然后在桌面端点『文件 → 打开交付包』"
}
```

---

## 4. job 生命周期

```
plan(ok) ──run──▶ running ──成功──▶ done      (artifacts 可下载)
                     │
                     └──异常──▶ failed     (error + logs/)
```

- 状态写入 `OUT/agent_job.json`（原子替换：先写 `.tmp` 再 rename）；
- 前台运行由调用方阻塞等待；后台运行由父进程立刻返回 `pid`；
- `--background` 会把**绝对化后**的 spec 落到 `OUT/agent_spec.json`，子进程日志追加到
  `OUT/logs/agent_run.log`；
- 同一 `OUT` 若已有 `state=running` 的 job，`run` 直接拒绝（避免并发写同一工程）。

---

## 5. 安全模型

| 关注点 | 做法 |
|---|---|
| 认证 | 只依赖用户本机 OpenSSH 配置（`~/.ssh/config`、ssh-agent）；协议层不接触凭据 |
| 私钥 | 任何命令都不读取、不打印、不传输私钥内容；`ssh-check` 只列公钥路径与公钥串 |
| 密码 | 不支持，也不建议用 `sshpass`；首次装公钥由用户亲手执行一次 |
| 破坏性操作 | 没有 delete 类命令；`run` 不覆盖运行中的 job；`report` 只写自己的输出目录 |
| 数据外传 | 只有用户显式执行的 `scp`/`rsync`；Agent 不应自行上传到第三方 |
| 报告数字 | 全部来自 `project/` 与 `qc.json`；缺失项在 `qc.json.steps[].status=skipped/failed` 里可追溯 |

---

## 6. 版本与兼容

- `spec_version = 1`：新增字段向后兼容（未知字段仅告警）；删除/改名字段需升版本。
- `qc.json` 的 `schema = 1`；前端只读已知分节，未知分节忽略。
- `report` 的输出文件名固定（`report.md` / `report.html` / `report.docx` /
  `tables/tableN_*.csv` / `methods_zh.txt` / `methods_en.txt`），便于脚本化打包。

---

## 7. 已知限制 / 后续

| 限制 | 说明 |
|---|---|
| 无 HTTP 版协议 | 目前只走 CLI + SSH；`/api/agent/capabilities` 只提供能力清单，执行仍需命令行（下一阶段可加本地 bridge） |
| 无聊天界面 | 任意支持工具调用的 agent 都能用本协议；桌面内置对话窗尚未实现 |
| `scan` 有预算上限 | 默认 20 000 文件 / 4 000 目录；大文件系统请缩小 `--root` |
| 后台模式依赖 Python | `--background` 用 `sys.executable -m asmlens`；frozen exe 不支持 |
| 报告语言 | 中英文方法段由模板生成，未接翻译 API |

---

## 8. 自检

仓库自带一组只用标准库的回归测试（不依赖外部软件、不联网）：

```bash
python -m unittest discover -s tests -v
```

覆盖：QUAST / BUSCO / Merqury / quarTeT / EDTA 输出解析、spec 校验与路径绝对化、
`scan` 分类与 CRAQ 去重、`plan` 在缺 samtools 时的阻断、`report` 表格/方法段/CSV BOM。
