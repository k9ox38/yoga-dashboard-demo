# Yoga Admin Demo — 订单管理 → 对账管理: open the order's payment (2026-12-23)

In an order's details, 去对账管理 only opened the 对账 page. Staff then had to find the order's payment among 40-odd payments, or work out where its missing money might be.

## What changed

The link in the 对账 section of an order's details (订单管理 → an order) now takes the order along:

- **The order has a payment** (已对账 or 金额不符): the link reads **查看流水** and opens that payment's 详情 in 对账管理. For example, 孙菲's 季卡 opens BANK-DEMO-MISMATCH, ¥50 short.
- **The order has no payment yet** (未对账, 无需对账): the link reads **去对账管理** and opens 对账管理 filtered to the order's channel on its paid day. A banner says what's shown, then gives a next step:
  - "订单 ORD-20261221-0001 尚无对应流水 · 显示 2026-12-21 的微信支付流水 1 笔，点「匹配」将预选该订单". 手动匹配 then opens with that order already chosen.
  - For bank and cash with nothing unmatched that day: "…没有未匹配的，可回到订单详情「登记收款」".
  - After a match, the banner reads "订单 … 已与流水 … 匹配".
  - **查看全部流水** (or 清除范围) clears the filter.
- **It happens once.** Leaving 对账管理 and coming back, by the menu or the browser's back button, shows the whole statement again, with no 详情 reopened.

The target is worked out by `reconLink` in `lib/reconciliation.ts`, from the same records as the rest of 对账.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 233 tests pass, 3 of them new:
  - an order with a payment links to it, 已匹配 or 金额不符;
  - otherwise to its channel and paid day, ignoring payments left 未匹配;
  - 林晓's sample payment is found that way.
- In the browser at 1440 px and 390 px:
  - **王蕾's and 孙菲's orders:** 查看流水 opened their payment's 详情.
  - **Going back:** returning with the browser's back button showed all 42 payments, with no 详情 open.
  - **沈宁's bank order:** showed the one bank payment that day, already another order's, with the 登记收款 hint.
  - **林晓's WeChat order:** showed her 12-21 payment. 匹配 opened with her order chosen, and matching updated the banner and her order (已对账, 4200002234567890).
  - **查看全部流水:** cleared the filter.
  - No sideways scroll, and no console errors.
