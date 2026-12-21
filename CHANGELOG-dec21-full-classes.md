# Yoga Admin Demo — full classes can't be booked (2026-12-21)

A class with no seat left could still be booked from 预约管理's 代学员预约 and from the members page. For example, 高悦 was booked into 林晓's one-to-one private class, which has one place.

The roster in 排课 did check, but it only counted the bookings named on its list. 排课's 已约 counts every seat taken, named or not, so a group class such as 深度放松 at 18/18 still let members be added.

## One rule for a full class

A class is full when its 已约 (排课's count of every seat taken) reaches the course's capacity. All bookings follow this:

- **预约管理 → 代学员预约:** a full class shows "· 已满" and can't be chosen.
- **会员管理 → 约首课 / 代约课程:** a full class shows "· 课程已满", can't be chosen, and is skipped when a class is picked for you.
  - The note says "课程已满，请选择其他课程" rather than "请先办卡", because a new card wouldn't help.
- **排课 → class roster:**
  - The header shows 已约 like the schedule does, e.g. "已约 18 / 18 人 · 名单 0 人 · 已满". It also says how many of those seats have names on the roster.
  - 代学员预约 is off when the class is full.
  - 恢复预约 on a cancelled booking is offered only while a seat is free, because it takes one again.
- **Behind every page:** a booking or 恢复预约 for a full class is refused, whichever page it comes from.
- **Cancelling frees the seat.** After 林晓's 15:00 private class was cancelled, it could be booked again.

## Checks

- Typecheck is clean apart from the known old warnings.
- 171 tests pass, 2 of them new: the seats-left rule, and that today's 深度放松 and 15:00 private class are full in the sample data.
- Build succeeds.
- In the browser at a simulated 08:00, at 1440 px and 390 px:
  - full classes show 已满 and can't be chosen in either drawer;
  - booking the last place in a private class made it 已满;
  - cancelling 林晓's private class freed its seat;
  - the 深度放松 roster showed 18/18 with 代学员预约 off and no 恢复预约;
  - on 进阶强化 (9/16), 恢复预约 brought 苏晴 back and 已约 went to 10;
  - no console errors.
