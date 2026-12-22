# Yoga Admin Demo — 预约详情 closes after a cancellation (2026-12-22)

In 预约管理, cancelling a booking left the 预约详情 panel open over the list. The panel had nothing more to offer, and it had to be closed by hand to see the list again.

## What changed

- **After 确认取消, the panel closes.** This applies whether you cancel from the row's 取消 or from 查看 → 取消预约.
  - The list highlights the cancelled booking's row, as it does for a new booking.
  - The notice names the booking, e.g. "已取消预约：叶青 · 晨间流动（12-22 07:00），已在列表中标出；操作记录已保留。"
  - It still says when a held 扣次 session went back to the member.
- **After 签到 or 标记缺席, the panel stays open,** because a next step may follow: 补签到 after 缺席, or 撤销 on the roster. That's unchanged.

## Checks

- Typecheck is clean apart from the known old warnings. All 200 tests pass; this is a page behaviour, checked in the browser. Build succeeds.
- In the browser at 1440 px and 390 px:
  - cancelling 叶青's 晨间流动 from the row closed the panel, showed the notice above and marked her row, which read 已取消;
  - cancelling 冯露's from 查看 did the same and moved the mark to her row;
  - 标记缺席 for 孙菲 kept the panel open with 补签到 on offer;
  - no console errors.
