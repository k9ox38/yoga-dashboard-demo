# Yoga Admin Demo — a member's 预约记录 shows every status (2026-12-21)

On 会员详情 → 预约记录, the status filter offered only 全部状态 / 已预约 / 已完成. Cancelled and 缺席 bookings were in the list but couldn't be picked out, and every status showed the same green pill. A cancelled booking looked like a confirmed one.

## What changed

- **The filter** offers all four statuses, each with its count: 全部状态（4） / 已预约（1） / 已完成（1） / 缺席（1） / 已取消（1）.
- **Status colours** match 预约管理: 已预约 light green, 已完成 green, 缺席 amber, 已取消 grey.
- **Order:** latest class first, wherever the booking was made. Before, they were in the order the bookings were added.
- **Empty states:** "暂无预约记录" for a member with no bookings, and "暂无已取消的预约" (or the chosen status) when a filter matches none.

## Checks

- Typecheck is clean apart from the known old warnings. All 184 tests pass; this is a display change, checked in the browser. Build succeeds.
- In the browser at 1440 px and 390 px, 林晓 was given one booking of each status in 预约管理:
  - 07:00 marked 缺席;
  - 15:00 private class checked in;
  - 进阶强化 booked;
  - 产前产后 booked and cancelled.
- Her 预约记录 then listed the four latest class first, each in its own colour.
- Each filter showed just that booking and its count.
- 陆雪, with no bookings, read "暂无预约记录". No console errors.
