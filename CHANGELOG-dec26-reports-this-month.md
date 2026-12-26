# Yoga Admin Demo — 数据报表 opens on this month (2026-12-26)

## Why

数据报表 opened on 上月, a default left over from the original mock-up. Three things went wrong with that:
- **The report didn't match 概览:** 概览 shows 本月营收, but clicking through to 数据报表 showed last month's numbers.
- **Today's work didn't show:** anything staff did today, such as 确认支付, a 线下录入 order or a class sign-in, was missing from the report until they pressed 本月.
- **The report's own test had to press 本月 first** before the figures agreed with the rest of the dashboard.

## What changed

- **数据报表 now opens on 本月**, from the 1st of this month up to today. It is compared with the same days of last month, so the comparison is like for like. For example, on 26 December the heading reads "2026 年 12 月（截至 12-26）· 对比 2026 年 11 月同期（2026-11-01 – 11-26）".

  上月, 本周, 本季度 and 本年 are still one tap away.
- **The date box under the period buttons** now shows the days actually counted, 2026-12-01 – 12-26, matching the heading. Before, it showed the whole month, 12-01 – 12-31.
  - For periods already over, such as 上月, it shows the whole period as before.

**One thing to know:** in the first days of a month, the default view covers only a day or two, so its numbers are small. This is normal for a month-to-date report. 上月 gives the full previous month.

## Checks

- Typecheck is clean, apart from the known old warnings. 285 unit tests pass and the build succeeds.
- **`pnpm e2e`:** 34 passed.
  - **New test:** 数据报表 opens with 本月 selected, the date box reads from the 1st to today, and the heading compares with the same days of last month.
  - **The report-agreement test** no longer presses 本月. It now checks that 本月 is already selected.
- **By eye at 1440 px and 390 px:** the heading and the cards read correctly for 本月.
