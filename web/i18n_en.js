/* =============================================================================
 * 校运会积分系统 · English display layer (v2.0)
 *
 * The app is written in Chinese. When the language is set to English (top-bar
 * "EN" button, or ?lang=en in the URL), this file translates what is on screen:
 * text nodes plus placeholder / title / aria-label attributes, as the page
 * renders them (MutationObserver). It never touches data, input values, Excel
 * exports, PNG images or print-outs — those keep the school's Chinese format.
 *
 * How lookup works (first hit wins):
 *   1. exact phrase in DICT;
 *   2. data words: grades, classes, events, units, gender (DATA rules below);
 *   3. phrase patterns: DICT keys containing {s} are wildcards; each captured
 *      piece is translated recursively (so 「女子100米」 inside a sentence
 *      becomes "Girls' 100m");
 *   4. split on separators (" · ", "、", " / ", "；") or （…） and translate parts.
 * Anything not found stays Chinese — a missing entry is never an error.
 *
 * Adding a phrase: put the exact Chinese text (whitespace collapsed) as the key.
 * In English values, {s} fills holes in order; {0} {1} … pick a hole by index.
 * ============================================================================= */
(function () {
  "use strict";
  var KEY = "sm-lang";
  function readLang() {
    try {
      var q = /[?&]lang=(en|zh)\b/.exec(location.search);
      if (q) { localStorage.setItem(KEY, q[1]); return q[1]; }
      return localStorage.getItem(KEY) === "en" ? "en" : "zh";
    } catch (e) { return "zh"; }
  }
  var LANG = readLang();
  var api = {
    lang: LANG,
    set: function (l) {
      try { localStorage.setItem(KEY, l); } catch (e) {}
      var u = location.href.replace(/([?&])lang=(en|zh)&?/, "$1").replace(/[?&]$/, "");
      if (u === location.href) location.reload(); else location.replace(u);
    },
    toggle: function () { api.set(LANG === "en" ? "zh" : "en"); },
    t: function (s) { return s; },
    apply: function () {},
    helpSwap: function () {}
  };
  window.I18N = api;
  if (LANG !== "en") return;
  document.documentElement.lang = "en";
  document.documentElement.classList.add("lang-en");

  /* ---------------------------------------------------------------- data words */
  var GRADE = {
    "一年级": 1, "二年级": 2, "三年级": 3, "四年级": 4, "五年级": 5, "六年级": 6,
    "初一": 7, "初二": 8, "初三": 9, "高一": 10, "高二": 11, "高三": 12,
    "七年级": 7, "八年级": 8, "九年级": 9
  };
  var GRADE_NUM = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 };
  var EVENT = {
    "跳远": "Long Jump", "跳高": "High Jump", "三级跳远": "Triple Jump",
    "实心球": "Medicine Ball Throw", "单手推实心球": "One-hand Medicine Ball Put",
    "投掷沙包": "Sandbag Throw", "投掷毽球": "Shuttlecock Throw", "毽球": "Shuttlecock",
    "摸高": "Vertical Reach", "立定三级蛙跳": "Standing Triple Frog Jump",
    "立定跳远": "Standing Long Jump", "跳绳": "Jump Rope", "铅球": "Shot Put",
    "引体向上": "Pull-ups", "仰卧起坐": "Sit-ups", "一分钟仰卧起坐": "1-min Sit-ups",
    "1分钟仰卧起坐": "1-min Sit-ups", "1分钟跳绳": "1-min Jump Rope", "跨栏": "Hurdles",
    "垒球": "Softball Throw", "掷垒球": "Softball Throw", "标枪": "Javelin", "铁饼": "Discus",
    "拔河": "Tug of War", "接力": "Relay", "跳长绳": "Long Rope Jump", "踢毽子": "Shuttlecock Kicking",
    "坐位体前屈": "Sit and Reach", "篮球": "Basketball", "足球": "Football", "排球": "Volleyball"
  };
  var WORD = {
    "男": "M", "女": "F", "男子": "Boys", "女子": "Girls", "通用": "Mixed",
    "时间": "Time", "米": "m", "个": "count", "距离": "Distance", "高度": "Height",
    "分数": "Points", "次数": "Count", "集体": "Team", "个人": "Individual",
    "径赛": "Track", "田赛": "Field", "全部": "All", "初中": "Middle school",
    "小学": "Primary school", "高中": "High school"
  };
  function grade(g) { return GRADE[g] ? "Grade " + GRADE[g] : null; }
  function gShort(g) { return GRADE[g] ? "G" + GRADE[g] : null; }
  function eventName(s) {
    var m = /^(女子|男子)?\s*(.+)$/.exec(s);
    if (!m) return null;
    var base = m[2], en = EVENT[base], r;
    if (!en && (r = /^(\d+)\s*[×xX*]\s*(\d+)\s*米(?:迎面)?接力$/.exec(base))) en = r[1] + "×" + r[2] + "m Relay";
    if (!en && (r = /^(\d+)\s*米(栏|跨栏)?$/.exec(base))) en = r[1] + "m" + (r[2] ? " Hurdles" : "");
    if (!en && (r = /^(\d+)\s*分钟(.+)$/.exec(base)) && EVENT[r[2]]) en = r[1] + "-min " + EVENT[r[2]];
    if (!en) return null;
    return m[1] ? (m[1] === "女子" ? "Girls' " : "Boys' ") + en : en;
  }
  function data(s) {
    var r, g;
    if (WORD[s]) return WORD[s];
    if ((g = grade(s))) return g;
    // 初三1班 / 初三(1)班 / 初三（1）班 / 高一(3)班
    if ((r = /^(.+?)\s*[(（]?\s*(\d+)\s*[)）]?\s*班$/.exec(s)) && grade(r[1])) return grade(r[1]) + " Class " + r[2];
    // 初一1 / 初一(2)
    if ((r = /^(.+?)\s*[(（]?\s*(\d+)\s*[)）]?$/.exec(s)) && gShort(r[1])) return gShort(r[1]) + "-" + r[2];
    if ((r = /^(\d+)\s*班$/.exec(s))) return "Class " + r[1];
    // 七年级组 / 初一组
    if ((r = /^(.+?)组$/.exec(s)) && grade(r[1])) return grade(r[1]) + " division";
    if ((r = /^([一二三四五六七八九])年级组$/.exec(s))) return "Grade " + GRADE_NUM[r[1]] + " division";
    if ((r = /^(\d+(?:\.\d+)?)\s*米$/.exec(s))) return r[1] + " m";
    if ((r = /^(\d+(?:\.\d+)?)\s*秒$/.exec(s))) return r[1] + " s";
    if ((r = /^(\d+)\s*人$/.exec(s))) return r[1] + (r[1] === "1" ? " person" : " people");
    if ((r = /^(\d+)\s*项$/.exec(s))) return r[1] + (r[1] === "1" ? " event" : " events");
    if ((r = /^(\d+)\s*条$/.exec(s))) return r[1] + (r[1] === "1" ? " entry" : " entries");
    if ((r = /^(\d+)\s*次$/.exec(s))) return r[1] + "×";
    if ((r = /^(\d+)\s*分$/.exec(s))) return r[1] + " pts";
    if ((r = /^(\d+)\s*个$/.exec(s))) return r[1];
    if ((r = /^(\d+)\s*天$/.exec(s))) return r[1] + (r[1] === "1" ? " day" : " days");
    if ((r = /^(\d+)\s*步$/.exec(s))) return r[1] + (r[1] === "1" ? " step" : " steps");
    return eventName(s);
  }

  /* ---------------------------------------------------------------- phrases */
  var DICT = {
    // ---- app shell, navigation
    "校运会积分系统": "Sports Meet Scoring System",
    "校运会成绩管理": "Sports meet results",
    "校运会积分系统 · 单机版 · 开源": "Sports Meet Scoring System · Standalone · Open source",
    "{s} · {s}校运会积分系统": "{s} · {s} Sports Meet Scoring",
    "进 入 系 统": "ENTER",
    "关于本系统": "About",
    "关于": "About",
    "关 闭": "Close",
    "关闭": "Close",
    "报名 · 编排 · 计分 · 大屏，一站式校运会管理平台": "Entries · Schedule · Scoring · Live board — everything for your sports meet",
    "· 本机运行 · 数据不出校": "· Runs on this computer · Data stays at school",
    "本机运行 · 数据不出校": "Runs on this computer · Data stays at school",
    "同和中学 2026届二班 制作 · Rust 核心版": "Made by Class 2 (Class of 2026), Tonghe Middle School · Rust core",
    "同和中学 2026届二班 制作": "Made by Class 2 (Class of 2026), Tonghe Middle School",
    "同和中学 2026届十三班 使用 Opus 5.5 优化": "Refined with Opus 5.5 by Class 13 (Class of 2026), Tonghe Middle School",
    "愿每一次冲刺，都被温柔记下。": "May every sprint be remembered with care.",
    "愿每一个名次，都经得起核对。": "May every ranking stand up to checking.",
    "—— 由 Z.ai 清言（GLM）结对编程倾力打造": "— Pair-programmed with Z.ai ChatGLM",
    "—— 由 Claude Opus 5.5 精心打磨": "— Polished with Claude Opus 5.5",
    "完全离线运行 · 不联网也能使用全部功能": "Fully offline · every feature works without internet",
    "Version {s} · 完全离线 · 界面 2.0": "Version {s} · Fully offline · UI 2.0",
    "v{s} · 界面 2.0": "v{s} · UI 2.0",
    "田赛/径赛成绩解析 · 自动排名赋分 · 破纪录加分": "Track & field result parsing · automatic ranking & points · record bonus",
    "SSE 推送 · 成绩变动即刻上屏": "SSE push · results appear on screen instantly",
    "数据本机保存，支持多格式导入导出": "Data saved locally; import/export in many formats",
    "核心 + 扩展架构": "Core + extensions architecture",
    "哈希链防篡改": "Hash-chain tamper protection",
    "签名令牌": "Signed tokens",
    "v1.5 新增能力": "New in v1.5",
    "主导航": "Main navigation",
    "赛前准备": "Before the meet",
    "赛事进行": "During the meet",
    "系统": "System",
    "项目管理": "Events",
    "班级与学生": "Classes & Students",
    "报名": "Entries",
    "赛程编排": "Schedule",
    "成绩录入": "Results Entry",
    "报表中心": "Reports",
    "实时大屏": "Live Board",
    "系统设置": "Settings",
    "诊断": "Diagnostics",
    "使用教程": "Help",
    "项目管理（Ctrl+1）": "Events (Ctrl+1)",
    "班级与学生（Ctrl+2）": "Classes & Students (Ctrl+2)",
    "报名（Ctrl+3）": "Entries (Ctrl+3)",
    "赛程编排（Ctrl+4）": "Schedule (Ctrl+4)",
    "成绩录入（Ctrl+5）": "Results Entry (Ctrl+5)",
    "报表中心（Ctrl+6）": "Reports (Ctrl+6)",
    "实时大屏（Ctrl+7）": "Live Board (Ctrl+7)",
    "系统设置（Ctrl+8）": "Settings (Ctrl+8)",
    "诊断（Ctrl+9）": "Diagnostics (Ctrl+9)",
    "使用教程（F1）": "Help (F1)",
    "使用教程（含局域网部署）": "Help (incl. LAN setup)",
    "搜索 / 跳转": "Search / Jump",
    "搜索": "Search",
    "搜索页面、功能、学生…": "Search pages, actions, students…",
    "搜索页面、功能与学生（Ctrl+K）": "Search pages, actions and students (Ctrl+K)",
    "输入页面、功能或学生姓名…": "Type a page, action or student name…",
    "全局搜索": "Global search",
    "全局搜索 / 命令面板": "Global search / command palette",
    "没有匹配的结果": "No matches",
    "页面": "Pages",
    "功能": "Actions",
    "学生": "Students",
    "收起侧栏": "Collapse sidebar",
    "收起 / 展开侧栏": "Collapse / expand sidebar",
    "服务运行正常": "Service running",
    "服务未连接": "Service not connected",
    "与本机服务的连接状态": "Connection to the local service",
    "与本机服务的连接已断开，请确认程序窗口仍在运行": "Lost connection to the local service. Make sure the program window is still running",
    "已重新连接到本机服务": "Reconnected to the local service",
    "网络不可达，请确认服务仍在运行": "Network unreachable. Make sure the service is still running",
    "切换亮/暗主题": "Toggle light/dark theme",
    "切换主题": "Toggle theme",
    "切换亮色 / 暗色主题": "Toggle light / dark theme",
    "切换舒适 / 紧凑密度": "Toggle comfortable / compact density",
    "已切换为紧凑密度": "Switched to compact density",
    "已切换为舒适密度": "Switched to comfortable density",
    "亮色": "Light",
    "暗色": "Dark",
    "↩ 撤销": "↩ Undo",
    "撤销": "Undo",
    "撤销最近一次破坏性操作": "Undo the last destructive action",
    "撤销最近一次操作": "Undo the last action",
    "可撤销：{s}{s}": "Can undo: {s}{s}",
    "（还可撤销 {s} 步）": " ({s} more steps can be undone)",
    "当前没有可撤销的操作": "Nothing to undo",
    "没有可撤销的操作": "Nothing to undo",
    "暂无可撤销的操作": "Nothing to undo yet",
    "{s}-{s}-{s} 周{s}": "{0}-{1}-{2} {3}",
    "日": "Sun", "一": "Mon", "二": "Tue", "三": "Wed", "四": "Thu", "五": "Fri", "六": "Sat",
    "使用教程 ｜ 把 Excel / CSV 直接拖进窗口即可导入 ｜ 快捷键：": "Help | Drag Excel / CSV into the window to import | Shortcuts:",
    "切换页面 ｜": "switch page |",
    "切换页面": "Switch page",
    "搜索 ｜": "search |",
    "快捷键一览 ｜ 数据：": "shortcut list | Data:",
    "｜ 备份：": "| Backups:",
    "｜ 日志：": "| Logs:",
    "快捷键一览": "Keyboard shortcuts",
    "快捷键": "Shortcuts",
    "关闭弹窗 / 面板": "Close dialog / panel",
    "打印当前页面": "Print current page",
    "保存当前项目成绩": "Save results of current event",
    "Ctrl K 或 /": "Ctrl K or /",
    "帮助": "Help",
    "教程": "Help",
    "数据": "Data",
    "工具": "Tools",
    "有未保存的修改": "You have unsaved changes",
    "的成绩修改，离开后这些修改会丢失。": " has unsaved result changes; leaving will lose them.",
    "当前项目有": "The current event",
    "放弃修改并离开": "Discard and leave",
    "成绩尚未保存": "Results not saved yet",
    "未保存": "Unsaved",
    "[导航] 未知页面": "[nav] Unknown page",

    // ---- common buttons / words
    "确定": "OK", "取消": "Cancel", "完成": "Done", "保存": "Save", "删除": "Delete", "删": "Del",
    "编辑": "Edit", "添加": "Add", "清空": "Clear", "全选": "Select all", "全不选": "Select none",
    "全部": "All", "是": "Yes", "否": "No", "未知": "Unknown", "无": "None", "或": "or", "与": "and",
    "下一步": "Next", "开始": "Start", "执行": "Run", "选择": "Select", "解析": "Parse", "显示": "Show",
    "收起": "Collapse", "知道了": "Got it", "重连": "Reconnect", "全屏": "Fullscreen", "导入": "Import",
    "覆盖": "Overwrite", "不覆盖": "Don't overwrite", "不限": "No limit", "不指定": "Not set",
    "大": "Large", "中": "Medium", "小": "Small", "特大": "Extra large", "标题": "Title", "时钟": "Clock",
    "模式": "Mode", "版本": "Version", "主题": "Theme", "类型": "Type", "类别": "Category", "备注": "Notes",
    "名次": "Rank", "姓名": "Name", "班级": "Class", "年级": "Grade", "性别": "Gender", "班号": "Class no.",
    "项目": "Event", "成绩": "Result", "得分": "Points", "总分": "Total", "合计": "Total", "人员": "People",
    "人": "people", "条": "entries", "次": "times", "分": "pts", "第": "No.", "将": "Will", "的": "",
    "参赛者": "Athlete", "参赛队": "Team", "场地": "Venue", "赛程": "Schedule", "设置": "Settings",
    "报表": "Reports", "大屏": "Live board", "成功": "Success", "失败": "Failed", "失败：": "Failed: ",
    "异常": "Error", "就绪": "Ready", "不可用": "Unavailable", "无效": "Invalid", "已编排": "Scheduled",
    "综合": "Combining", "增量": "incremental", "时长": "Duration", "缺少": "Missing", "解锁": "Unlock",
    "危险操作": "Dangerous action", "确认执行": "Confirm", "永久删除": "Delete permanently",
    "确认清空": "Confirm clear", "确认导入": "Confirm import", "覆盖恢复": "Overwrite & restore",
    "保存失败": "Save failed", "保存失败：": "Save failed: ", "删除失败：": "Delete failed: ",
    "导出失败": "Export failed", "读文件失败": "Could not read file", "读文件失败：": "Could not read file: ",
    "导入失败：": "Import failed: ", "操作失败": "Action failed", "编排失败：": "Scheduling failed: ",
    "加载赛程失败：": "Could not load schedule: ", "加载分组失败：": "Could not load heats: ",
    "下载失败：{s}": "Download failed: {s}", "已下载 {s}": "Downloaded {s}",
    "预检失败：{s}": "Pre-check failed: {s}", "初始化失败：{s}": "Initialization failed: {s}",
    "清空失败：{s}": "Clear failed: {s}", "恢复完成：{s}": "Restore complete: {s}",
    "JSON 格式不正确": "Invalid JSON",
    "（续）": " (cont.)",
    "…还有 {s} 条": "…{s} more",
    "……另有 {s} 条": "…{s} more",
    "等 {s} 名": "and {s} more",
    "第 {s} / {s} 页": "Page {s} / {s}",
    "共 {s} 项": "{s} total",
    "共 {s} 人": "{s} people",
    "{s} / {s} 人": "{s} / {s} people",
    "{s}（{s} 人）": "{s} ({s} people)",
    "{s} 秒": "{s} s",
    "{s}张": "{s} sheets",
    "{s}个项目": "{s} events",
    "{s}组": "{s} division",
    "{s}：{s} 分": "{s}: {s} pts",
    "{s} 分": "{s} pts",
    "{s} 人": "{s} people",
    "{s} 次": "{s}×",
    "{s} 次（{s}）": "{s}× ({s})",
    "{s} 项 · {s}": "{s} items · {s}",
    "数值 {s}": "value {s}",

    // ---- events page
    "创建比赛项目、设置校纪录，查看每个项目的报名情况。": "Create events, set school records and see who entered each event.",
    "新建项目": "New event",
    "编辑项目 · {s}": "Edit event · {s}",
    "项目名称": "Event name",
    "性别分组": "Gender",
    "成绩单位": "Result unit",
    "校纪录（可空）": "School record (optional)",
    "计时如 13\"50 或 2'52\"94；距离如 5.23": "Time like 13\"50 or 2'52\"94; distance like 5.23",
    "保存项目": "Save event",
    "取消编辑": "Cancel editing",
    "项目列表": "Event list",
    "还没有项目，先用上方表单创建": "No events yet. Create one with the form above",
    "暂无项目": "No events",
    "还没有项目": "No events yet",
    "已报 {s}": "{s} entered",
    "已报 {s} 项": "{s} events entered",
    "校纪录 {s}": "Record {s}",
    "校纪录：{s}": "School record: {s}",
    "该项目暂无校纪录": "No school record for this event",
    "报名名单": "Entry list",
    "报名名单 ·": "Entry list ·",
    "还没有人报名": "No entries yet",
    "该项目还没有报名者": "No one has entered this event yet",
    "退报": "Withdraw",
    "已退报，可撤销": "Withdrawn (can undo)",
    "·集体": "·team",
    "集体": "Team",
    "项目已创建": "Event created",
    "项目已更新": "Event updated",
    "项目已删除，可撤销": "Event deleted (can undo)",
    "请填写项目名称": "Please enter an event name",
    "删除项目「{s}」": "Delete event “{s}”",
    "即将永久删除项目「{s}」。": "Event “{s}” will be permanently deleted.",
    "输入项目名称「{s}」以确认": "Type the event name “{s}” to confirm",
    "名称不匹配，未删除": "Name did not match; nothing deleted",
    "该操作将同时删除：": "This will also delete:",
    "条报名记录、": " entries, ",
    "条成绩记录，且可通过「撤销」恢复。": " results. You can restore them with Undo.",
    "将同时删除其": "This also deletes",
    "条报名、": " entries, ",
    "条成绩，可通过「撤销」恢复。": " results. You can restore them with Undo.",
    "（{s}）": " ({s})",
    "{s}（{s}·集体）": "{s} ({s}·team)",

    // ---- students page
    "按姓名 / 班级快速筛选…": "Filter by name / class…",
    "添加学生": "Add student",
    "新增学生": "New student",
    "批量粘贴添加": "Paste to add in bulk",
    "导入名单（Excel/CSV）": "Import roster (Excel/CSV)",
    "导入报名表（含项目）": "Import entry form (with events)",
    "粘贴导入": "Import pasted text",
    "⬇ 下载名单模板": "⬇ Download roster template",
    "⬇ CSV 名单模板": "⬇ CSV roster template",
    "⬇ 下载 Excel 模板": "⬇ Download Excel template",
    "⬇ 下载 CSV 模板": "⬇ Download CSV template",
    "下载模板": "Download template",
    "导入名单": "Import roster",
    "下一步：去报名 →": "Next: go to Entries →",
    "① 先导名单": "① Roster first",
    "② 整表一次导入（原有方式，仍然保留）": "② Whole form in one go (original method, still available)",
    "：上传 Excel / CSV，表头只要有": ": upload Excel / CSV; the header only needs",
    "两列）即可，": " columns),",
    "（或": "(or",
    "，已存在的学生自动跳过，": "; existing students are skipped,",
    "只加人不建报名": "adds people without creating entries",
    "。 导入": ". Import",
    "导入前先预览；已经在系统里的学生自动跳过，不会覆盖。GBK / UTF-8 编码的 CSV 都能认。": "You see a preview first; students already in the system are skipped, never overwritten. GBK and UTF-8 CSV both work.",
    "请先选择名单文件（.xlsx / .csv）": "Choose a roster file first (.xlsx / .csv)",
    "请先选择报名表文件；或先下载模板，填好后再上传": "Choose an entry-form file first, or download the template, fill it in and upload it",
    "名单导入完成：学生 +{s}": "Roster imported: +{s} students",
    "名单导入失败：{s}": "Roster import failed: {s}",
    "只加人，未创建任何报名": "Added people only; no entries created",
    "现有名单与报名。 导完点「下一步：去报名」，在报名页勾选学生 → 选项目。": "existing roster and entries. When done, click “Next: go to Entries”, tick students and pick events.",
    "→ 用 Excel 填好姓名、班别、在项目列打": "→ fill in name and class in Excel and tick",
    "的：重复的学生/报名会自动跳过并列出，不会覆盖现有数据；也不会覆盖上面「导入名单」加进来的人。": ": duplicate students/entries are skipped and listed; existing data is never overwritten, including people added by “Import roster” above.",
    "（男女分节、项目列打勾）也能直接传，不用重抄。 导入是": "(boys/girls sections, ticks in event columns) uploads as is — no retyping. Import is",
    "旧报名表": "Old entry forms",
    "高级：直接粘贴 JSON（脚本生成的旧格式）": "Advanced: paste JSON (old script-generated format)",
    "粘贴 baoming_import.py 生成的 JSON（含 students / registrations 字段）": "Paste the JSON produced by baoming_import.py (with students / registrations)",
    "JSON 里没有 students 数组": "The JSON has no students array",
    "导出当前列表": "Export current list",
    "把当前筛选出来的学生导出成 CSV（Excel 可直接打开）": "Export the filtered students as CSV (opens in Excel)",
    "已导出 {s} 人": "Exported {s} people",
    "当前列表是空的": "The current list is empty",
    "全部学生": "All students",
    "已报名": "Entered",
    "未报名": "Not entered",
    "只看未报名": "Not entered only",
    "按报名情况筛选": "Filter by entry status",
    "全部年级": "All grades",
    "全部班级": "All classes",
    "报名情况：系统里共": "Entry status: the system has",
    "名学生，": " students,",
    "名学生， 已报名": " students, entered",
    "， 未报名": ", not entered",
    "本视图 {s} 人 · 未报名 {s} 人": "{s} in view · {s} not entered",
    "本视图的学生都已报过名——取消「只看未报名」查看全部": "Everyone in this view has entered — untick “Not entered only” to see all",
    "该视图暂无学生，先去「班级与学生」导入名单": "No students in this view. Import a roster in “Classes & Students” first",
    "暂无学生，把名单拖进窗口即可导入": "No students yet. Drag a roster into the window to import",
    "这个筛选条件下没有学生": "No students match this filter",
    "一项都没报": "No events entered",
    "删除学生「{s}」": "Delete student “{s}”",
    "即将删除学生「{s}」及其全部报名与成绩。": "Student “{s}” and all of their entries and results will be deleted.",
    "学生已删除，可撤销": "Student deleted (can undo)",
    "请填写姓名": "Please enter a name",
    "已添加：{s}": "Added: {s}",
    "批量添加学生 {s} 人": "Bulk-added {s} students",
    "跳过：{s}": "Skipped: {s}",
    "{s}（该班级已有同名学生）": "{s} (same name already in that class)",

    // ---- entries (register) page
    "按人或按班报名，系统自动校验限项与性别；可只看未报名学生。": "Enter students one by one or by class; event limits and gender are checked automatically.",
    "报名方式": "Entry mode",
    "单人报名": "One student",
    "整班报名": "Whole class",
    "清空报名": "Clear entries",
    "按范围一键清空报名，可一次撤销恢复": "Clear entries in a range; one Undo restores them",
    "报名到所选项目": "Enter into selected events",
    "请先勾选学生": "Tick students first",
    "请先在左侧点选一名学生": "Pick a student on the left first",
    "成功报名 {s} 人": "{s} entered",
    "已报名：{s} → {s}": "Entered: {s} → {s}",
    "强制性别匹配报名": "Enforce gender match",
    "全选当前列表": "Select all in list",
    "全选/全不选": "Select all/none",
    "已选": "Selected",
    "已选择：{s}": "Selected: {s}",
    "勾选项目 →": "Tick events →",
    "只看未报此项目": "Not in this event only",
    "（请先打开报名页加载项目）": "(open the Entries page first to load events)",
    "推荐项目：": "Suggested events:",
    "清空范围": "Range to clear",
    "全部报名": "All entries",
    "只清某个年级": "One grade only",
    "只清某个班级": "One class only",
    "连带个人成绩": "Also delete individual results",
    "连带删除对应的个人成绩": "Also delete the matching individual results",
    "按范围删除报名，": "Delete entries in a range,",
    "点一次「撤销」即可全部恢复": "one Undo restores everything",
    "该范围内没有报名记录": "No entries in this range",
    "即将清空 {s} 条报名记录。": "{s} entries will be cleared.",
    "已清空 {s} 条报名、{s} 条成绩，点一次「撤销」可全部恢复": "Cleared {s} entries and {s} results; one Undo restores everything",
    "智能出场推荐": "Smart entry suggestions",
    "生成推荐": "Suggest",
    "推荐基于同项目历史成绩的可解释打分，仅供参考，最终以教师判断为准": "Suggestions are explainable scores based on past results in the same event — for reference only; teachers decide",
    "而非决定：请结合学生当天状态、课业安排自行判断后手动报名。": "not a decision: consider each student's condition and schedule, then enter them manually.",
    "每条都给出理由": "every suggestion comes with reasons",
    "历史成绩优势 70%": "Past-result advantage 70%",
    "发挥稳定性 20%": "Consistency 20%",
    "参与度 10%": "Participation 10%",
    "· 权重：成绩 0.7 / 稳定 0.2 / 参与 0.1 ·": "· weights: result 0.7 / consistency 0.2 / participation 0.1 ·",
    "权重：成绩 {s} / 稳定 {s} / 参与 {s}": "weights: result {s} / consistency {s} / participation {s}",
    "本项目没有候选：可能是还没有学生，或性别与项目要求不匹配。": "No candidates for this event: there may be no students yet, or the genders don't match.",
    "暂无该项目历史成绩，建议手工判断": "No past results for this event; decide by hand",
    "历史最好 {t}": "Best {s}",
    "· 历史最好": "· best",
    "{s} · 历史最好 {s}": "{s} · best {s}",
    "（组内领先）": " (leads the group)",
    "仅 {t} 次成绩，稳定性按中性计": "only {s} result(s); consistency counted as neutral",
    "已在本项目名单中": "already in this event",
    "{s}；{s}；{s}；{s}": "{s}; {s}; {s}; {s}",
    "{s}；{s}；{s}": "{s}; {s}; {s}",

    // ---- schedule page
    "一键生成秩序册，实时检查场地冲突、兼项撞车与休息不足。": "Generate the meet program in one click; venue clashes, double-booked athletes and short rests are checked live.",
    "一键编排": "Auto-schedule",
    "一键编排赛程": "Auto-schedule",
    "编排中…": "Scheduling…",
    "清空赛程": "Clear schedule",
    "已清空赛程": "Schedule cleared",
    "将清除已编排的全部时段，场地与单元保留。可随时重新「一键编排」。": "All scheduled slots will be removed; venues and sessions stay. You can run Auto-schedule again any time.",
    "冲突自检 + 一键编排": "Conflict check + auto-schedule",
    "冲突与提示": "Conflicts & notes",
    "{s} 个冲突 · ": "{s} conflicts · ",
    "个冲突 ·": "conflicts ·",
    "个警告 ·": "warnings ·",
    "{s} 个警告 · {s} 条提示": "{s} warnings · {s} notes",
    "{s} 条提示": "{s} notes",
    "条提示": "notes",
    "{s} 条提示（不影响编排，可稍后处理）": "{s} notes (do not block scheduling; handle later)",
    "条提示（不影响编排，可稍后处理）": "notes (do not block scheduling; handle later)",
    "[提示]": "[note]",
    "[警告]": "[warning]",
    "「{s}」有 {s} 人报名，但还没有排进赛程": "“{s}” has {s} entries but is not scheduled yet",
    "项目「{s}」还没有人报名": "Event “{s}” has no entries yet",
    "场地与单元配置": "Venues & sessions",
    "场地名": "Venue name",
    "承办径赛": "Hosts track",
    "承办田赛": "Hosts field",
    "+ 加场地": "+ Add venue",
    "保存场地": "Save venues",
    "场地已保存": "Venues saved",
    "新场地": "New venue",
    "田径跑道": "Running track",
    "田赛区（沙坑/投掷）": "Field area (pit / throws)",
    "赛程天数": "Days",
    "应用天数（重建单元）": "Apply days (rebuild sessions)",
    "已重建为": "Rebuilt as",
    "天单元": "-day sessions",
    "系统按「竞赛单元」（第几天·上午/下午）把项目铺到各场地。径赛进跑道、田赛进田赛区， 两类场地": "Events are laid out per session (day · morning/afternoon) across venues. Track events go to the track, field events to the field area; both kinds of venue",
    "同时开工": "run at the same time",
    "。编排后下方会实时标出": ". After scheduling, the list below flags",
    "场地冲突 / 兼项撞车 / 休息不足": "venue clashes / double-booked athletes / short rests",
    "等隐患， 不用等到现场才发现。": "and similar problems, so you don't find out on the day.",
    "单元时间取常见安排（上午 08:00–11:30、下午 14:00–17:00），留中午休息。 若贵校场地比默认多（如有两个田径场），在上方加一行即可——系统会自动并行铺排。": "Sessions use a common plan (morning 08:00–11:30, afternoon 14:00–17:00) with a lunch break. If your school has more venues (e.g. two tracks), add a row above and the system schedules them in parallel.",
    "日程表（秩序册）": "Timetable (meet program)",
    "赛程编排（秩序册）": "Schedule (meet program)",
    "还没有竞赛单元。": "No sessions yet.",
    "本单元暂未编排项目。": "No events in this session yet.",
    "第{s}天上午 · {s}": "Day {s} morning · {s}",
    "第{s}天下午 · {s}": "Day {s} afternoon · {s}",
    "补齐未排": "Schedule the rest",
    "清空重排": "Clear and redo",
    "{s} 个未能排入（场地或时间不足，可在下方加场地后重排）": "{s} could not be placed (not enough venues or time; add venues below and redo)",
    "个未能排入（场地或时间不足，可在下方加场地后重排）": "could not be placed (not enough venues or time; add venues below and redo)",
    "分组与分道": "Heats & lanes",
    "分组/分道": "Heats/lanes",
    "分组与分道 ·": "Heats & lanes ·",
    "分组与分道 · {s}": "Heats & lanes · {s}",
    "组数": "Heats",
    "道次": "Lane",
    "出场序": "Order",
    "该项目暂无报名学生。": "No students entered in this event.",
    "场地#": "Venue #",
    "项目#": "Event #",

    // ---- results page
    "录入成绩后计算名次与赋分；Ctrl+S 快速保存。": "Enter results, then compute ranks and points; Ctrl+S saves.",
    "保存全部": "Save all",
    "计算名次与赋分": "Compute ranks & points",
    "CSV模板": "CSV template",
    "导入CSV": "Import CSV",
    "导入成绩公布表": "Import results sheet",
    "粘贴表格导入": "Paste a table",
    "清空该项目成绩": "Clear this event's results",
    "即将清空「{s}」的全部成绩记录。": "All results of “{s}” will be cleared.",
    "即将清空「": "All results of “",
    "」的全部成绩记录，可通过「撤销」恢复。": "” will be cleared. You can restore them with Undo.",
    "已清空 {s} 条成绩，可撤销": "Cleared {s} results (can undo)",
    "已删除 {s} 条集体成绩": "Deleted {s} team results",
    "只看未录完的项目": "Unfinished events only",
    "没有未录完的项目": "No unfinished events",
    "已录完": "Done",
    "已录": "Entered",
    "未录成绩": "No results",
    "已录成绩": "Results entered",
    "已录/参赛人数": "Entered / athletes",
    "这个项目分 {s} 个年级，请先在上方选择": "This event has {s} grades — pick one above first",
    "没有匹配的行——清空搜索，或把筛选改回「全部」": "No matching rows — clear the search or set the filter back to “All”",
    "当前筛选下没有待填的行了": "No more empty rows in this filter",
    "回车跳下一条": "Enter jumps to the next row",
    "搜索姓名": "Search name",
    "搜索姓名或班级，如 张三 / 初二3": "Search name or class, e.g. Zhang San / 初二3",
    "从本项目删除所选": "Remove selected from this event",
    "从本项目删除（退报并删除成绩）": "Remove from this event (withdraw and delete result)",
    "删除 = 退报并删除本项目成绩，其他项目不受影响；可撤销": "Remove = withdraw and delete this event's result; other events unaffected; can undo",
    "取消选择": "Clear selection",
    "从「{s}」删除 {s} 名参赛者": "Remove {s} athletes from “{0}”",
    "并删除这些参赛者在本项目的成绩：": "and delete their results in this event:",
    "并删除这些参赛者在本项目的成绩": "and delete their results in this event",
    "其他项目不受影响；删错了可以点顶栏「↩ 撤销」一次恢复。": "Other events are not affected; if you removed the wrong one, click “↩ Undo” in the top bar.",
    "已删除 {s} 名参赛者，名次已重新计算": "Removed {s} athletes; ranks recomputed",
    "将删除「": "Will delete “",
    "」的报名记录：": "” entries:",
    "将删除这些班级在本项目的成绩": "This deletes these classes' results in this event",
    "名参赛者": " athletes",
    "如 12": "e.g. 12",
    "如 5.23": "e.g. 5.23",
    "如 13\"02 或 1'09\"99": "e.g. 13\"02 or 1'09\"99",
    "保存后自动计算名次与赋分": "Ranks and points are computed automatically after saving",
    "成绩已保存": "Results saved",
    "已保存，其中 {s} 条成绩格式无效": "Saved; {s} result(s) have an invalid format",
    "，名次与得分已自动更新": "; ranks and points updated",
    "已保存，其中 {s} 条成绩格式无效，名次与得分已自动更新": "Saved; {s} result(s) have an invalid format; ranks and points updated",
    "这条成绩格式不认识，已按原文保存": "Result format not recognized; saved as typed",
    "成绩格式不认识": "Result format not recognized",
    "识别为无效成绩": "Read as invalid result",
    "计算完成：{s} 条有效成绩，{s} 人/队获得名次与得分": "Done: {s} valid results; {s} athletes/teams ranked and scored",
    "已排名次": "Ranked",
    "破纪录": "Record!",
    "破纪录加分": "Record bonus",
    "（原文「{s}」将按弃权/未参赛处理）": " (“{s}” will count as withdrawn / did not compete)",
    "先在「成绩录入」选择项目": "Pick an event in Results Entry first",
    "「成绩录入」页还没选项目": "No event selected in Results Entry yet",
    "「成绩录入」页当前选中的项目": "The event selected in Results Entry",
    "请先创建项目": "Create an event first",
    "⚠ 统计提示：以下参赛者的成绩偏离同类成绩较远，请复核：{s}": "⚠ Statistical check: these results are far from the rest — please double-check: {s}",
    "径赛录入时间（越小越优）；田赛录入米数/个数（越大越优）": "Track: enter times (lower is better); field: metres / counts (higher is better)",
    "宽容成绩解析预览": "Lenient result parsing preview",
    "随手写：13秒2 / 1分23秒45 / １２.５ / 4米56 / 弃权": "Write it any way: 13秒2 / 1分23秒45 / １２.５ / 4米56 / 弃权",
    "先让系统翻译一遍，确认无误再填表": "Let the system read it first; fill the table once it looks right",
    "先写点什么，例如 13秒2": "Type something first, e.g. 13秒2",
    "解析完成": "Parsed",
    "解析完成，{s} 条格式无效": "Parsed; {s} invalid",
    "听不懂": "Not understood",
    "请改用 13.2 或 1分23秒45 这类写法": "Use a form like 13.2 or 1分23秒45",
    "未知格式，保持不变": "Unknown format; left unchanged",
    "解析并填充": "Parse and fill",
    "直接上传学校现用的《成绩公布表》（.xlsx，每个项目一个工作表）。 先点": "Upload the school's own results sheet (.xlsx, one worksheet per event). First click",
    "预览匹配": "Preview matches",
    "看清哪几行对不上，再确认导入；成绩表里出现的学生若还没报名，会自动补报名。": "to see which rows don't match, then confirm. Students in the sheet who have no entry yet are entered automatically.",
    "先选一个 .xlsx 成绩公布表": "Choose an .xlsx results sheet first",
    "匹配 {s}/{s} 行，确认无误再导入": "{s}/{s} rows matched — check, then import",
    "确认导入 {s} 条成绩": "Import {s} results",
    "确认导入成绩公布表": "Confirm results-sheet import",
    "确认导入 AI 表格": "Confirm pasted-table import",
    "先把 AI 整理好的表格粘进来": "Paste the table first",
    "从 Excel / WPS 里选中四列": "Select the four columns in Excel / WPS",
    "复制，直接粘到这里。 制表符、逗号分隔、Markdown 表格都认，列的顺序也不限。（整张表格文件请直接拖进窗口。）": "copy and paste here. Tabs, commas and Markdown tables all work, in any column order. (For a whole spreadsheet file, just drag it into the window.)",
    "项目 班级 姓名 成绩": "Event Class Name Result",
    "将把匹配成功的成绩写入各项目，并把未报名的学生": "Matched results go into their events, and students without an entry",
    "匹配成功的成绩会写入各项目，未报名的学生": "Matched results go into their events; students without an entry",
    "，同时登记报名。": " are entered at the same time.",
    "已存在的成绩会被覆盖，可用「撤销」恢复。": "Existing results are overwritten; Undo restores them.",
    "已导入 {s} 条成绩，自动算分 {s} 个项目": "Imported {s} results; scored {s} events automatically",
    "确认后：成绩写入对应项目；表里出现但还没报名的学生会自动补报名；涉及的项目自动算名次与得分。": "After confirming: results go into their events, students in the sheet without an entry are entered, and the events are ranked and scored.",
    "学校《成绩公布表》.xlsx（一本多个项目、一页多个项目都行），或单项目成绩 CSV（如 编号/姓名/成绩）。 没写项目名的表，会归入上面选中的项目。导入后自动算名次与得分。": "The school's results sheet .xlsx (many events per workbook or per sheet is fine), or a single-event CSV (e.g. No./Name/Result). Files without an event name go into the event selected above. Ranks and points are computed after import.",
    "把成绩表拖进来，或点这里选文件": "Drag a results sheet here, or click to choose a file",
    "成绩模板-{s}.csv": "results-template-{s}.csv",
    "导入 {s} 人": "Import {s} people",
    "数值 ": "value ",

    // ---- import dialog (drag & drop)
    "导入预览": "Import preview",
    "导入预览 · 识别为「{s}」": "Import preview · detected as “{s}”",
    "导入完成 · {s}": "Import complete · {s}",
    "正在识别文件内容…": "Reading the file…",
    "识别为": "Detected as",
    "自动识别": "Auto-detect",
    "成绩表": "Results sheet",
    "报名表（学生 + 报名项目）": "Entry form (students + events)",
    "学生名单（只加人）": "Student roster (adds people only)",
    "学生名单 / 报名表 自动识别": "Roster / entry form auto-detect",
    "没写项目名的行归入": "Rows without an event go to",
    "不指定（只认表里写了项目名的）": "None (only rows that name an event)",
    "不需要项目列": "No event column needed",
    "现在还没写入任何数据。导入后也能用顶栏「撤销」恢复。": "Nothing has been written yet. After importing you can still use Undo in the top bar.",
    "已写入。如有误，点顶栏「撤销」即可恢复。": "Written. If something is wrong, click Undo in the top bar.",
    "可以在上面手动指定「识别为」后再试。": "You can set “Detected as” above by hand and try again.",
    "正在导入…": "Importing…",
    "重试导入": "Retry import",
    "请先处理完当前的导入预览": "Finish the current import preview first",
    "不支持的文件：{s}（请用 .xlsx 或 .csv）": "Unsupported file: {s} (use .xlsx or .csv)",
    "文件解析失败：{s}（Excel 请选 .xlsx 或 .csv）": "Could not read the file: {s} (for Excel use .xlsx or .csv)",
    "JSON 是整库备份文件：请到「系统设置 → 备份与恢复」里恢复": "A JSON file is a full backup — restore it under Settings → Backup & restore",
    "找不到表头行：需要有一行包含「姓名」，且至少 2 列有内容": "No header row found: one row must contain “姓名” (name) and at least 2 filled columns",
    "/api/import/auto — 找不到表头行：需要有一行包含「姓名」，且至少 2 列有内容": "/api/import/auto — no header row found: one row must contain “姓名” (name) and at least 2 filled columns",
    "松开鼠标即可导入": "Release to import",
    "成绩公布表 · 报名表 · 学生名单（.xlsx / .csv）——先预览，再确认": "Results sheet · entry form · roster (.xlsx / .csv) — preview first, then confirm",
    "拖入 / 选择文件导入（成绩表、报名表、名单）": "Drag in / choose a file (results, entry form, roster)",
    "拖入表格导入": "Drag in a spreadsheet",
    "把 Excel / CSV 拖到这里，或点击选择文件": "Drag Excel / CSV here, or click to choose",
    "导入文件": "Import file",
    "选文件上传": "Choose file",
    "读到成绩行": "Result rows read",
    "匹配成功": "Matched",
    "将写入": "Will write",
    "已写入": "Written",
    "自动补报名": "Auto-entered",
    "已自动算分的项目": "Events scored",
    "按项目：{s}": "By event: {s}",
    "{s} × {s}": "{s} × {s}",
    "项目没对上": "Event not matched",
    "项目没对上（{s}）": "Event not matched ({s})",
    "学生没对上": "Student not matched",
    "学生没对上（{s}）": "Student not matched ({s})",
    "同名或班级冲突": "Same name / class conflict",
    "同名或班级冲突（{s}）": "Same name / class conflict ({s})",
    "性别与项目不符（已跳过）": "Gender doesn't match event (skipped)",
    "性别与项目不符（已跳过）（{s}）": "Gender doesn't match event (skipped) ({s})",
    "系统里没有这个姓名": "No student with this name",
    "{s} — 系统里没有这个姓名": "{s} — no student with this name",
    "{s} — 名单里的「{s}」在 {s}，表上写的是 {s}": "{0} — “{1}” is in {2} on the roster, but the sheet says {3}",
    "另有 {s} 行与其他行重复（同一项目、同一学生出现了两次，例如女子项目在男子工作表下面又抄了一遍），已自动合并，不会重复计分。": "{s} more rows duplicate other rows (same event and student twice, e.g. a girls' event copied under the boys' sheet). They were merged and are not scored twice.",
    "文件里的学生": "Students in file",
    "新学生（将添加）": "New students (to add)",
    "已在系统里（跳过）": "Already in system (skipped)",
    "确认导入 {s} 名新学生": "Import {s} new students",
    "没有新学生": "No new students",
    "确认导入（{s} 条报名）": "Import ({s} entries)",
    "学生 +{s}": "Students +{s}",
    "学生 +{s}，报名 +{s}": "Students +{s}, entries +{s}",
    "导入完成：学生 +{s}，报名 +{s}": "Imported: students +{s}, entries +{s}",
    "已导入：学生 +{s}，报名 +{s}": "Imported: students +{s}, entries +{s}",
    "报名表导入：学生 +{s}，报名 +{s}": "Entry-form import: students +{s}, entries +{s}",
    "查看未报名学生": "Show students not entered",
    "去报名": "Go to Entries",
    "解析：识别 {s} 节表头，读到 {s} 名学生 / {s} 条报名，跳过示例行 {s} 条。": "Parsed: {s} header sections, {s} students / {s} entries; skipped {s} sample rows.",
    "解析：识别 {s} 节表头，读到 {s} 名学生；": "Parsed: {s} header sections, {s} students;",
    "，新增年级 {s}": ", new grades {s}",
    "，补报名 {s} 条": ", {s} entries added",
    "，跳过 {s} 人（{s}）": ", skipped {s} people ({s})",
    "，跳过 {s} 条": ", skipped {s}",
    "，跳过 {s} 行（{s}）": ", skipped {s} rows ({s})",
    "跳过（已存在等）": "Skipped (already present, etc.)",
    "⚠ {s} 行班级认不出来，已跳过：{s}{s}": "⚠ {s} rows have an unreadable class and were skipped: {s}{s}",
    "· {s}：班别「{s}」写不清，已跳过（请写「初一1」或「初一（1）班」）": "· {0}: class “{1}” unclear, skipped (write “初一1” or “初一（1）班”)",
    "· {s}：班别「{s}」写不清，已跳过（请写「初一1」，或把年级、班级分成两列）": "· {0}: class “{1}” unclear, skipped (write “初一1”, or put grade and class in two columns)",
    "· 项目列「{s}」在系统里找不到对应项目，相关报名已跳过": "· event column “{s}” has no matching event; those entries were skipped",
    "「{s}」→「{s}」（成绩 {s}）": "“{s}” → “{s}” (result {s})",
    "⚠ {s} 个成绩被 Excel 当成了「时间」，已自动换算": "⚠ {s} results were stored by Excel as “time” cells and have been converted",
    "在 Excel / WPS 里输入 1:09.99 这类成绩，会被自动变成「一天的几分之几」（例如 0.00081），直接读会变成不到 1 秒。": "Typing 1:09.99 in Excel / WPS turns it into a fraction of a day (e.g. 0.00081), which would read as less than 1 second.",
    "系统已按时间换算回来，": "The system converted them back to times;",
    "请逐条核对": "please check each one",
    "⚠ {s} 个成绩用「.」表示秒，请核对数据是否正确": "⚠ {s} results use “.” for seconds — please check the data",
    "表格软件（Excel / WPS）会自动处理带点的数字：可能被": "Spreadsheet software (Excel / WPS) changes numbers with dots on its own: they may be",
    "四舍五入或截断": "rounded or truncated",
    "（按列格式只保留 1 位、去掉末尾 0），": " (column formats keep 1 decimal or drop trailing zeros),",
    "（按列格式只保留 1 位、去掉末尾 0）， 超过 1 分钟的 1.09.99、1:09.99 还可能被改成日期或很小的小数。这样的数据仍然可以导入，但请先对照原始记录检查。": " (column formats keep 1 decimal or drop trailing zeros), and times over a minute like 1.09.99 or 1:09.99 may become dates or tiny decimals. You can still import, but check against the original records first.",
    "超过 1 分钟的 1.09.99、1:09.99 还可能被改成日期或很小的小数。这样的数据仍然可以导入，但请先对照原始记录检查。": "and times over a minute like 1.09.99 or 1:09.99 may become dates or tiny decimals. You can still import, but check against the original records first.",
    "建议以后用": "From now on we suggest",
    "的写法（' 表示分，\" 表示秒），表格软件不会去改它。": " (' = minutes, \" = seconds) — spreadsheet software leaves that alone.",
    "的写法（": " (",
    "表示分，\" 表示秒），表格软件不会去改它。": "= minutes, \" = seconds) — spreadsheet software leaves that alone.",
    "{s} {s}：表格里是「{s}」→ 记为": "{s} {s}: sheet says “{s}” → recorded as",
    "02 或 1'09": "02 or 1'09",

    // ---- reports page
    "年级总分排名、项目明细与多格式导出，可直接打印。": "Grade rankings, event details and exports in many formats, ready to print.",
    "成绩公布表": "Results sheet",
    "成绩公布表：预览 / Excel / 图片 / 打印": "Results sheet: preview / Excel / image / print",
    "勾选项目": "Tick events",
    "只选径赛": "Track only",
    "只选田赛": "Field only",
    "当前录入的项目": "Event in Results Entry",
    "只列得分名次（前六名，用于张贴）": "Scoring places only (top six, for posting)",
    "打印时每个项目单独一页": "One page per event when printing",
    "预览": "Preview",
    "导出 Excel": "Export Excel",
    "保存为 PNG 图片": "Save as PNG image",
    "打印": "Print",
    "（发群、投屏）或直接": "(for group chats or screens) or",
    "、保存成": ", save as",
    "→ 导出": "→ export",
    "PNG 图片": "PNG image",
    "（调用 Windows 打印，可选打印机或「另存为 PDF」）。": "(uses Windows printing; pick a printer or “Save as PDF”).",
    "先勾选要出表的项目（可以多选）": "Tick the events to include first (you can pick several)",
    "已选 {s} / {s} 个项目": "{s} / {s} events selected",
    "共 {s} 张表（每个项目 × 年级一张）": "{s} tables (one per event × grade)",
    "所选项目还没有成绩": "The selected events have no results yet",
    "图片已保存": "Image saved",
    "表太多，已分成 {s} 张图片保存": "Too many tables; saved as {s} images",
    "生成图片失败（图片太大？少选几个项目再试）": "Could not create the image (too large? pick fewer events)",
    "团体总分表": "Team totals table",
    "团体总分": "Team totals",
    "与学校《得分表》最后一页同版式": "Same layout as the last page of the school's score sheet",
    "按「项目 × 班级」汇总各班得分，行序与学校原表一致；导出后可直接打印或交给年级组。": "Points per event × class, in the same row order as the school's table; export and print or hand to the grade team.",
    "导出 Excel（xlsx）": "Export Excel (xlsx)",
    "总分表还没加载出来": "The totals table hasn't loaded yet",
    "还没有{s}的学生名单，班级列暂时按设置里的班级数显示；导入名单后自动对齐实际班级": "No roster for {s} yet; class columns follow the class count in Settings until a roster is imported",
    "年级团体总分": "Grade team totals",
    "年级总成绩表": "Grade totals",
    "导出中心": "Export center",
    "全部项目公布表（Excel）": "All events results sheet (Excel)",
    "一键重算全部项目": "Recompute all events",
    "按当前计分规则把所有项目重新排名、赋分": "Re-rank and re-score every event with the current rules",
    "已重新计算 {s} 个项目的名次与得分": "Recomputed ranks and points for {s} events",
    "已重新计算": "Recomputed",
    "学生名单 CSV": "Student roster CSV",
    "报名明细 CSV": "Entry details CSV",
    "全部成绩 CSV": "All results CSV",
    "当前项目公布表（Excel）": "Current event results sheet (Excel)",
    "学生名单": "Student roster",
    "报名明细": "Entry details",
    "全部成绩": "All results",
    "导出格式：{s}（点击切换）": "Export format: {s} (click to change)",
    "导出格式：{s}": "Export format: {s}",
    "选择导出格式（输入缩写）：\n{s}": "Choose an export format (type the short name):\n{s}",
    "CSV 表格": "CSV table",
    "TSV 制表符": "TSV (tabs)",
    "HTML 网页": "HTML page",
    "项目明细 · {s}": "Event details · {s}",
    "暂无项目成绩明细": "No event details yet",
    "暂无成绩数据，先去「成绩录入」算分": "No results yet — compute them in Results Entry first",
    "⚠ {s} 个项目还没算分（{s}），先到「成绩录入」点计算": "⚠ {s} events not scored yet ({s}) — compute them in Results Entry",
    "⚠ {s} 个项目还没算分（{s}{s}），先到「成绩录入」点计算": "⚠ {s} events not scored yet ({s}{s}) — compute them in Results Entry",
    "还没录成绩：{s} 等 {s} 项": "No results yet: {s} and {s} more",
    "{s} 还没录成绩：{s} 等 {s} 项": "{s} No results yet: {s}, {s} in all",
    "项目数": "Events",
    "成绩条数": "Results",
    "学生数": "Students",
    "报名人次": "Entries",
    "破纪录次数": "Records broken",
    "全部已出成绩的项目": "All events with results",
    "{s}运动会成绩公布表": "{s} Sports Meet Results",
    "{s}运动会 {s} 团体总分表": "{s} Sports Meet · {s} Team Totals",
    "组别：{s}": "Division: {s}",
    "项目：{s}": "Event: {s}",
    "导出时间 {s}": "Exported {s}",
    "成绩(秒)": "Result (s)",
    "成绩(米)": "Result (m)",
    "成绩(个)": "Result (count)",

    // ---- live board
    "投屏展示最新成绩与年级总分榜，成绩变动自动上屏。": "Shows the latest results and grade standings on a big screen; updates appear automatically.",
    "全屏投屏": "Fullscreen",
    "大屏全屏投屏": "Live board fullscreen",
    "⚙ 显示设置": "⚙ Display settings",
    "正在连接…": "Connecting…",
    "已连接 · 赛况变动将自动刷新": "Connected · updates appear automatically",
    "已连接 · 刚刚有{s}变动，已刷新": "Connected · {s} just changed, refreshed",
    "连接中断，{s} 秒后重试（第 {s} 次）": "Connection lost; retrying in {s} s (attempt {s})",
    "已请求重连": "Reconnect requested",
    "浏览器拒绝了全屏请求": "The browser refused fullscreen",
    "这个浏览器不支持全屏，可按 F11": "This browser has no fullscreen API; press F11",
    "大屏只读，不需要口令；数据全部来自当前核心内存快照，与报表中心口径一致。": "The board is read-only and needs no password; it uses the same live data as Reports.",
    "当前在线大屏 {s}/{s} 个，累计推送 {s} 条。": "Boards online {s}/{s}; {s} updates pushed.",
    "实时赛况大屏": "Live results board",
    "{s}校运会 · 实时赛况": "{s} Sports Meet · Live",
    "{s} · 校运会 · 实时赛况": "{s} · Sports Meet · Live",
    "校运会 · 实时赛况": "Sports Meet · Live",
    "项目成绩": "Event results",
    "暂无已计算成绩": "No computed results yet",
    "暂无年级数据": "No grade data yet",
    "暂无破纪录": "No records broken yet",
    "更新于 {s} · 已出成绩": "Updated {s} · results in",
    "/{s} 个项目 · 参赛": "/{s} events · athletes",
    "🏅 破纪录{s}：{s}": "🏅 Record{s}: {s}",
    "🏅 破纪录（{s}）：{s} {s} {s} 校纪录 {s}": "🏅 Record ({s}): {s} · {s} · {s} · school record {s}",
    "🏅 破纪录：{s} {s} {s} 校纪录 {s}": "🏅 Record: {s} · {s} · {s} · school record {s}",
    "🏅 破纪录（{s}）：{s} {s} {s}": "🏅 Record ({s}): {s} · {s} · {s}",
    "🏅 破纪录：{s} {s} {s}": "🏅 Record: {s} · {s} · {s}",
    "　校纪录 {s}": "  record {s}",
    "破纪录 {s}": "record {s}",
    "屏幕比例": "Aspect ratio",
    "16:9（常见投影 / 电视）": "16:9 (most projectors / TVs)",
    "16:10（部分笔记本 / 投影）": "16:10 (some laptops / projectors)",
    "4:3（老式投影）": "4:3 (older projectors)",
    "21:9（带鱼屏 / 宽 LED）": "21:9 (ultrawide / LED wall)",
    "9:16（竖屏）": "9:16 (portrait)",
    "内容放不下时": "When content doesn't fit",
    "自动翻页（推荐：全部内容轮流显示）": "Turn pages (recommended: everything shown in turn)",
    "缩小字号，尽量一屏显示全部": "Shrink text to fit one screen",
    "翻页间隔": "Page interval",
    "字号": "Text size",
    "每个项目显示": "Per event show",
    "全部得分者（默认）": "All scorers (default)",
    "前 3 名": "Top 3",
    "前 6 名": "Top 6",
    "全部名次（含不得分）": "All places (incl. no points)",
    "最多显示项目数": "Max events shown",
    "显示内容": "Show",
    "显示年级": "Grades shown",
    "底栏（破纪录、统计）": "Footer (records, stats)",
    "恢复默认": "Reset",
    "大屏设置已恢复默认": "Board settings reset",
    "画面始终按所选比例等比缩放，不会拉伸变形；内容多时按设置翻页或缩小字号。设置保存在这台电脑的浏览器里。": "The picture always scales at the chosen ratio and never stretches; with lots of content it turns pages or shrinks text. Settings are stored in this computer's browser.",
    "一页装不下就分页轮播（或按设置缩小字号尽量一屏放下）。": "If it doesn't fit, pages rotate (or text shrinks, per settings).",
    "所以不论窗口多大、成绩多少，画面比例都不变，也不会被内容撑长。": "so the ratio never changes, whatever the window size or number of results.",
    "大屏": "Board",

    // ---- settings page
    "计分规则、报名限额、备份恢复、审计与撤销历史。": "Scoring rules, entry limits, backup & restore, audit and undo history.",
    "学校名称": "School name",
    "学校名称（显示在公布表标题、大屏上）": "School name (shown on results sheets and the board)",
    "例如：XX 市第一中学": "e.g. No. 1 Middle School of XX City",
    "本校年级（勾选的年级才会出现在报名、成绩录入、报表里）": "Grades at this school (only ticked grades appear in Entries, Results and Reports)",
    "本校年级（可多选）": "Grades at this school (pick several)",
    "其他（旧数据里的年级）": "Other (grades in old data)",
    "还没有年级": "No grades yet",
    "还没有选择年级": "No grades selected",
    "已选 {s} 个年级：{s}": "{s} grades selected: {s}",
    "请至少选择一个年级": "Select at least one grade",
    "请至少勾选一个年级": "Tick at least one grade",
    "计分与报名参数": "Scoring & entry settings",
    "积分表（第1~N名得分，逗号分隔）": "Points table (points for places 1–N, comma-separated)",
    "破纪录加分": "Record bonus",
    "集体项目倍数": "Team event multiplier",
    "每人单项限额": "Individual events per student",
    "每人集体项目限额": "Team events per student",
    "每班每单项限报（0=不限）": "Per class per event limit (0 = none)",
    "每级班级数": "Classes per grade",
    "每个年级班级数": "Classes per grade",
    "每人限 {s} 单项 + {s} 集体，每班每单项 {s} 人": "Each student: {s} individual + {s} team; {s} per class per event",
    "调整后立即生效，只影响之后的计算": "Takes effect immediately; only affects later computations",
    "保存设置": "Save settings",
    "设置已保存": "Settings saved",
    "「{s}」下还有 {s} 名学生、{s} 条成绩，不能取消这个年级。请先删除这些学生，或保留该年级": "“{s}” still has {s} students and {s} results, so it can't be removed. Delete those students first, or keep the grade",
    "/api/settings — 「{s}」下还有 {s} 名学生、{s} 条成绩，不能取消这个年级。请先删除这些学生，或保留该年级": "/api/settings — “{s}” still has {s} students and {s} results, so it can't be removed. Delete those students first, or keep the grade",
    "操作审计链": "Audit chain",
    "校验审计链": "Verify audit chain",
    "刷新记录": "Refresh",
    "暂无审计记录": "No audit records",
    "暂无记录（还没有写操作）": "No records (no writes yet)",
    "每次写操作都会追加一条记录，每条都携带前一条的哈希（": "Every write adds a record that carries the hash of the previous one (",
    "）。 改任何一条的内容、删中间某条、换两条顺序，都会在校验中被定位出来。": "). Changing a record, deleting one in the middle or swapping two is pinpointed by verification.",
    "本条哈希 ←": "this hash ←",
    "链头 {s}…": "head {s}…",
    "● 已记录 {s} 条": "● {s} records",
    "● 校验通过（{s} 条）": "● Verified ({s} records)",
    "● 校验未通过": "● Verification failed",
    "● 读取失败": "● Could not read",
    "● 正常": "● OK",
    "● 异常": "● Error",
    "审计链完整：已校验 {s} 条记录": "Audit chain intact: {s} records verified",
    "审计链异常：{s}": "Audit chain problem: {s}",
    "第 {s} 条内容被改动": "Record {s} was changed",
    "第 {s} 条处断链（有记录被删除或换序）": "Chain broken at record {s} (a record was deleted or reordered)",
    "存在无法解析的行": "Some lines cannot be parsed",
    "登录凭证": "Login token",
    "用口令换取令牌": "Get a token with the password",
    "清除令牌": "Clear token",
    "令牌已清除": "Token cleared",
    "未持有令牌": "No token",
    "持有令牌": "Token held",
    "已持有令牌，约 {s} 小时后失效": "Token held; expires in about {s} h",
    "已获取令牌（约 {s} 小时后失效，到期 {s}）": "Token obtained (expires in about {s} h, at {s})",
    "本机未启用管理口令，无需令牌即可操作": "No admin password is set on this computer; no token needed",
    "口令不再逐次明文回传。前端先用口令换一枚": "The password is not sent with every request. The page first trades it for a",
    "12 小时签名令牌": "12-hour signed token",
    "，之后的请求都带令牌； 即使被同一局域网抓包，拿到的也只是会失效的凭证。": "; later requests carry the token, so anyone sniffing the LAN only gets a credential that expires.",
    "输入管理口令": "Enter admin password",
    "再次输入管理口令": "Enter the admin password again",
    "换取令牌": "Get token",
    "口令只用于本次换取令牌，不会被保存到浏览器。": "The password is only used to get a token and is never stored in the browser.",
    "需要管理口令": "Admin password required",
    "本系统已启用口令保护，写操作需要验证。": "This system is password-protected; changes need verification.",
    "此操作需要再次验证管理口令。": "This action needs the admin password again.",
    "敏感操作二次确认": "Confirm sensitive action",
    "口令不正确": "Wrong password",
    "令牌已过期，请重新获取": "Token expired; get a new one",
    "令牌已失效或口令已变更，请重新验证。": "Token invalid or password changed; verify again.",
    "备份与恢复": "Backup & restore",
    "立即备份": "Back up now",
    "立即备份数据": "Back up data now",
    "备份完成：{s}": "Backup done: {s}",
    "暂无备份，点「立即备份」创建": "No backups yet; click “Back up now”",
    "导出全量数据（JSON）": "Export all data (JSON)",
    "已导出全量数据": "All data exported",
    "从 JSON 恢复": "Restore from JSON",
    "粘贴此前导出的全量数据 JSON": "Paste a previously exported full-data JSON",
    "确认恢复（覆盖当前数据）": "Restore (overwrites current data)",
    "确认恢复": "Confirm restore",
    "将用导入的数据覆盖当前全部内容。": "All current data will be replaced by the imported data.",
    "当前全部数据（项目/学生/报名/成绩/设置）。建议先点「立即备份」。": "all current data (events / students / entries / results / settings). Click “Back up now” first.",
    "备份文件保存在 data/backups/；日志保存在 data/logs/。": "Backups are in data/backups/; logs in data/logs/.",
    "自动备份：核心启动时与每次成绩计算后自动快照 data/sports_meet.json": "Auto-backup: data/sports_meet.json is snapshotted at startup and after each scoring run",
    "撤销历史": "Undo history",
    "撤销最近一次删除/清空": "Undo last delete / clear",
    "可撤销最近": "Can undo the last",
    "当前 {s} 步": "{s} steps now",
    "步（启动参数": "steps (start-up option",
    "可调）。 栈顶为最近一次操作，点击「↩ 撤销」逐步回退。": "). The top is the latest action; click “↩ Undo” to step back.",
    "一次全部恢复": "restore everything at once",
    "可通过顶栏「↩ 撤销」": "use “↩ Undo” in the top bar to",
    "名单.csv": "roster.csv",
    "成绩.csv": "results.csv",
    "报名表.csv": "entries.csv",

    // ---- diagnostics
    "运行环境、局域网访问地址与接口统计。": "Runtime, LAN address and API statistics.",
    "运行环境与扩展健康度": "Runtime & extension health",
    "刷新状态": "Refresh status",
    "拿不到服务状态": "Can't get service status",
    "局域网访问": "LAN access",
    "已开启": "On",
    "仅本机": "This computer only",
    "局域网共享已开启": "LAN sharing is on",
    "当前只允许本机访问": "Only this computer can connect right now",
    "（端口 {s}）。同一网络里的其他电脑、平板、手机，在浏览器地址栏输入：{s}": " (port {s}). Other computers, tablets and phones on the same network can open: {s}",
    "其他电脑打不开？多半是 Windows 防火墙拦住了，见「使用教程 → 局域网多机访问 → 第 2 步」。": "Other computers can't connect? Usually the Windows firewall — see Help → LAN access → Step 2.",
    "要让同一局域网的其他电脑访问：关掉本程序窗口，改为双击": "To let other computers on the LAN connect: close this program window and double-click",
    "局域网共享启动.bat": "局域网共享启动.bat (LAN start)",
    "后重新启动）。开启后，其他电脑可以访问：{s}": "and restart). Then other computers can open: {s}",
    "（或在": "(or set",
    "里写": "to",
    "详细步骤见「使用教程 → 局域网多机访问」。": "Step-by-step: Help → LAN access.",
    "没检测到本机的局域网 IP（未连网线 / WiFi？）。可在命令行运行": "No LAN IP found on this computer (no cable / Wi-Fi?). You can run",
    "查看「IPv4 地址」。": "and look for “IPv4 Address”.",
    "（监听 127.0.0.1:{s}）。": "(listening on 127.0.0.1:{s}).",
    "✓ 已设置管理口令：别人能看，改数据要口令。": "✓ Admin password set: others can view; changes need the password.",
    "⚠ 还没设置管理口令：局域网里任何人都能修改成绩。建议在 config.json 里设置 \"password\"，然后重启程序。": "⚠ No admin password: anyone on the LAN can change results. Set \"password\" in config.json and restart.",
    "已加载扩展": "Extensions loaded",
    "未加载任何扩展": "No extensions loaded",
    "无扩展信息": "No extension info",
    "扩展信息不可用": "Extension info unavailable",
    "实时赛况大屏：SSE 推送年级总分与最新名次，支持多屏同时观看": "Live board: SSE pushes grade totals and latest places to many screens at once",
    "破纪录快讯：监听成绩计算事件，自动记录破校纪录的成绩并提供查询接口": "Record alerts: watches scoring and logs results that break school records",
    "参与率统计：汇总各班报名人次与学生人均报名数": "Participation stats: entries per class and per student",
    "就绪 · 路由 {s} · 事件 {s}": "Ready · routes {s} · events {s}",
    "路由 {s}": "routes {s}",
    "事件 {s}": "events {s}",
    "错误 {s}": "errors {s}",
    "最近 {s}": "last {s}",
    "· 路由": "· routes",
    "· 事件": "· events",
    "年级数": "Grades",
    "数据文件": "Data file",
    "联网需求": "Internet needed",
    "无（完全离线）": "None (fully offline)",
    "接口调用可观测": "API observability",
    "刷新统计": "Refresh stats",
    "重置前端计数": "Reset page counters",
    "已重置前端计数（缓存一并清空）": "Page counters reset (cache cleared too)",
    "真实请求": "Real requests",
    "缓存命中": "Cache hits",
    "并发合并": "Merged",
    "平均耗时": "Avg time",
    "最慢接口": "Slowest endpoint",
    "服务端统计": "Server stats",
    "服务端总请求": "Server requests",
    "服务端失败率": "Server error rate",
    "服务端平均耗时": "Server avg time",
    "被限流": "Rate-limited",
    "前端缓存命中可直接省下往返；「已合并」是并发去重的收益。": "Cache hits save a round trip; “merged” is the gain from de-duplicating parallel calls.",
    "最近失败请求（最多 12 条，不含请求内容）：": "Recent failed requests (up to 12, without request contents):",
    "最近没有失败请求。": "No failed requests recently.",
    "✓ 页面注册表自检通过（{s} 个页面与 DOM 一致）。": "✓ Page registry self-check passed ({s} pages match the DOM).",
    "✓ 页面注册表自检通过（": "✓ Page registry self-check passed (",
    "个页面与 DOM 一致）。": " pages match the DOM).",
    "⚠ 页面注册表自检未通过：": "⚠ Page registry self-check failed:",
    "数据异常": "Data problem",
    "当前页面": "Current page",
    "本次": "This session",
    "（只显示前 {s} 行）": " (first {s} rows only)",

    // ---- first-run setup / about / misc
    "欢迎使用校运会积分系统 · 首次设置": "Welcome to the Sports Meet Scoring System · First-time setup",
    "请补充学校名称（升级到 v2.0 后只需填一次）": "Please add your school name (needed once after upgrading to v2.0)",
    "先告诉系统": "First tell the system your",
    "和": "and",
    "本校有哪些年级": "which grades your school has",
    "。只勾选用得到的年级，界面会更清爽； 之后报名、成绩录入、报表都会按这些年级分开。以后可以在「系统设置」里修改。": ". Tick only the grades you use to keep things tidy; entries, results and reports are split by these grades. You can change this later in Settings.",
    "完成设置，开始使用": "Finish setup and start",
    "请填写学校名称": "Please enter the school name",
    "设置完成：{s}，{s} 个年级": "Setup done: {s}, {s} grades",
    "学校：{s}；年级：{s}": "School: {s}; grades: {s}",
    "通用": "Mixed",
    "· 筛出 {s}": "· {s} filtered",
    "大屏设置": "Board settings",
    "{s} — {s}": "{s} — {s}",
    "{s} · {s} · 校运会积分系统": "{s} · {s} · Sports Meet Scoring",
    "历史最好 {t}（组内领先）": "Best {s} (leads the group)",
    "{s}还没有报名者，去「报名」页完成报名，或直接把成绩表拖进来": "{s} has no entries yet. Use the Entries page, or just drag a results sheet in",
    "只清某个项目": "One event only",
    "学校版式 · 可选一个或多个项目": "School layout · one or more events",
    "请先在右侧选择一个项目": "Pick an event on the right first",
    "已编排 {s} 个项目": "{s} events scheduled",
    "最近 {s}": "last {s}",
    "导入 Excel 报名表": "Import Excel entry form",
    "已勾选": "Ticked",
    "建议": "suggestion",
    "当前范围": "Current scope",
    "打印本页": "Print this page",
    "报名表": "Entry form",
    "报名项目": "Events entered",
    "新增报名": "New entries",
    "班别": "Class",
    "项目范围": "Events",
    "，再开始录入成绩。": ", then start entering results.",
    "；带项目列（打 √）的表 → 当作": "; a table with event columns (ticked √) → treated as an",
    "只有姓名、班级的表 → 当作": "A table with only name and class → treated as a",
    "可选，": "optional,",
    "即可。": ".",
    "即可。 手头已有的": ". Entry forms you already have —",
    "。 这是一次整批快照，": ". It is one batch snapshot —",
    "全部项目": "All events",
    "手头已有的": "Entry forms you already have",
    "排序。 这是": "into a ranking. It is a",
    "这是一次整批快照，": "This is one batch snapshot,",
    "先导名单（加人不建报名），或整表导入含项目的报名表；两条路互不覆盖。": "Import the roster first (adds people, no entries), or import a whole entry form with events; the two never overwrite each other.",
    "从导入名单到打印公布表的完整教程，含局域网多机访问部署。": "A full guide from importing the roster to printing results, including LAN setup.",
    "保存成绩（成绩录入页）": "Save results (Results Entry)",
    "保存成绩：项目 id={s} 共 {s} 条": "Saved results: event id={s}, {s} entries",
    "计算名次：项目 id={s}": "Computed ranks: event id={s}",
    "删除学生 id={s}": "Deleted student id={s}",
    "删除项目 id={s}": "Deleted event id={s}",
    "导入成绩：{s}": "Imported results: {s}",
    "第一行为表头，之后每行一位学生： 姓名,学号,年级,班级,性别 张三,2401,初一,1,男": "First line is the header, then one student per line:\n姓名,学号,年级,班级,性别\n张三,2401,初一,1,男",
    "粘贴CSV两列：姓名/参赛者,成绩 或选择文件：": "Paste two CSV columns: name/athlete,result\nor choose a file:",
    "项目,班级,姓名,成绩 男子100米,初二3,张三,12秒34 男子100米,初二1,李四,11秒98": "Event,Class,Name,Result\n男子100米,初二3,张三,12秒34\n男子100米,初二1,李四,11秒98",
    "粘贴此前导出的全量数据 JSON": "Paste a previously exported full-data JSON",
    "微软雅黑": "Microsoft YaHei"
  };

  /* ---------------------------------------------------------------- engine */
  var CJ = /[一-鿿]/;
  var PATS = [];
  var EXACT = Object.create(null);
  // {s} = any text; {t} = text without a clause break (；。), so a prefix pattern
  // like "历史最好 {t}" doesn't swallow a whole "a；b；c" sentence.
  Object.keys(DICT).forEach(function (k) {
    var key = k.replace(/\s+/g, " ").trim(), en = DICT[k];
    if (!/\{[st]\}/.test(key)) { EXACT[key] = en; return; }
    var parts = key.split(/\{[st]\}/), holes = key.match(/\{[st]\}/g), lit = "", src = "^";
    parts.forEach(function (p, i) {
      if (p.length > lit.length) lit = p;
      src += p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (i < holes.length) src += holes[i] === "{t}" ? "([^；。]*?)" : "([\\s\\S]*?)";
    });
    PATS.push({ re: new RegExp(src + "$"), en: en.replace(/\{t\}/g, "{s}"), lit: lit, w: key.length - holes.length * 3 });
  });
  PATS.sort(function (a, b) { return b.w - a.w; });

  function fill(en, caps, depth) {
    var i = 0;
    return en.replace(/\{(s|\d)\}/g, function (_, k) {
      var c = caps[k === "s" ? i++ : +k];
      if (c == null) return "";
      var t = c.trim(), r = t ? look(t, depth + 1) : null;
      return r == null ? c : c.replace(t, r);
    });
  }
  var SEPS = [[" · ", " · "], ["、", ", "], [" / ", " / "], ["；", "; "], ["，", ", "], ["：", ": "]];
  function look(s, depth) {
    if (EXACT[s] !== undefined) return EXACT[s];
    var d = data(s);
    if (d != null) return d;
    if (depth > 4 || !CJ.test(s)) return null;
    for (var i = 0; i < PATS.length; i++) {
      var p = PATS[i];
      if (p.lit && s.indexOf(p.lit) < 0) continue;
      var m = p.re.exec(s);
      if (m) return fill(p.en, m.slice(1), depth);
    }
    var r = /^([\s\S]*?)（([^（）]*)）([\s\S]*)$/.exec(s);
    if (r) {
      var a = r[1] ? (look(r[1].trim(), depth + 1) || r[1]) : "", b = look(r[2].trim(), depth + 1) || r[2];
      var c = r[3] ? (look(r[3].trim(), depth + 1) || r[3]) : "";
      var out = (a ? a + " " : "") + "(" + b + ")" + (c ? " " + c : "");
      if (out !== s && (a !== r[1] || b !== r[2] || c !== r[3])) return out;
    }
    for (var j = 0; j < SEPS.length; j++) {
      if (s.indexOf(SEPS[j][0]) < 0) continue;
      var any = false;
      var parts = s.split(SEPS[j][0]).map(function (x) {
        var t = x.trim(); if (!t) return x;
        var y = look(t, depth + 1);
        if (y != null) { any = true; return y; }
        return x;
      });
      if (any) return parts.join(SEPS[j][1]);
    }
    r = /^([\s\S]*?)\s*·$/.exec(s);
    if (r && r[1]) { var y2 = look(r[1].trim(), depth + 1); if (y2 != null) return y2 + " ·"; }
    r = /^([\s\S]*?)\s*([✓✔✗✕])$/.exec(s);
    if (r) { var z = look(r[1], depth + 1); if (z != null) return z + " " + r[2]; }
    r = /^「([^」]*)」$/.exec(s);
    if (r) { var q = look(r[1], depth + 1); return "“" + (q == null ? r[1] : q) + "”"; }
    return null;
  }
  var CACHE = new Map();
  var OUT = new Set();
  function tr(raw) {
    if (raw == null) return raw;
    var str = String(raw);
    if (!CJ.test(str) || OUT.has(str)) return str;
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(str);
    var core = m[2].replace(/\s+/g, " ");
    var hit = CACHE.get(core);
    if (hit === undefined) {
      hit = look(core, 0);
      if (CACHE.size > 30000) CACHE.clear();
      CACHE.set(core, hit);
    }
    if (hit == null) return str;
    var res = m[1] + hit + m[3];
    if (OUT.size > 30000) OUT.clear();
    OUT.add(res);
    return res;
  }

  var ATTRS = ["placeholder", "title", "aria-label"];
  function skipEl(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentNode) {
      if (e.hasAttribute("data-i18n")) return false;
      var t = e.tagName;
      if (t === "SCRIPT" || t === "STYLE" || t === "TEXTAREA" || t === "CODE" || t === "PRE") return true;
      if (e.getAttribute("translate") === "no" || e.hasAttribute("data-noi18n") || e.isContentEditable) return true;
    }
    return false;
  }
  function doText(n) {
    var p = n.parentNode;
    if (!p || p.nodeType !== 1 || !CJ.test(n.nodeValue) || skipEl(p)) return;
    // <option> without a value attribute uses its text as value: pin it before translating
    if (p.tagName === "OPTION" && !p.hasAttribute("value")) p.setAttribute("value", p.textContent);
    var v = tr(n.nodeValue);
    if (v !== n.nodeValue) n.nodeValue = v;
  }
  function skipAttrs(el) {
    return el.tagName === "TEXTAREA" ? skipEl(el.parentNode) : skipEl(el);
  }
  function doAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var v = el.getAttribute(ATTRS[i]);
      if (v && CJ.test(v)) { var t = tr(v); if (t !== v) el.setAttribute(ATTRS[i], t); }
    }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (!skipAttrs(root)) doAttrs(root); if (skipEl(root)) return; }
    var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) doText(n);
      else if (n.hasAttribute("title") || n.hasAttribute("placeholder") || n.hasAttribute("aria-label")) { if (!skipAttrs(n)) doAttrs(n); }
    }
  }
  var mo = new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (m.type === "characterData") doText(m.target);
      else if (m.type === "attributes") { if (m.target.nodeType === 1 && !skipAttrs(m.target)) doAttrs(m.target); }
      else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
    }
  });
  mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });

  var nPrompt = window.prompt, nAlert = window.alert, nConfirm = window.confirm;
  window.prompt = function (m, d) { return nPrompt.call(window, tr(m), d); };
  window.alert = function (m) { return nAlert.call(window, tr(m)); };
  window.confirm = function (m) { return nConfirm.call(window, tr(m)); };

  api.t = tr;
  api.apply = walk;
  /* English help page. Swapped in right after the Chinese one is parsed
     (index.html calls I18N.helpSwap()), before the app binds the TOC buttons.
     Keep the ids: hp-* anchors, hp-lan-live (filled live) and .hp-port. */
  var P = '<span class="hp-port">8765</span>';
  var HELP_EN = [
    '<div class="card" data-noi18n>',
    '<h2>Help <span class="tag">press F1 any time</span></h2>',
    '<p class="hint" style="margin:0 0 10px;">This system is <b>fully offline</b>: no internet, no activation, no database to install. The whole program is one folder — it even runs from a USB stick.</p>',
    '<p class="hint" style="margin:0 0 10px;">English mode translates what you see on screen. Data you type, Excel exports, PNG images and print-outs keep the school\'s Chinese format. Switch back with the <b>中</b> button in the top bar.</p>',
    '<div class="help-toc">',
    '<button class="btn small" data-go="hp-quick">① Quick start</button>',
    '<button class="btn small" data-go="hp-roster">② Import the roster</button>',
    '<button class="btn small" data-go="hp-reg">③ Entries & who hasn\'t entered</button>',
    '<button class="btn small" data-go="hp-score">④ Enter / drag in results</button>',
    '<button class="btn small" data-go="hp-rule">⑤ Scoring rules</button>',
    '<button class="btn small" data-go="hp-export">⑥ Excel / image / print</button>',
    '<button class="btn small" data-go="hp-total">⑦ Team totals & live board</button>',
    '<button class="btn small primary" data-go="hp-lan">⑧ LAN access (several computers)</button>',
    '<button class="btn small" data-go="hp-linux">⑨ Linux</button>',
    '<button class="btn small" data-go="hp-backup">⑩ Backup & restore</button>',
    '<button class="btn small" data-go="hp-faq">⑪ FAQ</button>',
    '</div></div>',

    '<div class="card help-sec" data-noi18n><h2 id="hp-quick">① Quick start (3 minutes)</h2><ol>',
    '<li>The <b>first time</b> you open it, a setup dialog asks for the <b>school name</b> and the <b>grades</b> your school has (Grade 1 to Grade 12, pick several). Tick only the grades you use; you can change this later in Settings.</li>',
    '<li>Double-click <kbd>启动.bat</kbd> (Start) in the folder, or <kbd>sports-meet.exe</kbd>. A black window opens — <b>that is the server; keep it open while you work</b>. The browser opens <code>http://127.0.0.1:' + P + '</code> by itself.</li>',
    '<li><b>Drag</b> the school\'s <b>student roster</b> (Excel or CSV) <b>into the browser window</b> → check the preview → click "Confirm import".</li>',
    '<li>Check the events under "Events" (common school events are preset: 100 m, 200 m, 400 m, relays, long jump, medicine ball, jump rope …) and adjust school records if needed.</li>',
    '<li>Entries: drag in the entry form, or tick students one by one / by class on the "Entries" page.</li>',
    '<li>After the races, <b>drag</b> the school\'s results sheet (.xlsx) into the window. Events and students are matched automatically, and <b>ranks and points are computed for you</b>.</li>',
    '<li>In "Reports": pick events → preview → export Excel / save image / print. The team totals table is there too.</li>',
    '</ol><div class="help-tip">Tip: <b>you can drop files on any page</b>. The system decides whether it is a roster, an entry form or a results sheet; if it guesses wrong, change "Detected as" in the preview. Every import is <b>previewed before writing</b>, and "↩ Undo" in the top bar can still revert it.</div></div>',

    '<div class="card help-sec" data-noi18n><h2 id="hp-roster">② Import the student roster</h2>',
    '<p><b>.xlsx</b> and <b>.csv</b> both work (GBK from Excel or UTF-8 are detected automatically). The header just needs these columns, in any order:</p>',
    '<table><tr><th>Column</th><th>Required?</th><th>Examples</th></tr>',
    '<tr><td>姓名 (name)</td><td>Yes</td><td>张三</td></tr>',
    '<tr><td>年级 + 班级 (grade + class)</td><td>One of the two</td><td>年级: 初二 &nbsp; 班级: 7</td></tr>',
    '<tr><td>班别 (class label)</td><td>One of the two</td><td>初二(7), 初二7班, 八年级7班, 高一(3)班, 三年级2班</td></tr>',
    '<tr><td>性别 (gender)</td><td>Recommended</td><td>男 / 女 — used to keep girls\' results out of boys\' events</td></tr></table>',
    '<ol><li>On "Classes & Students", drop the file in the dashed box (or anywhere in the window).</li>',
    '<li>The preview shows how many people are in the file, <b>how many are new</b>, and how many already exist (skipped — never duplicated or overwritten).</li>',
    '<li>Click "Confirm import". Afterwards you see how many students <b>have / haven\'t entered</b>.</li></ol>',
    '<p>Only a few people? Use "Add student" on the same page, or "Paste to add in bulk".</p></div>',

    '<div class="card help-sec" data-noi18n><h2 id="hp-reg">③ Entries, and seeing who hasn\'t entered</h2>',
    '<h3>Method A: drag in the entry form (recommended)</h3>',
    '<p>An entry form is the roster plus event columns; tick <b>√</b> (✓, 1, 是 or Y also work) in the column of each event a student enters. The school\'s existing template works as is, even with boys and girls on separate sheets. Missing students are added first, then entered.</p>',
    '<h3>Method B: tick on the "Entries" page</h3>',
    '<p>"One student": click a student, then events. "Whole class": tick several students and enter them into the selected events at once. <b>Event limits</b> and <b>gender</b> are checked automatically.</p>',
    '<h3>Who hasn\'t entered</h3><ul>',
    '<li>"Classes & Students" shows <b>entered X / not entered Y</b> above the list; choose "<b>Not entered</b>" in the filter to see only them, with each student\'s events listed.</li>',
    '<li>"<b>Export current list</b>" saves them as CSV for homeroom teachers.</li>',
    '<li>On "Entries", ticking "No events entered" filters the same students so you can enter them directly.</li></ul></div>',

    '<div class="card help-sec" data-noi18n><h2 id="hp-score">④ Results: drag in the whole sheet, or type them</h2>',
    '<h3>Method A: drag in the school\'s results sheet (fastest)</h3><ul>',
    '<li>Drop a workbook like <code>2026学年八年级校运会得分表.xlsx</code>. <b>One event per worksheet</b>, or <b>two events stacked on one worksheet</b> (e.g. girls\' 100 m under boys\' 100 m) — both are recognized.</li>',
    '<li>Events are found from the "项目：××" row; students from class + name. For relays, write "/" as the name.</li>',
    '<li>The preview lists rows that don\'t match: unknown event, unknown student, same name, unreadable result, <b>wrong gender</b> (girls in boys\' events are blocked and not written).</li>',
    '<li>After confirming: results are written, students without an entry are <b>entered automatically</b>, the events are <b>ranked and scored</b>, and the team totals update.</li></ul>',
    '<h3>Method B: one event\'s CSV</h3>',
    '<p>For a file like <code>No.,Name,Result</code> without an event name: pick the event in "Results Entry" first, then drag the file in — "Rows without an event go to" is preset to the current event.</p>',
    '<h3>Method C: type them in</h3>',
    '<p>Pick an event (and grade tab), type results, press Enter to save the row and jump to the next one. Ranks and points are computed when you save.</p>',
    '<p><b>Times use stopwatch notation</b>: <kbd>\'</kbd> means minutes and <kbd>"</kbd> means seconds, e.g. <b>13"02</b> (13.02 s) and <b>1\'09"99</b> (1 min 9.99 s). Typing 13.02, 1:09.99, 1.09.99 or 13秒02 also works — it is shown as 13"02 when you leave the box.</p>',
    '<p class="hint warn">When an imported sheet uses "." for seconds (13.02, 1:09.99) you get a warning: Excel / WPS may round it, drop trailing zeros, or turn 1:09.99 into a time cell (stored as 0.00081). Time cells are converted back, but check against your records. <b>Writing 13"02 or 1\'09"99 in the sheet avoids all of this.</b></p>',
    '<p>To remove athletes from an event: tick the boxes (the header box selects all) and click "Remove selected from this event"; or click ✕ at the end of a row. Removing = withdraw from this event and delete the result; other events are untouched; Undo works.</p>',
    '<table><tr><th>Event type</th><th>You can write</th></tr>',
    '<tr><td>Time (running)</td><td><code>13"02</code>, <code>13.02</code>, <code>13秒02</code>, <code>2\'35"40</code>, <code>2分35秒4</code></td></tr>',
    '<tr><td>Distance / height</td><td><code>4.56</code>, <code>4.56米</code>, <code>4.56m</code></td></tr>',
    '<tr><td>Count</td><td><code>55</code>, <code>55个</code></td></tr>',
    '<tr><td>No result</td><td><code>弃权</code> (withdrew), <code>犯规</code> (foul), <code>DNF</code>, empty</td></tr></table></div>',

    '<div class="card help-sec" data-noi18n><h2 id="hp-rule">⑤ Scoring rules (same as the school\'s score sheet)</h2><ul>',
    '<li>Individual events: places 1–6 get <b>7, 5, 4, 3, 2, 1</b> points.</li>',
    '<li>Team events (relays) <b>×2</b>: 14, 10, 8, 6, 4, 2.</li>',
    '<li><b>Breaking the school record adds 7 points</b>, shown as <code>7+7</code> with the note "破纪录".</li>',
    '<li><b>Ties</b>: tied athletes all get that place\'s points and the next place is skipped (two 3rd places both get 4; the next is 5th with 2).</li>',
    '<li>Each grade is <b>ranked separately</b>; boys\' and girls\' events are separate.</li></ul>',
    '<p>Points, record bonus, team multiplier and entry limits can be changed in "Settings → Scoring & entry settings". Afterwards click "<b>Recompute all events</b>" in Reports.</p>',
    '<div class="help-warn">Use the school\'s official records: check each event\'s school record under "Events". A wrong record makes the +7 bonus wrong.</div></div>',

    '<div class="card help-sec" data-noi18n><h2 id="hp-export">⑥ Export Excel, save images, preview and print</h2>',
    '<p>All in "Reports → Results sheet":</p><ol>',
    '<li>Tick one or more events (shortcuts: select all, track only, field only, event in Results Entry); optionally pick a grade.</li>',
    '<li>"<b>Preview</b>" shows the school\'s results-sheet layout exactly as it will print.</li>',
    '<li>"<b>Export Excel</b>": one worksheet per event, A4, print-ready — hand it straight to the grade team.</li>',
    '<li>"<b>Save as PNG image</b>": for group chats and screens; many events are split into several images.</li>',
    '<li>"<b>Print</b>" opens Windows printing; without a printer choose "Microsoft Print to PDF".</li></ol>',
    '<p>"Scoring places only" lists the top six for posting; untick it to list every valid result.</p>',
    '<p>The "Export center" also has the all-events results sheet (Excel) and roster / entries / results tables.</p></div>',

    '<div class="card help-sec" data-noi18n><h2 id="hp-total">⑦ Team totals table and the live board</h2>',
    '<p>"Reports → Team totals table" is the last page of the school\'s score sheet: an event × class points grid with totals and ranks at the bottom. Export Excel, save PNG or print. It updates by itself after results are saved.</p>',
    '<h3>Live Board (Ctrl+7) on a projector</h3>',
    '<p>The board is a <b>fixed-ratio picture</b>: it never stretches, whatever the window size; spare space becomes black bars. Click "<b>Display settings</b>" to change:</p><ul>',
    '<li><b>Aspect ratio</b>: 16:9 (most projectors / TVs), 16:10, 4:3 (older projectors), 21:9, 9:16 (portrait). Match your projector and it fills the screen.</li>',
    '<li><b>Show</b>: clock, title, event results, grade totals and the record ticker can each be turned off; grade totals can be limited to some grades.</li>',
    '<li><b>Per event show</b>: scorers only (default), top 3, top 6, or all places.</li>',
    '<li><b>When content doesn\'t fit</b>: "<b>Turn pages</b>" keeps the text size and rotates pages ("Page 1 / 3" top right; an event split across pages is marked "(cont.)"); "<b>Shrink</b>" scales the text down to fit one screen (down to half size, then pages again).</li>',
    '<li>Page interval, text size and maximum number of events are here too. Settings are stored in each computer\'s browser.</li>',
    '<li>To open a board directly in English, use <code>http://&lt;host&gt;:' + P + '/?lang=en#board</code>.</li></ul></div>',

    '<div class="card help-sec" data-noi18n><h2 id="hp-lan">⑧ LAN access (running on several computers)</h2>',
    '<p>One computer is the "host" running the program. Other computers, tablets and phones on the same network (same router / switch / Wi-Fi) just use a <b>browser</b> — <b>nothing to install on them</b>. Useful for the check-in desk, several judges entering results at once, and a projector showing live results.</p>',
    '<h3>Current status (live)</h3><div id="hp-lan-live" data-i18n><div class="hint">Loading…</div></div>',
    '<h3>Step 1: start the host in LAN mode</h3><p>Close the running black window, then either:</p><ul>',
    '<li>double-click <kbd>局域网共享启动.bat</kbd> (LAN start, recommended); or</li><li>run on the command line:</li></ul>',
    '<pre><code>sports-meet.exe --lan</code></pre>',
    '<ul><li>or always use LAN mode: open <code>config.json</code> next to the program in Notepad, change <code>"lan": false</code> to <code>"lan": true</code>, save, then double-click <kbd>启动.bat</kbd>.</li></ul>',
    '<p>The black window then prints an address like <code>局域网访问：http://192.168.1.23:' + P + '/</code> — that is the address for the other computers.</p>',
    '<h3>Step 2: allow it through the Windows firewall</h3>',
    '<p>The first LAN start shows a "Windows Security Alert": tick "<b>Private networks</b>" and click "<b>Allow access</b>".</p>',
    '<p>If you clicked Cancel or saw no prompt, other computers can\'t connect. Fix it either way:</p><ol>',
    '<li>Start menu → search "<b>Allow an app through Windows Firewall</b>" → "Change settings" → find <code>sports-meet</code> → tick "Private" → OK. Not listed? "Allow another app" → browse to <code>sports-meet.exe</code>.</li>',
    '<li>Or right-click Start → "Terminal (Admin)" and run this line (opens only this port, private networks only):</li></ol>',
    '<pre><code>New-NetFirewallRule -DisplayName "Sports Meet" -Direction Inbound -Protocol TCP -LocalPort ' + P + ' -Action Allow -Profile Private</code></pre>',
    '<div class="help-warn">If Windows treats the network as "Public", the Private rule does not apply. Set the network type to "Private" under Settings → Network & Internet → Properties.</div>',
    '<h3>Step 3: find the host\'s IP address</h3>',
    '<p>The black window already shows it, and so does "Current status" above. By hand: press <kbd>Win</kbd>+<kbd>R</kbd>, type <code>cmd</code>, press Enter and run:</p><pre><code>ipconfig</code></pre>',
    '<p>Look for <b>IPv4 Address</b> under "Ethernet adapter" or "Wireless LAN adapter WLAN", e.g. <code>192.168.1.23</code>.</p>',
    '<h3>Step 4: open it on the other computers</h3><p>Type this in the browser on the other device:</p>',
    '<pre><code>http://192.168.1.23:' + P + '</code></pre><p>(Use your host\'s IP.) If you see the same screen as on the host, it works. Bookmark it or make a desktop shortcut.</p>',
    '<h3>Step 5: set an admin password (strongly recommended)</h3>',
    '<p>Everyone on the LAN can open the page. To stop accidental changes, open <code>config.json</code> in Notepad and add:</p>',
    '<pre><code>"password": "your password"</code></pre>',
    '<p>Restart afterwards. <b>Viewing needs no password</b>; <b>changing data</b> asks for it (once per computer, valid 12 hours). Deleting or clearing asks again each time.</p>',
    '<h3>Several people at once</h3><ul>',
    '<li>Different people entering <b>different events</b> is fine: everyone sees the same data and the board updates live.</li>',
    '<li>Two people entering <b>the same event at the same time</b>: the later save wins — split the work by event.</li>',
    '<li>Data lives only on the <b>host</b> (the <code>data</code> folder next to the program); if the host closes the program, others lose the connection.</li>',
    '<li>Give the host a fixed IP in the router (DHCP reservation) so the address doesn\'t change.</li></ul>',
    '<h3>Can\'t connect? Check in order</h3><ol>',
    '<li>Is the host\'s black window still open, and does it show a LAN address ("仅本机" means it wasn\'t started in LAN mode)?</li>',
    '<li>Same network? Run <code>ping 192.168.1.23</code> on the other computer; no reply means no route or a firewall block.</li>',
    '<li>Is the firewall rule in place (Step 2)?</li>',
    '<li>School Wi-Fi often has "AP / client isolation", so devices on the same Wi-Fi can\'t see each other: use cables to one switch, or a phone hotspot for all computers.</li>',
    '<li>Port 8765 taken by another program: set <code>"port": 8766</code> in <code>config.json</code> and use that in the address.</li></ol></div>',

    '<div class="card help-sec" data-noi18n><h2 id="hp-linux">⑨ Linux (optional)</h2>',
    '<p>The <code>linux</code> folder in the release has the Linux build (x86_64, static). Use it like the Windows one:</p>',
    '<pre><code>cd program-folder/linux\nchmod +x sports-meet start.sh start-lan.sh\n./start-lan.sh            # LAN mode; ./start.sh for this computer only</code></pre>',
    '<p>Open the port (Ubuntu / Debian: ufw; CentOS / Kylin: firewalld):</p>',
    '<pre><code>sudo ufw allow ' + P + '/tcp\n# or\nsudo firewall-cmd --permanent --add-port=' + P + '/tcp &amp;&amp; sudo firewall-cmd --reload</code></pre>',
    '<p>To start at boot, add a systemd service (adjust the paths):</p>',
    '<pre><code># /etc/systemd/system/sports-meet.service\n[Unit]\nDescription=Sports meet scoring\nAfter=network.target\n\n[Service]\nWorkingDirectory=/opt/sports-meet\nExecStart=/opt/sports-meet/sports-meet --lan --no-browser\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target</code></pre>',
    '<pre><code>sudo systemctl daemon-reload\nsudo systemctl enable --now sports-meet</code></pre></div>',

    '<div class="card help-sec" data-noi18n><h2 id="hp-backup">⑩ Backup & restore</h2><ul>',
    '<li>All data is in <code>data\\sports_meet.json</code> in the program folder; backups are kept automatically in <code>data\\backups\\</code>.</li>',
    '<li>"Settings → Backup & restore": back up now, export all data, restore from a backup.</li>',
    '<li><b>New computer / USB stick</b>: close the program and copy the whole folder — the data goes with it.</li>',
    '<li>After each competition day, copy the <code>data</code> folder to a USB stick.</li>',
    '<li>If the data file is damaged, it is renamed to <code>sports_meet.damaged-&lt;time&gt;.json</code> and kept, never overwritten, so it can be repaired.</li></ul></div>',

    '<div class="card help-sec" data-noi18n><h2 id="hp-faq">⑪ FAQ</h2>',
    '<h3>The browser didn\'t open by itself</h3><p>Open a browser and go to <code>http://127.0.0.1:' + P + '</code>. To stop it opening automatically, set <code>"open_browser": false</code> in <code>config.json</code>.</p>',
    '<h3>"Data folder is used by another process"</h3><p>The program is already running (maybe minimized). Just use the browser; if it really isn\'t running, restart the computer.</p>',
    '<h3>".xls is an old format"</h3><p>Open it in Excel / WPS, "Save as" → "Excel Workbook (.xlsx)", then drag that in.</p>',
    '<h3>Preview says "Event not matched"</h3><p>The event name in the sheet differs from the system. Common aliases (单手推实心球 → 实心球, 1分钟仰卧起坐 → 仰卧起坐, 投掷毽球 → 投掷沙包) are built in; for others, rename the event under "Events" to match the sheet.</p>',
    '<h3>Preview says "same name" or "no such student"</h3><p>For students with the same name, add the class in the sheet. "No such student" means the roster doesn\'t have them (or there is a typo): add them first, then import.</p>',
    '<h3>Print-outs have no grid lines / grey header</h3><p>In the print dialog open "More settings" and tick "<b>Background graphics</b>".</p>',
    '<h3>I imported the wrong thing</h3><p>Click "↩ Undo" in the top bar to undo recent imports, deletions and clears.</p>',
    '<h3>Does it need the internet?</h3><p>No. Everything (import, scoring, Excel, images, printing, LAN access) happens on this computer; nothing is sent outside.</p></div>'
  ].join("\n");
  api.helpSwap = function () {
    var sec = document.getElementById("page-help");
    if (sec) sec.innerHTML = HELP_EN;
  };
  document.addEventListener("DOMContentLoaded", function () {
    walk(document.documentElement);
    var b = document.querySelectorAll(".lang-toggle");
    for (var i = 0; i < b.length; i++) b[i].textContent = b[i].classList.contains("icon-btn") ? "中" : "中文";
  });
})();
