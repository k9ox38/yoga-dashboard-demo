# Yoga Admin Demo — cancelling a class cancels its bookings (2026-12-24)

The courses, coaches and scheduling consistency check found that 取消该排课 removed the class but left its bookings behind. After cancelling 产前产后, 宋怡's and 蒋雯's bookings stayed **已预约** in 预约管理, with the coach shown as "—". 概览 still counted them (30 人次 against 课程与排课's 28), and a class-pack booking would have kept its session frozen. Deleting a course with its classes did the same, and both acted at once, with no confirmation.

## What changed

**取消该排课 asks first, then cancels the class's bookings with it**
- **The confirmation** names the class and lists the members still booked, with how each pays:
  "「力量塑形」12-26 18:00–19:15 · 吴安雅 · 以下 7 位学员的预约将一并取消，课时包冻结的次数退回，并记入其操作记录：周宁 扣次 1 次 · 王蕾 月卡权益 …"
  The button says how many bookings go: "确认取消排课及 7 个预约".
- **Each booking still 已确认 is cancelled exactly as a manual 取消 would be:**
  - the seat is freed;
  - a class pack's held session goes back;
  - 最近上课 and a 待激活 pass are put right;
  - the member's 操作记录 and 权益流水 say why: "取消预约：力量塑形（12-26 18:00），排课已取消".
- **审计日志:** "删除排课「力量塑形 · 12-26 18:00」，7 位学员的预约已一并取消".
- **A class that has taken place can't be cancelled.** If anyone was already 签到 or marked 未到, the window explains why and offers only 返回: "已有 1 位学员签到或标记缺席，这节课已经上过，不能取消".

**删除课程 asks first too:** "将同时取消它的 1 节排课，4 个预约一并取消（课时包冻结的次数退回）". The bookings in its classes are cancelled the same way. It's refused if any of its classes has taken place.

**How it's built:** the rule is `classCancellation` in `lib/liveClasses.ts`. The store's single-booking update (`memberAfterBooking`) is now shared by a manual 取消 and a class cancellation, so both treat a member the same way.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 258 tests pass, 2 of them new:
  - cancelling takes a class's 已确认 bookings, not 已取消, including several classes at once as for a course;
  - it's refused once anyone was 签到 or 未到.
- In the browser at 1440 px and 390 px:
  - **Setup:** 周宁, who pays from her 10 节课时包, was booked into 力量塑形. Her pack showed "7 次可用 · 冻结 1 次", and 概览 31 人次.
  - **取消该排课 on 力量塑形:** listed all 7 booked members. After confirming:
    - all 7 bookings were 已取消, and 周宁's pack was back to "8 次可用";
    - 概览 dropped to 24 人次;
    - her 操作记录 and 权益流水 recorded the cancellation with the reason;
    - 审计日志 had the entry.
  - **晨间流动, with 林晓 signed in:** refused, with the explanation.
  - **删除课程 on 进阶强化:** asked first, naming its 1 class and 4 bookings.
  - No console errors.

Still to do from the same check: moving a class's time doesn't update its bookings, and 停用 a coach leaves their classes bookable while dropping them from the coach figures.
