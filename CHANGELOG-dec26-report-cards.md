# Yoga Admin Demo — 数据报表's tables become cards on a phone (2026-12-26)

On a phone, five 数据报表 tables still scrolled sideways, so their right-hand columns were out of view:
- **月度收入明细:** 现金收入, 消课确认 and 净增预收.
- **产品销售:** the sales bar and the share.
- **流失风险会员:** the card status and the 提醒 button.
- **已购卡未上课:** the 首课预约 status and 邀约首课 / 提醒上课.
- **教练绩效:** fill rate, attendance and the coming week, and the table was 960 px wide.

## What changed

Below 768 px each one is now a list of cards. Wider screens keep the table, and the table and the cards draw the same cells, so the two can't drift apart.

- **月度收入明细:**
  - **Each card:** the month with its 订单 / 示例 / 截至今天 tag, and 现金收入 large on the right.
  - **Underneath:** 订单, 销售额, 退款, 消课确认 and 净增预收 in two columns.
  - **Last card:** 近 6 个月合计, laid out the same way.
- **产品销售:** product and type, the sales amount and its share, the bar, and "单价 × 订单". A 合计 line closes the list.
- **流失风险会员:**
  - **Each card:** the member and phone, the card status (卡包有效 / 已过期), their cards, and when they last came.
  - **Button:** 提醒, which still turns into 已提醒.
- **已购卡未上课:**
  - **Each card:** the member, the pass (待激活) and how much was prepaid, the purchase date with 已等 N 天, and 未预约 or the booked first class.
  - **Button:** 邀约首课 / 提醒上课.
- **教练绩效:**
  - **Each card:** the coach and their courses, the number of classes (小班 · 私教), and the 小班满班率 bar.
  - **Figures:** 出勤人次, 出勤率, 本周排课 and 未来 7 天.
  - **Tapping:** opens the coach's page, as the table row does.

## The layout test

At phone width, every table and wide grid now has to fit. The pending list that excused these five tables is gone. Only the three views marked as meant to scroll are left: 排课's week view, the heat map and the 留存矩阵.

## Checks

- Typecheck is clean, apart from the known old warnings. 285 unit tests pass and the build succeeds.
- **`pnpm e2e`:** 33 passed. A new test checks at 390 px:
  - all five report lists, plus 课程表现, are cards;
  - a month card shows every figure, and the list ends with 近 6 个月合计;
  - the sales list ends with its 合计;
  - 邀约首课 on a card turns into 已提醒;
  - tapping a coach card opens the coach page.

  At 1440 px all of them are still tables.
- **By eye at 390 px:** all five lists fit, with their figures and buttons in view.
