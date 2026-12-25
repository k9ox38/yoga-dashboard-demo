# Yoga Admin Demo — the coach page's upcoming classes respect the time (2026-12-25)

The desktop regression check found that the coach page counted any class dated today or later as upcoming, ignoring the time. In the evening, 吴安雅's page:
- showed **下一节课: 晨间流动 today 07:00**, which had finished that morning;
- listed today's 15:00 一对一私教 under 近期排课 as 待上课;
- showed 历史课程 as "暂无历史课程";
- counted both of today's classes in 未来 7 天课程数 (4).

## What changed

**A class is upcoming until it starts.** This is the same rule the 停用 check already used (`coachUpcomingClasses`).
- **下一节课** is the next class that hasn't started. For 吴安雅 that evening it was 力量塑形, 12-27 18:00.
- **近期排课** lists only classes still to come.
- **未来 7 天课程数, 小班课数 and 私教课数** count only classes still to come. For 吴安雅 they went from 4 / 2 / 2 to 2 / 1 / 1.
- **历史课程** includes classes that started today, newest first: one class from today's 15:00 and one from 07:00, both 已结束.
- **A class that has started but not finished** shows **进行中** in 历史课程, not 已结束.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds. 285 tests pass.
- In the browser at 1440 px and 390 px, at 23:05, the live site (old code) and the new code compared as follows for 吴安雅:

| 吴安雅's page | Old (live) | New |
|---|---|---|
| 下一节课 | 晨间流动, 12-25 07:00 | 力量塑形, 12-27 18:00 |
| 未来 7 天课程数 | 4 | 2 |
| 近期排课 | 12-25 15:00, 12-27 and 12-29 | 12-29 (12-27 is 下一节课) |
| 历史课程 | empty | 12-25 15:00 and 07:00, 已结束 |

- **进行中:** a 23:00–23:45 class added for 陈丽 showed as 进行中 at 23:06, and her 下一节课 moved to the next class still to come.
- No console errors.
