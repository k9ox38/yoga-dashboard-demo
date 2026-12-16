# Yoga Admin Demo — reports follow 订单管理 (2026-12-16)

Before this change, 营收与财务 used sample numbers only. Adding, paying or refunding an order on 订单管理 changed nothing in the reports, and 对账管理 and 概览 each kept their own copy of the orders. Now one set of orders is shared by every page.

## One order ledger

- Orders and reconciliation records now live in the shared store. 订单管理, 对账管理, 概览 and 数据报表 all read and change the same orders.
- 办理购卡 on a member's page now also creates a paid order. Its channel follows the payment option: 微信 becomes 微信支付, 线下现金 becomes 现金, and anything else becomes 其他.
- 对账管理's automatic and manual matching now see every order, including ones added during the visit.
- 刷新 on 订单管理 and the reset button on 对账管理 restore the seeded data, as before.

## Revenue from orders

- From the 1st of the month two months back, which is 1 October on 16 December, reports take sales and refunds from the orders themselves:
  - **销售额** is the amount actually paid, on the day it was paid. Points deductions are not counted as revenue.
  - **Refunds** count on the day the refund is confirmed. An order that is still 退款中 counts as a sale until then.
  - **Payment channels** come from each order's own channel.
- Revenue figures that come entirely from orders are marked 实时: 现金收入, 退款 and 客单价 KPIs, and 产品销售.
- 月度收入明细 tags each month 订单 or 示例.
- The header, the 指标口径 card and the export say where the order data starts.
- Earlier months and 消课确认收入 remain sample figures.
- On the 本月 view, paying the pending ¥1,800 order and confirming the ¥680 refund on 订单管理 raises 现金收入 by exactly ¥1,120 and 退款 by ¥680. The 财务待办 items for both disappear, and 概览's 本月营收 shows the same total.

## More seed orders

- The seed now has 37 orders instead of 11. The 11 hand-written orders are kept, since 对账管理 refers to them.
- The rest are routine orders generated from the same monthly plan as the sample history. Each has a plausible member, channel, time and occasional points deduction:
  - Private packs go to members who have private sessions.
  - Passes go to members who hold that pass.
- A few are 月卡 refunds.
- Hand-written orders replace a planned sale of the same package in the same month, so monthly sales don't jump where the order data starts. October and November come within a few percent of the sample figures.
- 概览 still counts only real paid orders, so months before the order data start show zero there. This keeps the earlier "no filler" rule.

## Tests

91 tests pass. The new `lib/__tests__/orderLedger.test.ts` checks:

- **Ledger start:** where the order data starts.
- **Seeded orders:** they are unique, newest first, and fall inside the order-data window.
- **Reconciliation:** records still point at real orders.
- **Continuity:** sales don't jump where the order data starts.
- **Report totals:**
  - a period inside the order data adds up exactly to its orders;
  - channel figures add up;
  - 小班课 and 私教 add up to the total.
- **Live changes:** a new order, a payment and a refund each change that day's figures by exactly their amount.

I also checked these flows in Chromium:

- Paying and refunding orders on 订单管理, then reading 数据报表, 概览, 对账管理 and 财务待办.
- Buying a package on a member's page, then checking 订单管理 and the report.

There were no console errors and no sideways scroll at 390px.

## Still not connected

- Confirming payment on 订单管理, or entering an offline order, doesn't give the member a card. The 确认支付 dialog says it does. As a result, 预收余额 doesn't change when an order is paid.
- A refunded order doesn't mark the member's card as refunded.
- 消课确认收入 is still a sample figure, because the demo has no attendance history to work it out from.
- Like the rest of the demo, changes last until the page is reloaded.
