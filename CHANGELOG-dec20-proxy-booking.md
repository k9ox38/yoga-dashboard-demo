# Yoga Admin Demo — 代学员预约 offers only classes still to come (2026-12-20)

On 预约管理, the 代学员预约 drawer listed every visible class, including ones that had already started or finished that day. It now follows the same rule as the members page's 约首课 / 代约课程 drawer.

## 预约管理 → 代学员预约

- **课程 / 上课时间** lists only classes that haven't started, soonest first. When none are left it reads "暂无未开始的可见排课".
- **If the class starts while the drawer is open,** 确认预约 doesn't book it. The drawer says "这节课已经开始，请选择其他课程。" and clears the choice.
- A member who turned up late can still be added from the class's own roster in 排课, which is unchanged.

## Checks

- Typecheck is clean apart from the known old warnings. All 169 tests pass (the shared rule already had tests). Build succeeds.
- In the browser:
  - at 23:16, with today's classes over, the drawer offered 6 classes from 12-21 06:30, at 1440 px and 390 px;
  - at a simulated 08:00 it offered 9, leaving out today's 07:00 class;
  - choosing the 09:30 class and confirming at 09:31 was refused with the message above, and another class could then be booked;
  - no console errors.

## Not changed

Full classes can still be booked from this drawer and from the members page: neither checks the class's capacity.
