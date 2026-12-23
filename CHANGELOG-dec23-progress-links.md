# Yoga Admin Demo — the 签到 progress opens the class in 预约管理 (2026-12-23)

The 签到 progress on 概览 and 排课 told staff which classes still needed signing in, but they then had to find the class in 预约管理 themselves.

## What changed

The progress line is now a link, marked "›", that opens 预约管理 at that class. This is the same view the bell's 已下课 reminder opens: only that class's bookings, with the banner's **全部签到** and **其余标记缺席**.

- **概览 → 今日课程:** "签到 0/4 · 待签到 4 ›" under each started class.
- **排课, day list:** the two-line "签到 0/4 / 待签到 4 ›". Clicking the rest of the card still opens the class editor (编辑排课) as before.
- **排课, week grid:** "签到 0/5" in cells tall enough to show it.
- **Accessibility:** each link has a label for screen readers, e.g. "在预约管理中查看「深度放松」的签到".

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds. All 251 tests pass. This round changed only the pages, not the rules.
- In the browser at 1440 px and 390 px:
  - **The links:** 概览's 晨间流动 link, 排课's day-list 舒缓基础 link and its week-grid 深度放松 link each opened 预约管理 at that class, with the banner, the right bookings and both buttons.
  - **The card body:** clicking the rest of a 排课 card still opened 编辑排课, which then closed normally.
  - **Layout:** at 390 px the cards keep their layout, and "待签到 ›" stays on one line for the private session.
  - No console errors.
