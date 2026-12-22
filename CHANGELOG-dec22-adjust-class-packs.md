# Yoga Admin Demo — 调整次数 works on 小班课时包 too (2026-12-22)

In 套餐管理 → 用户卡包, the 更多 menu offered 调整次数 only for a member's 私教 pack. A 小班课时包 (such as 赵清's 20 节课时包), now listed there, couldn't have its count corrected anywhere. That's needed, for example, to give back a class the studio cancelled (+1) or to take off one attended without a 签到 (−1).

## What changed

- **The menu:** 更多 has one line per class pack the member holds, 小班 and 私教: "调整次数 · 20 节课时包", "调整次数 · 5 节体验包", "调整次数 · 私教 10 次课时包". Refunded packs aren't offered.
- **The 调整次数 window:**
  - shows the result before confirming, e.g. "当前可用 17 次 → 调整后 18 次";
  - asks for a reason if it's left empty ("请填写调整原因，会记录在权益流水与审计日志中"). Before, it just didn't respond.
- **After confirming:**
  - the notice names the member, pack and new count: "苏晴 的20 节课时包已调整 +1 次，现可用 18 次；权益流水与审计日志已记录。";
  - the member's 权益流水 shows "20 节课时包 · +1 次 · 可用 18 次 · 调整卡包次数 +1：20 节课时包，停课补偿";
  - 审计日志 shows it as 更新 · 卡包, with the pack as 对象 ID.
- **Records name the pack:** the 操作记录 line now includes the pack's name, since a member can hold several.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 209 tests pass, 1 of them new: adjusting a 小班课时包 gives a 权益流水 line with the pack, the change, what's left and why, filed as 更新 · 卡包.
- In the browser at 1440 px and 390 px:
  - 苏晴's 更多 listed her three packs;
  - adding 1 to her 20 节课时包 without a reason was refused with the prompt, then went through with one;
  - the list row and 会员详情 showed 18, and 权益流水 and 审计日志 had the entries above;
  - no console errors.
