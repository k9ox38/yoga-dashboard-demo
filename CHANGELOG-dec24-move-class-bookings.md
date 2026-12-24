# Yoga Admin Demo — moving a class moves its bookings (2026-12-24)

The courses, coaches and scheduling consistency check found that moving a class didn't move its bookings. Each booking keeps its own copy of the class's date, start time and name. After 力量塑形 moved from 18:00 to 20:00:
- **预约管理** showed its bookings as "18:00 – 21:15" (the old start with the new end);
- **签到 and 缺席** still went by 18:00.

## What changed

- **The bookings follow the class.** Saving a class with a new date, start time or course updates its bookings to match. 预约管理 then reads "12月26日 20:00 – 21:15", and 签到 and 缺席 open at the new time.
- **The editor says so before you save:** "已预约的 6 位学员将同步调整到新的时间，并记入其操作记录。"
- **Each member still booked gets an 操作记录 line:** "课程时间调整：力量塑形（12-26 18:00 → 12-26 20:00）". 审计日志 files it under 预约, and the class's own entry says "更新排课「力量塑形 · 12-26 20:00」，6 位学员的预约已同步调整".
- **A class that has taken place keeps its time.** If anyone was already 签到 or marked 未到, saving a new date, time or course is refused with "这节课已有学员签到或标记缺席，不能修改日期、时间或课程". This matches 取消该排课.
- **Unchanged:** a new coach or room doesn't count as a move. Bookings don't keep a copy of either.

The rules are `classMoved` and `bookingsAfterMove` in `lib/liveClasses.ts`. The store's 排课 save (`submitSession`) applies them.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 261 tests pass, 3 of them new:
  - a move is a new date, start or course, not a new coach or room;
  - the class's bookings take its new date, time and name and no others do, so 缺席 opens at the new time;
  - "课程时间调整" is filed in 审计日志 as an update to a booking.
- In the browser at 1440 px and 390 px:
  - **Before:** 王蕾's 力量塑形 booking read "12月26日 18:00 – 19:15".
  - **Moving it to 20:00:** the editor showed the 6-member note. Afterwards 王蕾's and 吴桐's bookings read "20:00 – 21:15", 王蕾's 操作记录 had the 课程时间调整 line, and 审计日志 had both entries.
  - **晨间流动, with 林晓 signed in:** moving it was refused with the message, the editor stayed open, and 孙菲's booking kept 07:00 – 08:00.
  - No console errors.

Still to do from the same check: 停用 a coach leaves their upcoming classes bookable while dropping them from the coach figures.
