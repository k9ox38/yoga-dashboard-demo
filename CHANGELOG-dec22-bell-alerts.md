# Yoga Admin Demo — the bell shows real alerts (2026-12-22)

The bell in the top bar listed five alerts written into the code. Most no longer matched the demo:

- "苏晴 月卡将于 3 天后到期": her pass ends in 5 days.
- "晚间阴瑜伽 已满员": there's no such class.
- "教练请假申请": the demo has no leave requests.

## What it lists now

Worked out from the live data each time it opens, most urgent first. Each alert opens the place to act:

| Alert | Opens |
|---|---|
| 订单待支付：孙菲 · 季卡 (one per unpaid order) | 订单管理, with that order's detail open |
| 退款待处理：苏晴 · 5 节体验包 (one per refund request) | 订单管理, with that order open |
| 「…」已满员 (a public group class that hasn't started) | 排课 |
| 「产前产后」预约偏低 (the 偏低 rule from 课程与排课) | 排课 |
| 5 张月卡 14 天内到期 · 最早 徐璐 | 会员管理 with 月卡即将到期 on |
| 4 位会员已购卡未上课 | 会员管理 with 月卡待激活 on |
| 7 笔渠道流水待对账 | 对账管理 |

- **Same rules as the reports:** the alerts use the same helpers as 数据报表's 需要关注, so the two agree.
- **They clear themselves:** an alert disappears once it's dealt with, e.g. after an order is paid.
- **Read marks:** clicking an alert marks it read, and 全部标为已读 marks them all. The dot on the bell shows while any are unread.
  - An alert whose subject changes (another pass starting to expire, an order paid or refunded) counts as new and shows unread again.
  - Read marks last until the page is reloaded.
- **The footer link** now opens 数据报表 ("在数据报表中查看需要关注的事项"). It used to open 通知公告, which holds notices for members, not alerts for staff.

## Checks

- Typecheck is clean apart from the known old warnings.
- 200 tests pass, 4 of them new:
  - the sample data gives pay, refund, 偏低, expiring, waiting and 对账 alerts in that order, each with the right page;
  - the counts match 数据报表's helpers;
  - a full group class shows until it starts, and a full private class never does;
  - an alert goes once dealt with, and a changed one gets a new identity.
- Build succeeds.
- In the browser at 1440 px and 390 px, the bell listed the six alerts above. At 1440 px:
  - the unpaid order opened its detail in 订单管理;
  - paying it removed that alert;
  - the expiring-passes alert opened 会员管理 with 月卡即将到期 on and 5 members, the same 5 as the alert;
  - 全部标为已读 cleared the dot;
  - no console errors.
