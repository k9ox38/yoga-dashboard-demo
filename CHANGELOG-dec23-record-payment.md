# Yoga Admin Demo — 订单管理: 登记收款 for bank and cash orders (2026-12-23)

WeChat payments reach 对账管理 on the imported statement, but bank transfers and cash have to be entered by staff. The only way to do that was to import a file in 对账管理. An order paid by bank or cash that nobody entered stayed 未对账, with nothing to do about it from the order.

## What changed

**登记收款** in the 对账 section of an order's details (订单管理 → an order), for an order that is 未对账 and was paid by 银行卡, 现金 or 其他.

- **The window** shows the order (member, package, amount, channel, paid time) and asks for:
  - **流水号** for bank and 其他, or **收据号** for cash. It's filled in with the order's own reference when there is one; staff check it.
  - **到账金额**, filled in with the order's amount.
  - **到账时间**, filled in with the order's paid time. It can't be in the future.
- **A live preview:**
  - "✓ 金额一致，登记后订单变为「已对账」";
  - or "⚠ 流水比订单少 ¥50，登记后状态为「金额不符」，需人工核查";
  - plus the same day warning 手动匹配 gives, e.g. "日期不同：流水 2026-11-19，订单 2026-11-18".
- **登记并匹配:**
  - adds the payment to 对账管理 in its place by time, already matched to the order (已匹配, or 金额不符 when the amount differs);
  - the order's 对账 section updates at once;
  - it's logged in 审计日志 under 对账 ("登记收款流水 … → 订单 …").
- **It won't count the same money twice:**
  - A trade number already in 对账管理 is refused: "该流水号已在对账管理中，请勿重复登记".
  - If 对账管理 already has an unmatched payment on the same channel for the same amount, the window says so and offers **匹配这笔**: "对账管理中已有 1 笔未匹配的现金流水，金额同为 ¥2,200。如果是同一笔钱，请直接匹配，避免重复登记". That matches the existing payment instead, and logs it as a 手动匹配.
- **WeChat orders** that are 未对账 show "微信流水由对账单导入，请在对账管理中匹配" instead of a button.

The rules live in `lib/reconciliation.ts`: `recordPayment`, `possibleDuplicates`, `matchTo` and `insertByTime`.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 230 tests pass, 4 of them new:
  - 登记收款 matches the order, 已匹配 or 金额不符;
  - it refuses a missing or repeated trade number, no amount, a future time, and an order that already has its payment;
  - likely duplicates are the unmatched payments on the same channel for the same amount, leaving out ones un-matched from this order before;
  - new payments are filed by time.
- In the browser at 1440 px and 390 px, starting from 订单管理's filter at 5 / 2 / 33 / 2 and the bell at 9:
  - **林晓's WeChat order** has no 登记收款, only the hint.
  - **沈宁's ¥3,200 bank order:**
    - an empty trade number and BANK-DEMO-UNMATCH were both refused;
    - a next-day time showed the day warning;
    - after 登记 the order read 已对账.
  - **邓欣's ¥3,150 cash order:** the field read 收据号 and was filled in. Entering ¥3,100 previewed and then showed 金额不符, ¥50 short. The filter read 3 / 3 / 34 / 2 and the bell 10.
  - **A new 线下录入 cash order for ¥2,200:** the window pointed at CASH-DEMO-UNMATCH, and 匹配这笔 matched it. The filter read 3 / 3 / 35 / 2 and the bell went back to 9.
  - **对账管理** then read 44 / 35 / 6 / 3, still newest first, with the new bank payment in its place.
  - **审计日志** listed the two 登记收款 and the 手动匹配 under 对账.
  - The window fits at 390 px, and there were no console errors.
