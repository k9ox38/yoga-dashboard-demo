# Yoga Admin Demo — 课程与排课's class lines open the class too (2026-12-23)

概览 and 排课 now open a started class in 预约管理 from its 签到 line. 数据报表 → 课程与排课 → 未来 7 天排课 showed the same kind of line for today's classes ("已开课 · 出勤 0 · 待签到 4 · 取消 1"), but it wasn't clickable.

## What changed

- **Once a class has started,** its line in 未来 7 天排课 is a link (›) to 预约管理 at that class: only its bookings, with the banner's 全部签到 and 其余标记缺席. That matches 概览, 排课 and the bell. Classes not yet started, and later days, stay plain text.
- **Colour:** lines with members still 待签到 are amber, private sessions included, as on 概览 and 排课.
- **The card's subtitle said "今天已开课的课程计入出勤",** which described the rule before 出勤 came from 签到. It now reads "今天的课程按签到计入出勤".

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds. All 251 tests pass. This round changed only the page, not the rules.
- In the browser at 1440 px and 390 px:
  - **The links:** today's four classes were links ("已开课 · 出勤 0 · 待签到 4 · 取消 1 ›", …, "待签到 ›" for the private session). Tomorrow's classes weren't.
  - **晨间流动** opened its 5 bookings with the banner and both buttons, and **the private session** opened its 1.
  - **The subtitle** shows the new wording, and the card wraps cleanly at 390 px.
  - No console errors.
