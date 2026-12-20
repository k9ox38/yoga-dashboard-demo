# Yoga Admin Demo — 待激活 purchase dates stay put (2026-12-20)

The 已购卡未上课 list (2026-12-19) showed purchase dates that moved from day to day. From 12-19 to 12-20, 曹琳's went from 2026-11-22 to 2026-12-12, and 陈悦's from 2026-12-12 to 2026-12-18. Their 已等 days dropped (27 → 8, 7 → 2) instead of growing by one.

## Why it happened

The demo has no database: it rebuilds its sample orders from today's date on every load. Each 待激活 pass took "the Nth 月卡 sale of the last 30 days", with N fixed per member. That list changes every day as old sales drop off and new ones are added, so the Nth sale was a different sale, with a different date, each day.

## The fix

- **Each 待激活 pass has a purchase day of its own,** 1 to 30 days ago, set by the member and the calendar rather than by the sale list.
  - It stays the same day after day, so 已等 grows by one a day.
  - The day it would turn 31 days old, it moves a month on, so the pass is always shown as bought within the last 30 days.
- **The order behind it is stable too.** The planned 月卡 sale nearest that day in the same month moves to the purchase day. The order's time, payment method and 积分抵扣 come from the member and the day, not from that sale.
- **Monthly sale counts are unchanged** for every finished month.
  - In the current month, a sale planned for a later day can move earlier, so the month-to-date count can be one higher until that day passes.
  - Some months' revenue differs by ¥50, because the moved order gets its own 积分抵扣.

## Result (on 2026-12-20)

| Member | Bought | 已等 | Date next changes |
|---|---|---|---|
| 高悦 | 2026-11-27 | 23 days | 2026-12-28 |
| 陈悦 | 2026-11-30 | 20 days | 2026-12-31 |
| 曹琳 | 2026-12-14 | 6 days | 2027-01-14 |
| 张敏 | 2026-12-15 | 5 days | 2027-01-15 |

Each member's 购卡记录 shows the same order, e.g. 曹琳's ORD-20261214-0101 (09:19, 微信支付, 待激活).

## Checks

- Typecheck is clean apart from the known old warnings.
- 151 tests pass. The new test rebuilds the orders for 91 days in a row and checks every 待激活 pass:
  - its purchase date is 1 to 30 days back;
  - it is the same as the day before, unless the day before's had just reached 30 days and the new one is yesterday.
- The test fails on the previous code (陈悦's date jumped after 6 days).
- Build succeeds. In the browser, the list, CSV, 签到 and 购卡记录 all show the new dates, with no console errors.
