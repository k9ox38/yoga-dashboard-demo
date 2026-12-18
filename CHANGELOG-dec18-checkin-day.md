# Yoga Admin Demo — 签到 only from the class's day (2026-12-18)

Staff could press 签到 on any booking still 已预约, even a class days away. That charged the member's pack and recognised the income for a class that hadn't happened. Now 签到 is offered only from the class's own day.

## The rule

- **签到 is offered from 00:00 on the class's day.** An early arrival before the start can be checked in.
- **After the class's day, it is still offered,** so a class that was missed in the system can be recorded late.
- **A 缺席 booking can still be changed to 补签到.**
- 标记缺席 keeps its rule: only once the class has started.
- Cancelling has no time limit, as before.
- One function, `canCheckIn`, in `lib/liveClasses.ts`, next to `canMarkAbsent`.

## Where it shows

- **预约管理 table:** a future booking shows only 查看 | 取消. For example, 王蕾's 力量塑形 on 12月20日.
- **Booking drawer:** for a future booking, the 签到 button is hidden. The note reads "上课当天可签到，课程开始后可标记缺席。" A booking for later today still reads "课程开始后可标记缺席。"
- **排课 roster menu:** for a future booking, the menu offers only 取消, with the note "上课当天可签到" underneath.
  - The menu's actions are now worked out once (`rosterActions`). So "无可用操作" also appears when the time rules leave nothing to offer.
- **The note under the 预约管理 table** now reads: "管理员取消不受时间限制；上课当天可签到，课程开始后可标记缺席（不扣次），标错可补签到。"

## Checks

- Typecheck is clean apart from the known old warnings.
- 138 tests pass. The 2 new tests cover:
  - 签到 opens at the class's day, early arrivals included, and stays open afterwards;
  - a 缺席 can be 补签到, but a booking already checked in or cancelled can't be checked in again.
- The build succeeds.
- In the browser (desktop and 390 px):
  - 王蕾's booking two days away offers no 签到 in the table, drawer or roster.
  - 林晓's 07:00 class today offers 签到 / 标记缺席 / 取消.
  - 吴桐's 缺席 offers 补签到 / 取消.
  - The roster menu stays on screen at 390 px.
  - There were no console errors.
