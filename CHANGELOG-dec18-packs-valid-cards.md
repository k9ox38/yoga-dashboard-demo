# Yoga Admin Demo — class packs count as valid cards (2026-12-18)

A 小班课 class pack can now pay for a booking. But the member counts still looked only at 月卡/季卡 and 私教, so a member holding nothing but a 课时包 was counted as having no valid card. Now a pack with classes left counts wherever the app asks whether a member holds a valid card.

## What counts

- **A class pack counts while it has classes left** (可用 or 预约冻结) and is not refunded or expired.
  - A frozen pack still counts. Its classes are owed, just paused. This matches how a frozen 月卡 or 私教 pack is counted.
- **For the at-risk list's 卡包有效 / 已过期,** a pack must also be bookable right now, so not frozen. This matches the rule for passes and 私教.
- The member page's 小班课时包 list and 预收余额 use the same rule. All of them now share one helper, `openGroupPacks`.

## Where it changes

- **概览 dashboard, 活跃会员:** 21 → 22. 赵清 holds only a 20 节课时包.
  - Its 小班课 breakdown: 16 → 19 (周宁, 赵清 and 钱雅 hold packs without a valid pass). 私教 stays 18.
- **概览 dashboard, 会员卡即将到期:** a class pack with 2 or fewer classes left is listed under 小班课, like a low 私教 pack under 私教.
  - Example: after 钱雅 used one of her 3 classes, "10 节课时包 · 剩余 2 课时" appeared.
- **数据报表 → 会员与留存:**
  - 会员总数 reads "22 位持有效卡包" (was 21).
  - The 流失风险会员 list shows a member's pack, e.g. 钱雅 "月卡 · 已到期 | 课时包剩 3 节 | 私教剩 1 次".
  - The pack also counts towards 卡包有效.
  - The CSV export shows the same.
- The dashboard's 活跃会员 used to repeat the reports' rule in its own code. It now calls the same function (`membersWithValidCards`), so the two can't drift apart.

## Checks

- Typecheck is clean apart from the known old warnings.
- 131 tests pass. New tests cover:
  - 赵清 counts through her pack alone;
  - a refunded pack doesn't count;
  - every valid member holds a pass, a pack or 私教 sessions;
  - 钱雅's at-risk row shows her pack.
- The build succeeds.
- In the browser, the live site (before) was compared with the local build (after), with the numbers above.
  - Booking 钱雅 from her pack and checking her in put her pack on the dashboard's reminder list.
  - There were no console errors.
