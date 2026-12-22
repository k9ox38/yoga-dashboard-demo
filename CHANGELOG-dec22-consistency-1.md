# Yoga Admin Demo — numbers agree across pages, part 1 (2026-12-22)

A check of every figure shown on more than one page found six disagreements. This round fixes four of them. The other two (a pass's dates against its revenue, and 用户卡包 missing class packs) are left for the next round.

Already in agreement, and still so: 今日预约 13, 近 30 天到访 13, 22 members holding a valid card, 流失风险 6, 私教余课 ≤ 2: 5, 待激活 4, 待支付 1, 退款中 1, 对账 7, and each coach's classes and students this week.

## 1. One rule for revenue

**Before:** for December, 概览's 本月营收 said ¥15,850 and 数据报表's 本月 现金收入 ¥16,530. 订单管理's 总收入 was also ¥680 short of the reports. 苏晴's 退款中 order was counted by the reports but not by the other two. 概览's 营收趋势 also showed ¥0 for July–September, where 数据报表 shows sample amounts.

**Now:** all three use 数据报表's 现金收入 rule, through one shared helper, `cashReceived`:

- sold orders (已支付, 退款中 and 已退款) count on the day they were paid;
- refunds are taken off on the day the money went back;
- a 退款中 order's money stays counted until the refund is confirmed.

**Where it shows:**

- **概览 本月营收:** ¥16,530, labelled "已收款 − 退款 · 本月至今", the same as 数据报表 本月.
- **订单管理 总收入:** ¥52,580, labelled "已收款 − 已退款". That's October + November + December in the reports (15,920 + 20,130 + 16,530).
- **概览 营收趋势:**
  - It reads the same monthly figures as 数据报表's 月度收入明细: 7月 ¥20,680 · 8月 ¥14,600 · 9月 ¥15,440 · 10月 ¥15,920 · 11月 ¥20,130 · 12月 ¥16,530.
  - Months before the order ledger starts are sample figures, so they're drawn in a lighter green. The note says "10 月起取自订单管理，浅色为示例".
  - An older test required those months to show ¥0, with a comment saying "no filler". It's replaced by tests that the dashboard and reports agree.

## 2. 排课建议 uses the 偏低 rule

**Before:** 排课建议 still flagged every class under 60% full. That was all seven, including classes that had already finished, each with "开课前可推送提醒".

**Now:** it flags the same classes as 未来 7 天排课's 偏低 mark beside it (this week, 产前产后 2/12 only). It also leaves out classes that have started; a full class is suggested for 候补 only until it starts.

## 3. Members page tiles

- **14天内到期** (was 7天内到期, 3) now uses 14 days, like the 月卡即将到期 chip on the same page, 概览, 数据报表 and the bell: **5**.
- **有效月卡** (was 7) now counts every running pass, 即将到期 included, since those are still valid: **12** (7 有效 + 5 即将到期).

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 202 tests pass. Three tests are new and the old ¥0-months test is gone:
  - `cashReceived` counts sold orders, refunds by refund day, and 退款中;
  - it gives the same month as 数据报表's 现金收入;
  - 排课建议 flags only 偏低 classes and nothing already started.
- In the browser at 1600 px (the 营收趋势 chart also at 390 px):
  - 本月营收 and 数据报表 本月 both read ¥16,530, and 订单管理 ¥52,580;
  - each 营收趋势 bar matches 数据报表's month, with July–September lighter;
  - 排课建议 lists only 产前产后;
  - the tiles read 有效月卡 12 and 14天内到期 5, and the 月卡即将到期 chip shows 5;
  - no console errors.
- The live site before this change showed ¥15,850, ¥51,900 and seven suggestions.
