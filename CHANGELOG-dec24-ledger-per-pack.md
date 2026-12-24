# Yoga Admin Demo — 权益流水 shows each pack's own balance (2026-12-24)

用户卡包 now lists every 私教 pack with its own count. A member's 权益流水, though, still named a pack only by product, "私教 10 次课时包", and followed each 私教 change with the member's combined balance ("可用 15 次"). With two packs of the same kind, you couldn't tell which one a line was about, or check it against 用户卡包.

## What changed

**Two packs of the same product are told apart by purchase date,** as in 用户卡包:
- "私教 10 次课时包（12-24 购）" and "私教 10 次课时包（08-06 购）".
- This applies to 小班课时包 too.
- With only one pack of a kind, nothing changes.

**A 私教 line shows that pack's own 可用, then the member's total,** when the member holds more than one 私教 pack:
- e.g. "可用 2 次 · 私教合计 可用 14 次 · 冻结 2 次".
- The first figure matches the pack in 用户卡包, and the total matches 会员管理.
- Sessions held by bookings (冻结) are kept on the member, so they appear with the total.

**调整次数 names the pack in its description** ("调整卡包次数 -1：私教 10 次课时包（08-06 购），核对"). That's the 说明 in 权益流水, the 操作记录 line and the 审计日志 entry.

The wording comes from `packLabel` and the 私教 balance in `lib/memberLedger.ts`.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 254 tests pass, 3 of them new:
  - two 私教 packs: the new one's purchase reads "（today 购） +10 次 · 可用 10 次 · 私教合计 …", and −1 on the older one names it with its own 可用;
  - a member with one 私教 pack reads as before;
  - two 小班 packs of the same product are dated too.
- In the browser at 1440 px and 390 px, for 周宁, after a second 私教 10 次课时包 and two adjustments:
  - **权益流水:** read "（12-24 购） +10 次 · 可用 10 次 · 私教合计 可用 13 次 · 冻结 2 次", then "（12-24 购） +2 次 · 可用 12 次 · 私教合计 可用 15 次", then "（08-06 购） −1 次 · 可用 2 次 · 私教合计 可用 14 次".
  - **用户卡包** showed 12 + 2, and **会员管理** showed 可用 14.
  - **审计日志** named each pack with its date.
  - No console errors.

The 期初余额 line written when the page opened (with one 私教 pack) keeps its plain name. On a phone, the 权益流水 table scrolls sideways with tall rows, as before. That's for the phone-width check.
