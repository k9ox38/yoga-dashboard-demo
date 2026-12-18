# Yoga Admin Demo — the member page's 购卡记录 (2026-12-18)

On a member's page, the 购卡记录 tab used to show only "购卡记录暂无更多记录". It now lists the member's orders from 订单管理.

## 购卡记录 lists the member's orders

- The orders are listed newest first, with:
  - 下单时间
  - 卡项 and the order number
  - 实付, with the payment channel and any 积分抵扣 under it
  - 订单状态
  - 对应卡包: what the order did to the member's cards
- **对应卡包** shows, depending on the order:
  - **Paid:** what is left on the card, for example "有效期至 2027-01-09", "剩余 8/10 次" or "待激活".
  - **退款中:** the same, plus "确认退款后失效".
  - **已退款:** "卡包已失效 · 退款 ¥680".
  - **待支付:** "支付后开通".
  - **支付失败 / 已关闭:** "未开通".
- A summary line above the table shows:
  - the number of orders
  - 累计实付 (money taken, refunded or not)
  - 已退款, when there is any
  - how many orders are 待支付
- The tab reads the same data as 订单管理, so changes show at once:
  - A purchase made with 办理购卡 appears at the top straight away.
  - Paying or refunding an order on 订单管理 updates its row and its card.
- The tab shows 5 orders per page.
- A member with no orders sees 暂无购卡记录 and a 办理购卡 button.
- A footnote says orders are recorded from the ledger's start (for example 2026-10-01), so cards opened earlier are not listed.

## Moving between a member and their orders

- **查看订单** (or **去支付** on an unpaid order) opens 订单管理 with that order's detail already open.
- The order detail has a new **查看会员** link. It opens the buyer's page on the 购卡记录 tab.
- Clicking 会员 in the sidebar while a member's page is open now goes back to the member list. Before, the member page stayed open when you had arrived from the top-bar search.

## Sample orders now match members' cards

The sample order ledger was built to match the reports' monthly sales, but it gave each sale to a random member who could plausibly buy it. Per member this did not add up. For example, 唐佳 had five 季卡 purchases in 2½ months while her card runs only to 2027-01-31.

- Each 月卡 / 季卡 sale now goes to a holder whose card has a term starting on the day of the sale or within the 30 days after.
  - The hand-written orders claim their member's term first.
  - The remaining sales go out in date order.
  - A sale with no term left goes to the holder who has bought that pass least often.
- A pass bought but not yet activated (待激活) is now linked to the order that bought it and dated by it. For example, 陈悦's 月卡 shows the day of her 月卡 order instead of today.
- Every sale keeps its date, package, channel and amount, so the reports, 对账管理 and all totals are unchanged. Only the buyer on some orders changes.
- Class packs and private packs still go to a random member who could buy them.

## Phone layout

- On a phone, the member page used to be 722 px wide in a 390 px screen, because its tables pushed the column wider. This affected 预约记录 too.
- The column now fits the screen, and each table scrolls sideways inside its card, as 订单管理 does.
- The tab row scrolls too, so 操作记录 is no longer cut off.

## Checks

- Typecheck is clean apart from the known old warnings.
- 113 tests pass. New tests check that:
  - only pass holders buy passes;
  - no holder has bought more passes since the ledger began than their card has terms, plus one;
  - a 待激活 pass was bought within the last month and is linked to its order.
- These tests fail on the old buyer logic.
- The build succeeds.
- In the browser, at 1440 px and 390 px:
  - 林晓 shows 5 orders, ¥5,660.
  - 查看订单 opens the right order, and 查看会员 returns to 购卡记录.
  - 孙菲's 待支付 季卡 paid via 去支付 shows 已支付, "有效期至 2027-05-12", and ¥3,600.
  - A new 办理购卡 appears at the top.
  - 苏晴's 退款中 体验包 shows "剩余 4/5 次 · 确认退款后失效".
  - 何静 shows the empty state.
  - There were no console errors.

## Still not connected

- 权益流水 and 操作记录 on the member page are still empty. The latest activity is in the 最近操作 panel.
- Some pass terms have no order, because the sample sells fewer passes than members' cards need. For example, 冯露's 月卡 runs to 2026-12-24, but no order bought its current term.
