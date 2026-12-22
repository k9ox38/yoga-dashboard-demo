# Yoga Admin Demo — numbers agree across pages, part 2 (2026-12-22)

The last two items from the cross-page check: a pass's dates against its revenue, and 用户卡包 missing class packs.

## 1. A pass runs validDays days, counting its first (rule A)

**Before:** a 月卡 bought on 12-22 showed 有效期至 01-21. That's 31 days it could be used, but its revenue was spread over 30, starting the day after. So nothing was recognised on the day a pass began, and passes started today were missing from 今日消课确认.

**Now:** a 月卡 bought or started on 12-22 runs to **01-20**: 30 days, counting the first. A 季卡 runs 90. Its revenue is spread over the same 30 days, 1/30 a day, starting on the first day.

- **Where the date is set:**
  - buying a card (`grantCard`);
  - a 待激活 pass starting at its first 签到;
  - class packs that have a validity period.
- **Renewals:** a renewal still adds a full term after the current pass's last day.
- **Revenue:** it already used this 30-day window, so it didn't change.

**The sample data:**

- **王蕾's 月卡** had 40 days left, more than one 月卡 can hold. It is now two cards:
  - her current 月卡, ending in 10 days;
  - the renewal her 12-18 order (o02) bought, running the 30 days after. It's dated 12-18 to match that order.
  - Her end date stays 2027-01-31.
- **蒋雯's 月卡** had 30 days left, one day more than a 月卡 can hold under rule A. It now ends a day earlier: 2027-01-20 instead of 01-21.

**What changes on the pages:**

- **营收与财务:**
  - 今日消课确认 counts **12** passes, ¥264, instead of 10 (¥219): 王蕾 and 蒋雯 now count.
  - A pass that starts today counts the same day. After 陈悦's first 签到 and 陆雪 buying a 月卡 it read 14 passes (¥309).
- **预收余额:** ¥50,240 → **¥50,489**, the ¥249 left on 王蕾's current term. 月卡 / 季卡 now counts cards, not members: **17 张**, since 王蕾 holds two. The same goes for 经营总览's 有效小班卡.
- **New passes:** 陈悦's first 签到 now says "月卡已激活，有效期至 2027-01-20", and a 月卡 bought today shows 至 2027-01-20.

## 2. 用户卡包 shows 小班课时包

套餐管理 → 用户卡包 had columns only for 月卡 / 季卡 and 私教课时, so a member holding only a class pack looked empty. 赵清, for example, has a 20 节课时包 with 9 classes left but read "— —".

A **小班课时包** column now lists each class pack the member holds, newest first, with its status and classes left (and any held for bookings). A refunded pack isn't listed. For example, 苏晴 shows her 5 节体验包 (4 left) and 20 节课时包 (17 left).

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 206 tests pass, 4 of them new. They cover:
  - a 月卡 bought today is usable and earns on the same 30 days;
  - a renewal adds 30 days after the last day;
  - every running pass earns today and no card runs longer than its term;
  - refunding 王蕾's renewal hands back to her current 月卡.
- The test that refunding a member's only 月卡 leaves no pass now uses a member with one 月卡, since 王蕾 has two.
- Existing tests were updated to rule A's dates. One of them said a pass "earns from the next day", the behaviour changed here.
- In the browser at 1600 px and 390 px:
  - 陈悦's first 签到 and 陆雪's new 月卡 both end 2027-01-20, and the 用户卡包 rows show class packs;
  - 王蕾's 卡包详情 lists both 月卡;
  - today's passes went 12 → 14 after those two;
  - no console errors.
- 概览 and the report tabs were compared word by word with the live site: the only differences are those listed above.
