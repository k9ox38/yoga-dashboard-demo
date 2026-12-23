# Yoga Admin Demo — 确认支付 shows the order's 对账 (2026-12-23)

The consistency check after the 对账 rounds found no numbers that disagreed: 14 relationships across the bell, 概览, 营收与财务, 订单管理 and 对账管理, checked before and after 11 actions. It did find one gap: 确认支付 said nothing about the order's payment. 孙菲's ¥1,800 季卡 has a bank transfer of only ¥1,750 matched to it (金额不符), yet staff could mark it paid in full with no hint. The order and the statement then disagreed.

## What changed

The 确认支付 window (from the list row or the order's details) has a **对账** box:

- **A matched payment that's short or over:**
  - "⚠ 对账管理中匹配的流水 BANK-DEMO-MISMATCH（银行 ¥1,750 · 12-17 16:10）比订单少 ¥50";
  - "⚠ 确认后订单记为已支付 ¥1,800，该流水仍为「金额不符」，需人工核查".
  - The button reads **仍确认已支付**. Staff can still go ahead, since the difference may have been paid another way.
- **A matched payment that agrees:** "✓ 已有匹配流水 …，金额一致".
- **No payment yet:** "对账管理中暂无该订单的流水，确认后订单显示为「未对账」". Bank, cash and 其他 orders add "，可在订单详情中「登记收款」".
- **Confirming over a mismatch is logged** in 审计日志 under 对账: "确认支付时流水金额不符：订单 ORD-…（孙菲 · 季卡）¥1,800，流水 BANK-DEMO-MISMATCH ¥1,750（少 ¥50）". The payment stays 金额不符, so it still counts in 待对账.

The wording comes from `payConfirmNote` in `lib/reconciliation.ts`.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 237 tests pass, 2 of them new:
  - 孙菲's sample order gets the ¥50 warning;
  - an agreeing payment, no payment (with and without the 登记收款 hint), and an overpayment are described as above.
- In the browser at 1440 px and 390 px:
  - **The warning:** the window showed it from both the list row and the order's details, with 仍确认已支付.
  - **No payment:** after 取消匹配 of her transfer, it showed the no-payment line with the 登记收款 hint and the usual 确认已支付.
  - **Confirming over the mismatch:** after matching it back and confirming, her order read 已支付 and its 对账 still showed 金额不符, ¥50 short. 审计日志 had the entry.
  - The window fits at 390 px, and there were no console errors.
