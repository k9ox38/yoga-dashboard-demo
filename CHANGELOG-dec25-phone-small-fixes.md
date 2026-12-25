# Yoga Admin Demo — two phone-width layout fixes (2026-12-25)

The phone-width check (390 px, every page, tab, drawer and window) found two small layout bugs.

## What changed

**排课's day view: the difficulty label stays on one line.** Next to the stars, "中级", "入门" and "初级" broke one character per line in the narrow class card. The label now keeps to one line, and the stars and label move to the next line together if there isn't room. The fix is in the shared stars component, so 课程 gets it too.

**预约管理's page bar fits on a phone.** "共 36 条" was squeezed one character per line, and the eight page buttons ran off the right edge, so 第 8 页 was cut off.
- "共 N 条" now stays on one line.
- On a phone the bar shows ‹ 2 / 8 ›, as 用户卡包 does.
- On wider screens it keeps a button for each page.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds. 285 tests pass.
- In the browser at 390 px and 1440 px:
  - **Difficulty labels:** each is one line (24×16 px) on 排课's day view and on 课程.
  - **预约管理, 390 px:** shows "共 36 条" on one line and ‹ 1 / 8 ›, and 下一页 moves to 2 / 8. Everything is inside the screen (right edge 358 of 390 px).
  - **预约管理, 1440 px:** still shows page buttons 1–8.
  - No console errors.

Still open from the phone-width check: wide tables put their important columns and buttons off-screen on a phone, in 预约管理, 会员管理, 用户卡包, 对账管理, 审计日志, 权益流水 and 课程表现.
