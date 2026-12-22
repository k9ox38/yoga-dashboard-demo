# Yoga Admin Demo — 订单管理 shows each order's 对账 status (2026-12-22)

An order in 订单管理 didn't say whether a channel payment had been matched to it in 对账管理. Seeing that meant going to 对账管理 and finding the order number.

## What changed

The order details (订单管理 → an order) have a **对账** section under 支付渠道:

| Status | When | Shows |
|---|---|---|
| 已对账 | a payment is matched to the order (已匹配) | the payment's channel, trade number, amount and time |
| 金额不符 | a payment is matched with a different amount | the same, plus "流水比订单少 ¥50，需人工核查" |
| 未对账 | the order's money was taken (已支付, 退款中, 已退款) and no payment is matched | "已收款，暂无对应的渠道流水" |
| 无需对账 | an unpaid, failed or closed order with no payment | "未收款，无需对账" |

- **去对账管理** opens 对账管理.
- **It follows 对账管理's records live:** after 自动匹配 or 手动匹配, the order shows it straight away.
- **Rules:** the status comes from `orderReconStatus` in `lib/reconciliation.ts`, next to the 对账 rules. It uses the same records as 对账管理 and the bell.

## Examples from the sample data

- 孙菲's 季卡 (待支付): **金额不符** — 银行 · BANK-DEMO-MISMATCH · ¥1,750 · 流水比订单少 ¥50.
- 林晓's 10 节课时包: **已对账** — 微信支付 · 4200002234567890 · ¥1,200.
- 吴桐's 5 节体验包 (已退款): **金额不符** — ¥660 against ¥680, ¥20 short.
- 徐璐's 月卡: **未对账**; after 自动匹配 in 对账管理, **已对账** with 4200002234567895.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 218 tests pass, 2 of them new:
  - an order names its matched payment and the difference;
  - 未对账 vs 无需对账, and a 未匹配 payment counts for no order.
- In the browser at 1440 px and 390 px, the four examples above read as shown, a 支付失败 order read 无需对账, 去对账管理 opened 对账管理, and no console errors.
