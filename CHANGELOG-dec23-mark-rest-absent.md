# Yoga Admin Demo — mark everyone left as 缺席 in one go (2026-12-23)

全部签到 suits a class where nearly everyone came. When most didn't, staff sign in the few who did, then still had to mark each of the rest 缺席 one by one.

## What changed

- **其余标记缺席（N 人）** in the class banner, next to 全部签到. It appears once the class has started, since nobody can be marked 缺席 before then.
- **A confirmation first,** listing who will be marked and what happens to their benefit:
  - "将「深度放松」12-23 18:30 的以下 3 位学员标记缺席：王蕾 月卡权益 · 徐璐 月卡权益 · 苏晴 月卡权益";
  - a 课时包 booking shows "<课时包> 冻结的 1 次退回";
  - a note: "缺席不扣次，计入缺席率；来了的学员请先在列表中单独签到，标错了可点「补签到」".
- **Only members still 待签到 are marked.** Those already signed in or 已取消 are left alone.
- **Each one goes through the same path as a single 缺席:** no 扣次 (a 课时包's held session goes back), their own 操作记录 and 审计日志 entry, and 补签到 still undoes it.
- **One summary afterwards:**
  - "已将 3 位学员标记缺席，月卡权益不受影响；出勤统计同步更新。标错了可点「补签到」。"
  - or, for a pack, "…其中 1 位冻结的 1 次已退回，不扣次…".
- **On a phone** the banner's buttons wrap onto their own line instead of being cut off.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 249 tests pass, one of them new: before a class starts nobody can be marked; once it has, exactly the members still 待签到 are, not those already signed in.
- In the browser at 1440 px and 390 px:
  - **深度放松:** after 签到 for 蒋雯 and 李然, 其余标记缺席 listed 王蕾, 徐璐 and 苏晴. After confirming, the rows read 已完成 ×2 and 缺席 ×3, the banner read 已全部签到或标记缺席, and the bell's reminder was gone. 课程与排课 read "出勤 2 · 未到 3 · 取消 1".
  - **补签到 for 王蕾** then made it "出勤 3 · 未到 2".
  - **The private session:** 林晓's 私教 booking showed "私教 10 次课时包 冻结的 1 次退回". After confirming, her pack went from 可用 8 · 冻结 1 to 可用 9 · 冻结 0, and that reminder was gone too.
  - **At 390 px:** all three banner buttons are whole, with no label cut off.
  - No console errors.
