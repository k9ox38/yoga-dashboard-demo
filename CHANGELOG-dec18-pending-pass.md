# Yoga Admin Demo — a 待激活 pass starts at the first class (2026-12-18)

Four members have a 月卡 that was bought but hasn't started: 陈悦, 张敏, 高悦 and 曹琳. The member list says such a pass starts "首次上课后起算". But the booking rule only took 有效 or 即将到期 passes, and nothing ever started one, so these members couldn't book with the pass they had paid for. Now a 待激活 pass pays for 小班课 bookings, and the member's first check-in starts it.

## The rule

- **Booking.** A 待激活 pass pays for a 小班课 like a running one: 月卡权益, at most 1 class a day.
  - It can't pay if it is frozen or refunded.
  - The booking forms add a note: "月卡待激活：签到后从上课当天起算，有效 30 天".
- **Starting.** The pass starts on the date of the first 月卡权益 class the member is checked in to after buying it. It runs for the pass's validDays: a 月卡 checked in on 2026-12-18 runs to 2027-01-17, the same span as a pass that starts when bought.
- **Undoing.** The start date is worked out from the bookings after every status change:
  - 撤销签到 of that first class puts the pass back to 待激活;
  - if the member has been checked in to a later class, the start moves to that class instead.
- **What doesn't start it:** booking, 缺席, cancelling, or a class paid from a pack.
- **Which pass.** Only the member's current pass is started this way. A pass started when it was bought, or an older pass left waiting behind a newer one, isn't changed.
- **Code.** The seeded 待激活 passes carry a new card flag, `startsOnFirstClass`. The rule lives in `withPassActivation` in `lib/memberCards.ts`, which the store calls on every booking status change.
- **Member history.** It records "首次签到，月卡激活：自 … 起，有效期至 …", "月卡起算日改为 …" or "撤销首次签到，月卡恢复待激活".

## Money

- **预收余额** counts a 待激活 pass at its full price. It stays the same on the day the pass starts.
- **Revenue.** From the next day the pass earns 1/30 of its price each day, as a pass started at purchase does.

## Where it shows

The local test booked 陈悦 into today's 18:30 深度放松, checked her in, then undid it from the 排课 roster:

| | Before | Checked in | After 撤销签到 |
|---|---|---|---|
| 会员 page: 待激活月卡 | 4 | 3 | 4 |
| 陈悦 月卡状态 | 待激活 · 首次上课后起算 | 有效 · 到期 2027-01-17 | 待激活 · 首次上课后起算 |
| Member page, 小班课月卡 | 首次上课后起算 · 签到后从上课当天起算 | 至 2027-01-17 · 首次上课 2026-12-18 起算 | as before |

- **The 签到 notice** reads "签到成功，月卡已激活，有效期至 2027-01-17。"
- **The member page's pass card** used to read "暂无有效月卡 · 办理后立即生效" for a 待激活 pass. It now says when the pass will start, or when it did.

## Checks

- Typecheck is clean apart from the known old warnings.
- 146 tests pass. The 8 new tests cover:
  - a waiting pass pays for one 小班课 a day, with the note;
  - a frozen or refunded one can't pay;
  - 签到 starts it for 30 days, and 撤销签到 puts it back;
  - booking, 缺席, cancelling, a 扣次 class or another member's class don't start it;
  - the start moves to the next class when the first is undone, and a class before purchase doesn't count;
  - a pass started at purchase is left alone;
  - a pass left behind a newer one isn't started;
  - 预收余额 and daily revenue around the start day.
- The build succeeds.
- In the browser, the table above was produced against the local build. There were no console errors.
