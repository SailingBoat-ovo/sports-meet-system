//! v2.0：计时成绩一律显示为秒表记法（13"02 / 1'09"99）；
//! 表格用「点」表示秒时提示核对；Excel 时间单元格（1:09.99 → 0.00081）按 ×86400 换回秒。

use rust_xlsxwriter::{Format, Workbook};
use sports_meet::core::api::Core;
use sports_meet::core::baoming::b64_encode;
use sports_meet::core::json::Json;
use std::path::PathBuf;

fn tmpdir(tag: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!(
        "sm_time_{}_{}_{}",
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

fn setup(core: &Core) {
    let mut b = Json::obj();
    b.set("school_name", Json::s("测试中学"));
    b.set("grades", Json::arr(["初一"].iter().map(|s| Json::s(*s))));
    core.setup(&b).unwrap();
    let mut r = Json::obj();
    r.set("filename", Json::s("名单.csv"));
    r.set("text", Json::s("姓名,班别,性别\n张一,初一1,女\n张二,初一2,女\n张三,初一3,女\n"));
    r.set("dry_run", Json::Bool(false));
    core.import_auto(&r).unwrap();
}

fn texts(core: &Core, event: &str) -> Vec<(String, String)> {
    core.read(|d| {
        let ev = d.events.iter().find(|e| e.name == event).unwrap();
        let mut v: Vec<(String, String)> = d
            .results
            .iter()
            .filter(|r| r.event_id == ev.id)
            .map(|r| {
                let n = d.students.iter().find(|s| Some(s.id) == r.student_id).unwrap().name.clone();
                (n, r.score_text.clone())
            })
            .collect();
        v.sort();
        v
    })
}

fn arr_len(j: &Json, k: &str) -> usize {
    j.get(k).and_then(|v| v.as_arr()).map(|a| a.len()).unwrap_or(0)
}

#[test]
fn csv_with_dot_seconds_warns_but_imports_in_stopwatch_format() {
    let dir = tmpdir("csv");
    let core = Core::new(&dir, &dir);
    setup(&core);
    let csv = "项目,班级,姓名,成绩\n女子100米,初一1,张一,13.02\n女子100米,初一2,张二,13\"10\n女子800米,初一1,张一,3.05.27\n女子800米,初一2,张二,2:59.5\n女子800米,初一3,张三,3'01\"00\n";
    let mut b = Json::obj();
    b.set("filename", Json::s("成绩.csv"));
    b.set("text", Json::s(csv));
    b.set("dry_run", Json::Bool(true));
    let pre = core.import_auto(&b).unwrap();
    assert_eq!(pre.get_i64("matched"), Some(5), "{}", pre.to_string());
    // 13.02、3.05.27、2:59.5 用了点；13"10、3'01"00 没有
    assert_eq!(arr_len(&pre, "dot_seconds"), 3, "{}", pre.to_string());
    assert_eq!(arr_len(&pre, "excel_time_fixed"), 0);
    let first = &pre.get("dot_seconds").unwrap().as_arr().unwrap()[0];
    assert_eq!(first.get_str("raw"), Some("13.02"));
    assert_eq!(first.get_str("score"), Some("13\"02"));

    b.set("dry_run", Json::Bool(false));
    let done = core.import_auto(&b).unwrap();
    assert_eq!(done.get_i64("written"), Some(5), "提示归提示，照样能导入");
    assert_eq!(
        texts(&core, "女子100米"),
        vec![("张一".into(), "13\"02".into()), ("张二".into(), "13\"10".into())]
    );
    assert_eq!(
        texts(&core, "女子800米"),
        vec![
            ("张一".into(), "3'05\"27".into()),
            ("张三".into(), "3'01\"00".into()),
            ("张二".into(), "2'59\"50".into()),
        ]
    );
    // 3.05.27 是 3 分多，不能被当成 3.05 秒拿第一
    let rank_of = |name: &str| {
        core.read(|d| {
            let ev = d.events.iter().find(|e| e.name == "女子800米").unwrap().id;
            let sid = d.students.iter().find(|s| s.name == name).unwrap().id;
            d.results.iter().find(|r| r.event_id == ev && r.student_id == Some(sid)).unwrap().rank
        })
    };
    assert_eq!(rank_of("张二"), Some(1));
    assert_eq!(rank_of("张一"), Some(3));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn excel_time_cells_are_converted_back_to_seconds() {
    let dir = tmpdir("xlsx");
    let core = Core::new(&dir, &dir);
    setup(&core);
    // 老师在 Excel 里打 3:05.27 / 2:59.50，Excel 自动变成时间单元格
    let mut wb = Workbook::new();
    let ws = wb.add_worksheet();
    let tf = Format::new().set_num_format("mm:ss.00");
    for (c, h) in ["项目", "班级", "姓名", "成绩"].iter().enumerate() {
        ws.write_string(0, c as u16, *h).unwrap();
    }
    let rows = [("初一1", "张一", 185.27), ("初一2", "张二", 179.5)];
    for (i, (cls, name, secs)) in rows.iter().enumerate() {
        let r = i as u32 + 1;
        ws.write_string(r, 0, "女子800米").unwrap();
        ws.write_string(r, 1, *cls).unwrap();
        ws.write_string(r, 2, *name).unwrap();
        ws.write_number_with_format(r, 3, secs / 86400.0, &tf).unwrap();
    }
    // 另一行是正常的文本 13"02
    ws.write_string(3, 0, "女子100米").unwrap();
    ws.write_string(3, 1, "初一3").unwrap();
    ws.write_string(3, 2, "张三").unwrap();
    ws.write_string(3, 3, "13\"02").unwrap();
    let bytes = wb.save_to_buffer().unwrap();

    let mut b = Json::obj();
    b.set("filename", Json::s("成绩.xlsx"));
    b.set("b64", Json::s(b64_encode(&bytes)));
    b.set("dry_run", Json::Bool(false));
    let done = core.import_auto(&b).unwrap();
    assert_eq!(done.get_i64("written"), Some(3), "{}", done.to_string());
    assert_eq!(arr_len(&done, "excel_time_fixed"), 2, "{}", done.to_string());
    assert_eq!(
        texts(&core, "女子800米"),
        vec![("张一".into(), "3'05\"27".into()), ("张二".into(), "2'59\"50".into())]
    );
    assert_eq!(texts(&core, "女子100米"), vec![("张三".into(), "13\"02".into())]);
    let v = core.read(|d| {
        let ev = d.events.iter().find(|e| e.name == "女子800米").unwrap().id;
        let mut v: Vec<f64> = d.results.iter().filter(|r| r.event_id == ev).filter_map(|r| r.score_value).collect();
        v.sort_by(|a, b| a.partial_cmp(b).unwrap());
        v
    });
    assert_eq!(v, vec![179.5, 185.27], "不能是 0.002 秒这种一天的几分之几");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn manual_entry_and_old_data_show_stopwatch_format() {
    let dir = tmpdir("manual");
    {
        let core = Core::new(&dir, &dir);
        setup(&core);
        let (eid, sid) = core.read(|d| {
            (
                d.events.iter().find(|e| e.name == "女子800米").unwrap().id,
                d.students.iter().find(|s| s.name == "张一").unwrap().id,
            )
        });
        // 先报名再录入
        core.write(|d| {
            let id = d.next_reg_id;
            d.next_reg_id += 1;
            d.registrations.push(sports_meet::core::model::Registration {
                id,
                event_id: eid,
                student_id: sid,
                note: String::new(),
            });
            Ok(())
        })
        .unwrap();
        let mut e = Json::obj();
        e.set("student_id", Json::Int(sid));
        e.set("score_text", Json::s("3.05.27"));
        core.save_results_bulk(eid, &[e]).unwrap();
        assert_eq!(texts(&core, "女子800米"), vec![("张一".into(), "3'05\"27".into())]);
        let mut e = Json::obj();
        e.set("student_id", Json::Int(sid));
        e.set("score_text", Json::s("abc"));
        core.save_results_bulk(eid, &[e]).unwrap();
        assert_eq!(texts(&core, "女子800米"), vec![("张一".into(), "abc".into())], "认不出的原样保留");
        // 模拟旧版数据：文件里存的是 3:05.27（旧版原样保存老师的写法）
        core.write(|d| {
            let r = d.results.iter_mut().find(|r| r.event_id == eid).unwrap();
            r.score_text = "3:05.27".into();
            r.score_value = Some(185.27);
            Ok(())
        })
        .unwrap();
    }
    let s = std::fs::read_to_string(dir.join("sports_meet.json")).unwrap();
    assert!(s.contains("3:05.27"), "旧格式应已落盘");
    let core = Core::new(&dir, &dir);
    assert_eq!(texts(&core, "女子800米"), vec![("张一".into(), "3'05\"27".into())]);
    // 项目校纪录的显示也是秒表记法
    let rec = core.read(|d| d.events.iter().find(|e| e.name == "女子800米").unwrap().record);
    assert_eq!(sports_meet::core::scoring::format_score(rec.unwrap(), "时间"), "2'52\"94");
    let _ = std::fs::remove_dir_all(&dir);
}
