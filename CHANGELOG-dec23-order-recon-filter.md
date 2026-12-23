# Yoga Admin Demo — 订单管理: filter orders by 对账 status (2026-12-23)

Each order's 对账 status was only in its details. To find which paid orders still had no payment matched, you had to open them one by one.

## What changed

- **A 对账 filter** next to 全部状态 and 全部渠道. It shows a count for each status: 全部对账状态 / 未对账（32）/ 金额不符（2）/ 已对账（6）/ 无需对账（2）. It combines with the other filters, so you can search one member's 未对账 orders.
- **A 对账 column** in the list, between 状态 and 创建时间, with the same coloured badges as the order details. 无需对账 shows "—" to keep the column quiet.
- **Live updates:** the counts and badges follow 对账管理. After 自动匹配 there, 未对账 drops to 31 and 已对账 rises to 7.

## A fix to yesterday's sample data

Checking the counts after 自动匹配 showed it now matched nothing.

- **Why it broke:** yesterday's example paired WeChat ¥680 with 徐璐's 月卡 order. That only worked on 12-22, by chance.
  - The payment is dated "3 days ago", so its date moves every day.
  - 徐璐's order is a 待激活 pass purchase, so its date stays fixed. That keeps her "已等" days growing by one a day.
  - Today they no longer fall on the same day.
- **How rare a match is:** run over 80 days, 自动匹配 matched nothing on 67 of them. On the other 14 it matched a different, coincidental order.
- **The fix:**
  - The newest payment (WeChat ¥1,200, 4200002234567890, two days ago) now starts as **未匹配**, like a statement just imported.
  - 自动匹配 always pairs it with 林晓's 10 节课时包 order, because both are dated from today.
  - A new test checks this on 31 days spread over three months. On every one of those days it also checks that no order ends up with two payments.
- **Counts in 对账管理:** 已匹配 / 未匹配 / 金额不符 go from 7 / 6 / 2 to **6 / 7 / 2**. After 自动匹配 they read 7 / 6 / 2.
- **Bell and 数据报表:** they show **9 笔渠道流水待对账** instead of 8.
- 林晓's 10 节课时包 now reads 未对账 until 自动匹配 runs. 王蕾's 月卡 is the 已对账 example.

On some days the WeChat ¥680 payment (4200002234567895) can also match a generated 月卡 order sold that day. That's the rule working as agreed: same amount, channel and day, and the order had no payment.

## Note: why most orders are 未对账

32 of the 40 paid orders have no payment in the sample statement, which holds only 15 payments. A real studio's WeChat statement would have one payment for each WeChat order. The filter makes that visible.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 219 tests pass. One is new: 自动匹配 on 31 days. Two were updated for the new counts and the 已对账 example.
- **订单管理, in the browser at 1440 px and 390 px:**
  - the filter read 32 / 2 / 6 / 2 and the column agreed on all 42 rows;
  - 金额不符 listed 孙菲 and 吴桐;
  - 未对账 + "林晓" listed her three paid orders;
  - after 自动匹配 the filter read 31 / 2 / 7 / 2;
  - no sideways scroll at 390 px, and no console errors.
- **对账管理, in the browser at 1440 px:**
  - the page read 6 / 7 / 2 and the bell 9;
  - 自动匹配 matched 4200002234567890 to ORD-20261221-0001 (林晓);
  - 手动匹配 still greys out taken orders and warns about channel and day.
