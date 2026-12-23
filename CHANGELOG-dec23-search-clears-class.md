# Yoga Admin Demo — 查询 in 预约管理 searches all bookings again (2026-12-23)

The consistency check after the 签到 rounds found no numbers that disagreed. It checked 9 relationships across 预约管理, the bell, 概览, 排课, 课程与排课, 今日消课, 教练绩效 and members' 最近上课, after single and bulk 签到, 缺席, 补签到 and a cancellation.

It did find one snag. After opening a class from the bell or a 签到 progress link, 预约管理 stays filtered to that class. Searching for a member and pressing **查询** then looked only inside that class: from 深度放松, a search for 吴桐 found nothing, although she has two bookings. The banner showed the filter, but someone searching by name could easily miss it.

## What changed

- **查询 now leaves the class filter,** as 重置 already did. A search covers all bookings: 吴桐 → her 舒缓基础 and 力量塑形 bookings.
- **Opening a class** from the bell, 概览, 排课 or 课程与排课 works as before. The banner, 全部签到 and 其余标记缺席 are unchanged.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds. All 251 tests pass.
- In the browser at 1440 px and 390 px:
  - **From the bell:** 深度放松 opened with its banner and 6 bookings.
  - **查询 "吴桐":** the banner went away and 2 bookings showed, from 舒缓基础 and 力量塑形.
  - **An empty 查询** after opening the class again showed all 36 bookings.
  - No console errors.
