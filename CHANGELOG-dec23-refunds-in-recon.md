# Yoga Admin Demo — refunds in 对账 (2026-12-23)

对账管理 only ever saw money coming in. For example, 许晨 paid ¥680 by WeChat on 11-14, and that payment was on the statement and matched. She got the ¥680 back on 11-17, and that refund appeared nowhere, so nobody could check that it really went out, or for the right amount.

## What changed (as agreed)

**Refund lines in 对账管理**
- Money going out is its own line, shown as **−¥680** with a 退款 tag, matched to the order it refunds.
- A new filter, **收款与退款 / 收款 / 退款**, keeps the two apart. 详情 shows 类型「退款（支出）」 and 退款金额.
- **The rules apply per direction.** An order has at most one payment in and one refund out.
  - 自动匹配 pairs a refund with the refunded order that has the same refund amount, channel and refund day.
  - 手动匹配 on a refund lists refunded orders at their refund amounts, greys out those that already have a refund line, and warns about a different day or an order not refunded.
  - 取消匹配 works on refund lines too.
- **Import:** a negative amount in an imported statement (e.g. `-300.00`) becomes a refund line.

**Sample data**
- Every finished refund is on the statement on its refund day, already matched.
- Today that's 吴桐, 许晨 and 邓欣, all WeChat. A WeChat refund's number is the payment's with the refund prefix (4200002223953612 → 5000002223953612).
- 吴桐's case stays visible: her payment in was ¥660 (¥20 short, 金额不符) and she was refunded ¥680.

**确认退款 records the refund line**
- **WeChat:** the refund goes back the way it came. The window says its refund number will be recorded and matched.
- **Cash or bank:** the window asks for the **退款收据号** or **退款流水号**, filled in with the payment's number plus "-R" (e.g. CASH-DEMO-001-R).
  - A number already in 对账管理 is refused: "该凭证号已在对账管理中，请勿重复登记".
- **Either way:** the line goes into 对账管理 by time, matched, and 审计日志 records "登记退款流水 CASH-DEMO-001-R（现金 退款 −¥680）→ 订单 …".

**订单管理**
- **The order's 对账 section** shows both lines for a refunded order:
  - 收款 微信支付 · 4200002223953612 · ¥680
  - 退款 微信支付 · 5000002223953612 · −¥680
  - A difference is noted against the line it belongs to ("收款流水比订单少 ¥20").
- **Status:** a refunded order counts as 已对账 only when both are matched. With no refund line it reads 未对账 with "退款未对账：对账管理中暂无该订单的退款流水". The list, the filter and 数据报表's "已收款订单未对账" all use this combined status (`orderReconOverall`).

The rules live in `lib/reconciliation.ts`:
- `isRefund`, `refundRecon`, `orderReconOverall`, `refundLine`, `wechatRefundNo` and `confirmRefundLine`;
- `claimedOrders`, `autoMatch`, `matchWarnings` and `matchTo`, which now take a direction.

## Numbers today

- **对账管理:** 42 / 33 / 7 / 2 → **45 / 36 / 7 / 2** (总记录数 / 已匹配 / 未匹配 / 金额不符), adding the three refund lines.
- **Unchanged:** 待对账 (9 笔, ¥11,920) in the bell, 经营总览 and 营收与财务. 订单管理's 对账 filter (5 / 2 / 33 / 2). 数据报表's 未对账订单 (5 笔, ¥9,930).

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 242 tests pass. 5 are new:
  - every finished sample refund is matched on its refund day;
  - a refund line is never mistaken for the order's payment;
  - a refunded order is 已对账 only with both lines;
  - 自动匹配 and the warnings for refunds;
  - 确认退款's numbering and its refusals.

  5 were updated to count each direction separately.
- In the browser at 1440 px and 390 px:
  - **对账管理:** read 45 / 36 / 7 / 2, and the 退款 filter showed the three refunds as −¥ lines.
  - **Order details:** 许晨's showed both lines; 吴桐's showed her ¥20-short payment and her refund.
  - **确认退款 for 苏晴's cash ¥680:** filled in CASH-DEMO-001-R, refused CASH-DEMO-002, then recorded the line. Her order stayed 已对账.
  - **取消匹配 on 许晨's refund line:** her order went 未对账 with "退款未对账". The filter read 6 / 2 / 32 / 2 and 财务待办 6 笔 · ¥10,610.
  - **Matching it back:** 自动匹配 didn't put the undone pair back. 手动匹配 listed refunded orders at their refund amounts and matched it, with the "曾取消匹配" warning.
  - **Import:** an imported −¥300 bank line came in as a 未匹配 refund.
  - **审计日志:** had the 登记退款流水 entry.
  - No console errors.
- **The cross-page sweep agreed at all three checkpoints:**
  - the bell, 经营总览, 营收与财务, 订单管理 and 对账管理;
  - refund lines equal to refunded orders (3 → 4 after a 确认退款);
  - orders 已对账 + 金额不符 equal to payments matched.
