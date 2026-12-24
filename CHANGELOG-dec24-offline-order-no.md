# Yoga Admin Demo — 线下录入 orders are numbered like every other order (2026-12-24)

The 审计日志 check found that orders entered through 订单管理 → 线下录入 got a different kind of number, such as `ORD-OFFLINE-194247`, made from the clock. Every other order is numbered by date and sequence, such as `ORD-20261224-0201`. 审计日志 finds the order in an entry by that dated pattern, so a 线下录入 order's row showed the member's id (M000133) as 对象 ID instead of the order number.

## What changed

**线下录入 orders now take the next number of the day,** shared with orders made from a member's page (办理购卡). On 2026-12-24 these three orders were numbered in the order they were made:
- 线下录入 月卡 for 赵清: ORD-20261224-0201
- 办理购卡 for 叶青: ORD-20261224-0202
- 线下录入 私教 10 次课时包 for 周宁: ORD-20261224-0203

Their 审计日志 rows show the order number as 对象 ID. Searching 订单管理 for the number finds the one order.

Orders made before this change aren't affected: the sample data never used the OFFLINE numbers, and the store resets on reload.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 265 tests pass, one of them new: a 线下录入 order gets a dated number, the next order gets the next number, and its 办理 line in 审计日志 is filed as 创建 · 订单 under that number.
- In the browser at 1440 px and 390 px:
  - The three orders above got 0201, 0202 and 0203.
  - Searching 订单管理 for ORD-20261224-0203 found one row.
  - All three 审计日志 rows had the order number as 对象 ID.
  - No console errors.

Still open from the 审计日志 check: the 设置 and 个人资料 save buttons that don't save, and 高级配置 edits that aren't kept or logged.
