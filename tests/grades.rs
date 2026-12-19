//! v2.0：首次设置（学校名称 + 年级）、12 年级写法归一、成绩录入页批量删除参赛者。

use sports_meet::core::api::Core;
use sports_meet::core::json::Json;
use std::path::PathBuf;

fn tmpdir(tag: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!(
        "sm_grades_{}_{}_{}",
        tag,
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|x| x.as_nanos())
            .unwrap_or(0)
    ));
    std::fs::create_dir_all(&d).unwrap();
    d
}

fn strs(v: &[&str]) -> Json {
    Json::arr(v.iter().map(|s| Json::s(*s)))
}

fn import_text(core: &Core, name: &str, text: &str) -> Json {
    let mut b = Json::obj();
    b.set("filename", Json::s(name));
    b.set("text", Json::s(text));
    b.set("dry_run", Json::Bool(false));
    core.import_auto(&b).unwrap()
}

#[test]
fn first_run_setup_and_grade_normalization() {
    let dir = tmpdir("setup");
    let core = Core::new(&dir, &dir);
    let meta = core.meta_json();
    assert_eq!(meta.get("setup_done").and_then(|v| v.as_bool()), Some(false), "新库要求首次设置");
    assert_eq!(meta.get("all_grades").and_then(|v| v.as_arr()).map(|a| a.len()), Some(12));

    // 缺学校名称 / 缺年级都不行
    let mut b = Json::obj();
    b.set("grades", strs(&["初二"]));
    assert!(core.setup(&b).is_err());
    b.set("school_name", Json::s("测试中学"));
    b.set("grades", strs(&[]));
    assert!(core.setup(&b).is_err());

    // 各种写法归一、去重、按学段排序
    b.set("grades", strs(&["高中一年级", "八年级", "初二", "三年级"]));
    core.setup(&b).unwrap();
    let meta = core.meta_json();
    assert_eq!(meta.get("setup_done").and_then(|v| v.as_bool()), Some(true));
    assert_eq!(meta.get_str("school_name"), Some("测试中学"));
    let grades: Vec<String> = meta
        .get("grades")
        .and_then(|v| v.as_arr())
        .unwrap()
        .iter()
        .map(|v| v.as_str().unwrap().to_string())
        .collect();
    assert_eq!(grades, vec!["三年级", "初二", "高一"]);

    // 名单里的各种班级写法 → 标准年级
    import_text(
        &core,
        "名单.csv",
        "姓名,班别,性别\n甲,高一(1)班,男\n乙,高中一年级2班,男\n丙,八年级3班,女\n丁,小学三年级（1）班,女\n",
    );
    let st = core.list_students(None, None, None, None);
    let got: Vec<(String, String)> = st
        .get("students")
        .and_then(|v| v.as_arr())
        .unwrap()
        .iter()
        .map(|s| (s.get_string("name"), s.get_string("grade")))
        .collect();
    for (n, g) in [("甲", "高一"), ("乙", "高一"), ("丙", "初二"), ("丁", "三年级")] {
        assert!(got.contains(&(n.to_string(), g.to_string())), "{} 应在 {}：{:?}", n, g, got);
    }

    // 有学生的年级不能取消
    let mut patch = Json::obj();
    patch.set("grades", strs(&["初二", "高一"]));
    let err = core.set_settings(&patch).unwrap_err();
    assert!(format!("{:?}", err).contains("三年级"), "{:?}", err);

    // 公布表标题跟随学校名称
    let pj = core.publish_json(&[], "", false);
    assert_eq!(pj.get_str("title"), Some("测试中学运动会成绩公布表"));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn old_data_file_skips_setup() {
    let dir = tmpdir("legacy");
    {
        let core = Core::new(&dir, &dir);
        let mut b = Json::obj();
        b.set("school_name", Json::s("测试中学"));
        b.set("grades", strs(&["初一"]));
        core.setup(&b).unwrap();
    }
    // 模拟旧版数据文件：去掉 setup_done 字段
    let p = dir.join("sports_meet.json");
    let s = std::fs::read_to_string(&p).unwrap();
    assert!(s.contains("setup_done"), "数据文件里应保存 setup_done");
    // 改名成一个未知字段，相当于旧文件里没有它
    let s = s.replace("\"setup_done\"", "\"legacy_unused\"");
    std::fs::write(&p, s).unwrap();
    let core = Core::new(&dir, &dir);
    assert_eq!(core.meta_json().get("setup_done").and_then(|v| v.as_bool()), Some(true));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn remove_several_entries_at_once_and_undo() {
    let dir = tmpdir("remove");
    let core = Core::new(&dir, &dir);
    let mut b = Json::obj();
    b.set("school_name", Json::s("测试中学"));
    b.set("grades", strs(&["初一", "初二"]));
    core.setup(&b).unwrap();
    import_text(&core, "名单.csv", "姓名,班别,性别\n甲,初一1,男\n乙,初一2,男\n丙,初二1,男\n");
    let r = import_text(
        &core,
        "成绩.csv",
        "项目,班级,姓名,成绩\n男子100米,初一1,甲,13.5\n男子100米,初一2,乙,13.1\n男子100米,初二1,丙,12.9\n",
    );
    assert_eq!(r.get_i64("written"), Some(3), "{}", r.to_string());
    let eid = core.read(|d| d.events.iter().find(|e| e.name == "男子100米").unwrap().id);
    let ids: Vec<i64> = core.read(|d| {
        d.students.iter().filter(|s| s.name == "甲" || s.name == "乙").map(|s| s.id).collect()
    });

    // 各年级分开排名：初一的乙第 1，初二的丙也是第 1
    core.read(|d| {
        for r in d.results.iter().filter(|r| r.event_id == eid) {
            let s = d.students.iter().find(|s| Some(s.id) == r.student_id).unwrap();
            if s.name == "乙" || s.name == "丙" {
                assert_eq!(r.rank, Some(1), "{} 应是本年级第 1", s.name);
            }
        }
    });

    let mut body = Json::obj();
    body.set("event_id", Json::Int(eid));
    body.set("student_ids", Json::arr(ids.iter().map(|i| Json::Int(*i))));
    let out = core.remove_entries(&body).unwrap();
    assert_eq!(out.get_i64("registrations_removed"), Some(2));
    assert_eq!(out.get_i64("results_removed"), Some(2));
    assert_eq!(core.read(|d| d.results.iter().filter(|r| r.event_id == eid).count()), 1);
    assert_eq!(core.read(|d| d.registrations.iter().filter(|r| r.event_id == eid).count()), 1);

    // 一步撤销全部恢复
    core.undo_now().unwrap();
    assert_eq!(core.read(|d| d.results.iter().filter(|r| r.event_id == eid).count()), 3);
    assert_eq!(core.read(|d| d.registrations.iter().filter(|r| r.event_id == eid).count()), 3);

    // 空选择报错
    let mut empty = Json::obj();
    empty.set("event_id", Json::Int(eid));
    assert!(core.remove_entries(&empty).is_err());
    let _ = std::fs::remove_dir_all(&dir);
}
