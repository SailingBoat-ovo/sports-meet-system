//! 发行脚本格式回归：bat 存错格式时，双击会「闪退」。
//!
//! cmd.exe 按**当前控制台代码页**解析 bat，并且假定 CRLF 换行：
//! - LF 换行 / UTF-8 编码时，cmd 会把中文注释切碎当成命令执行，`sports-meet.exe` 那一行被吃掉，窗口一闪就关；
//! - 所以 bat 统一：GBK 编码 + CRLF 换行 + 第二行 `chcp 936 >nul`（开了「UTF-8 全球语言支持」的电脑也能正确解析）。
//! Linux 的 .sh 则必须是 LF。

use std::path::{Path, PathBuf};

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

fn files(dir: &str, ext: &str) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = std::fs::read_dir(root().join(dir))
        .unwrap()
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.extension().map(|x| x == ext).unwrap_or(false))
        .collect();
    v.sort();
    v
}

fn name(p: &Path) -> String {
    p.file_name().unwrap().to_string_lossy().into_owned()
}

#[test]
fn windows_bat_files_are_gbk_crlf_with_chcp_936() {
    let mut bats = files("dist/windows", "bat");
    bats.extend(files("installer", "bat"));
    assert!(bats.len() >= 5, "应找到 5 个 bat：{:?}", bats);
    for p in &bats {
        let b = std::fs::read(p).unwrap();
        let n = name(p);
        for (i, &c) in b.iter().enumerate() {
            if c == b'\n' {
                assert!(i > 0 && b[i - 1] == b'\r', "{}：第 {} 字节处是 LF 换行，必须是 CRLF", n, i);
            }
        }
        assert!(!b.starts_with(&[0xEF, 0xBB, 0xBF]), "{}：不能带 UTF-8 BOM", n);
        let non_ascii = b.iter().any(|c| *c >= 0x80);
        if non_ascii {
            assert!(std::str::from_utf8(&b).is_err(), "{}：含中文时必须存为 GBK，不能是 UTF-8", n);
        }
        let text = String::from_utf8_lossy(&b);
        let lines: Vec<&str> = text.split("\r\n").collect();
        assert_eq!(lines[0].trim(), "@echo off", "{}", n);
        assert_eq!(lines[1].trim(), "chcp 936 >nul", "{}：第二行必须是 chcp 936 >nul", n);
        assert!(!text.contains("chcp 65001 >"), "{}：不要用 chcp 65001", n);
    }
}

#[test]
fn launchers_call_exe_by_full_path_and_pause_on_error() {
    for p in files("dist/windows", "bat") {
        let b = std::fs::read(&p).unwrap();
        let text = String::from_utf8_lossy(&b);
        if !text.contains("sports-meet.exe\"") || text.contains("netsh") {
            continue;
        }
        assert!(text.contains("\"%~dp0sports-meet.exe\""), "{}：用完整路径调用 exe", name(&p));
        assert!(text.contains("if errorlevel 1 ("), "{}：出错要停住窗口", name(&p));
        assert!(text.contains("pause"), "{}", name(&p));
    }
}

#[test]
fn linux_shell_scripts_are_lf() {
    for p in files("dist/linux", "sh") {
        let b = std::fs::read(&p).unwrap();
        assert!(!b.contains(&b'\r'), "{}：.sh 必须是 LF 换行", name(&p));
        assert!(b.starts_with(b"#!"), "{}：缺 shebang", name(&p));
    }
}
