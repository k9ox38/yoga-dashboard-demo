# Yoga Admin Demo — 对账管理: one payment, one order (2026-12-22)

In 对账管理, two orders were each matched by two channel payments. 蒋雯's ¥680 order was matched by CASH-DEMO-002 and by OTH-DEMO-001; 唐佳's ¥1,500 order by BANK-DEMO-001 and BANK-DEMO-MISMATCH. That counts the same money as reconciled twice.

Two more problems came to light:

- **自动匹配** paired payments by amount alone. On today's data it would have put a bank ¥1,800 against a WeChat order four days earlier, cash ¥2,200 against a WeChat order a month earlier, and a 12-17 ¥1,200 against an order from 10-30.
- **手动匹配** let you pick an order another payment already stood for.

## The rules (agreed 2026-12-22)

1. **One payment, one order.** A payment matches at most one order. An order already matched, as 已匹配 or 金额不符, can't be matched again.
2. **自动匹配 needs four things to agree:**
   - the amount;
   - the channel (微信支付 ↔ 微信支付, 银行 ↔ 银行卡, 现金 ↔ 现金, 其他 ↔ 其他);
   - the paid day;
   - an order that is paid (已支付, 退款中 or 已退款) and not already matched.

   With several such orders, the one nearest in time is chosen. Anything less stays 未匹配 for a person. The message says so: "共匹配 1 条记录（金额、渠道、日期均一致）".
3. **手动匹配:**
   - An order another payment stands for is greyed out, e.g. "ORD-…0011（¥680）· 已被 CASH-DEMO-002 匹配", and can't be chosen.
   - A different channel or day, or an unpaid order, shows a warning ("⚠ 渠道不同：流水为其他，订单为微信支付 … 请确认后再匹配。") but is allowed, since staff may know better.

The rules live in `lib/reconciliation.ts` (`claimedOrders`, `autoMatch`, `matchWarnings`).

## Sample data

- **OTH-DEMO-001** (其他 ¥680, 12-15) is now 未匹配: 蒋雯's order already has its cash payment.
- **BANK-DEMO-MISMATCH** (银行 ¥1,750) now belongs to 孙菲's ¥1,800 季卡 order, placed by bank transfer on 12-16. It's dated that day and still 金额不符: she sent ¥50 too little, so the order is still 待支付.
- **4200002234567897** (微信 ¥1,750), which was paired with that bank order, is now 未匹配.
- **Counts:** 已匹配 / 未匹配 / 金额不符 go from 8 / 4 / 3 to **7 / 6 / 2**. The bell and 数据报表 now show **8 笔渠道流水待对账** instead of 7.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 216 tests pass, 7 of them new:
  - the sample data never matches two payments to one order, and always matches on the same channel and day;
  - its counts are 7 / 6 / 2;
  - 自动匹配 pairs only on amount, channel and day, nearest in time;
  - it skips unpaid and already-matched orders, and leaves 已匹配 / 金额不符 alone;
  - 手动匹配 knows which orders are taken and warns about channel, day and unpaid orders.
- In the browser at 1440 px and 390 px:
  - the page read 15 / 7 / 6 / 2 and the bell 8;
  - 自动匹配 matched exactly one payment (WeChat ¥680 on 12-19 with 徐璐's order);
  - in 手动匹配 for OTH-DEMO-001, 蒋雯's and 唐佳's orders were greyed out with the payment holding them;
  - choosing a WeChat ¥680 order showed the channel warning and then matched, and the counts and the bell followed (9 / 4 / 2, 6 笔);
  - no console errors.
