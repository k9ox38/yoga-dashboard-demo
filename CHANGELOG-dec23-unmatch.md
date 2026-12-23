# Yoga Admin Demo — 对账管理: undo a match (2026-12-23)

Once a payment was 已匹配 in 对账管理, nothing could undo it. If staff, or 自动匹配, matched the wrong order, the payment and the order stayed paired. Matching actions also left no trace in 审计日志.

## What changed

**取消匹配**, in a payment's 详情 window, for any payment that is 已匹配 or 金额不符.

- **The window shows:**
  - the payment (channel, amount, time);
  - the order it's matched to (member, package, amount, status);
  - what will happen: "这笔流水回到「未匹配」，订单 … 变为「未对账」".
- **A reason is required.** Without one: "请填写取消原因，将记入审计日志".
- **After confirming:**
  - the payment is 未匹配 again and the order is free for another payment;
  - 订单管理 shows the order as 未对账;
  - the bell and 数据报表 count one more 待对账 if the payment had been 已匹配.
- **自动匹配 won't redo it.** The payment remembers the order it was un-matched from, so 自动匹配 never pairs those two again, though it can still pick another order. Staff can re-match the pair by hand, and 手动匹配 then warns "这笔流水曾与该订单取消匹配".
- **金额不符 payments** now show **重新匹配** (it said 手动匹配) next to 取消匹配.

**对账 in 审计日志.** 审计日志 has a new object type, **对账**, and records:

- 取消匹配, with the payment, the order and the reason, plus before/after (匹配状态, 匹配订单);
- 手动匹配, with the payment, the order and the resulting status, plus before/after;
- 自动匹配, with each pair it made (only when it made any);
- 导入对账单, with the channel and the number of payments.

The rules live in `lib/reconciliation.ts`: `unmatchRecord`, and the `rejectedOrderNos` check in `autoMatch` and `matchWarnings`.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 226 tests pass, 4 of them new:
  - 取消匹配 frees the order and makes it 未对账, and does nothing to an unmatched payment;
  - it works for 金额不符;
  - 自动匹配 won't pair the same two again but can pick another order;
  - 手动匹配 warns about the earlier pair.
- In the browser at 1440 px and 390 px, starting from 42 / 33 / 7 / 2 with the bell at 9:
  - **取消匹配** on 王蕾's ¥630 payment refused an empty reason, then gave 42 / 32 / 8 / 2 with the bell at 10, and her order read 未对账.
  - **自动匹配** then matched only 林晓's payment and left 王蕾's 未匹配.
  - **Re-matching her order by hand** showed the warning.
  - **审计日志**, filtered to 对账, listed the 取消匹配 (with its reason) and the 自动匹配. A 手动匹配 entry showed 变更前 / 变更后.
  - **At 390 px** the window fits the screen.
  - No console errors.
