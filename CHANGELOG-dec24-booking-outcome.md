# Yoga Admin Demo — 权益处理 says what happened to the 次 or the pass (2026-12-24)

预约管理, the member page's 预约记录 and 排课's roster showed a booking's 权益处理 as how it was paid, such as "扣次 1 次". It kept saying that whatever happened next. A 缺席 under 签到后扣 still read "扣次 1 次" although the 次 had gone back, and a cancelled booking just said "无".

## What changed

权益处理 now shows the outcome:

| Booking | 已预约 | 签到 | 缺席 | 取消 |
|---|---|---|---|---|
| 课时包 / 私教 (扣次) | 冻结 1 次 | 已扣 1 次 | 已退回 1 次, or 已扣 1 次（缺席） under 预约即扣 | 已退回 1 次 |
| 月卡 / 季卡 | 月卡权益 | 月卡权益 · 已使用 | 月卡权益 · 未使用 | 月卡权益 · 未使用 |

The pack's name still follows, for example "已扣 1 次（缺席） · 私教 10 次课时包". It now also shows on a cancelled booking, so you can see which pack the 次 went back to.

**Where it shows:**
- 预约管理's 权益处理 column and 预约详情;
- the member page's 预约记录;
- the line under each name in 排课's class roster. A cancelled booking there still shows the member's 月卡 and 私教 balance, which helps when deciding whether to 恢复预约.

The rule is `bookingOutcome` in `lib/memberCards.ts`. It follows the same steps as the member's balance: booking holds 1 次, 签到 uses it, 取消 or an uncharged 缺席 gives it back, and a charged 缺席 uses it.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 282 tests pass, one of them new: each status for a 扣次 booking (including a charged 缺席), each status for a pass booking, and a booking with no 权益.
- In the browser at 1440 px and 390 px:
  - **林晓's 私教, step by step:** 冻结 1 次, then 已退回 1 次 after 缺席 (签到后扣), then 已扣 1 次 after 补签到.
  - **月卡 bookings:** 吴桐's sample 缺席 read 月卡权益 · 未使用. 叶青's 签到 read 月卡权益 · 已使用. 冯露's cancel read 月卡权益 · 未使用.
  - **Under 预约即扣,** 林晓's 缺席 read 已扣 1 次（缺席） in 预约管理, 预约详情, the roster and the member page.
  - No console errors.
