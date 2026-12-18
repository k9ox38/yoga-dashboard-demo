# Yoga Admin Demo — booking group classes with a 课时包 (2026-12-18)

Before this change, a 小班课 could only be booked with a valid 月卡 or 季卡. A member who had bought a group class pack (5 节体验包, 10 节课时包, 20 节课时包) could not use it. In the demo data, 周宁, 赵清, 张敏 and 钱雅 own one but have no valid pass. Now a group class pack pays for a 小班课 the same way a private pack pays for a 私教 session.

## The rule

- **A pass comes first.** A valid 月卡 / 季卡 pays for the class (月卡权益), up to its daily limit of one 小班课 a day. The member page already stated this limit ("月卡每天最多一节小班课"), but nothing enforced it until now.
  - A cancelled booking does not use up the day. A booking marked 缺席 does.
- **Otherwise a class pack pays.** One class comes out of the member's 小班课 课时包 (扣次 1 次).
  - If the member has several packs, the one that expires first is used, then the oldest.
  - A pack that is refunded, frozen, expired or used up is skipped.
- **Otherwise the member can't book.** The reason is "无有效月卡或课时包". If the pass is valid but already used that day, the reason is "月卡当天已约 1 节小班课".
- **Private sessions are unchanged.**

## A pack booking's lifecycle

Same as a private session:

| Action | 可用 | 预约冻结 |
|---|---|---|
| Book | −1 | +1 |
| 签到 | — | −1, and the class is recognised as 消课 (pack price ÷ classes, such as ¥120 for a 10 节课时包) |
| 取消 / 缺席 | +1 | −1 |

补签到 after 缺席 charges the class, the same as 签到.

The pack keeps its own count. The member's private 可用 / 预约冻结 are not touched.

## Where it shows

- **Booking forms** (预约管理 代学员预约, the member page's 代约课程, the 排课 roster's 代学员预约): "本次预约将使用" names the pack and what is left, such as "扣次 1 次 · 10 节课时包（剩余 8 次）".
  - When a pass holder's second class of the day comes from a pack, a line explains why: "月卡当天已约 1 节小班课（每天最多 1 节），本节从课时包扣次".
  - The roster's 预约资格 list shows the same. Its old "当天尚未预约小班课" line was always ticked. It now appears only for 月卡 bookings, where the limit is actually checked.
- **The member page:** the 小班课月卡 card lists the member's 小班课时包 with 可用 and 冻结 counts.
  - The 预约记录 tab shows which pack a booking uses ("扣次 1 次 · 10 节课时包").
- **预约管理:** the 权益处理 column names the pack under 扣次 1 次. So does the booking's detail.
- **排课 roster:** each booking shows what it uses (月卡权益 or 扣次 · 10 节课时包) instead of the member's pass status.
- **The 购卡记录 tab and the order drawer's card balance:** they add "预约冻结 N 次" when classes are held.

## 预收余额 now includes class packs

Unused class-pack classes were missing from 预收余额, although 消课 already recognised a pack class at 签到. Now:

- 预收余额 counts each pack's unused classes (可用 + 预约冻结) at the pack's price per class. In the demo data, this adds 58 classes, ¥6,744 (¥41,856 → ¥48,600).
- The 预收余额 card has a third line, "小班课时包剩余 N 节", and a third bar segment.
- The 余额最多的会员 list shows "课时包剩 N 节".
- The 小班课 filter's 预收余额 includes packs.
- The CSV has 课时包 columns.
- The 收入构成 note and both 预收余额 definitions mention 课时包.
- Booking a pack class leaves 预收余额 unchanged. 签到 moves exactly one class's value out of it and into 今日消课 ("课时包签到 1 节").

## Checks

- Typecheck is clean apart from the known old warnings.
- 127 tests pass. New tests cover:
  - booking from a pack with no pass;
  - the pass's one-a-day limit and the fallback to a pack;
  - no pass and no pack;
  - a pack booking's hold, 签到, cancel and 缺席, with 预收余额 and 消课 agreeing.
- The build succeeds.
- In the browser, at 16:11:
  - 周宁's member page listed "10 节课时包 · 可用 8 次". Booking tonight's 18:30 深度放松 changed it to "可用 7 次 · 冻结 1 次", and 预收余额 stayed ¥48,600.
  - 林晓: tonight's class offered her 10 节课时包 with the one-a-day note; tomorrow's class offered 月卡权益.
  - 吴桐 was refused with "月卡当天已约 1 节小班课". 许晨 was refused with "无有效月卡或课时包".
  - 赵清 was booked into this morning's 09:30 from her 20 节课时包 and checked in. The notice said "已扣 1 次，确认消课收入 ¥110". 预收余额 fell to ¥48,490, and 今日消课 showed "课时包签到 1 节 ¥110".
  - The 排课 roster showed "扣次 · 10 节课时包".
  - At phone width, nothing ran past the screen edge.
  - There were no console errors.
