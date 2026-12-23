# Yoga Admin Demo — remind staff to sign members in after class (2026-12-23)

Since the last round, 出勤 in 数据报表 counts only members actually signed in. A class whose members were never signed in would therefore show low 出勤, and nothing reminded staff to do it.

## What changed

**A bell reminder for each class that has ended with members still 待签到 (已确认)**
- **Example:** "「晨间流动」已下课 · 4 人待签到 — 12-23 07:00–08:00 · 吴安雅 · 签到后计入出勤". Group classes and private sessions both count.
- **Placement:** right after the money items (待支付, 退款), ahead of the coming week's 满员 and 偏低, since it's today's work.
- **It updates as staff work through the class.** "4 人" becomes "1 人", and the reminder disappears once everyone is signed in or marked 缺席.

**Clicking it opens 预约管理 at that class**
- The list shows only that class's bookings (晨间流动: 5, including the one cancelled).
- A banner reads "「晨间流动」12-23 07:00–08:00 · 吴安雅 · 待签到 4 人，签到后计入出勤". Once everyone is handled it reads "已全部签到或标记缺席".
- **查看全部预约** (or 重置) shows the whole list again. A normal visit to 预约管理 isn't filtered.

The rule is `endedWithWaiting` in `lib/liveClasses.ts`.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 247 tests pass, 2 of them new:
  - ended classes with 已确认 bookings are listed earliest first, and drop out once everyone is signed in or 缺席;
  - the bell's reminders come right after the money items, link to 预约管理 with the class, and don't appear before a class ends.
- In the browser at 1440 px and 390 px:
  - **The bell** listed 晨间流动 4, 舒缓基础 2, 一对一私教 1 and 深度放松 5.
  - **The link** opened 预约管理 with the banner and just 晨间流动's 5 bookings.
  - **Signing in:** after 签到 for 林晓 and 孙菲 and 缺席 for 叶青, the banner and the bell both said 1 人. After 冯露's 签到 the banner read 已全部签到 and the reminder was gone.
  - **查看全部预约** brought back all 36 bookings.
  - No console errors.
