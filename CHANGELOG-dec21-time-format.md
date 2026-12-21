# Yoga Admin Demo — one format for recorded times (2026-12-21)

Times recorded in the demo used the browser's own format, "2026/12/21 16:16:08". The sample data and everything else use "2026-12-20 21:14", so the two sat side by side in booking details.

## What changed

A shared helper, `localMinute()`, writes local time to the minute as YYYY-MM-DD HH:MM. It is now used for:

- **Bookings made in the demo,** from 预约管理's 代学员预约, the members page (约首课 / 代约课程) and the 排课 roster. Their 预约时间 shows on the members page (预约记录 → 查看) and in 预约管理's 预约详情.
- **The note in 预约详情** after 签到, 取消 or 缺席, e.g. "管理员取消预约 · 2026-12-21 16:16".
- **A coach's 操作记录** (编辑资料, 停用 / 启用), whose sample entries were already in this format.

Card history kept on each card now uses the same YYYY-MM-DD format, with seconds, like member 操作记录. It isn't shown anywhere yet.

## Checks

- Typecheck is clean apart from the known old warnings.
- 184 tests pass, 2 of them new: the format, and that such times sort in time order as text.
- Build succeeds.
- In the browser at 1440 px and 390 px, every time read "2026-12-21 16:16": a booking from each of the three places, a cancel note, and a coach being stopped. The live site before this change showed "2026/12/21 16:16:08" for the same steps. No console errors.
