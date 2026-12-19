//! 核心模块入口：JSON、HTTP、存储、模型、计分、领域 API、扩展总线、日志、
//! 审计哈希链、统一错误类型。
//!
//! 模块分层（依赖单向，无环）：
//! ```text
//!   log  ← 所有模块可用（仅依赖 store 的时间工具）
//!   json → 无依赖（自实现，v1.4 加嵌套深度上限）
//!   error → json（统一业务错误类型，v1.4 从 api.rs 抽出）
//!   envelope → error / json（v1.6.0 新增：统一响应信封 + 稳定错误码）
//!   ratelimit → 无依赖（v1.6.0 新增：滑动窗口限流，仅用标准库）
//!   audit → json / log / store（v1.5 新增：哈希链审计，仅依赖时间工具）
//!   http → api / error / json
//!   store → json / model / scoring
//!   model → json
//!   scoring → json / model / store
//!   ext  → http / json
//!   api  → 以上全部
//!   export → json / model / store / api
//!   smart → json / model / scoring / store（v1.5 新增：智能建议）
//! ```
//!
//! 注意：`log` 被 `store` 使用，而 `log` 又用 `store::now_string()` 取时间。
//! 为避免循环，`log` 对 `store` 的使用是**函数级**调用（Rust 允许同 crate
//! 内模块互相引用函数，不构成编译期循环依赖），且 `store` 对 `log` 的调用
//! （宏）是**运行时**展开，不产生类型级依赖。`audit` 同理。

pub mod api;
pub mod archive;
pub mod audit;
// v1.9.3 报名表文件解析（xlsx/csv → 导入 payload），只依赖 json/model/api。
pub mod baoming;
// v1.6.1 新增：数据目录独占锁，防"两个进程同写一份数据"静默覆盖
pub mod dirlock;
pub mod envelope;
pub mod error;
pub mod ext;
pub mod export;
pub mod http;
pub mod json;
pub mod log;
pub mod model;
pub mod grade;
pub mod ratelimit;
pub mod scoring;
// v1.9.8 成绩公布表解析（每项目一个 sheet → 批量成绩），只依赖 baoming/api。
pub mod scoresheet;
// 粘贴表格文本导入（Markdown / 制表符 / CSV → 中性行），只依赖 scoresheet/api。
pub mod ai_table;
// v1.9.10 团体总分表（项目 × 班级矩阵 → xlsx），依赖 model/store。
pub mod summary;
// v2.0 成绩公布表（预览 / PNG / 打印 / xlsx 共用一份数据）
pub mod publish;
pub mod smart;
pub mod store;
// v1.6.1 新增：Mutex 毒化自恢复。只依赖 std，可被任意模块引用而不引入环。
pub mod sync;
pub mod schedule;
pub mod schedule_api;
