# Yoga Admin Demo — the daily tables become cards on a phone (2026-12-25)

The phone-width check found that 预约管理, 会员管理 and 用户卡包 showed only their first two columns on a phone. The facts staff need, and every button, sat off to the right of a table that had to be scrolled sideways:
- **预约管理:** 签到, 缺席 and 取消 were off-screen.
- **会员管理:** 查看 and 购卡续费 were off-screen.
- **用户卡包:** the 更多 menu with 冻结, 延期 and 调整次数 was off-screen.

## What changed

Narrower than 768 px, each row is now a card. Wider screens keep the table as before.

**预约管理:**
- **Card contents:** member and phone, class and its type, status with any 迟取消 / 已扣次 tag, time and coach, and 权益处理.
- **Buttons, at full size:** 查看, 签到 (green), 缺席 (amber), 取消, or 补签到 after a 缺席.

**会员管理:**
- **Card contents:** member with any 违约 tag, phone, and 微信 binding. Then 月卡 (status, expiry, waiting note, 已冻结), 私教 (可用 and 冻结) and 最近上课.
- **Buttons:** 查看, 购卡续费 / 开卡 / 续费 / 约首课 as before, and 更多.

**用户卡包:**
- **Card contents:** member, phone and 最近购买, then each 月卡 / 季卡, 小班课时包 and 私教 pack with its status and what is left (plus 预约冻结).
- **Buttons:** 详情, and 更多. 更多 opens the same menu as the table, with 延期, 冻结 / 解冻 and 调整次数 per pack.

The table and the cards build their buttons and details from the same code (`actionsOf`, `memberActions`, `rowOf` / `cardMenu`), so they can't drift apart.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds. 285 tests pass.
- In the browser at 390 px:
  - **All three pages:** show cards, not the table, with no button off-screen.
  - **预约管理:** pressing 签到 on 林晓's 晨间流动 card marked it 已完成, with 权益处理 "月卡权益 · 已使用".
  - **会员管理:** 查看 on 吴桐's card (违约 1) opened 吴桐's page.
  - **用户卡包:** 周宁's 更多 menu opened inside the screen (33–273 of 390 px), and 冻结 from it froze the 10 节课时包.
  - No console errors.
- At 1440 px all three pages still show their tables, and the table's 更多 menu works.

Still open from the phone-width check: the record tables (对账管理, 审计日志, 权益流水, 课程表现) still scroll sideways on a phone.
