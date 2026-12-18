# Yoga Admin Demo — 签到 updates 最近上课 (2026-12-18)

Checking a member in didn't change their 最近上课. A member who came today still showed their old date, stayed on the 流失风险 list and wasn't counted in 近 30 天到访. Now 签到 moves 最近上课 to the class's date, and undoing it puts the old date back.

## The rule

- **最近上课** is the later of:
  - the date the member's record starts with;
  - their latest 已签到 booking dated today or earlier.
- **A check-in for a future class doesn't count yet.** Staff can press 签到 on tomorrow's class, but that shouldn't make anyone look active today.
- **The date is worked out from the bookings after every status change.** It isn't remembered at check-in time. So:
  - 撤销签到 or 取消 falls back to the member's next latest class;
  - with two check-ins, undoing the later one goes back to the earlier one, not to the old date;
  - 补签到 for a class older than the member's last one leaves the date alone.
- One function, `lastClassDate`, in `lib/memberCards.ts`. The store calls it whenever a booking's status changes.

## Where it shows

Checking 钱雅 into this morning's 09:30 舒缓基础 from her class pack, then undoing it from the 排课 roster:

| | Before | Checked in | After 撤销签到 |
|---|---|---|---|
| 概览 dashboard: 近 30 天到访会员 | 13 · 6 人超 30 天未到访 | 14 · 5 人 | 13 · 6 人 |
| 数据报表 → 会员与留存: 近 30 天到访 | 13 (52%) | 14 (56%) | 13 (52%) |
| 流失风险会员 | 6 (卡包有效 4) | 5 (卡包有效 3) | 6 (卡包有效 4) |
| 钱雅 in the at-risk list | 41 天前 | gone | 41 天前 |
| 会员 page: 钱雅 最近上课 | 2026-11-07 | 2026-12-18 | 2026-11-07 |

- The report's definition of 到访会员 now says the date updates on 签到.
- The at-risk CSV export uses the same date.

## Checks

- Typecheck is clean apart from the known old warnings.
- 136 tests pass. The 5 new tests cover:
  - a check-in today, and undoing it;
  - undoing the later of two check-ins;
  - ignoring other members, bookings not checked in, an older 补签到 and a future check-in;
  - a member's first ever class;
  - 钱雅 leaving the at-risk list and counting as a visit.
- The build succeeds.
- In the browser, the table above was produced against the local build. There were no console errors.
