# Yoga Admin Demo — 数据报表: paid orders not yet reconciled (2026-12-23)

数据报表 → 营收与财务 → 财务待办 listed payments still to reconcile ("9 笔渠道流水待对账") but not the other side: orders whose money came in with no payment matched to them. Those only showed in 订单管理's 对账 filter.

## What changed

- **A new line in 财务待办:** "**5 笔已收款订单未对账** · 微信支付 1 · 银行卡 3 · 现金 1 · 合计 ¥9,930", with **去核对**.
  - The channel split says what to do next. WeChat orders are matched in 对账管理. Bank and cash orders get 登记收款 from the order.
- **去核对** opens 订单管理 filtered to 未对账. The filter reads 未对账（5）, the list shows exactly those 5 orders, and other filters are cleared. Opening 订单管理 normally shows the whole list as before.
- **The same rule as 订单管理.** The count comes from `unreconciledOrders` in `lib/reconciliation.ts`, built on the same rule as 订单管理's filter, so the two always agree. Like the rest of 财务待办, it shows the current state, not the selected period.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 235 tests pass, 2 of them new:
  - the count, total and channel split match 订单管理's 未对账 orders;
  - an order drops out once any payment is matched to it, 金额不符 included.
- In the browser at 1440 px and 390 px:
  - 财务待办 read 5 笔 · 微信支付 1 · 银行卡 3 · 现金 1 · ¥9,930;
  - 去核对 opened 订单管理 at 未对账（5）, with 林晓, 沈宁, 邓欣, 王蕾 and 唐佳, all 未对账;
  - after 登记收款 on 沈宁's ¥3,200 bank order the line read 4 笔 · ¥6,730;
  - after 自动匹配 in 对账管理 (林晓) it read 3 笔 · 银行卡 2 · 现金 1 · ¥5,530, the same as 订单管理's filter;
  - the card fits at 390 px, and there were no console errors.
