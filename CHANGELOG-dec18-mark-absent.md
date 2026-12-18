# Yoga Admin Demo — marking a booking 缺席 (2026-12-18)

Before this change, no page could mark a booking 未到 (shown as 缺席). Only the seeded booking for 吴桐 was 缺席, so the reports' 缺席 and 出勤率 for today could not change. Now an admin can mark a booking 缺席 once its class has started.

## Where

- **预约管理, the booking's row:**
  - A booking that is 已预约 and whose class has started gets a **缺席** button, between 签到 and 取消.
  - A 缺席 booking gets **补签到**, for when the member did come and was marked by mistake.
- **预约管理, the booking's detail (查看):**
  - A started booking offers **标记缺席** beside 签到 and 取消预约.
  - Before the class starts, it says "课程开始后可标记缺席。".
  - A 缺席 booking says it was not charged and offers 补签到.
- **排课, a class's roster:** the status menu of an 已确认 booking now has **标记缺席** once the class has started.
- The note under the 预约管理 table explains the rule.

## What it does

- **月卡 booking:** the pass is not affected. The notice reads "已标记缺席，月卡权益不受影响；出勤统计同步更新。标错了可点「补签到」。"
- **私教 booking:** the held session goes back to the member, so 缺席 is not charged. The member page already promised this ("取消或缺席不扣次").
  - 补签到 then charges the session and recognises it, the same as 签到.
- **The reports update at once.**
  - On a started group class, one 出勤 moves to 缺席. For example, 07:00 晨间流动 changes from "出勤 18 · 取消 1" to "出勤 17 · 未到 1 · 取消 1", and 本周 出勤率 drops from 93.3% to 93.0%.
  - 补签到 puts it back.
- The booking's audit line records 管理员标记缺席 or 管理员补签到.
- The member's activity log records 标记缺席 / 补签到.

## Checks

- Typecheck is clean apart from the known old warnings.
- 123 tests pass. A new test checks that a booking can be marked 缺席 only once its class has started and only while 已确认.
- The build succeeds.
- In the browser, at 14:40:
  - 林晓's 07:00 晨间流动 row offered 签到 | 缺席 | 取消.
  - Marking 缺席 changed the report as above, and 补签到 restored it.
  - Her 15:00 private session offered only 签到 | 取消, with the "课程开始后可标记缺席。" hint.
  - The 排课 roster menu showed 签到 / 标记缺席 / 取消.
  - There were no console errors.
