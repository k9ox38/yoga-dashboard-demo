# Yoga Admin Demo — 经营总览 shows 未对账 orders too (2026-12-23)

The consistency check after the 对账 rounds noticed an imbalance. 经营总览's 需要关注 listed payments still to reconcile ("9 笔渠道流水待对账"), but not paid orders that no payment matches. Those only appeared in 营收与财务's 财务待办.

## What changed

- **A new line in 需要关注:** "**5 笔已收款订单未对账** · 微信支付 1 · 银行卡 3 · 现金 1 · 合计 ¥9,930", marked 待办, right after 待对账.
- **去核对** opens 订单管理 filtered to 未对账, as it does from 营收与财务.
- **Always the same figure as 营收与财务.** The line reads 营收与财务's own figure, so the two can't disagree.
- **The bell is unchanged.** It already lists unpaid and refunding orders one by one plus the 待对账 payments, so another line there would add noise.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds. All 237 tests pass. The figure comes from `unreconciledOrders`, already covered by tests.
- In the browser at 1440 px and 390 px:
  - 经营总览 and 营收与财务 both read 5 笔 · 微信支付 1 · 银行卡 3 · 现金 1 · ¥9,930;
  - 去核对 opened 订单管理 at 未对账（5） with 5 rows;
  - after 登记收款 on 邓欣's cash order both read 4 笔 · 微信支付 1 · 银行卡 3 · ¥6,780;
  - the card fits at 390 px, and there were no console errors.
