//! v1.9.8：成绩公布表（每项目一个 sheet）→ 批量成绩导入。
//!
//! 学校现用的《校运会成绩公布表》版式：
//!
//! ```text
//!   A1  同和中学学校运动会成绩公布表
//!   A2  组别：  B2 八年级组   D2 项目：  E2 男子100米
//!   A3  名次    B3 班级      C3 姓名    D3 成绩   E3 备注
//!   A4  1       B4 初二3     C4 张三    D4 12.8
//! ```
//!
//! 一张工作簿里每个项目一个 sheet，名次与得分往往预先印好，老师只填
//! 班级/姓名/成绩。本模块只做「版式 → 中性行」，项目与学生的匹配放在
//! API 层（那里才拿得到 Event/Student 列表）。
//!
//! 刻意不做的事：不猜没有写姓名的个人项目行、不把备注当成绩。
//! 拿不准的行原样进报告，让老师自己看，避免把成绩写错人。

use crate::core::api::ApiErr;
use crate::core::baoming::{b64_decode, xlsx_sheets};

/// 从表格里读出的一行（尚未匹配项目与学生）。
#[derive(Debug, Clone)]
pub struct RawRow {
    pub sheet: String,
    /// 工作表名（老师建表时按项目命名，最可信）
    pub project: String,
    /// 表内「项目：」右侧的文字。学校现用表里有复制错误
    /// （「女子立定三级蛙跳」的表头写成「女子跳远」），只能当备用。
    pub project_hint: String,
    /// 表内声明的组别（「八年级组」等），用于纯数字班号时补年级
    pub group: String,
    pub class_raw: String,
    pub name: String,
    pub score_text: String,
    pub rank_in_sheet: Option<i64>,
}

fn cell(row: &[String], i: Option<usize>) -> String {
    i.and_then(|i| row.get(i))
        .map(|s| s.trim().to_string())
        .unwrap_or_default()
}

fn find_col(header: &[String], names: &[&str]) -> Option<usize> {
    header.iter().position(|c| {
        let t = c.trim().trim_start_matches(['*', '＊']).trim();
        names.iter().any(|n| t == *n || t.starts_with(n))
    })
}

/// 表头行判定：同一行里既有「姓名」（或「班级」）又有「成绩」。
/// 返回 (姓名列, 班级列, 名次列, 成绩列)。
///
/// 接力表常常只有「班级」没有「姓名」，所以姓名列缺失但有班级列也算表头。
fn header_cols(row: &[String]) -> Option<(Option<usize>, Option<usize>, Option<usize>, usize)> {
    let score = find_col(row, &["成绩", "分数", "用时"])?;
    let name = find_col(row, &["姓名", "参赛者", "运动员"]);
    let class = find_col(row, &["班级", "班别", "班"]);
    if name.is_none() && class.is_none() {
        return None;
    }
    // 「成绩」若和「姓名/班级」是同一格（如说明文字），不算表头
    if Some(score) == name || Some(score) == class {
        return None;
    }
    let rank = find_col(row, &["名次", "排名"]);
    Some((name, class, rank, score))
}

/// 兼容旧调用（测试用）：只找第一个表头。
#[allow(dead_code)]
fn header_at(rows: &[Vec<String>]) -> Option<(usize, usize, Option<usize>, Option<usize>, usize, Option<usize>)> {
    for (ri, row) in rows.iter().enumerate() {
        if let Some((Some(n), c, r, sc)) = header_cols(row) {
            return Some((ri, n, c, r, sc, find_col(row, &["备注"])));
        }
    }
    None
}

/// 在 [from, upto) 行范围内找「项目：」「组别：」右侧的值。
fn header_value_in(rows: &[Vec<String>], from: usize, upto: usize, label: &str) -> String {
    for row in rows.iter().take(upto).skip(from) {
        for (i, c) in row.iter().enumerate() {
            let t = c.trim();
            if t == label || t == format!("{}：", label) || t == format!("{}:", label) {
                for v in row.iter().skip(i + 1) {
                    let v = v.trim();
                    if !v.is_empty() {
                        return v.to_string();
                    }
                }
            }
            // 「项目：男子100米」写在同一格
            for sep in ["：", ":"] {
                if let Some(rest) = t.strip_prefix(&format!("{}{}", label, sep)) {
                    let v = rest.trim();
                    if !v.is_empty() {
                        return v.to_string();
                    }
                }
            }
        }
    }
    String::new()
}

#[allow(dead_code)]
fn header_value(rows: &[Vec<String>], upto: usize, label: &str) -> String {
    header_value_in(rows, 0, upto.min(8), label)
}

pub(crate) fn parse_class_hint(group: &str) -> Option<String> {
    // 「八年级组」→「初二」；只在设置里确实有该年级时才会被采用（API 层判断）
    let g = group.trim().trim_end_matches('组');
    if let Some(x) = crate::core::grade::normalize(g) {
        return Some(x.to_string());
    }
    for (k, v) in [("初一", "初一"), ("初二", "初二"), ("初三", "初三"),
                   ("七年级", "初一"), ("八年级", "初二"), ("九年级", "初三")] {
        if g.contains(k) {
            return Some(v.to_string());
        }
    }
    let n = g
        .trim_start_matches('初')
        .trim_start_matches('高')
        .chars()
        .find(|c| c.is_ascii_digit())?;
    let grade = match n {
        '7' => "初一",
        '8' => "初二",
        '9' => "初三",
        _ => return None,
    };
    Some(grade.to_string())
}

/// 解析一张工作表里的**全部**成绩块。
///
/// 学校的真实表格里，一张 sheet 常常放了不止一个项目：
/// 「男子100米」那张下面紧跟着「女子100米」的公布表，
/// 「男子引体向上」那张下面是「女子仰卧起坐」。
/// v1.9.10 只认第一个表头、把下面所有行都算成 sheet 名那个项目 ——
/// 女生成绩会被记进男子项目（还会自动给她们补报名）。这里按表头分块：
///   * 第一块：项目以 **sheet 名**为准（表内「项目：」有复制错误，只作备用）；
///   * 之后的块：项目以**块上方的「项目：」**为准，sheet 名只作备用。
pub fn parse_sheet_rows(sheet_name: &str, rows: &[Vec<String>]) -> Vec<RawRow> {
    let mut headers: Vec<usize> = Vec::new();
    for (ri, row) in rows.iter().enumerate() {
        if header_cols(row).is_some() {
            headers.push(ri);
        }
    }
    let mut out = Vec::new();
    for (bi, &hri) in headers.iter().enumerate() {
        let Some((ncol, ccol, rcol, scol)) = header_cols(&rows[hri]) else {
            continue;
        };
        let block_start = if bi == 0 { 0 } else { headers[bi - 1] + 1 };
        let block_end = headers.get(bi + 1).copied().unwrap_or(rows.len());
        // 「项目：/组别：」在本表头上方、上一块之后（最多往上看 6 行）
        let look_from = block_start.max(hri.saturating_sub(6));
        let hint = header_value_in(rows, look_from, hri, "项目");
        let group = header_value_in(rows, look_from, hri, "组别");
        let grade_hint = parse_class_hint(&group).unwrap_or_default();
        let (project, project_hint) = if bi == 0 {
            (sheet_name.to_string(), hint)
        } else if hint.is_empty() {
            (sheet_name.to_string(), String::new())
        } else {
            (hint, sheet_name.to_string())
        };
        for row in rows.iter().take(block_end).skip(hri + 1) {
            let score = cell(row, Some(scol));
            let name = cell(row, ncol);
            let class_raw = cell(row, ccol);
            if score.is_empty() {
                continue;
            }
            if score.contains("成绩") || score.contains("名次") || score.contains("说明") {
                continue;
            }
            if name.is_empty() && class_raw.is_empty() {
                continue;
            }
            // 下一块的「组别： 八年级组 项目： 女子100米」抬头行不是成绩行
            if row.iter().any(|c| {
                let t = c.trim();
                t.starts_with("组别") || t.starts_with("项目：") || t.starts_with("项目:") || t == "项目"
            }) {
                continue;
            }
            // 接力表常把姓名写成 "/" 或 "—"，视为集体项目
            let name = if matches!(name.as_str(), "/" | "—" | "-" | "／" | "\\") {
                String::new()
            } else {
                name
            };
            let rank_in_sheet = cell(row, rcol).parse::<i64>().ok();
            out.push(RawRow {
                sheet: sheet_name.to_string(),
                project: project.clone(),
                project_hint: project_hint.clone(),
                group: grade_hint.clone(),
                class_raw,
                name,
                score_text: score,
                rank_in_sheet,
            });
        }
    }
    out
}

/// 这张表看起来是不是成绩表（有「姓名/班级 + 成绩」表头）。
pub fn looks_like_scoresheet(rows: &[Vec<String>]) -> bool {
    rows.iter().take(60).any(|r| header_cols(r).is_some())
}

/// 解析一整本成绩公布表。返回中性行；项目/学生匹配由调用方完成。
pub fn parse_workbook(bytes: &[u8]) -> Result<Vec<RawRow>, ApiErr> {
    if bytes.is_empty() {
        return Err(ApiErr::new("文件内容为空"));
    }
    if !bytes.starts_with(b"PK\x03\x04") {
        return Err(ApiErr::new(
            "成绩公布表需要 .xlsx 格式（Excel 工作簿）。若手头是 .xls，请用 Excel「另存为」xlsx 后再传",
        ));
    }
    let sheets = xlsx_sheets(bytes)?;
    let mut out = Vec::new();
    for (sheet_name, rows) in &sheets {
        out.extend(parse_sheet_rows(sheet_name, rows));
    }
    if out.is_empty() {
        return Err(ApiErr::new(
            "没读到任何成绩行：请确认每个项目的工作表里都有「姓名 / 成绩」表头，且成绩列已填",
        ));
    }
    Ok(out)
}

/// 供 API 层解码上传载荷（xlsx 走 base64）。
pub fn decode_upload(b64: &str) -> Result<Vec<u8>, ApiErr> {
    b64_decode(b64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_standard_publish_table() {
        let rows = vec![
            vec!["同和中学学校运动会成绩公布表".to_string()],
            vec![
                "组别：".into(),
                "八年级组".into(),
                "".into(),
                "项目：".into(),
                "男子100米".into(),
            ],
            vec!["名次".into(), "班级".into(), "姓名".into(), "成绩".into(), "备注".into()],
            vec!["1".into(), "初二3".into(), "张三".into(), "12.8".into(), "7".into()],
            vec!["2".into(), "初二1".into(), "李四".into(), "13.1".into(), "5".into()],
            vec!["".into(), "".into(), "".into(), "".into(), "".into()],
        ];
        let Some((hri, n, c, r, s, _)) = header_at(&rows) else {
            panic!("表头未识别");
        };
        assert_eq!((hri, n, c, r, s), (2, 2, Some(1), Some(0), 3));
        assert_eq!(header_value(&rows, hri, "项目"), "男子100米");
        assert_eq!(header_value(&rows, hri, "组别"), "八年级组");
    }

    #[test]
    fn empty_score_rows_are_skipped() {
        let rows = vec![
            vec!["名次".into(), "班级".into(), "姓名".into(), "成绩".into()],
            vec!["1".into(), "初二3".into(), "张三".into(), "".into()],
            vec!["2".into(), "初二3".into(), "李四".into(), "13.0".into()],
        ];
        let Some((hri, ncol, ccol, rcol, scol, _)) = header_at(&rows) else {
            panic!()
        };
        let mut n = 0;
        for row in rows.iter().skip(hri + 1) {
            if !cell(row, Some(scol)).is_empty() {
                n += 1;
            }
            let _ = (ncol, ccol, rcol);
        }
        assert_eq!(n, 1);
    }
}

#[cfg(test)]
mod block_tests {
    use super::*;

    fn r(cells: &[&str]) -> Vec<String> {
        cells.iter().map(|s| s.to_string()).collect()
    }

    /// 学校真实版式：一张 sheet 两个项目块，第二块必须归到「女子100米」。
    #[test]
    fn second_block_uses_its_own_project() {
        let rows = vec![
            r(&["同和中学学校运动会成绩公布表"]),
            r(&["组别：", "八年级组", "", "项目：", "男子100米决赛"]),
            r(&["名次", "班级", "姓名", "成绩(秒)", "备注"]),
            r(&["1", "初二(7)", "张三", "13\"02", "7"]),
            r(&[]),
            r(&["同和中学学校运动会成绩公布表"]),
            r(&["组别：", "八年级组", "", "项目：", "女子100米决赛"]),
            r(&["名次", "班级", "姓名", "成绩", "备注"]),
            r(&["1", "初二(10)", "李四", "14\"78", "7"]),
        ];
        let out = parse_sheet_rows("男子100米", &rows);
        assert_eq!(out.len(), 2);
        assert_eq!(out[0].project, "男子100米");
        assert_eq!(out[0].group, "初二");
        assert_eq!(out[1].project, "女子100米决赛");
        assert_eq!(out[1].name, "李四");
    }

    /// 接力：姓名写「/」，按班级计。
    #[test]
    fn relay_slash_name_becomes_team_row() {
        let rows = vec![
            r(&["组别：", "八年级组", "", "项目：女子4*100米决赛"]),
            r(&["名次", "班级", "姓名", "成绩", "备注"]),
            r(&["1", "初二(3)", "/", "58\"20", "14"]),
            r(&["2", "", "/", "", "10"]),
        ];
        let out = parse_sheet_rows("女子4乘100米决赛", &rows);
        assert_eq!(out.len(), 1);
        assert!(out[0].name.is_empty());
        assert_eq!(out[0].class_raw, "初二(3)");
    }

    #[test]
    fn group_hint_variants() {
        assert_eq!(parse_class_hint("八年级组").as_deref(), Some("初二"));
        assert_eq!(parse_class_hint("初三组").as_deref(), Some("初三"));
        assert_eq!(parse_class_hint("七年级").as_deref(), Some("初一"));
        assert_eq!(parse_class_hint("高中组"), None);
    }
}
