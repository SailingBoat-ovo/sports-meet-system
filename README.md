# 校运会积分系统 v2.1（源码）

> **改版说明**：本仓库 fork 自 [boy106/sports-meet-system](https://github.com/boy106/sports-meet-system)（同和中学 2026届二班 制作），
> 在其开源版 v1.9.10 基础上改为通用版 v2.0 并升级到 **v2.1**。原作者署名与 MIT 许可保留不变，改动见 [`更新说明_v2.0.txt`](更新说明_v2.0.txt) 和 [`更新说明_v2.1.txt`](更新说明_v2.1.txt)。
> v2.1 新增：**全校长期使用（导入时间自动推算学生毕业届别 / 跨届同名不冲突 / 旧数据补算）** 与 **多存档管理（多学校 / 多校区 / 测试隔离 / 热切换无需重启 / 旧数据无损迁移）**。
>
> *A generic, fully offline school sports-meet scoring system (Rust backend + single-page UI). Fork of boy106/sports-meet-system. Click **EN** in the top bar for English.*

Rust 单文件后端 + 内嵌单页前端（`web/index.html` 通过 `include_str!` 编进 exe）。
**完全离线**：不联网、无授权、无数据库，数据存为 `data/sports_meet.json`。

## 功能一览

| 功能 | 说明 |
|---|---|
| 拖入导入 | 把 xlsx / csv 拖进浏览器任何位置 → `POST /api/import/auto` 自动识别「成绩表 / 报名表 / 学生名单」→ 预览（`dry_run`）→ 确认写入 |
| 学校成绩公布表 | 一本多 sheet、一个 sheet 上下多块（`组别：/项目：` 抬头）都能解析；重复行合并并报告 `duplicates`；性别校验 |
| 报名状态 | 学生列表带 `events`，前端筛选已报名 / 未报名、导出 CSV；导入结果带 `students_registered / students_unregistered` |
| 自动计分 | 导入成绩、`/api/results/bulk` 保存后自动 `compute`；`POST /api/compute/all` 一键重算 |
| 成绩公布表 | `GET /api/publish`（JSON，用于预览 / PNG / 打印）、`GET /api/export/publish`（xlsx，A4 版式） |
| PNG / 打印 | 前端 canvas 本地绘制 PNG；打印走 `#print-area` + `window.print()`（Windows 打印服务） |
| 团体总分表 | `GET /api/summary/total`、`/api/export/total_table`（项目 × 班级矩阵） |
| 局域网共享 | `--lan` 或 config `"lan": true` 监听 0.0.0.0；`/api/meta` 返回 `lan_urls` |
| 首次设置 / 12 年级 | 新库 `setup_done=false`，前端弹出设置（学校名称 + 多选年级）→ `POST /api/setup`；年级写法由 `core::grade::normalize` 归一（八年级→初二、高中一年级→高一、小学三年级→三年级）；旧数据文件视为已设置 |
| 年级选项卡 / 批量删除 | 成绩录入页按年级分页；`POST /api/results/remove {event_id, student_ids, teams}` 退报并删成绩，一步撤销 |
| 使用教程 | 前端 `#help` 页（F1），含局域网部署、防火墙、Linux、备份、FAQ |
| 实时大屏 | 固定比例舞台（16:9 / 16:10 / 4:3 / 21:9 / 9:16），离屏测量 → 按栏装箱 → 自动翻页或缩小字号；显示内容可选，设置存浏览器 |
| 英文显示 | `web/i18n_en.js`（同样内嵌）：顶栏 EN / 中 切换或 `?lang=en`；MutationObserver 翻译屏幕文字与 placeholder/title，词典 + 数据规则（年级、班级、项目名）+ 带 `{s}` 的句式；数据、导出、打印保持中文 |
| 毕业届别追踪（v2.1） | 导入或添加学生自动记录 `imported_at` 并按学年历推算 `grad_year`（9 月开学、次年 6 月毕业、7 月起算已毕业）；支持按在读/已毕业和届别筛选、跨届同名不冲突、旧数据补算（`POST /api/students/backfill_grad`）与单人修改 |
| 多存档管理（v2.1） | `data/` 自动整理为 `archives.json` + `logs/` + `audit/` + `archives/<id>/`（含独立 `backups/`）；支持新建空白、复制测试副本、网页热切换无需重启、回收站防误删及 `--archive` 启动参数；旧版 `data/sports_meet.json` 自动无损迁移 |

计分口径（与学校《得分表》一致）：7-5-4-3-2-1；集体项目 ×2；破纪录 +7（显示 `7+7`）；并列同分顺延；按年级、按性别分开排名。

## 构建

> **改 bat 注意**：`dist/windows/*.bat`、`installer/*.bat` 必须是 **GBK 编码 + CRLF 换行**，第二行 `chcp 936 >nul`。
> 存成 UTF-8 或 LF 时 cmd 会把中文注释当命令执行，双击「闪退」。`tests/dist_files.rs` 会检查这一点。

```powershell
# Windows（stable-x86_64-pc-windows-gnu 或 msvc 均可）
cargo build --release
cargo test
```

> 路径含中文时，mingw 的 ld 可能链接失败：把 `CARGO_TARGET_DIR` 设到纯英文路径即可，例如
> `$env:CARGO_TARGET_DIR="C:\build\sports-meet"`。

Linux（x86_64，静态 musl 最省事）：

```sh
rustup target add x86_64-unknown-linux-musl
cargo build --release --target x86_64-unknown-linux-musl
```

在 Windows 上也能直接交叉编译（不需要 gcc / zig / WSL）：`.cargo/config.toml` 已把 musl 目标的链接器设为
Rust 自带的 `rust-lld`，并开启 `link-self-contained`，musl 的 libc 随 `rustup target add` 一起下载。
产物是静态 PIE（无 `INTERP`、无 `DT_NEEDED`），任何 x86_64 Linux 发行版都能直接运行。

> 发行 zip 里已给 `linux/sports-meet` 和 `*.sh` 设好 755 权限。若权限丢了（例如在 Windows 上重新压缩过），
> 运行 `chmod +x sports-meet *.sh`，或直接 `sh start.sh`（脚本会自动补上 exe 的权限）。

依赖只有 `rust_xlsxwriter` 与 `zip`（见 `Cargo.toml`），HTTP / JSON / xlsx 读取均为自写。

## 运行参数

```
sports-meet [选项]
  --port 8765          服务端口
  --dir data           数据目录
  --lan                对局域网开放（监听 0.0.0.0）
  --local              只允许本机（覆盖 config 里的 lan）
  --password 口令      管理口令（局域网模式强烈建议）
  --no-browser         启动后不自动打开浏览器
  --ignore-lock        跳过数据目录锁（排障用）
  --gen-config [文件]  生成 config.json 模板
  --keep-cwd           不把工作目录切到 exe 所在目录
  --version / --help
```

程序启动时自动读取 exe 旁边的 `config.json`（键：`port dir web log_level undo_keep password lan open_browser`），命令行参数优先。

## 目录

```
src/main.rs            启动、配置、局域网地址打印、自动打开浏览器
src/core/api.rs        全部业务 API 与路由（import_auto / publish / compute_all / diag …）
src/core/scoresheet.rs 学校《成绩公布表》解析（多块、抬头识别、班级写法）
src/core/ai_table.rs   「项目/班级/姓名/成绩」四列表格解析（粘贴导入，纯本地，与 AI 无关）
src/core/baoming.rs    名单 / 报名表解析（打 √ 的项目列）
src/core/publish.rs    成绩公布表（JSON + xlsx）
src/core/summary.rs    团体总分表
src/core/store.rs      JSON 存储（原子写、损坏文件留档）
web/index.html         前端（单文件）
web/i18n_en.js         英文显示层（词典 + 英文使用教程；中文模式下不生效）
dist/windows, dist/linux  发行包里的启动脚本与 config.json 模板
tests/integration.rs   起进程的 HTTP 集成测试（全部带 --no-browser）
tests/real_files.rs    用上一级目录里学校真实文件做端到端回归（文件不在时自动跳过）
```

## 发行包结构

```
校运会积分系统_v2.0.0/
  sports-meet.exe  启动.bat  局域网共享启动.bat  放行防火墙端口（管理员运行）.bat
  config.json  使用说明.txt  更新说明_v2.0.txt  installer/
  linux/  sports-meet  start.sh  start-lan.sh  config.json  sports-meet.service
```

v2.0 改动详见 `更新说明_v2.0.txt`。`docs/` 下 01–17 为历史文档，其中涉及授权、开发者模式、加密、AI 的内容已不再适用。
