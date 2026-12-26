# Yoga Admin Demo — the browser checks live in the repo (2026-12-25)

Every round in this project has been checked in a real browser, but those checks were one-off scripts in a temporary folder. They would have been lost, and they broke as the clock moved: a class "later today" had already started, and an order number carried yesterday's date. They are now a Playwright suite in the repo.

## What changed

**`pnpm e2e`** runs the suite against the dev server. Playwright starts the server on port 5199 for the run, or reuses one already running, and stops it afterwards. **`pnpm e2e:live`** runs the same suite against the published site.

**Every test starts the browser clock at 16:00 today.** The sample data is dated from today, so at 16:00:
- the morning classes and 林晓's 15:00 私教 have started, so 签到 and 缺席 are open;
- the 18:30 class hasn't started, which serves the 预约截止时间 check;
- tomorrow's 06:30 class is 14½ hours away, inside a 24-hour 取消窗口.

The clock then runs normally, so the results are the same whenever the suite is run.

**30 tests in `e2e/`, checking outcomes rather than just "no error":**
- **`audit-log`:** each kind of action adds exactly the 审计日志 entries it should. That covers member and card actions, orders, 对账, bookings in 预约管理 and in the class roster, courses, coaches, packages, notices, exports, and sign-out and sign-in.
- **`reports`:** 经营总览, 营收与财务, 课程与排课, 教练绩效 and 概览 agree. A 预约即扣 no-show, a 迟取消 and a discounted 线下录入 each move the figures by the right amount. 预收余额 moves by exactly 现金 − 消课.
- **`rules`:** the cutoff warning and its log line, 迟取消 inside and outside the window and with the window off, 预约即扣 charging and the later 补签到, points and 积分抵扣, 推荐积分 disabled, and the daily limit card.
- **`settings`:** each 设置 card saves, checks what is typed and logs once. That includes photos, 高级配置 add, edit and delete, and the shared banner interval. 个人资料 saves and logs once too.
- **`orders`:** 线下录入's 原价, 积分抵扣, 实付 and 其他优惠, one order numbering with 办理购卡, and 对账's 恢复演示数据.
- **`coaches`:** 停用 waits for upcoming classes, a rename keeps classes and history, names stay unique, and the coach page shows the right upcoming and past classes.
- **`members`:** 违约 counts and the 有违约记录 filter, and 权益处理 outcomes.
- **`layout`:** about 50 pages, tabs and windows at 390 px and 1440 px. Nothing scrolls the page sideways, no text is squeezed or cut off, and no button sits off-screen.
- **`phone-cards`:** at 390 px the tables are cards with working buttons; at 1440 px they are tables.

Console errors fail a test. A failed test keeps a trace in `test-results/`, which git ignores.

**Setup:**
- `@playwright/test` 1.58.2 is added as a dev dependency. That's the version already installed on this machine, so no browser download was needed. The lockfile only gains those packages, and pnpm 9 (which the deploy uses) accepts it with `--frozen-lockfile`.
- `tsconfig` now type-checks `e2e/` and `playwright.config.ts`.
- The README has a "Browser checks" section.
- The deploy workflow still runs only the unit tests and the build.

## Checks

- **Unit tests and build:** typecheck is clean, including `e2e/`, apart from the known old warnings. 285 unit tests pass and the build succeeds.
- **`pnpm e2e`:** 30 passed in 3.4 minutes. Playwright started and stopped the dev server itself, and nothing is left on port 5199.
- **`pnpm e2e:live`:** 30 passed in 3.8 minutes against https://k9ox38.github.io/yoga-dashboard-demo/.
