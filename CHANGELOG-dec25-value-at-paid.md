# Yoga Admin Demo — cards are valued at what was paid (2026-12-25)

The report check found that 预收余额 and 消课确认收入 valued every card at its list price. A 月卡 sold for ¥600, after a ¥30 积分抵扣 and a ¥50 其他优惠:
- added ¥680 to 预收余额, although only ¥600 came in;
- would earn ¥680 over its month (¥22.67 a day).

So 预收余额 no longer moved by 现金收入 − 消课确认, as 营收 says it does. The same applied to the sample orders with a 积分抵扣, and to discounted class packs, whose sessions each counted at list price ÷ sessions.

## What changed

**A card is worth what its order was paid (实付).** A card with no order, from older records, keeps the list price. The rule is `cardPaid` and `sessionValue` in `lib/memberCards.ts`.
- **月卡 / 季卡:** 预收余额 holds the paid amount for the unused days, and 消课 earns paid ÷ valid days each day. Over its term a ¥600 月卡 earns exactly ¥600.
- **私教 and 小班 class packs:** a booking is charged paid ÷ sessions, and 签到 earns exactly that. A held session counts in 预收余额 at its booking's charge, so booking moves nothing and 签到 moves that amount from 预收余额 to 消课.

**预收余额 is now taken after today's 消课.** 消课确认收入 already includes today (含今日实时). 预收余额 used to count today's pass day as still unused, so that day was counted twice. It now holds only the days after today. The "剩 N 天" shown per member still counts today.

**Effect on the sample data today:**

| 预收余额 | Before | After | Why |
|---|---|---|---|
| Total | ¥50,259 | ¥49,715 | |
| 月卡 / 季卡 | ¥9,465 | ¥9,201 | −¥264: today's pass day, already in 今日消课 ¥264 |
| 小班课时包 | ¥8,154 | ¥7,874 | −¥280: discounted class-pack orders, now at what was paid |
| 私教 | ¥32,640 | ¥32,640 | No discounted 私教 orders |

消课确认收入 is unchanged at ¥11,955.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 285 tests pass, 3 of them new:
  - **Pricing:** from the order's 实付, falling back to the list price.
  - **A discounted 月卡:** 预收余额 moves by paid − today's 消课, it earns ¥20 a day, and it totals exactly ¥600 over its term.
  - **A discounted 私教 pack (¥2,880):** charged ¥288 a session. Booking leaves 预收余额 unchanged, and 签到 moves exactly ¥288 into 消课.

  One existing test now expects a 月卡 started today to hold 29/30 of its price, since its first day is already in 消课.
- The report check in the browser, at 1440 px and 390 px:
  - **All reports still agree** at the start.
  - **迟取消 of tomorrow's class:** moved no money and changed only the booking counts.
  - **A ¥600 线下录入 月卡** (抵扣 30, 其他优惠 50) now gives:
    - 现金 +¥600;
    - 消课 +¥20;
    - 预收余额 +¥580, exactly 现金 − 消课, on both 经营总览 and 营收;
    - orders 15 → 16, passes 17 → 18.
  - No console errors.
  - The 预约即扣 no-show step was skipped: after midnight, today's 私教 hasn't started, so it can't be marked 缺席 yet. It doesn't touch card pricing, and it passed in the previous run.
