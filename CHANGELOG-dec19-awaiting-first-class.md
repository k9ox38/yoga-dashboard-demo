# Yoga Admin Demo — 已购卡未上课 follow-up list (2026-12-19)

Members who paid for a 月卡 or 季卡 but haven't come to a first class are an easy win to follow up, and a refund risk if left alone. The reports now list them, with how long each has waited and whether a first class is booked.

## 数据报表 → 会员与留存: 已购卡未上课

- **Who is listed:** every member whose current pass is 待激活, longest wait first.
  - A frozen or refunded pass is left out.
  - A member drops off once a 签到 starts their pass.
- **Each row shows:**
  - the pass (月卡 · 待激活) and what it holds in 预收余额 (¥680);
  - the purchase date and 已等 N 天, in amber after 7 days;
  - the first class, if one is booked with the pass and not yet attended (已预约 12月20日 06:30 · 进阶强化), or 未预约.
- **Filters:** 全部 / 未预约 / 已预约, with counts.
- **The button:**
  - for a member with no booking it is 邀约首课, which records "发送首课邀约（已购月卡 27 天未上课）";
  - for a member with a booking it is 提醒上课, which records "发送首课提醒（12-20 06:30 进阶强化）";
  - either way the record goes into the member's history, and the row then shows 已提醒.
- **Footer:** the total waiting, e.g. "预收 ¥2,720 待开课".
- **Export:** the tab's CSV adds the same list.

## 经营总览 → 需要关注

A 待办 entry: "4 位会员已购卡未上课 · 4 位未预约首课 · 最久已等 27 天". 查看名单 opens 会员与留存.

## Purchase dates come from real orders

- **The problem:** only 1 of the 4 待激活 passes (陈悦's) had an order in the demo ledger. The other three were dated "today" with no order, so the list would have said everyone bought today, and their 购卡记录 had no 月卡.
- **The fix:** the order generator now gives each 待激活 pass one of that pass's sales from the last 30 days first, so the dates spread out. Its rules are otherwise unchanged:
  - a pass sale goes to a holder whose term starts within a month;
  - a 待激活 pass was bought within the last month;
  - no member has more than one order beyond their pass's terms.
- **The totals don't change.** These were planned sales anyway, so monthly sales and revenue are the same. Only the member each sale goes to changes, so a few existing pass holders' 购卡记录 lose a routine renewal order.
- **Result:** 曹琳 bought on 2026-11-22 (27 days), 张敏 2026-11-26 (23), 高悦 2026-12-07 (12) and 陈悦 2026-12-12 (7). Each one's 购卡记录 shows that order as 待激活, e.g. 曹琳's ORD-20261122-0101.
  - Seed dates are relative to today, so these shift day by day.

## Checks

- Typecheck is clean apart from the known old warnings.
- 150 tests pass. The 4 new tests cover:
  - every waiting pass is listed, dated by its order, longest wait first;
  - a booked first class is shown, 缺席 or cancelled ones are not, and a 签到 drops the member;
  - a frozen or refunded pass is left out;
  - every 待激活 pass has the paid order that bought it.
- The build succeeds.
- In the browser, against the local build (desktop and 390 px):
  - the alert opened 会员与留存;
  - the list showed the 4 members as above, and the CSV held the same rows;
  - booking 高悦 for tomorrow moved her to 已预约;
  - checking 陈悦 in removed her (4 → 3, 预收 ¥2,720 → ¥2,040);
  - 邀约首课 on 曹琳 showed 已提醒;
  - 曹琳's 购卡记录 showed her 2026-11-22 order;
  - there were no console errors.
