# Yoga Admin Demo — 数据报表 periods and filters (2026-12-16)

Two gaps were left after the Dec 14 release:

- Every period showed the same one-month sample numbers. 本周 showed a month's worth of classes.
- The 对比, 课程类型 and 教练 buttons did nothing.

Both are fixed.

## Periods

- Every sample figure now follows the selected period: 本周, 本月, 上月, 本季度 or 本年.
- A period that is still running counts only the days so far. The header shows how far it goes, for example "2026 年 12 月（截至 12-16）".
- Comparisons use the same number of days. On 16 December, 本月 compares 1–16 December with 1–16 November. Each 本周 day is compared with the same weekday last week. 上月 compares two whole months.
- The header shows the comparison's dates, for example "对比 2026 年 11 月同期（2026-11-01 – 11-16）".
- KPI trend lines show the same window across recent periods:
  - 8 weeks for 本周
  - 12 months for 本月 and 上月
  - 6 quarters for 本季度
  - 4 years for 本年
- The monthly and weekly charts mark a month or week that is still running ("12月截至今天").
- The heatmap marks classes that have not run yet this period as 未开.

## Filters

- **对比:** 上一周期 or 去年同期. 去年同期 keeps weekdays lined up for 本周.
- **课程类型:** 全部, 小班课 or 私教.
  - Applies to class figures, sales, refunds, recognised revenue, 预收余额 and renewals.
  - Applies to the live schedule and bookings.
- **教练:** any working coach.
  - Applies to class figures, the coach table, the live schedule and bookings.
  - Sales and member figures are not split by coach.
- **已筛选 line:** shows the active filters, what they do not cover on the current tab, and a 清除筛选 button.
- **Not-applicable figures:** show "—" with the reason, for example 小班课满班率 when 私教 is selected.
- **Export:** includes the filters and the comparison dates.
- **Dropdowns:** each one uses the app's standard dropdown (`SelectMenu`), which now takes a label inside the control ("教练 全部").

## How the sample numbers work now

`lib/reportSamples.ts` builds history day by day and always gives the same numbers for the same day. A period is the sum of its days. This means:

- A quarter equals the sum of its months.
- 小班课 plus 私教 equals 全部.
- All coaches together equal the studio total.
- The course and coach tables always add up to the KPIs.

What drives each figure:

- **Group classes:** class sizes come from each time slot's usual fill, adjusted for steady growth (about 2.5% a month), quieter months around 春节 and 国庆, and some noise.
- **Monthly totals:** orders, refunds, and private no-shows and cancellations are set for each month first, then spread across its days. Monthly sales stay steady while single weeks still vary.
- **Private balance:** private sales are about 2.7 packs a month against about 26 sessions used, so the private prepaid balance roughly holds steady.

Other changes:

- Zero changes show 持平 rather than "↑0pt".
- Attendance rates in the tables show one decimal.

## Tests

82 tests pass. New tests include `lib/__tests__/reportPeriods.test.ts` and a rewrite of `reportSamples.test.ts`. They check:

- **Period windows:** running and finished periods, 去年同期, trend windows, and a 31st compared with February.
- **Additivity:** months add up to the quarter; types and coaches add up to the total.
- **Tables:** the course and coach tables match the KPIs for every filter.
- **Bounds:** no class holds more than its capacity.
- **This week:** slots that have not run have no fill and are not suggested.
- **Live filters:** the schedule and bookings split cleanly by type and coach.

I checked the page in Chromium at 1440px and 390px across periods, comparison modes and filters. There were no console errors and no sideways page scroll.

## Still sample / not wired

- 营收与财务 figures are sample figures and are not reconciled with the Orders page. Orders added or refunded during a visit do not change the reports.
- The 留存矩阵 cohorts, the 新会员转化漏斗 funnel and the 到访频次分布 visit distribution keep their own fixed windows (近 90 天, by month joined). They do not follow the period selector.
