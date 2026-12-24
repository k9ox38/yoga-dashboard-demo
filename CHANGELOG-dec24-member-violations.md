# Yoga Admin Demo — 违约 counts on the member page and in 会员管理 (2026-12-24)

The previous round recorded each 迟取消 and charged 缺席 on its booking, but nothing added them up. So staff couldn't see who keeps cancelling late or not turning up.

## What changed

A member's **违约** are their bookings cancelled inside 取消窗口 (迟取消) plus their bookings marked 缺席. An ordinary cancel doesn't count. Neither does a 迟取消 that was later restored with 恢复预约.

**会员管理:**
- **A tag next to the name,** such as **违约 2**. Hovering shows "迟取消 1 · 缺席 1".
- **A new quick filter, 有违约记录,** lists only members with 违约, most first.

**The member page:**
- **Under the name and phone, a summary:** "违约 2 次：迟取消 1 · 缺席 1 ›". Clicking it opens 预约记录 showing just those bookings. A member with none shows "无违约记录".
- **预约记录's status filter** gains "违约：迟取消与缺席（2）".
- **Bookings carry the same tags** as 预约管理: 迟取消, and 已扣次 for a 缺席 charged under 预约即扣. 查看 says, for example, "（迟取消：开课前 7 小时 40 分钟取消，记违约）".

The counts come from the bookings (`memberViolations` in `lib/studioRules.ts`), the same records 预约管理 and 操作记录 use. 吴桐's sample 缺席 today shows as 违约 1 from the start.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 281 tests pass, one of them new: 违约 counts a member's 迟取消 and 缺席, and not an ordinary cancel, a restored 迟取消, a 签到 or another member's bookings.
- In the browser at 1440 px and 390 px:
  - **Fresh:** only 吴桐 had a tag (违约 1).
  - **After the 迟取消 and 缺席:** with a 12-hour 取消窗口, I cancelled 林晓's 06:30 class tomorrow and marked his 私教 today 缺席. 有违约记录 then listed 林晓 违约 2 above 吴桐 违约 1, and the tag's hover text read "迟取消 1 · 缺席 1".
  - **林晓's page** showed the summary. Clicking it listed exactly those two bookings with their tags.
  - **周宁's page** said 无违约记录.
  - No console errors.
