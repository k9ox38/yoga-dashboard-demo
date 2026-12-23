# Yoga Admin Demo — 概览's booking chart is live (2026-12-23)

The consistency check of members, classes and bookings found that 概览's "本周预约" chart was fixed sample data, with no 示例 label. It showed Wednesday as 81 预约 / 74 签到, right next to the 今日预约 13 tile. None of it came from 排课 or 预约管理.

## What changed

- **未来 7 天预约** <sup>实时</sup>: today and the six days after it, from 预约管理. This is the same window 课程与排课 uses.
  - **预约** for each day counts the bookings that hold a seat, the same way 今日预约 counts them. Today's bar is the tile above it.
  - **签到** is shown for today only, as members are signed in; the days ahead can't have any yet.
- **The subtitle sums it up:** "取自预约管理 · 共 30 人次 · 今天已签到 2/13".
- **Bars, not areas,** since the days are separate. The x-axis reads 今天, 周四, 周五…, and the tooltip gives the date, e.g. "12-24 周四 · 预约 4".
- **At 390 px** the legend sits on its own line under the title.
- **The fixed sample (`weeklyBookings`) is removed.** Nothing else used it.

The figures come from `bookingsAhead` in `lib/liveClasses.ts`.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 245 tests pass, 2 of them new:
  - each day's 预约 is the seat-holding bookings, today's equals 今日预约, and only today has 签到;
  - the chart follows 签到 and cancellations.
- In the browser at 1440 px and 390 px:
  - **The bars:** today 13 (= 今日预约 13), 12-24: 4, 12-25: 8, 12-26: 5, the same as 课程与排课's 小班已约 for those days, and nothing booked after.
  - **The total:** 30, which also equals 教练's 本月授课学员人次 30.
  - **After 签到 for 林晓 and 孙菲:** the subtitle and today's 签到 bar read 2/13.
  - No console errors.
