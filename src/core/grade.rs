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
}
