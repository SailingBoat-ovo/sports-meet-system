//! 年级：一年级 ~ 高三共 12 个标准年级，以及各种写法的归一化。
//!
//! 系统内部统一用下面 `ALL_GRADES` 里的写法存储。导入表格时，老师可能写成
//! 「八年级」「初中二年级」「初2」「7年级」「高中一年级」「小学三年级」「小三」……
//! 这里一律归一到标准写法；认不出的（学校自定义的年级名）原样保留。

/// 标准年级，按学段顺序排列。设置里的年级列表也按这个顺序排序。
pub const ALL_GRADES: [&str; 12] = [
    "一年级", "二年级", "三年级", "四年级", "五年级", "六年级",
    "初一", "初二", "初三",
    "高一", "高二", "高三",
];

/// 年级在标准顺序里的位置；自定义年级排在最后。
pub fn order(g: &str) -> usize {
    ALL_GRADES.iter().position(|x| *x == g).unwrap_or(ALL_GRADES.len())
}

/// 按标准顺序排序（自定义年级保持原相对顺序，排在后面）。
pub fn sort(grades: &mut [String]) {
    grades.sort_by_key(|g| order(g));
}

/// 读一个数字：阿拉伯数字或「一二…十二」。返回 (数值, 消耗的字符数)。
fn read_num(cs: &[char]) -> Option<(u32, usize)> {
    if cs.is_empty() {
        return None;
    }
    if cs[0].is_ascii_digit() {
        let mut n = 0u32;
        let mut k = 0;
        while k < cs.len() && cs[k].is_ascii_digit() && k < 3 {
            n = n * 10 + cs[k].to_digit(10)?;
            k += 1;
        }
        return Some((n, k));
    }
    let digit = |c: char| "零一二三四五六七八九".chars().position(|x| x == c).map(|v| v as u32);
    if cs[0] == '十' {
        // 十 / 十一 / 十二
        if let Some(d) = cs.get(1).and_then(|c| digit(*c)) {
            return Some((10 + d, 2));
        }
        return Some((10, 1));
    }
    let d = digit(cs[0])?;
    Some((d, 1))
}

/// 各种年级写法 → 标准写法。认不出返回 None。
///
/// - 「初一」「初中一年级」「初1」「七年级」「7年级」→ 初一
/// - 「高一」「高中一年级」「高1」「十年级」→ 高一
/// - 「一年级」「小学一年级」「小一」「1年级」→ 一年级
pub fn normalize(raw: &str) -> Option<&'static str> {
    let t: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect();
    let t = t.trim_end_matches('组').trim_end_matches("学段");
    if let Some(g) = ALL_GRADES.iter().find(|g| **g == t) {
        return Some(g);
    }
    let (stage, rest) = if let Some(r) = t.strip_prefix("初中").or_else(|| t.strip_prefix('初')) {
        ('m', r)
    } else if let Some(r) = t.strip_prefix("高中").or_else(|| t.strip_prefix('高')) {
        ('h', r)
    } else if let Some(r) = t.strip_prefix("小学").or_else(|| t.strip_prefix('小')) {
        ('p', r)
    } else {
        (' ', t)
    };
    let cs: Vec<char> = rest.chars().collect();
    let (n, used) = read_num(&cs)?;
    let tail: String = cs[used..].iter().collect();
    let tail_ok = tail.is_empty() || tail == "年级" || tail == "年";
    if !tail_ok {
        return None;
    }
    let idx = match stage {
        'm' => match n {
            1..=3 => 5 + n as usize,
            7..=9 => n as usize - 1,
            _ => return None,
        },
        'h' => match n {
            1..=3 => 8 + n as usize,
            10..=12 => n as usize - 1,
            _ => return None,
        },
        'p' => match n {
            1..=6 => n as usize - 1,
            _ => return None,
        },
        _ => {
            // 没有学段前缀：必须写了「年级」，否则「三」这种孤字不猜
            if tail.is_empty() {
                return None;
            }
            match n {
                1..=12 => n as usize - 1,
                _ => return None,
            }
        }
    };
    ALL_GRADES.get(idx).copied()
}

/// 归一化；认不出时保留原文（去空白），兼容学校自定义的年级名。
pub fn normalize_or_keep(raw: &str) -> String {
    match normalize(raw) {
        Some(g) => g.to_string(),
        None => raw.trim().to_string(),
    }
}

/// 公布表上的「组别」：初一 → 七年级组（与学校原表一致），其余加「组」。
pub fn group_label(grade: &str) -> String {
    match grade {
        "初一" => "七年级组".into(),
        "初二" => "八年级组".into(),
        "初三" => "九年级组".into(),
        "" => "全部".into(),
        g => format!("{}组", g),
    }
}

/// 当前年级距离本学段毕业还有多少年（小学 6 年、初中 3 年、高中 3 年）。
/// 自定义年级无法推断，返回 None。
pub fn years_until_graduation(grade: &str) -> Option<i64> {
    match normalize(grade)? {
        "一年级" => Some(5),
        "二年级" => Some(4),
        "三年级" => Some(3),
        "四年级" => Some(2),
        "五年级" => Some(1),
        "六年级" => Some(0),
        "初一" => Some(2),
        "初二" => Some(1),
        "初三" => Some(0),
        "高一" => Some(2),
        "高二" => Some(1),
        "高三" => Some(0),
        _ => None,
    }
}

/// 按学年历（9 月开学，次年 6 月毕业）推算预计毕业年份。
/// 例如：2026 年 11 月导入「初一」→ 当前学年 2027 年 6 月结束，再过 2 年 → 2029 届。
/// 例如：2027 年 3 月导入「初三」→ 当前学年 2027 年 6 月结束，再过 0 年 → 2027 届。
pub fn calc_grad_year(grade: &str, year: i64, month: u32) -> Option<i64> {
    if !(1900..=2200).contains(&year) || !(1..=12).contains(&month) {
        return None;
    }
    let left = years_until_graduation(grade)?;
    let school_end_year = if month >= 9 { year + 1 } else { year };
    Some(school_end_year + left)
}

/// 从导入时间文本中提取 (年份, 月份)。
/// 支持 "2026-12-19 21:00:00"、"2026-12"、"2026/10/01"、"2026年10月" 等；只写年份按 9 月开学算。
pub fn parse_year_month(raw: &str) -> Option<(i64, u32)> {
    let t = raw.trim();
    if t.is_empty() {
        return None;
    }
    let mut nums: Vec<i64> = Vec::new();
    let mut cur = String::new();
    for ch in t.chars() {
        if ch.is_ascii_digit() {
            cur.push(ch);
        } else if !cur.is_empty() {
            if let Ok(v) = cur.parse::<i64>() {
                nums.push(v);
            }
            cur.clear();
        }
    }
    if !cur.is_empty() {
        if let Ok(v) = cur.parse::<i64>() {
            nums.push(v);
        }
    }
    let year = *nums.first()?;
    if !(1900..=2200).contains(&year) {
        return None;
    }
    let month = match nums.get(1).copied() {
        Some(m) if (1..=12).contains(&m) => m as u32,
        _ => 9, // 只写了年份时按秋季开学（9月）口径计算
    };
    Some((year, month))
}

/// 根据年级和导入时间文本推算毕业年份。
pub fn calc_grad_year_from_datetime(grade: &str, imported_at: &str) -> Option<i64> {
    let (y, m) = parse_year_month(imported_at)?;
    calc_grad_year(grade, y, m)
}

/// 解析表格里显式填写的毕业年份/届别（如 "2029"、"2029届"、"2029-06"、"2029年6月"、"29届"）。
pub fn parse_grad_year(raw: &str) -> Option<i64> {
    let t = raw.trim();
    if t.is_empty() {
        return None;
    }
    let mut cur = String::new();
    for ch in t.chars() {
        if ch.is_ascii_digit() {
            cur.push(ch);
        } else if !cur.is_empty() {
            break;
        }
    }
    let v = cur.parse::<i64>().ok()?;
    let y = if (0..=99).contains(&v) { 2000 + v } else { v };
    if (1990..=2200).contains(&y) {
        Some(y)
    } else {
        None
    }
}

/// 截至 (year, month) 时该届学生是否已毕业（按 6 月毕业、7 月起算已毕业）。
pub fn is_graduated(grad_year: i64, year: i64, month: u32) -> bool {
    year > grad_year || (year == grad_year && month >= 7)
}

/// 毕业年份展示标签：2029 → "2029届"。
pub fn grad_label(grad_year: Option<i64>) -> String {
    match grad_year {
        Some(y) => format!("{}届", y),
        None => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn standard_and_variants() {
        for g in ALL_GRADES {
            assert_eq!(normalize(g), Some(g));
        }
        assert_eq!(normalize("八年级"), Some("初二"));
        assert_eq!(normalize("八年级组"), Some("初二"));
        assert_eq!(normalize("初中二年级"), Some("初二"));
        assert_eq!(normalize("初2"), Some("初二"));
        assert_eq!(normalize("7年级"), Some("初一"));
        assert_eq!(normalize("九年级"), Some("初三"));
        assert_eq!(normalize("高中一年级"), Some("高一"));
        assert_eq!(normalize("高3"), Some("高三"));
        assert_eq!(normalize("十年级"), Some("高一"));
        assert_eq!(normalize("十二年级"), Some("高三"));
        assert_eq!(normalize("小学三年级"), Some("三年级"));
        assert_eq!(normalize("小三"), Some("三年级"));
        assert_eq!(normalize("1年级"), Some("一年级"));
        assert_eq!(normalize("六年级"), Some("六年级"));
        assert_eq!(normalize(" 高 二 "), Some("高二"));
    }

    #[test]
    fn unknown_is_kept() {
        assert_eq!(normalize("奥创七"), None);
        assert_eq!(normalize("三"), None);
        assert_eq!(normalize("初四"), None);
        assert_eq!(normalize("小七"), None);
        assert_eq!(normalize_or_keep("奥创七"), "奥创七");
    }

    #[test]
    fn ordering() {
        let mut v: Vec<String> = ["高一", "奥创七", "初二", "三年级"].iter().map(|s| s.to_string()).collect();
        sort(&mut v);
        assert_eq!(v, vec!["三年级", "初二", "高一", "奥创七"]);
        assert_eq!(group_label("初二"), "八年级组");
        assert_eq!(group_label("高一"), "高一组");
        assert_eq!(group_label("三年级"), "三年级组");
    }

    #[test]
    fn graduation_year_calculation() {
        // 秋季学期（9~12月）导入：当前学年次年毕业
        assert_eq!(calc_grad_year("初一", 2026, 11), Some(2029));
        assert_eq!(calc_grad_year("初二", 2026, 11), Some(2028));
        assert_eq!(calc_grad_year("初三", 2026, 11), Some(2027));
        assert_eq!(calc_grad_year("一年级", 2026, 9), Some(2032));
        assert_eq!(calc_grad_year("高一", 2026, 10), Some(2029));
        // 春季学期（1~8月）导入：当前学年当年毕业
        assert_eq!(calc_grad_year("初三", 2027, 3), Some(2027));
        assert_eq!(calc_grad_year("八年级", 2027, 3), Some(2028));
        // 未知年级无法推算
        assert_eq!(calc_grad_year("奥创七", 2026, 11), None);
        // 字符串解析
        assert_eq!(calc_grad_year_from_datetime("初一", "2026-12-19 21:00:00"), Some(2029));
        assert_eq!(calc_grad_year_from_datetime("初二", "2026年10月"), Some(2028));
        assert_eq!(parse_grad_year("2029届"), Some(2029));
        assert_eq!(parse_grad_year("2029-06"), Some(2029));
        assert_eq!(parse_grad_year("28届"), Some(2028));
        assert_eq!(grad_label(Some(2029)), "2029届");
        // 毕业状态判定（7月起算已毕业）
        assert!(!is_graduated(2027, 2027, 6));
        assert!(is_graduated(2027, 2027, 7));
        assert!(is_graduated(2027, 2028, 1));
    }
}
