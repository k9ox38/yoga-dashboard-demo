# Yoga Admin Demo — 线下录入 orders add up: 原价 − 积分抵扣 = 实付 (2026-12-24)

线下录入 set an order's 原价 to whatever 实付金额 was typed in, and didn't link 积分抵扣 to either. So a ¥680 月卡 with a ¥30 积分抵扣 showed 原价 ¥680 · 积分抵扣 −¥30 · 实付 ¥680. Every other order already has 实付 = 原价 − 积分抵扣.

## What changed

**原价 is the package price.** 实付金额 is filled in as 原价 − 积分抵扣, and recalculated when the package or the 抵扣 changes. 积分抵扣 now comes before 实付 in the form.

**实付 can be lowered** for a discount agreed at the desk, but not raised. The difference shows as **其他优惠**:
- **In the form:** a line under the amounts, for example "原价 ¥680 − 积分抵扣 ¥30 − 其他优惠 ¥50 = 实付 ¥600".
- **In the order details:** 原价 ¥680, 积分抵扣 −¥30（3,000 积分）, 其他优惠 −¥50, 实付金额 ¥600, 获得积分 6,000 分.

**The form checks the amounts:**
- "积分抵扣需小于原价 ¥680"
- "请输入不小于 0 的整数金额"
- "实付金额不能高于 ¥650（原价 − 积分抵扣）"
- "实付金额需大于 0"

Points are still earned on 实付, and 积分抵扣 still shows the points it takes.

The rule is `offlineAmounts` in `lib/demoCommerce.ts`, and `otherDiscount` gives what an order's 原价 − 积分抵扣 − 实付 leaves. Sample orders have no 其他优惠, so their details are unchanged. For example, 王蕾's reads 原价 ¥680 · 积分抵扣 −¥50 · 实付 ¥630.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 280 tests pass, 2 of them new: the amounts, each error, a lowered 实付 giving 其他优惠, and no sample order having any 其他优惠.
- In the browser at 1440 px and 390 px:
  - **月卡:** started at 实付 680. A 抵扣 of 30 made it 650. Switching to 季卡 made it 1,770.
  - **Refused:** 实付 700 and a 抵扣 of 680, each with its message.
  - **Saved:** 实付 600 saved with 其他优惠 ¥50 in the details.
  - **A sample order** was unchanged.
  - No console errors.
