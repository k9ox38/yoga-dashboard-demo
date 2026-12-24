# Yoga Admin Demo — 对账's reset button says what it does, asks first, and is logged (2026-12-24)

The 审计日志 check found an unlabelled refresh icon on 对账管理, next to 导入对账单. One click put the sample statement back and threw away all 对账 work done since the page was opened:
- 自动匹配 and 手动匹配;
- 取消匹配;
- 登记收款;
- imported statements.

It asked nothing and logged nothing. 审计日志 then still said, for example, "自动匹配 1 条流水" while the page showed that payment unmatched.

## What changed

**The button is labelled 恢复演示数据.**
- It is greyed out while 对账 still matches the sample statement. Hovering says "对账数据与演示初始数据一致，无需恢复".
- Once something has changed, hovering says what it does: "撤销本次在对账管理中的改动，恢复为演示初始流水".

**It asks first, and says what will be undone:**
- 移除新增流水 1 笔（导入的对账单、登记收款、登记退款）
- 2 笔流水的匹配恢复原状（自动匹配、手动匹配、取消匹配）
- A note that orders aren't touched: an order paid or refunded in this session that is left without a payment record shows 未对账 again. It also says the reset goes in 审计日志 and can't be undone.

**确认恢复** puts the sample statement back and shows "已恢复演示数据：移除新增流水 1 笔，2 笔流水的匹配恢复原状". **返回** changes nothing.

**审计日志** gets one entry: 更新 · 对账 · 演示数据 · "恢复对账演示数据：移除新增流水 1 笔，2 笔流水的匹配恢复原状".

What counts as a change is `reconChanges` in `lib/reconciliation.ts`: lines added, and lines whose match or 取消匹配 history differs from the sample.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 264 tests pass, one of them new: an untouched statement has no changes. One 取消匹配, one new match and one 登记收款 count as 1 added and 2 re-matched. A line matched again after 取消匹配 still counts as changed.
- In the browser at 1440 px and 390 px:
  - **Fresh page:** the button was greyed out.
  - **After a change:** after 自动匹配, 取消匹配 and importing one line, it opened the confirmation listing 1 added and 2 re-matched.
  - **返回** left everything as it was.
  - **确认恢复** brought back exactly the starting figures (38 matched, 8 unmatched, 46 lines), greyed the button out again, and added the one 审计日志 entry above.
  - No console errors.
  - At 390 px the button wraps onto its own line under 自动匹配 / 导出 / 导入对账单.

Still open from the 审计日志 check:
- 设置 and 个人资料 save buttons that don't save.
- 高级配置 edits that aren't kept or logged.
- 线下录入 order numbers (ORD-OFFLINE-…) that leave their 审计日志 rows without the order number.
