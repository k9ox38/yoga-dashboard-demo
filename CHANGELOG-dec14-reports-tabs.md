# Yoga Admin Demo — the last three 数据报表 tabs (2026-12-14)

数据报表 had five tabs, but 课程与排课, 营收与财务 and 教练绩效 only showed a "下一阶段接入" placeholder. All three are now built. Like the rest of the page, figures taken from the demo store are marked 实时 and the history series are marked 示例.

## 课程与排课

- **KPIs:**
  - 授课节数, 小班课满班率 and 私教课时, each compared with the previous period.
  - 出勤率 and 取消率 for the last 4 weeks, compared with the 4 weeks before.
  - 未来 7 天预约率 (实时).
- **未来 7 天排课 (实时):** every class on the schedule from today, grouped by day. Each class shows its coach, room and seats booked. Classes that are full, under 60% booked, or hidden from members are flagged. 去排课 opens 排课.
- **排课建议:** rule-based suggestions, each with a 调整 button that opens 排课.
  - Upcoming classes that are full: open a waitlist or add a class.
  - Upcoming classes that are thinly booked: send a reminder.
  - Slots that usually run ≥ 85% full: add a class.
  - Slots that usually run under 50% full: cut or move them.
  - Each suggestion is marked 实时 or 示例.
- **Heatmap and course table:** the time-slot heatmap is also shown here. The course table adds an 出勤人次 column and a totals row.
- **取消与缺席:** weekly cancellation and no-show rates for 8 weeks.
- **取消与未到 (实时):** the 已取消 / 未到 bookings from 预约管理, with a link there.

## 营收与财务

- **KPIs:**
  - 现金收入 and 消课确认收入, the same figures as 经营总览.
  - 净增预收 (cash minus recognised revenue).
  - 预收余额 (实时), with how many months of recognised revenue it covers.
  - 退款 with the refund rate.
  - 客单价.
- **月度收入明细:** six months of cash against recognised revenue, as a bar chart and a table (订单, 销售额, 退款, 现金收入, 消课确认, 净增预收) with a totals row.
- **预收余额 (实时):** split into remaining private sessions and unused pass days, with the five members holding the most. Built from a new `prepaidByMember()`. `prepaidBalance()` now adds up those rows, so the total and the list always agree.
- **产品销售:** a table of the period's sales by product, plus the payment-channel split. The channels add up exactly to the sales total.
- **财务待办:** from the order and reconciliation seed data:
  - Orders 待支付, 退款中 and 支付失败.
  - Bank or WeChat entries still unmatched or with a different amount.
  - Each item links to 订单管理 or 对账管理.

## 教练绩效

- **KPIs:**
  - 在职教练 and 本周排课 (实时).
  - 授课节数, 出勤人次, 小班课满班率 and 私教课时.
- **教练绩效 table:** one row per coach:
  - Classes taught (小班 / 私教), attendances, average fill and attendance rate.
  - 本周排课 and 未来 7 天 (实时).
  - Clicking a row opens that coach's page.
  - A totals row, and an insight naming the busiest coach and the slot pulling a coach's fill rate down.
  - 苏菲娅 is disabled and taught nothing in the period, so she is left out, with a note saying so.
- **授课量构成:** a stacked bar chart of group against private classes per coach.
- **未来 7 天排课负荷 (实时):** each working coach's classes in the next 7 days.

## The numbers now add up across tabs

Every class-level figure now comes from one sample model in `lib/reportSamples.ts`. That model is the time-slot table behind the heatmap, with each slot's coach taken from the class at the same time on the schedule. So these all agree:

- The course table, the coach table, and the 授课节数 / 出勤人次 KPIs on 经营总览, 课程与排课 and 教练绩效 all reach the same totals: 158 classes and 1,772 attendances.

Two sample figures on 经营总览 changed to make this possible:

- **出勤人次 went from 612 to 1,772.** It used to be 4 weeks of the weekly chart, but the course table already implied about 1,700 a month (132 group classes at 74% full). It is now the period total from the slot model, compared with a sample previous period of 1,684.
- **预约与出勤 was rescaled to about 400 attendances a week.** It used to be about 150, so the weekly chart now runs at the same rate. Its 出勤率 and 取消率 hardly change (93.5% / 8.3%).

## Other changes

- 导出报表 exports the tab you are on, including its tables.
- The shared report pieces moved out of `Reports.tsx`:
  - Cards, KPI tiles, badges and chart settings → `components/reports/ReportUi.tsx`.
  - Heatmap and course table → `components/reports/CourseViews.tsx`.
  - Each new tab has its own file.
  - The sample series moved to `lib/reportSamples.ts`.
- Rates in the new tabs always show one decimal ("8.0%", not "8%").
- Point changes (pt) round to one decimal, so 93.5 against 93.4 reads 0.1pt.
- Table scroll areas are now positioned containers. A screen-reader-only label in the coach table was escaping the scroll area and made the page scroll sideways on phones.

## Tests

`lib/__tests__/reportSamples.test.ts` (14 tests) checks:

- The course table, the coach table and the period totals agree.
- Each slot's coach matches the schedule, and the disabled coach is left out.
- The weekly chart runs within 5% of the period's attendance.
- Upcoming classes stay within 7 days and are in time order.
- Every suggestion names a real class.
- Payment channels and each member's prepaid share add up to their totals.
- Monthly rows keep 销售额 = 现金收入 + 退款.
- Order to-dos match the seed orders.

All 67 tests pass. I checked every report tab at 1440px and 390px in Chromium: no console errors and no sideways page scroll.

## Still sample / not wired

- The 对比 / 课程类型 / 教练 filter buttons are still display-only.
- Sample figures do not scale with the period: 本周 and 本年 show the same 31-day numbers as 上月.
- 营收与财务 figures are sample figures and are not reconciled with the Orders page. 财务待办 uses the Orders and Reconciliation seed data. Changes made on those pages during a visit are not reflected, because those pages keep their own state.
