# Yoga Admin Demo — every booked seat has a member's name (2026-12-21)

排课's 已约 counts were typed into the sample data, for example 晨间流动 18/20 and 深度放松 18/18 today. Only a handful of those seats had a booking behind them, so a class could read "已约 18 / 18 人 · 名单 0 人". The demo has 25 members and only 19 can book a group class (a 月卡 allows one a day), so today's 48 seats couldn't all be given names. We agreed to lower the counts to what the members actually fill.

## What changed

- **26 new sample bookings**, made with the members' own passes. Every booking follows the rules the app enforces:
  - the member's card pays for it;
  - one booking per member per class;
  - a 月卡 pays for one 小班课 a day;
  - the class is within the pass's dates.
  - The four 待激活 members are left out, so 已购卡未上课 still shows them waiting.
- **已约 is worked out from the bookings** instead of being typed in: every booking that holds a seat (booked, checked in or 缺席) counts. The roster and the count now agree from the start, and the store keeps them in step after that.
- **The week now reads:**

  | Class | 已约 |
  |---|---|
  | 晨间流动 today | 4/20 |
  | 舒缓基础 today | 3/15 |
  | 深度放松 today | 5/18 |
  | 一对一私教 today | 1/1 |
  | 进阶强化 tomorrow | 4/16 |
  | 产前产后 in 2 days | 2/12 |
  | 力量塑形 in 2 days | 6/22 |
  | 深度放松 in 3 days | 5/18 |

  30 seats in all, each with a name. Every one can be checked in, marked 缺席 or cancelled from the roster.

## Figures that change as a result

These now agree with the rosters; before, they counted seats nobody held.

- **概览:**
  - 今日预约 3 → 13, matching the schedule's 4 + 3 + 5 + 1. Before, it counted only named bookings.
  - Today's fill rates fall, e.g. 晨间流动 90% → 20%.
- **数据报表 → 课程与排课:**
  - 未来 7 天预约率 80% → 24%, and 小班已约 97/121 → 29/121;
  - today's 出勤 18 / 11 / 18 → 4 / 2 / 5;
  - most classes are now marked 偏低.
- **数据报表 → 教练绩效:** each coach's 小班已约 drops the same way.
- **数据报表 → 经营总览:** the 预约率 alert names 产前产后 at 17% (2/12) instead of 50%.
- **Unchanged:** 会员与留存, 营收与财务, and everything before today, which comes from the sample model.
- **No group class is full** in the sample data any more. The 15:00 一对一私教 (1/1) still is.

## Checks

- Typecheck is clean apart from the known old warnings.
- 187 tests pass. 3 are new:
  - each class's 已约 equals its seat-holding bookings, within capacity;
  - each sample booking is one the member could make;
  - the 待激活 members have no bookings.
- 7 existing tests were updated to the new counts.
- Build succeeds.
- In the browser at 1440 px and 390 px:
  - all seven group classes from today to day 3 showed a roster header equal to the names listed, e.g. "已约 4 / 20 人" with 林晓、孙菲、叶青、冯露;
  - checking 孙菲 in from the roster worked;
  - 预约管理 showed 今日预约 13;
  - no console errors.
- 概览 and the report tabs were compared word by word with the live site; the differences are the ones listed above.
