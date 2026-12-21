# Yoga Admin Demo — a member can't be booked into the same class twice (2026-12-21)

The members page's 代约课程 / 约首课 didn't check whether the member was already booked into the class. A member with a pass and a class pack, such as 林晓, could be booked twice: the pass's one-class-a-day limit sent the second booking to the pack. 预约管理 did check, but only after 确认预约 was pressed.

## One check for every booking

Whether a member can book a class is now one function, `canBookClass`. In order, it checks:

1. **已预约此课程:** the member already holds a seat in the class, whether booked, checked in or marked 缺席. A cancelled booking doesn't count.
2. **课程已满:** the class has no seat left (2026-12-21's change).
3. **What pays for it:** the pass, a class pack or private sessions, as before.

The first two say "请选择其他课程" rather than "请先办卡", because a new card wouldn't help.

## Where it shows

- **会员管理 → 代约课程 / 约首课:** a class the member is in shows "· 已预约此课程", can't be chosen, and is skipped when a class is picked for you.
- **预约管理 → 代学员预约:** once a member is chosen, their classes show "· 已预约" and can't be chosen. Full classes still show "· 已满".
- **排课 → class roster:** a cancelled booking offers 恢复预约 only if the member hasn't been booked into the class again since. The roster's own 代学员预约 already left booked members out.
- **Behind every page:** a second booking, or a 恢复预约 that would give the member two seats, is refused whichever page it comes from.

## Checks

- Typecheck is clean apart from the known old warnings.
- 174 tests pass, 3 of them new:
  - 林晓 can book a class once, but not again from her pack;
  - checked-in and 缺席 bookings hold the seat, cancelled ones don't;
  - the sample data's own bookings and full classes get the right reason.
- Build succeeds.
- In the browser at a simulated 08:00, at 1440 px and 390 px:
  - after 林晓 was booked into tomorrow's 进阶强化, both drawers showed it as booked and not choosable, and another class could be booked;
  - on the roster, her cancelled booking offered 恢复预约 until she was rebooked, and then 无可用操作;
  - no console errors.
