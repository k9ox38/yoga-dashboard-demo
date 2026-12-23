# Yoga Admin Demo — 对账管理: export the statement (2026-12-23)

对账管理 could import a statement but not export one. To send the month's reconciliation to an accountant, or keep a copy, there was no way to get the lines out.

## What changed

**导出** in 对账管理's toolbar, between 自动匹配 and 导入对账单. It exports exactly the lines the current filter shows, as a CSV that opens correctly in Excel (UTF-8 with BOM, like 数据报表's export).

- **The heading:**
  - when it was exported;
  - the filter (渠道, 状态, 类型 and dates);
  - totals: "收款 42 笔 ¥56560.00 · 退款 3 笔 ¥1990.00 · 净额 ¥54570.00 · 待处理 9 笔".
- **One row per line:** 类型, 渠道, 渠道流水号, 金额, 币种, 交易时间, 匹配状态, then the matched order with its 会员 and 套餐. It also shows what the order says the line should be (订单应收/应退) and the 差额.
  - Refunds are negative amounts.
  - 吴桐's ¥660 payment, for example, shows 680.00 expected and −20.00.
- **The file is named after what it holds:** 对账单-全部.csv, 对账单-退款.csv, 对账单-银行-2026-12-01至2026-12-23.csv.
- **Disabled when there's nothing to export.** The button explains this on hover: "当前筛选下没有流水".
- **Logged** in 审计日志 under 对账, like the other exports: "导出对账单（退款），共 3 笔流水".

The rows come from `statementCsvRows` in `lib/reconciliation.ts`.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 243 tests pass. One is new: the heading, the totals, and a payment, a refund and an unmatched line with their order, expected amount and difference.
- In the browser at 1440 px and 390 px, the files were downloaded and read back:
  - **Unfiltered:** 对账单-全部.csv had the BOM, the heading and totals above, and 45 lines.
  - **退款 only:** 对账单-退款.csv had the 3 refunds as negative amounts.
  - **An empty filter** (退款 + 现金) left 导出 disabled.
  - **审计日志** had both exports.
  - The toolbar fits at 390 px, and there were no console errors.
