//! v2.0：成绩公布表（与学校《校运会成绩公布表》同版式）。
//!
//! ```text
//!   A1  某某中学运动会成绩公布表                （合并 A1:F1；学校名称来自首次设置）
//!   A2  组别：  B2 八年级组   D2 项目：  E2 男子100米
//!   A3  名次    B3 班级      C3 姓名    D3 成绩   E3 得分   F3 备注
//!   A4  1       初二(7)     张三     13"02     7
//! ```
//!
//! 同一份数据同时供三处使用，保证「看到的 = 打印的 = 导出的」：
//!   * `GET /api/publish`            → JSON，前端预览 / 生成 PNG / 打印；
//!   * `GET /api/export/publish`     → xlsx，一个项目（×年级）一张工作表。
//!
//! 只读 `results` 里已算好的 rank/points，不另算一套。

use crate::core::json::Json;
use crate::core::model::Event;
use crate::core::store::Data;
use rust_xlsxwriter::{Color, Format, FormatAlign, FormatBorder, Workbook};

/// 公布表标题：「{学校名称}运动会成绩公布表」；没填学校名称时为「运动会成绩公布表」。
pub fn title_for(school: &str) -> String {
    format!("{}运动会成绩公布表", school.trim())
}

#[derive(Debug, Clone)]
pub struct PubRow {
    pub rank: Option<i64>,
    pub class_label: String,
    pub name: String,
    pub score: String,
    pub points: Option<f64>,
    pub points_text: String,
    pub broke_record: bool,
}

#[derive(Debug, Clone)]
pub struct PubTable {
    pub event_id: i64,
    pub event_name: String,
    pub grade: String,
    pub group_label: String,
    pub title: String,
    pub is_team: bool,
    pub unit: String,
    pub record: Option<f64>,
    pub rows: Vec<PubRow>,
}

/// 「初二」→「八年级组」。其他写法原样加「组」。
pub fn group_label(grade: &str) -> String {
    crate::core::grade::group_label(grade)
}

fn fmt_num(v: f64) -> String {
    if (v - v.round()).abs() < 1e-9 {
        format!("{}", v.round() as i64)
    } else {
        format!("{:.1}", v)
    }
}

/// 构造公布表。`event_ids` 为空 = 全部有成绩的项目；`grade` 为空 = 各年级分开出表。
/// `only_points`：只列得分者（前六名），用于张贴公布；否则列出全部有效成绩。
pub fn build(d: &Data, event_ids: &[i64], grade: &str, only_points: bool) -> Vec<PubTable> {
    let st = &d.settings;
    let mut evs: Vec<&Event> = d
        .events
        .iter()
        .filter(|e| event_ids.is_empty() || event_ids.contains(&e.id))
        .collect();
    // 按请求顺序；未指定时按项目表顺序
    if !event_ids.is_empty() {
        evs.sort_by_key(|e| event_ids.iter().position(|x| *x == e.id).unwrap_or(usize::MAX));
    }
    let mut out = Vec::new();
    for ev in evs {
        // 该项目出现过哪些年级（按设置里的年级顺序）
        let mut grades: Vec<String> = Vec::new();
        for g in &st.grades {
            if d.results.iter().any(|r| r.event_id == ev.id && r.grade == *g && r.score_value.is_some()) {
                grades.push(g.clone());
            }
        }
        for r in d.results.iter().filter(|r| r.event_id == ev.id && r.score_value.is_some()) {
            if !grades.contains(&r.grade) {
                grades.push(r.grade.clone());
            }
        }
        if !grade.is_empty() {
            grades.retain(|g| g == grade);
        }
        for g in grades {
            let mut rows: Vec<PubRow> = Vec::new();
            for r in d
                .results
                .iter()
                .filter(|r| r.event_id == ev.id && r.grade == g && r.score_value.is_some())
            {
                if only_points && r.points.map(|p| p <= 0.0).unwrap_or(true) {
                    continue;
                }
                let stu = r.student_id.and_then(|sid| d.students.iter().find(|s| s.id == sid));
                let class_no = r.class_no.or(stu.map(|s| s.class_no));
                let class_label = match class_no {
                    Some(c) => format!("{}({})", g, c),
                    None => g.clone(),
                };
                let name = match stu {
                    Some(s) => s.name.clone(),
                    None if ev.is_team => "/".into(),
                    None => String::new(),
                };
                let points_text = match r.points {
                    Some(p) if r.broke_record && st.record_bonus > 0.0 => {
                        format!("{}+{}", fmt_num(p - st.record_bonus), fmt_num(st.record_bonus))
                    }
                    Some(p) if p > 0.0 => fmt_num(p),
                    _ => String::new(),
                };
                rows.push(PubRow {
                    rank: r.rank,
                    class_label,
                    name,
                    score: r.score_text.clone(),
                    points: r.points,
                    points_text,
                    broke_record: r.broke_record,
                });
            }
            rows.sort_by(|a, b| {
                a.rank
                    .unwrap_or(i64::MAX)
                    .cmp(&b.rank.unwrap_or(i64::MAX))
                    .then(a.class_label.cmp(&b.class_label))
            });
            out.push(PubTable {
                event_id: ev.id,
                event_name: ev.name.clone(),
                grade: g.clone(),
                group_label: group_label(&g),
                title: title_for(&st.school_name),
                is_team: ev.is_team,
                unit: ev.unit.clone(),
                record: ev.record,
                rows,
            });
        }
    }
    out
}

pub fn to_json(tables: &[PubTable]) -> Json {
    let mut o = Json::obj();
    o.set(
        "title",
        Json::s(tables.first().map(|t| t.title.clone()).unwrap_or_else(|| title_for(""))),
    );
    o.set(
        "tables",
        Json::arr(tables.iter().map(|t| {
            let mut x = Json::obj();
            x.set("event_id", Json::Int(t.event_id));
            x.set("event", Json::s(t.event_name.clone()));
            x.set("grade", Json::s(t.grade.clone()));
            x.set("group", Json::s(t.group_label.clone()));
            x.set("is_team", Json::Bool(t.is_team));
            x.set("unit", Json::s(t.unit.clone()));
            x.set("record", t.record.map(Json::Num).unwrap_or(Json::Null));
            x.set(
                "rows",
                Json::arr(t.rows.iter().map(|r| {
                    let mut y = Json::obj();
                    y.set("rank", r.rank.map(Json::Int).unwrap_or(Json::Null));
                    y.set("class", Json::s(r.class_label.clone()));
                    y.set("name", Json::s(r.name.clone()));
                    y.set("score", Json::s(r.score.clone()));
                    y.set("points", r.points.map(Json::Num).unwrap_or(Json::Null));
                    y.set("points_text", Json::s(r.points_text.clone()));
                    y.set("record", Json::Bool(r.broke_record));
                    y
                })),
            );
            x
        })),
    );
    o
}

/// Excel 工作表名：≤31 字符、不含 `[]:*?/\`、同一工作簿内不重名。
fn sheet_name(base: &str, used: &mut Vec<String>) -> String {
    let clean: String = base
        .chars()
        .map(|c| if "[]:*?/\\".contains(c) { '_' } else { c })
        .take(28)
        .collect();
    let mut name = clean.clone();
    let mut k = 2;
    while used.contains(&name) {
        name = format!("{}{}", clean, k);
        k += 1;
    }
    used.push(name.clone());
    name
}

/// 渲染 xlsx：一个项目（× 年级）一张工作表，版式与学校成绩公布表一致，可直接打印。
pub fn to_xlsx(tables: &[PubTable]) -> Vec<u8> {
    let mut wb = Workbook::new();
    let title_fmt = Format::new()
        .set_bold()
        .set_font_size(18)
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter);
    let label_fmt = Format::new().set_bold().set_font_size(12);
    let val_fmt = Format::new().set_font_size(12);
    let head_fmt = Format::new()
        .set_bold()
        .set_font_size(12)
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_border(FormatBorder::Thin)
        .set_background_color(Color::RGB(0xD9_E1_F2));
    let cell_fmt = Format::new()
        .set_font_size(12)
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_border(FormatBorder::Thin);
    let rec_fmt = Format::new()
        .set_font_size(12)
        .set_bold()
        .set_font_color(Color::RGB(0xC0_00_00))
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_border(FormatBorder::Thin);

    let mut used: Vec<String> = Vec::new();
    if tables.is_empty() {
        let sh = wb.add_worksheet();
        sh.set_name("成绩公布表").ok();
        sh.write_string(0, 0, "没有可导出的成绩：请先录入成绩").ok();
    }
    for t in tables {
        let base = if t.grade.is_empty() {
            t.event_name.clone()
        } else {
            format!("{}{}", t.grade, t.event_name)
        };
        let name = sheet_name(&base, &mut used);
        let sh = wb.add_worksheet();
        sh.set_name(&name).ok();
        sh.merge_range(0, 0, 0, 5, &t.title, &title_fmt).ok();
        sh.set_row_height(0, 34).ok();
        sh.write_string_with_format(1, 0, "组别：", &label_fmt).ok();
        sh.write_string_with_format(1, 1, &t.group_label, &val_fmt).ok();
        sh.write_string_with_format(1, 3, "项目：", &label_fmt).ok();
        sh.merge_range(1, 4, 1, 5, &t.event_name, &val_fmt).ok();
        sh.set_row_height(1, 22).ok();
        let score_head = match t.unit.as_str() {
            "时间" => "成绩(秒)",
            "米" => "成绩(米)",
            _ => "成绩",
        };
        for (i, h) in ["名次", "班级", "姓名", score_head, "得分", "备注"].iter().enumerate() {
            sh.write_string_with_format(2, i as u16, *h, &head_fmt).ok();
        }
        sh.set_row_height(2, 22).ok();
        for (ri, r) in t.rows.iter().enumerate() {
            let row = ri as u32 + 3;
            match r.rank {
                Some(k) => sh.write_number_with_format(row, 0, k as f64, &cell_fmt).ok(),
                None => sh.write_blank(row, 0, &cell_fmt).ok(),
            };
            sh.write_string_with_format(row, 1, &r.class_label, &cell_fmt).ok();
            sh.write_string_with_format(row, 2, &r.name, &cell_fmt).ok();
            sh.write_string_with_format(row, 3, &r.score, &cell_fmt).ok();
            sh.write_string_with_format(row, 4, &r.points_text, &cell_fmt).ok();
            if r.broke_record {
                sh.write_string_with_format(row, 5, "破纪录", &rec_fmt).ok();
            } else {
                sh.write_blank(row, 5, &cell_fmt).ok();
            }
            sh.set_row_height(row, 21).ok();
        }
        for (c, w) in [(0u16, 8.0), (1, 12.0), (2, 12.0), (3, 13.0), (4, 9.0), (5, 10.0)] {
            sh.set_column_width(c, w).ok();
        }
        // 打印设置：A4 纵向、水平居中、缩放到一页宽
        sh.set_paper_size(9);
        sh.set_print_center_horizontally(true);
        sh.set_print_fit_to_pages(1, 0);
    }
    wb.save_to_buffer().unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::model::{Result as R, Student};

    fn data() -> Data {
        let mut d = Data::default();
        crate::core::store::seed_events(&mut d);
        d.students.push(Student { id: 1, grade: "初二".into(), class_no: 7, name: "张三".into(), gender: "男".into(), imported_at: String::new(), grad_year: None });
        d.students.push(Student { id: 2, grade: "初二".into(), class_no: 4, name: "李四".into(), gender: "男".into(), imported_at: String::new(), grad_year: None });
        let eid = d.events[0].id;
        for (i, (sid, txt, val, rank, pts, rec)) in [
            (1, "13\"02", 13.02, 1, 14.0, true),
            (2, "13\"23", 13.23, 2, 5.0, false),
        ]
        .iter()
        .enumerate()
        {
            d.results.push(R {
                id: i as i64 + 1,
                event_id: eid,
                student_id: Some(*sid),
                grade: "初二".into(),
                class_no: Some(if *sid == 1 { 7 } else { 4 }),
                score_text: txt.to_string(),
                score_value: Some(*val),
                rank: Some(*rank),
                points: Some(*pts),
                broke_record: *rec,
            });
        }
        d
    }

    #[test]
    fn builds_school_layout_rows() {
        let d = data();
        let t = build(&d, &[], "", false);
        assert_eq!(t.len(), 1);
        assert_eq!(t[0].group_label, "八年级组");
        assert_eq!(t[0].rows[0].class_label, "初二(7)");
        assert_eq!(t[0].rows[0].points_text, "7+7");
        assert_eq!(t[0].rows[1].points_text, "5");
    }

    #[test]
    fn xlsx_is_valid_zip_and_names_unique() {
        let d = data();
        let mut t = build(&d, &[], "", false);
        t.push(t[0].clone());
        let bytes = to_xlsx(&t);
        assert!(bytes.starts_with(b"PK"));
    }
}
