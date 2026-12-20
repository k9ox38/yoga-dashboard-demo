# Yoga Admin Demo — 约首课 from the members list (2026-12-20)

On a 待激活 row of 会员列表, the middle action said **开卡**. That opens the card purchase drawer, which is the wrong next step for a member who has already paid. What staff need is to book the member's first class, which starts the pass.

## 会员管理 → 会员列表

- **约首课** replaces 开卡 on a 待激活 pass that is waiting with no first class booked. It opens a **约首课** drawer:
  - the description says the pass is paid and starts on the day of the first 签到;
  - the first class the pass can pay for is already selected;
  - the green note shows "月卡权益 · 月卡待激活：签到后从上课当天起算，有效 30 天";
  - the button reads **确认约首课**.
- **After booking:**
  - the notice says, for example, "已为 高悦 约好首课：12月21日 06:30 进阶强化，签到后月卡开始计算。";
  - the row changes to "首课 12月21日 06:30";
  - the action becomes **代约**, which opens the usual 代约课程 drawer.
- **Other rows are unchanged.**
  - A frozen 待激活 pass isn't waiting, so it keeps 开卡.
  - 有效, 即将到期, 已到期 and 暂无月卡 rows keep 购卡续费 / 续费 / 开卡.

## The 代约课程 drawer (members list and member detail)

The drawer listed every visible class, including ones that had already started that day. It also selected the first class in the list, whether or not the member could book it. Now it:

- lists only classes that haven't started, soonest first;
- selects the first class the member can book;
- says "暂无未开始的可见排课" when nothing is left.

The 预约管理 page's 代学员预约 drawer is unchanged: it still lists every visible class.

## Checks

- Typecheck is clean apart from the known old warnings.
- 154 tests pass. The 2 new tests cover which classes can be booked:
  - at 08:00 today's 07:00 class is left out and 09:30 is in;
  - a class starting this minute counts as started;
  - late at night only later days are left;
  - hidden classes are left out;
  - the list is in time order.
- Build succeeds.
- In the browser at 1440 px and 390 px, at 22:33, with all of today's classes started:
  - 约首课 for 高悦 offered 6 classes, from 12-21 06:30 进阶强化;
  - booking it updated the row, the notice and 数据报表's 已购卡未上课 (已预约);
  - 代约 then opened the usual drawer;
  - member detail's 代约课程 offered the same upcoming classes;
  - no console errors.
