# Yoga Admin Demo — today's classes in the reports come from the schedule (2026-12-18)

Before this change, the reports counted today's classes from the sample's usual weekly timetable, like every earlier day. 课程与排课, 教练绩效 and 经营总览 didn't change when a member checked in, cancelled or was booked. Now today's classes come from 排课 and 预约管理. Earlier days stay sample, because the demo has no attendance history.

## How today is counted

The demo has a named booking for only some seats. For example, 07:00 晨间流动 shows 18 booked, but only 林晓 has a booking record. So group classes are counted from the booked count, as you chose:

- **Group classes count once they have started.**
  - The class's booked count (排课's 已约) counts as 出勤, less anyone marked 未到 (缺席).
  - Bookings marked 已取消 count as 取消.
  - A class later in the day is not counted yet.
- **A private session counts at 签到,** whatever the time. This is the same moment 消课确认收入 recognises it.
  - 未到 counts as 缺席.
  - 已取消 counts as 取消.
- **Today's classes are the ones on 排课.** At midday on 12-18 these are 07:00 晨间流动 and 09:30 舒缓基础 (started), 林晓's 15:00 private session (waiting for 签到) and 18:30 深度放松 (later). Before, the reports used the sample's five group classes for a Friday.
- **Classes outside the usual timetable get their own row.** A class whose course, start time and coach match none of the usual time slots gets its own row in the heatmap and course table, in periods that include it.

## Booking and cancelling move 已约

- Before, a class's 已约 count on 排课 was fixed. Booking a member, or cancelling a booking, didn't change it.
- Now booking adds 1 and cancelling takes 1 off. Restoring a cancelled booking adds it back.
- 未到 and 签到 still hold the seat.
- The seed's booked counts are taken to include their named bookings that aren't cancelled.

## What you see

- **KPIs:** when the period includes today:
  - 授课节数 says how many sessions today added, for example "含今日实时 2 节".
  - 出勤人次 says how many attendances today added, for example "含今日实时 29 人次".
  - This applies on 经营总览, 课程与排课 and 教练绩效.
- **未来 7 天排课:** each of today's classes shows how the report counts it:
  - "已开课 · 出勤 11 · 未到 1 · 取消 1"
  - "待开课 · 开课后计入出勤"
  - "待签到"
  - "已签到 · 计 1 节"
- **Card subtitles:** the heatmap, 课程表现, 教练绩效 and 授课量构成 say "（示例，今天取自排课与预约管理）" when the period includes today.
  - The weekly 取消与缺席 and 预约与出勤 charts note that today comes from 预约管理.
- **Definitions and exports:** the definitions of 授课节数 and 出勤率, the header text and the CSV export describe the new rule.

## Checked in the browser (本周, midday)

| | Before | After 林晓's private 签到 and cancelling her 07:00 booking |
|---|---|---|
| 授课节数 | 29 (含今日实时 2 节) | 30 (含今日实时 3 节) |
| 私教课时 | 6 节 | 7 节 |
| 取消率 | 8.8% | 9.1% |
| 出勤人次 | 308 (含今日实时 29) | 308: −1 for the cancellation, +1 for the 签到 |
| 07:00 晨间流动 | 出勤 18 · 取消 1 · 18/20 | 出勤 17 · 取消 2 · 17/20 (排课 shows 17) |
| 吴安雅 in 教练绩效 | 11 节 (私教 4) | 12 节 (私教 5) |

There were no console errors. At 390 px, no report card is wider than the screen.

## Checks

- Typecheck is clean apart from the known old warnings.
- 122 tests pass. 9 are new (`lib/__tests__/liveClasses.test.ts`) and check that:
  - a group class counts from its start time;
  - 未到 moves an attendance to 缺席;
  - a private session counts at 签到;
  - today replaces the sample and earlier days are unchanged;
  - the coach and course-type filters apply;
  - a class outside the usual timetable gets its own row.
- The build succeeds.

## Worth knowing

- Mid-day, a period that includes today compares a part-day against full days in 上期. Today also has fewer classes on 排课 than the sample's usual Friday. So 授课节数 for 本周 reads lower than 上期 (29 vs 31) until more classes start.
- No page can mark a booking 未到; only the seeded one (吴桐) is 未到. 补签到 on 排课's roster turns it into 出勤.
- Earlier days, and the 8-week trend charts before this week, are still sample.
