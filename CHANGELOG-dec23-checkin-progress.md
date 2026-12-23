# Yoga Admin Demo — 签到 progress on 概览 and 排课 (2026-12-23)

概览's 今日课程 and 排课's class cards showed only bookings (e.g. 4/20). Since 出勤 counts only real 签到, staff need to see which classes still have members to sign in without opening 预约管理.

## What changed

Once a class has started, it shows its 签到 progress from 预约管理:

- **Group class:** "签到 2/4 · 待签到 2". It also lists anyone marked absent ("签到 0/3 · 待签到 2 · 未到 1") and reads "签到 4/4" when everyone has been handled.
- **Private session:** 待签到, 已签到 or 未到.
- **Colour:** amber while anyone is still 待签到, green once nobody is.
- **Before a class starts,** nothing extra is shown.

**Where it shows:**
- **概览 → 今日课程:** under each class's booking bar.
- **排课, day list:** under the booking count, on two short lines ("签到 2/4" / "待签到 2") so the card keeps its layout on a phone.
- **排课, week grid:** "签到 2/4" replaces the booking count once the class has started. As before, it shows only in cells tall enough for that line.

The label comes from `checkInProgress` in `lib/liveClasses.ts`, built on the same class status 课程与排课 uses. A private session's status now also says whether it has started.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 251 tests pass, 2 of them new:
  - nothing before a class starts, then 签到 x/booked with 待签到 and 未到, and 签到 4/4 once all are signed in;
  - a private session reads 待签到, 已签到 or 未到 once started.
- In the browser at 1440 px and 390 px:
  - **Before:** both pages showed 晨间流动 "签到 0/4 · 待签到 4", 舒缓基础 "签到 0/3 · 待签到 2 · 未到 1", the private session 待签到 and 深度放松 "签到 0/5 · 待签到 5". The week grid showed "签到 0/3" and "签到 0/5".
  - **After 签到 for 林晓 and 孙菲:** 晨间流动 read "签到 2/4 · 待签到 2" on both.
  - **At 390 px:** the 排课 cards keep their layout. A first version of the line squeezed the course name, so it now uses two short lines.
  - No console errors.

The difficulty labels on 排课's cards at 390 px ("中级" breaking into one character per line) were like that before this change; they're for the phone-width check.
