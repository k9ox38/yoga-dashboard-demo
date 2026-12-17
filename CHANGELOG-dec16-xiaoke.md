# Yoga Admin Demo — 消课确认收入 from cards and 签到 (2026-12-16)

Before this change, 消课确认收入 was sample data on every day. Checking a member in changed nothing in the reports. Now today's figure comes from the members' cards and check-ins, so it changes as the studio works. The demo has no attendance records before today (the schedule runs from today to five days ahead), so earlier days stay on the sample model.

## How 消课 is worked out

- **月卡 / 季卡** are earned by the day: price ÷ valid days for each day the pass runs.
  - A renewal bought while a pass is still running starts earning when that pass ends.
  - Refunded, frozen and not-yet-activated passes earn nothing.
- **Private sessions** are earned at 签到: the pack's price ÷ its sessions (¥320 for the 私教 10 次课时包). Booking, cancelling and 未到 earn nothing.
- **Group class packs** would be earned the same way at 签到. Booking a group class still needs a 月卡, so this doesn't happen yet.
- These are exactly the amounts 预收余额 loses. On a day with no sales or refunds, 预收余额 falls by that day's 消课, and a test checks this.

## Private sessions are deducted at 签到

The member page has always said "完成上课后扣次；取消或缺席不扣次", but booking deducted the session at once, and cancelling never gave it back. Now:

- **Booking** holds a session: 可用 −1, 预约冻结 +1.
- **签到** uses it up: 预约冻结 −1, and ¥320 is recognised.
- **Cancelling or 未到** gives it back: 可用 +1.
- **撤销签到** holds the session again.
- Bookings remember which card the session came from and what it is worth.
- The member's activity log records each step, for example "签到：一对一私教，扣 1 次，确认消课 ¥320".
- 预约管理's notices say what happened, for example "签到成功，已扣 1 次，确认消课收入 ¥320。"

## 预收余额 counts booked sessions

- Sessions held for a booking are not used yet, so 预收余额 now counts them.
- The seed figure rises from ¥38,656 to ¥41,856: the seed members hold 10 booked sessions, worth ¥320 each.

## In the reports

- **The 消课确认收入 KPI** (经营总览 and 营收与财务) shows how much of it is live, for example "含今日实时 ¥219".
- **The 预收余额 card** on 营收与财务 has a new 今日消课确认 section:
  - Passes earning today.
  - Private sessions checked in, and how many are still waiting for 签到.
- **The export** includes the same section.
- **The header, 月度收入明细 and 指标口径** say where 消课 comes from. The definitions of 消课确认收入 and 预收余额 are updated.
- **Today's figure:** today's 10 running passes earn ¥219, almost the same as the sample's daily group figure (¥219). Private 消课 now waits for 签到, so 本月 reads ¥321 lower until today's private session is checked in.

## Seed data

- There is a new 一对一私教 session today at 15:00 with 吴安雅. 林晓 is booked on it, which is the 1 session her card already showed as 预约冻结.

## Checked in the browser

- **签到 林晓's 15:00 private session on 预约管理:**
  - 本月 消课确认收入 goes from ¥8,326 to ¥8,646, and 今日消课确认 from ¥219 to ¥539.
  - 预收余额 goes from ¥41,856 to ¥41,536, and 净增预收 falls by ¥320.
  - 林晓 shows 可用 8 · 预约冻结 0.
- **Booking her a private session in 4 days** gives 可用 7 · 冻结 2, with 预收余额 unchanged.
- **Cancelling that booking** gives back 可用 8 · 冻结 1.
- There were no console errors and no page overflow at 390px.

## Tests

109 tests pass. The new `lib/__tests__/recognition.test.ts` checks:

- **Passes:** today's pass 消课 equals the fall in 预收余额 by tomorrow. Renewals start earning when the running pass ends, and refunded passes stop earning.
- **签到:** it moves exactly ¥320 from 预收余额 into today's 消课.
- **Booking:** it holds a session without earning it. Cancelling or 未到 gives the session back, and undoing a 签到 holds it again.
- **Report model:** days before today are unchanged, and a private 签到 raises 本月 消课 by exactly ¥320, for 私教 only.

## Still not connected

- Days before today stay on the sample model, because the demo has no attendance records for them.
- 课程与排课 and 教练绩效 still count today's classes and private sessions from the sample model, not from 签到.
- Group class packs can't be booked with yet, so their sessions are never used.
- The member page's 购卡记录 tab is still empty.
