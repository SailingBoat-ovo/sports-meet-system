//! 多存档管理（多学校 / 多校区 / 测试隔离）。
//!
//! 目录结构（整理原本杂乱的 `data/`）：
//! ```text
//! data/
//!   .sports-meet.lock       ← 全局单实例锁
//!   archives.json           ← 存档清单与当前激活存档
//!   logs/                   ← 全局运行日志
//!   audit/                  ← 全局审计哈希链
//!   archives/
//!     default/
//!       sports_meet.json    ← 独立学校数据
//!       backups/            ← 该存档独立备份
//!     arc_2/
//!       sports_meet.json
//!       backups/
//!   archives_trash/         ← 删除存档的回收站（防误删）
//! ```

use crate::core::json::Json;
use crate::core::store::{now_string, DATA_FILE_NAME};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

pub const ARCHIVES_DIR: &str = "archives";
pub const TRASH_DIR: &str = "archives_trash";
pub const REGISTRY_FILE: &str = "archives.json";
pub const DEFAULT_ID: &str = "default";

#[derive(Debug, Clone)]
pub struct ArchiveMeta {
    pub id: String,
    pub name: String,
    pub note: String,
    pub created_at: String,
    pub last_used_at: String,
}

#[derive(Debug, Clone)]
pub struct ArchiveRegistry {
    pub active: String,
    pub archives: Vec<ArchiveMeta>,
}

/// 校验存档 ID 是否安全（只允许 ASCII 字母/数字/`_`/`-`，防止路径穿越）。
pub fn is_valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 48
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

pub fn archive_dir(root_dir: &Path, id: &str) -> PathBuf {
    root_dir.join(ARCHIVES_DIR).join(id)
}

pub fn registry_path(root_dir: &Path) -> PathBuf {
    root_dir.join(REGISTRY_FILE)
}

impl ArchiveMeta {
    pub fn to_json(&self) -> Json {
        let mut o = Json::obj();
        o.set("id", Json::s(self.id.clone()));
        o.set("name", Json::s(self.name.clone()));
        o.set("note", Json::s(self.note.clone()));
        o.set("created_at", Json::s(self.created_at.clone()));
        o.set("last_used_at", Json::s(self.last_used_at.clone()));
        o
    }

    pub fn from_json(j: &Json) -> Option<ArchiveMeta> {
        let id = j.get_str("id")?.trim().to_string();
        if !is_valid_id(&id) {
            return None;
        }
        let name = j
            .get_str("name")
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| id.clone());
        Some(ArchiveMeta {
            id,
            name,
            note: j.get_string("note"),
            created_at: j.get_string("created_at"),
            last_used_at: j.get_string("last_used_at"),
        })
    }
}

pub fn load_registry(root_dir: &Path) -> Option<ArchiveRegistry> {
    let bytes = fs::read(registry_path(root_dir)).ok()?;
    let text = String::from_utf8_lossy(&bytes);
    let text = text.trim_start_matches('\u{feff}');
    let j = Json::parse(text).ok()?;
    let mut archives = Vec::new();
    if let Some(Json::Arr(arr)) = j.get("archives") {
        for item in arr {
            if let Some(m) = ArchiveMeta::from_json(item) {
                if archives.iter().all(|x: &ArchiveMeta| x.id != m.id) {
                    archives.push(m);
                }
            }
        }
    }
    if archives.is_empty() {
        return None;
    }
    let mut active = j.get_string("active");
    if !archives.iter().any(|x| x.id == active) {
        active = archives[0].id.clone();
    }
    Some(ArchiveRegistry { active, archives })
}

pub fn save_registry(root_dir: &Path, reg: &ArchiveRegistry) -> Result<(), String> {
    fs::create_dir_all(root_dir).map_err(|e| format!("创建数据目录失败：{}", e))?;
    let mut o = Json::obj();
    o.set("version", Json::Int(1));
    o.set("active", Json::s(reg.active.clone()));
    o.set(
        "archives",
        Json::arr(reg.archives.iter().map(|m| m.to_json())),
    );
    let body = o.to_json_string_pretty_compat();
    let path = registry_path(root_dir);
    let tmp = path.with_extension("tmp");
    let write = || -> std::io::Result<()> {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(body.as_bytes())?;
        f.flush()?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, &path)?;
        Ok(())
    };
    write().map_err(|e| format!("保存存档清单失败：{}", e))
}

trait JsonPrettyExt {
    fn to_json_string_pretty_compat(&self) -> String;
}

impl JsonPrettyExt for Json {
    fn to_json_string_pretty_compat(&self) -> String {
        self.to_string_pretty()
    }
}

/// 生成下一个不冲突的存档 ID（如 arc_2、arc_3...）。
pub fn next_archive_id(reg: &ArchiveRegistry) -> String {
    let mut n = 2usize;
    loop {
        let cand = format!("arc_{}", n);
        if reg.archives.iter().all(|a| a.id != cand) {
            return cand;
        }
        n += 1;
    }
}

/// 快速读取某存档的摘要信息：(校名, 项目数, 学生数, 成绩数, 文件字节数)。
pub fn peek_archive_summary(root_dir: &Path, id: &str) -> (String, i64, i64, i64, u64) {
    let db = archive_dir(root_dir, id).join(DATA_FILE_NAME);
    let bytes = match fs::read(&db) {
        Ok(b) => b,
        Err(_) => return (String::new(), 0, 0, 0, 0),
    };
    let size = bytes.len() as u64;
    let text = String::from_utf8_lossy(&bytes);
    let text = text.trim_start_matches('\u{feff}');
    let Some(j) = Json::parse(text).ok() else {
        return (String::new(), 0, 0, 0, size);
    };
    let school = j
        .get("settings")
        .and_then(|s| s.get_str("school_name"))
        .unwrap_or("")
        .trim()
        .to_string();
    let count_arr = |k: &str| -> i64 {
        j.get(k)
            .and_then(|v| v.as_arr())
            .map(|a| a.len() as i64)
            .unwrap_or(0)
    };
    (
        school,
        count_arr("events"),
        count_arr("students"),
        count_arr("results"),
        size,
    )
}

/// 初始化多存档目录；如果检测到旧版根目录 `data/sports_meet.json`，自动无损迁移到 `data/archives/default/`。
pub fn bootstrap(root_dir: &Path) -> ArchiveRegistry {
    let _ = fs::create_dir_all(root_dir.join(ARCHIVES_DIR));
    if let Some(reg) = load_registry(root_dir) {
        // 确保激活存档目录存在
        let _ = fs::create_dir_all(archive_dir(root_dir, &reg.active));
        return reg;
    }

    let def_dir = archive_dir(root_dir, DEFAULT_ID);
    let _ = fs::create_dir_all(&def_dir);
    let def_db = def_dir.join(DATA_FILE_NAME);
    let legacy_db = root_dir.join(DATA_FILE_NAME);

    // 迁移旧版根目录 sports_meet.json（先复制校验大小，再移除旧文件）
    if legacy_db.exists() && !def_db.exists() {
        let src_len = fs::metadata(&legacy_db).map(|m| m.len()).unwrap_or(0);
        if fs::copy(&legacy_db, &def_db).is_ok() {
            let dst_len = fs::metadata(&def_db).map(|m| m.len()).unwrap_or(0);
            if dst_len == src_len {
                let bak_dir = def_dir.join("backups");
                let _ = fs::create_dir_all(&bak_dir);
                let _ = fs::copy(&legacy_db, bak_dir.join("legacy_before_multi_archive.json"));
                let _ = fs::remove_file(&legacy_db);
                crate::log_info!(
                    "archive",
                    "已将旧版数据 {} 迁移到多存档目录 {}",
                    legacy_db.display(),
                    def_db.display()
                );
            }
        }
    }

    // 迁移旧版根目录 backups/ 文件到 default/backups/
    let legacy_bak = root_dir.join("backups");
    if legacy_bak.is_dir() {
        let target_bak = def_dir.join("backups");
        let _ = fs::create_dir_all(&target_bak);
        if let Ok(rd) = fs::read_dir(&legacy_bak) {
            for e in rd.filter_map(|x| x.ok()) {
                let src = e.path();
                if src.is_file() {
                    let dst = target_bak.join(e.file_name());
                    if !dst.exists() && fs::copy(&src, &dst).is_ok() {
                        let _ = fs::remove_file(&src);
                    }
                }
            }
        }
        // 目录已空则顺手清理
        let _ = fs::remove_dir(&legacy_bak);
    }

    let (school_name, _, _, _, _) = peek_archive_summary(root_dir, DEFAULT_ID);
    let now = now_string();
    let display_name = if !school_name.is_empty() {
        school_name
    } else {
        "默认存档".to_string()
    };

    let reg = ArchiveRegistry {
        active: DEFAULT_ID.to_string(),
        archives: vec![ArchiveMeta {
            id: DEFAULT_ID.to_string(),
            name: display_name,
            note: "默认学校存档".to_string(),
            created_at: now.clone(),
            last_used_at: now,
        }],
    };
    let _ = save_registry(root_dir, &reg);
    reg
}

/// 将源存档的主数据文件复制到目标存档目录。
pub fn clone_archive_db(root_dir: &Path, src_id: &str, dst_id: &str) -> Result<(), String> {
    let src_db = archive_dir(root_dir, src_id).join(DATA_FILE_NAME);
    let dst_dir = archive_dir(root_dir, dst_id);
    fs::create_dir_all(&dst_dir).map_err(|e| format!("创建目标存档目录失败：{}", e))?;
    if src_db.exists() {
        fs::copy(&src_db, dst_dir.join(DATA_FILE_NAME))
            .map_err(|e| format!("复制存档数据失败：{}", e))?;
    }
    Ok(())
}

/// 删除存档：移动到 `data/archives_trash/` 回收站，防止误删不可恢复。
pub fn move_archive_to_trash(root_dir: &Path, id: &str) -> Result<(), String> {
    let src = archive_dir(root_dir, id);
    if !src.exists() {
        return Ok(());
    }
    let trash_root = root_dir.join(TRASH_DIR);
    fs::create_dir_all(&trash_root).map_err(|e| format!("创建回收站目录失败：{}", e))?;
    let stamp = now_string().replace(['-', ' ', ':'], "");
    let dst = trash_root.join(format!("{}_{}", id, stamp));
    fs::rename(&src, &dst).map_err(|e| format!("移除存档目录失败：{}", e))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp_dir(tag: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!(
            "sports_meet_arc_{}_{}",
            tag,
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let _ = fs::remove_dir_all(&p);
        fs::create_dir_all(&p).unwrap();
        p
    }

    #[test]
    fn validates_archive_ids() {
        assert!(is_valid_id("default"));
        assert!(is_valid_id("arc_2"));
        assert!(is_valid_id("campus-south"));
        assert!(!is_valid_id(""));
        assert!(!is_valid_id("../evil"));
        assert!(!is_valid_id("a/b"));
        assert!(!is_valid_id("中文"));
    }

    #[test]
    fn bootstrap_migrates_legacy_db_and_backups() {
        let root = tmp_dir("migrate");
        let legacy = r#"{"settings":{"school_name":"测试中学","setup_done":true},"events":[],"students":[],"registrations":[],"results":[]}"#;
        fs::write(root.join(DATA_FILE_NAME), legacy).unwrap();
        fs::create_dir_all(root.join("backups")).unwrap();
        fs::write(root.join("backups").join("backup_1.json"), "{}").unwrap();

        let reg = bootstrap(&root);
        assert_eq!(reg.active, "default");
        assert_eq!(reg.archives.len(), 1);
        assert_eq!(reg.archives[0].name, "测试中学");
        assert!(!root.join(DATA_FILE_NAME).exists(), "旧根目录 db 应被迁走");
        assert!(archive_dir(&root, "default").join(DATA_FILE_NAME).exists());
        assert!(archive_dir(&root, "default").join("backups").join("backup_1.json").exists());
        assert!(archive_dir(&root, "default").join("backups").join("legacy_before_multi_archive.json").exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn registry_roundtrip_and_next_id() {
        let root = tmp_dir("rt");
        let mut reg = bootstrap(&root);
        let id2 = next_archive_id(&reg);
        assert_eq!(id2, "arc_2");
        reg.archives.push(ArchiveMeta {
            id: id2.clone(),
            name: "南校区".into(),
            note: "测试".into(),
            created_at: "2026-12-19 21:00:00".into(),
            last_used_at: "2026-12-19 21:00:00".into(),
        });
        reg.active = id2.clone();
        save_registry(&root, &reg).unwrap();

        let loaded = load_registry(&root).unwrap();
        assert_eq!(loaded.active, "arc_2");
        assert_eq!(loaded.archives.len(), 2);
        assert_eq!(loaded.archives[1].name, "南校区");
        let _ = fs::remove_dir_all(&root);
    }
}
