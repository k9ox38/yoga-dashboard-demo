# Yoga Admin Demo — 用户卡包 lists every 私教 pack, and 调整次数 tells packs apart (2026-12-24)

The card and package consistency check found that 用户卡包 showed only one 私教 pack per member. After 周宁 bought a second 私教 10 次课时包, 用户卡包 showed **10** sessions while 会员管理 showed **13**: her older pack's 3 were hidden. The 更多 menu listed "调整次数 · 私教 10 次课时包" twice, with nothing to say which was which.

## What changed

**The 私教课时 column lists every 私教 pack**, newest first, as 小班课时包 already does. Refunded packs are left out.
- 周宁: "私教 10 次课时包 生效中 10 次可用 · 12-24 购" and "私教 10 次课时包 生效中 3 次可用 · 08-06 购". The packs add up to 会员管理's 可用 13.
- When a member holds two packs of the same product, each shows its purchase date ("· 12-24 购"). This applies to 小班课时包 too.
- **预约冻结 N 次** now shows under the 私教 packs. Sessions held by 私教 bookings are kept on the member rather than on a pack, so 用户卡包 never showed them, while 会员管理 did ("冻结 2 次").

**The 更多 menu tells packs apart**
- Each 调整次数 line gives the pack's purchase date and what's left: "调整次数 · 私教 10 次课时包 / 12-24 购 · 余 10 次".
- The 调整次数 window's subtitle names the pack too: "周宁 · 私教 10 次课时包（12-24 购）".

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds. All 251 tests pass. This round changed only the page.
- In the browser at 1440 px and 390 px, for 周宁:
  - **Start:** 私教 "3 次可用" plus "预约冻结 2 次", matching 会员管理's "可用 3 次 冻结 2 次".
  - **After 线下录入 of a second 私教 10 次课时包:** both packs were listed (10 · 12-24 购, 3 · 08-06 购), against 会员管理's 可用 13. The menu listed both with their date and remaining count.
  - **+2 on the 12-24 pack** (10 → 12) and **−1 on the 08-06 pack** (3 → 2): each window named its pack, and each change landed on the right one. The column then read 12 + 2 = 会员管理's 14.
  - The menu reads cleanly at 390 px. No console errors.

Not changed here: in a member's 权益流水, a change to one of two same-name packs is followed by the combined balance ("可用 15 次"), the same figure 会员管理 shows.
