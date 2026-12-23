# Yoga Admin Demo — sign in a whole class at once (2026-12-23)

The bell's "已下课 · N 人待签到" reminder opens 预约管理 at that class, but staff still had to sign members in one by one. 深度放松 had 5 waiting.

## What changed

- **全部签到（N 人）** in the class banner, next to 查看全部预约.
- **A confirmation first,** listing who will be signed in and with what: "为「深度放松」12-23 18:30 的以下 5 位学员签到：蒋雯 月卡权益, 李然 月卡权益, …". A 课时包 booking shows "<课时包> 扣 1 次".
  - It reminds staff: "没来的学员请先在列表中单独标记缺席".
- **Only members still 待签到 are included.** Anyone already marked 缺席 or 已取消 is left alone. This uses the same rule as the bell's count (`waitingBookings` in `lib/liveClasses.ts`), so the two always agree.
- **Each member is signed in exactly as one 签到 would be.** Their 操作记录 and 审计日志 get their own entry, a 课时包 is charged, and a 待激活 月卡 starts.
- **One summary afterwards:** "已为 5 位学员签到；出勤统计同步更新。" It adds the 扣次 and 消课 amount when packs were charged, and the new expiry date when a 月卡 was activated.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 248 tests pass, one of them new: 全部签到 takes exactly the class's 已确认 bookings, not 缺席 or 已取消, the same number the bell shows.
- In the browser at 1440 px and 390 px:
  - **深度放松:** the confirmation listed its 5 members. After confirming, all 5 read 已完成, 预约管理's 待签到 went 12 → 7, the banner read 已全部签到或标记缺席, and the bell's reminder was gone.
  - **晨间流动:** with 叶青 marked 缺席 first, the confirmation listed only 冯露, 孙菲 and 林晓, and 叶青 stayed 缺席.
  - **课程与排课:** 晨间流动 "出勤 3 · 未到 1 · 取消 1", 深度放松 "出勤 5 · 取消 1".
  - **审计日志:** one 签到 entry per member (8).
  - No console errors.
