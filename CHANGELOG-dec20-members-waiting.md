# Yoga Admin Demo — waiting passes on the members page (2026-12-20)

The members page could already filter 待激活 passes, with the 月卡待激活 chip and the 月卡状态 dropdown. But each row only said "首次上课后起算", so staff had to open 数据报表 to see who had waited longest. The members page now shows the same follow-up details.

## 会员管理 → 会员列表

- **月卡状态 column:** a 待激活 pass now shows two lines next to the status:
  - **已等 N 天** since the purchase, in amber from 7 days (or 今天购买);
  - **首课 12月21日 06:30** when a first class is booked with the pass, in green, or **未约首课**.
  - A frozen 待激活 pass isn't waiting, so it keeps "首次上课后起算" with its 已冻结 tag, as before.
- **Sorting:** with the 月卡待激活 chip, or 月卡状态 set to 待激活, the list goes longest wait first. The header says so: "共 4 位会员 · 按已等天数排序". Other filters keep the usual order.
- **Same numbers as the reports:** the wait, the first class and the order come from the same calculation as 数据报表's 已购卡未上课 list. So the two pages always agree, check-ins and new bookings included.

## 数据报表 → 会员与留存

- In the 已购卡未上课 list, **在会员页查看全部** now opens the members page with the 月卡待激活 chip already on. Before, it opened the unfiltered list.
- The 流失风险会员 list's link still opens the unfiltered list.

## Result (on 2026-12-20)

With 月卡待激活 on: 高悦 已等 23 天, 陈悦 20, 曹琳 6, 张敏 5, all 未约首课. After booking 高悦 into 12月21日 06:30 进阶强化, her row shows 首课 12月21日 06:30.

## Checks

- Typecheck is clean apart from the known old warnings.
- 152 tests pass, including a new one for the first-class label.
- Build succeeds.
- In the browser at 1440 px and 390 px:
  - the chip, the dropdown and the reports link all give the sorted list;
  - the 流失风险 link gives the plain list;
  - the reports list is unchanged;
  - no console errors.
