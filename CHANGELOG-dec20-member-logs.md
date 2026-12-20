# Yoga Admin Demo — 权益流水 and 操作记录 on the member page (2026-12-20)

Both tabs always said "暂无更多记录", even when 最近操作 beside them listed that member's activity. They now show the real records.

## 会员详情 → 权益流水

Every change to the member's passes and class packs, newest first: 时间, 卡项, 变动, 变动后 and 说明 (with who did it). A filter narrows it to 月卡 / 季卡, 小班课时包 or 私教课时包.

- **What is recorded:** buying a card (+10 次, +30 天), booking (冻结 1 次), 签到 (-1 次, or 上课 1 节 on a pass), cancelling (退回 1 次), undoing a 签到, the first 签到 starting a pass (激活), freezing, extending, adjusting sessions and refunds (已失效).
- **How:** each action compares the member's cards before and after it, so any action that moves a card is recorded with the balance it left.
- **期初余额:** the sample data doesn't hold every class taken before today, so each card in use opens with its current balance, as on a bank statement.
  - Purchases, refunds and held bookings that do have a record are listed below it, without a balance ("—").
  - No past classes are made up to fill the gap.

## 会员详情 → 操作记录

Everything done on the member's record: 时间, 操作 and 操作人. 最近操作 shows the latest eight of the same list.

- **Starting history** comes from the demo's own orders and bookings plus the registration date, so all 25 members have one. It replaces 林晓's two hand-written entries, whose fixed October dates didn't match her card.
- **Newly recorded:** adding a member, editing their profile (naming the fields changed), and order steps that give no card yet (创建订单, 关闭订单).
- **Booking entries say when the class is,** e.g. "签到：深度放松（12-20 18:30）".
- Times read 2026-12-20 23:04 in both tabs and in 最近操作.

## Checks

- Typecheck is clean apart from the known old warnings.
- 169 tests pass, 11 of them new. They cover:
  - opening balances match the member page for all 25 members;
  - every paid order and refund is on the right member;
  - session changes add up to what the member holds through booking, 签到, undo, 缺席, 补签到 and cancelling;
  - the first 签到 on a 待激活 pass, and undoing it.
- Build succeeds.
- In the browser at 1440 px, these showed in both tabs with the right balance: a private 签到, a first 签到 that started a pass, a pass freeze, a refund from 订单管理, and a purchase by a newly added member. A profile edit showed in 操作记录.
- At 390 px the tables scroll sideways inside the page. No console errors.
- 工作台 and 数据报表 (经营总览, 会员与留存, 营收与财务) read the same as the live site before this change.
