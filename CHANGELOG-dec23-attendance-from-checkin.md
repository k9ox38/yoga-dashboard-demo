# Yoga Admin Demo — 出勤 counts only real 签到 (2026-12-23)

The consistency check of members, classes and bookings found one real disagreement.

- **The two numbers:** for a class that had already started, 数据报表 counted every booked seat as 出勤. Today that was 11 (晨间流动 4, 舒缓基础 2, 深度放松 5). 预约管理 showed the same 11 people as **待签到**: nobody had been signed in.
- **The rule's reason no longer held:** the demo once had named bookings for only some seats. Since 12-21 every seat has one, so the reports can follow 签到 exactly.

## What changed (as chosen)

- **What 出勤 counts:** for today's classes, 出勤 is the members signed in (已签到) in 预约管理. Those still waiting show as **待签到**, and 未到 counts as 缺席, as before.
- **课程与排课's class line:**
  - Before: "已开课 · 出勤 4 · 取消 1".
  - Now: "已开课 · 出勤 0 · 待签到 4 · 取消 1", and after two 签到 and one 缺席, "出勤 2 · 待签到 1 · 未到 1 · 取消 1".
  - A class not started yet reads "待开课 · 签到后计入出勤".
- **Every report figure that uses today follows:** 出勤人次, 满班率, 出勤率, and the coach and course rows. They start low and rise as staff sign members in. 授课节数 is unchanged, because a class still counts as held once it starts.
- **指标口径:** 出勤率's explanation now reads "今天的课程按预约管理的签到计出勤，待签到的暂不计入".

The rule is in `lib/liveClasses.ts`: `classesOn` and `classStatus` give `attended` (已签到) and the new `waiting` (已确认).

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 243 tests pass. The liveClasses tests now pin the new rule:
  - nobody signed in means 出勤 0 and everyone 待签到;
  - 签到 moves a booking to 出勤 and 未到 to 缺席, with 出勤 + 待签到 + 缺席 = 已约;
  - the report model counts today's 出勤 from 签到, all coaches or one coach.
- In the browser at 1440 px and 390 px:
  - **Before:** 课程与排课's 待签到 (4 + 2 + 5, plus 1 private) added up to 预约管理's 待签到 12.
  - **After 签到 for 林晓 and 孙菲 and 缺席 for 叶青:** 晨间流动 read 出勤 2 · 待签到 1 · 未到 1, both pages' 待签到 became 9, and 本周 出勤人次 rose by exactly 2 (147 → 149).
  - No console errors.
