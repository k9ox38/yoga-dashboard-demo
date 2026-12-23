# Yoga Admin Demo — 对账管理: a complete WeChat statement (2026-12-23)

The sample statement in 对账管理 held only 15 payments. 32 of the 39 paid orders showed 未对账 in 订单管理, though nothing was really missing; the sample was just short. With that many, the 未对账 filter couldn't point at real problems.

## What changed

- **Every routine WeChat order now has its payment on the statement, already matched.**
  - 对账管理 holds two kinds of sample orders: the 11 hand-written ones and the routine ones generated from the sales plan.
  - Today there are 27 routine WeChat orders, 2 of them since refunded. The money came in before the refund.
  - Each payment uses its order's trade number, amount and time. Because the payments are built from the orders, they always agree on any date.
- **Bank transfers and cash are left as real gaps.** WeChat Pay reports every payment by itself, but bank and cash entries depend on staff. The routine bank and cash orders were never entered, so they stay 未对账. That's what the filter is for.
- **The statement lists the newest payment first.** Before, it was in the order the sample was written.
- **手动匹配 lists free orders first.** With most orders now taken, the dropdown would have shown 36 greyed-out orders before the 4 free ones. Taken orders still appear, greyed out, after the free ones.

## Numbers today

| | Before | Now |
|---|---|---|
| 对账管理 总记录数 | 15 | 42 |
| 已匹配 / 未匹配 / 金额不符 | 6 / 7 / 2 | **33** / 7 / 2 |
| Bell and 数据报表 待对账 | 9 笔 | 9 笔 (unchanged) |
| 订单管理 未对账 / 金额不符 / 已对账 / 无需对账 | 32 / 2 / 6 / 2 | **5** / 2 / **33** / 2 |

- **The 5 未对账 orders:** 林晓's 10 节课时包, which waits for 自动匹配 to pair it with the newest payment, plus 4 routine bank and cash orders nobody entered: ¥3,200, ¥3,150, ¥630 and ¥1,750.
- **After 自动匹配:** 未对账 drops to 4.
- **Day to day:** the routine orders shift as the days pass, so the number of bank and cash gaps varies, between 2 and 9 over the days tested.
- **A side effect:** 自动匹配 used to pick up chance pairs on some days. It now matches exactly one payment, 林晓's, on every one of 161 days tested. Every routine WeChat order already has its payment, so nothing is left for a chance pair.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 222 tests pass, 3 of them new:
  - every routine WeChat order has exactly one matched payment with its trade number, amount and time;
  - routine bank and cash orders are 未对账;
  - the statement is newest first, with no trade number twice.

  The 自动匹配 test now also requires exactly one match on each of 31 simulated days.
- **In the browser at 1440 px and 390 px:**
  - 对账管理 listed 42 payments newest first (12-22 down to 10-04) and read 42 / 33 / 7 / 2, with the bell at 9;
  - 自动匹配 matched 林晓's order only;
  - in 手动匹配 the 4 free orders came first, ahead of the taken ones;
  - choosing the ¥3,200 bank order for a ¥680 其他 payment warned about amount, channel and day;
  - no sideways scroll, and no console errors.
- **订单管理, 数据报表 and order details:**
  - the 对账 filter read 5 / 2 / 33 / 2, then 4 / 2 / 34 / 2 after 自动匹配;
  - 数据报表's 概览 and 营收与财务 both show 9 笔渠道流水待对账;
  - 徐璐's routine WeChat 月卡 reads 已对账 with its own trade number, and a routine bank order reads 未对账.
