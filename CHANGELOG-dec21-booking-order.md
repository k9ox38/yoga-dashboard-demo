# Yoga Admin Demo — 预约管理 lists bookings by class time (2026-12-21)

With 36 sample bookings, 预约管理's list ran to 8 pages in the order the bookings were written: page 1 went 12-21, 12-21, 12-21, 12-22, then back to 12-21.

## What changed

- **Order:** a shared helper, `byClassTime`, sorts the list:
  1. today's classes first, in time order;
  2. then the days ahead, soonest first;
  3. then earlier days, latest first.
  - Within one class, bookings holding a seat come before cancelled ones, then in the order they were made.
  - The tabs, filters and search keep this order.
- **After 代学员预约:** a new booking no longer sits on top of the list; it sits with its class. So the list opens on the page where the booking now is and highlights its row. The notice names it, e.g. "代学员预约成功：高悦 · 深度放松（12-24 20:00），已在列表中标出".

## Checks

- Typecheck is clean apart from the known old warnings.
- 190 tests pass, 3 of them new:
  - today, then ahead, then earlier;
  - within a class, seat holders before cancellations, then by booking time;
  - the sample bookings come out in class order.
- Build succeeds.
- In the browser at 1440 px and 390 px:
  - all 8 pages read 12-21 (07:00, 09:30, 15:00, 18:30), 12-22, 12-23, then 12-24, with each class's cancelled booking last;
  - booking 高悦 into 12-24 20:00 opened page 8 with her row highlighted, above the cancelled booking in that class;
  - no console errors.
