//! 校运会积分系统（Rust 版）入口。
//!
//! 架构：核心（core）提供全部领域 API；扩展（extensions）通过
//! `Extension` trait 挂接路由与事件钩子。本文件只做组装与启动。
//!
//! v2.0：去掉了授权 / 激活密钥 / 完整性自校验 / 开发者模式 / 数据加密，
//! 程序完全离线可用；新增 `--lan` 局域网共享与启动后自动打开浏览器。

mod core;
mod extensions;

use crate::core::api::Core;
use crate::core::http::{serve, Router};
use crate::core::log::{self, LogLevel};
use crate::core::sync::LockExt;
use std::path::PathBuf;
use std::sync::Arc;

const VERSION: &str = concat!("v", env!("CARGO_PKG_VERSION"));

/// 配置文件结构（--config 指定，或程序旁的 config.json 自动读取；命令行参数优先）。
#[derive(Default)]
struct Config {
    port: Option<u16>,
    dir: Option<PathBuf>,
    web: Option<PathBuf>,
    log_level: Option<String>,
    undo_keep: Option<usize>,
    password: Option<String>,
    lan: Option<bool>,
    open_browser: Option<bool>,
}

fn load_config(path: &std::path::Path) -> Result<Config, String> {
    let text = std::fs::read_to_string(path)
        .map_err(|e| format!("无法读取配置文件 {}：{}", path.display(), e))?;
    let text = text.trim_start_matches('\u{feff}');
    let j = crate::core::json::Json::parse(text)
        .map_err(|e| format!("配置文件 JSON 解析失败：{}", e))?;
    Ok(Config {
        port: j.get("port").and_then(|v| v.as_i64()).map(|v| v as u16),
        dir: j.get_str("dir").map(PathBuf::from),
        web: j.get_str("web").map(PathBuf::from),
        log_level: j.get_str("log_level").map(|s| s.to_string()),
        undo_keep: j
            .get("undo_keep")
            .and_then(|v| v.as_i64())
            .map(|v| v.max(0) as usize),
        password: j.get_str("password").map(|s| s.to_string()),
        lan: j.get("lan").and_then(|v| v.as_bool()),
        open_browser: j.get("open_browser").and_then(|v| v.as_bool()),
    })
}

const DEFAULT_CONFIG: &str = r#"{
  "port": 8765,
  "dir": "data",
  "log_level": "INFO",
  "undo_keep": 10,
  "password": "",
  "lan": false,
  "open_browser": true
}
"#;

const USAGE: &str = "用法：sports-meet [选项]
  --port 8765          服务端口
  --lan                对局域网开放（其他电脑用 http://本机IP:端口 访问）
  --password 口令      设置管理口令（局域网模式强烈建议设置）
  --dir data           数据目录
  --archive 名称或ID   启动时打开指定学校存档（默认上次使用的存档）
  --no-browser         启动后不自动打开浏览器
  --config 文件        读取配置文件（默认读取程序旁的 config.json）
  --log-level INFO     日志级别 DEBUG/INFO/WARN/ERROR
  --undo-keep 10       撤销步数
  --ignore-lock        忽略数据目录锁（确认没有另一个实例在运行时使用）
  --gen-config [文件]  生成配置文件模板
  --version            显示版本";

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.iter().any(|a| a == "--version" || a == "-V") {
        println!("校运会积分系统 {}", VERSION);
        return;
    }
    if args.iter().any(|a| a == "--help" || a == "-h" || a == "/?") {
        println!("{}", USAGE);
        return;
    }
    if let Some(pos) = args.iter().position(|a| a == "--gen-config") {
        let out = args.get(pos + 1).cloned().unwrap_or_else(|| "config.json".into());
        match std::fs::write(&out, DEFAULT_CONFIG) {
            Ok(_) => println!("已生成配置文件模板：{}", out),
            Err(e) => {
                eprintln!("生成配置失败：{}", e);
                std::process::exit(1);
            }
        }
        return;
    }

    // 工作目录固定到程序所在目录：老师双击 exe 时当前目录不一定是程序目录，
    // 否则 data/ 会建到奇怪的地方，下次换个方式启动就"数据不见了"。
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()));
    if let Some(d) = exe_dir.as_ref() {
        if !args.iter().any(|a| a == "--keep-cwd") {
            let _ = std::env::set_current_dir(d);
        }
    }

    // 1) 配置文件为底层默认 → 2) 命令行参数覆盖
    let cfg_path = args
        .iter()
        .position(|a| a == "--config")
        .and_then(|p| args.get(p + 1))
        .map(PathBuf::from)
        .or_else(|| {
            let p = PathBuf::from("config.json");
            if p.exists() {
                Some(p)
            } else {
                None
            }
        });
    let cfg = cfg_path
        .map(|p| {
            load_config(&p).unwrap_or_else(|e| {
                eprintln!("{}", e);
                pause_and_exit(1);
            })
        })
        .unwrap_or_default();

    let mut port: u16 = cfg.port.unwrap_or(8765);
    let mut dir = cfg.dir.clone().unwrap_or_else(|| PathBuf::from("data"));
    let mut archive_arg: Option<String> = None;
    let mut web_dir = cfg.web.clone().unwrap_or_else(|| PathBuf::from("web"));
    let mut log_level_str = cfg.log_level.clone().unwrap_or_else(|| "INFO".into());
    let mut undo_keep = cfg.undo_keep.unwrap_or(10);
    let mut password = cfg.password.clone().unwrap_or_default();
    let mut lan = cfg.lan.unwrap_or(false);
    let mut open_browser = cfg.open_browser.unwrap_or(true);
    let mut ignore_lock = false;

    let mut i = 1;
    while i < args.len() {
        match args[i].as_str() {
            "--port" if i + 1 < args.len() => {
                match args[i + 1].parse::<u16>() {
                    Ok(p) if p > 0 => port = p,
                    _ => {
                        eprintln!("--port 需要 1~65535 的端口号，收到：{}", args[i + 1]);
                        pause_and_exit(2);
                    }
                }
                i += 1;
            }
            "--dir" if i + 1 < args.len() => {
                dir = PathBuf::from(&args[i + 1]);
                i += 1;
            }
            "--archive" if i + 1 < args.len() => {
                archive_arg = Some(args[i + 1].clone());
                i += 1;
            }
            "--web" if i + 1 < args.len() => {
                web_dir = PathBuf::from(&args[i + 1]);
                i += 1;
            }
            "--log-level" if i + 1 < args.len() => {
                log_level_str = args[i + 1].clone();
                i += 1;
            }
            "--undo-keep" if i + 1 < args.len() => {
                match args[i + 1].parse::<usize>() {
                    Ok(v) => undo_keep = v,
                    Err(_) => {
                        eprintln!("--undo-keep 需要非负整数，收到：{}", args[i + 1]);
                        pause_and_exit(2);
                    }
                }
                i += 1;
            }
            "--password" if i + 1 < args.len() => {
                password = args[i + 1].clone();
                i += 1;
            }
            "--lan" => lan = true,
            "--local" => lan = false,
            "--no-browser" => open_browser = false,
            "--ignore-lock" => ignore_lock = true,
            "--keep-cwd" => {}
            "--config" if i + 1 < args.len() => {
                i += 1;
            }
            other => {
                eprintln!("未知参数：{}\n{}", other, USAGE);
                pause_and_exit(2);
            }
        }
        i += 1;
    }

    // 数据目录独占锁：必须在读数据之前拿到，防止两个实例同写一份数据。
    let _dir_lock = match acquire_data_lock(&dir, ignore_lock) {
        Some(l) => l,
        None => {
            // 最常见原因：程序已经开着。直接把已开的那个页面打开给老师。
            if open_browser {
                open_url(&format!("http://127.0.0.1:{}/", port));
            }
            pause_and_exit(1);
        }
    };

    let level = LogLevel::parse(&log_level_str).unwrap_or(LogLevel::Info);
    log::init(&dir, level);
    crate::core::audit::init(&dir);

    log_info!("main", "======== 校运会积分系统 {} 启动 ========", VERSION);
    log_info!(
        "main",
        "参数：port={} dir={} lan={} 口令保护={}",
        port,
        dir.display(),
        lan,
        if password.is_empty() { "未启用" } else { "已启用" }
    );

    let mut core = Core::new_with_archives(&dir, &web_dir, archive_arg.as_deref());
    core.undo_keep = undo_keep;
    core.password = if password.is_empty() { None } else { Some(password) };
    core.lan = lan;
    core.port = port;
    let core = Arc::new(core);

    let exts = extensions::load_extensions(core.root_data_dir.clone());
    for e in &exts {
        core.register_extension(Arc::clone(e));
    }
    core.init_extensions();
    core.publish_info("core_started");

    let bind = if lan {
        format!("0.0.0.0:{}", port)
    } else {
        format!("127.0.0.1:{}", port)
    };
    let router = Arc::new(Router::new(Arc::clone(&core)));

    println!("==============================================");
    println!("  校运会积分系统 {}", VERSION);
    println!("==============================================");
    println!("  本机访问：  http://127.0.0.1:{}/", port);
    if lan {
        let ips = crate::core::api::local_ipv4_list();
        if ips.is_empty() {
            println!("  局域网访问：http://<本机IP>:{}/（用 ipconfig 查看本机 IP）", port);
        }
        for ip in ips {
            println!("  局域网访问：http://{}:{}/", ip, port);
        }
        if core.password.is_none() {
            println!("  \u{26a0} 局域网模式未设置管理口令：同一网络里的任何人都能修改成绩。");
            println!("    建议：在 config.json 里填写 \"password\"，或启动时加 --password 口令");
        }
    } else {
        println!("  当前仅本机可访问。需要别的电脑访问，请用「局域网共享启动」或加 --lan");
    }
    let cur_meta = core.meta_json();
    println!("  当前存档：  {}（{}）", cur_meta.get_string("archive_name"), cur_meta.get_string("archive_id"));
    println!("  数据目录：  {}", dir.display());
    println!("  使用教程：  http://127.0.0.1:{}/#help", port);
    println!();
    println!("  关闭本窗口即退出程序（数据已实时保存）。");
    println!("----------------------------------------------");
    if core.extensions.lock_recover().is_empty() {
        log_warn!("main", "未加载任何扩展");
    }

    if open_browser {
        let url = format!("http://127.0.0.1:{}/", port);
        std::thread::spawn(move || {
            // 等监听就绪再开，避免浏览器先到一步看到「无法访问」
            std::thread::sleep(std::time::Duration::from_millis(600));
            open_url(&url);
        });
    }

    log_info!("main", "HTTP 服务监听 {}", bind);
    if let Err(e) = serve(&bind, router) {
        log_error!("main", "启动失败：{}", e);
        eprintln!("启动失败：{}", e);
        eprintln!("端口 {} 可能已被占用：可以关闭占用的程序，或在 config.json 里换一个 port。", port);
        pause_and_exit(1);
    }
}

/// 用系统默认浏览器打开网址（Windows: start；Linux: xdg-open）。失败静默忽略。
fn open_url(url: &str) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let _ = std::process::Command::new("cmd")
            .args(["/C", "start", "", url])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }
    #[cfg(not(windows))]
    {
        let _ = std::process::Command::new("xdg-open")
            .arg(url)
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn();
    }
}

/// 出错退出前停一下：老师双击 exe 时窗口会一闪而过，看不到错误原因。
fn pause_and_exit(code: i32) -> ! {
    #[cfg(windows)]
    {
        use std::io::{IsTerminal, Read};
        if std::io::stdin().is_terminal() {
            eprintln!("\n按回车键关闭窗口……");
            let mut b = [0u8; 1];
            let _ = std::io::stdin().read(&mut b);
        }
    }
    std::process::exit(code)
}

/// 获取数据目录独占锁。返回 None 表示应终止启动（已打印原因）。
fn acquire_data_lock(dir: &PathBuf, ignore: bool) -> Option<core::dirlock::DirLock> {
    if ignore {
        eprintln!("已按 --ignore-lock 跳过数据目录锁：若同时有另一个实例在写，可能丢失数据。");
        crate::log_warn!("main", "按 --ignore-lock 跳过了数据目录锁");
        return Some(core::dirlock::DirLock::disabled());
    }
    if !dir.exists() {
        if let Err(e) = std::fs::create_dir_all(dir) {
            eprintln!("无法创建数据目录 {}：{}", dir.display(), e);
            return None;
        }
    }
    match core::dirlock::DirLock::acquire(dir) {
        core::dirlock::LockOutcome::Acquired(l) => Some(l),
        core::dirlock::LockOutcome::Busy { pid, since, path } => {
            if pid == 0 {
                eprintln!("启动失败：{}", since);
                eprintln!("请检查数据目录 {} 是否可写。", dir.display());
            } else {
                eprintln!("程序已经在运行了：数据目录已被另一个进程占用（进程 {}）。", pid);
                if !since.is_empty() {
                    eprintln!("  那个实例的启动时间：{}", since);
                }
                eprintln!("  直接用浏览器打开已运行的页面即可；两个实例同写一份数据会丢数据。");
                eprintln!("  若确认没有在运行，可删除锁文件 {} 或加 --ignore-lock 重试。", path.display());
            }
            None
        }
    }
}
