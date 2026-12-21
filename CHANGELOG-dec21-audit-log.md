# Yoga Admin Demo — 审计日志 records real actions (2026-12-21)

审计日志 showed 23 prepared sample entries, and nothing staff did in the demo ever appeared there. It now records what is done.

## Where the rows come from

- **Everything done to a member** comes from that member's 操作记录, so the two pages always agree. This covers bookings, check-ins, cancellations, 缺席, purchases, refunds, order steps, card freezes and extensions, session adjustments, pass activation, profile edits and reminders from 数据报表.
  - Each kind of line is filed under an action and object type, e.g. 签到 → 更新 · 预约, 退款 → 审核通过 · 订单, 冻结卡包 → 更新 · 卡包.
  - 对象 ID points at the booking, card or order it was done to, or else the member.
  - 操作人 is the signed-in admin, the member for bookings they made themselves, or 系统 for a pass starting at its first check-in. The detail window shows 操作入口 (e.g. 订单管理, 数据报表, or how a purchase was paid).
- **Changes to courses, 排课, coaches and packages** are now logged by the store as they happen, with 变更前 / 变更后 values. Before, these changes weren't recorded anywhere. They cover creating, editing and deleting, a coach being stopped or restarted, and a package going on or off sale.
- **Sample entries** remain for what the store doesn't handle: notices, logins, exports, settings, and older 排课 / coach / package history. Five were removed because member history now covers them or they contradicted it:
  - 苏晴's booking cancellation;
  - 林晓's note edit;
  - 苏晴's refund request;
  - 吴桐's refund;
  - 蒋雯's offline order.

## The page

- **本次:** actions done since the page was opened are marked 本次. "仅本次操作 N" shows only those.
- **Paging:** 20 rows a page; the full list is about 97 rows to start.
- **IDs:** rows are numbered from the oldest (LOG-0001), so a row keeps its number as new ones are added.
- **New object type:** 卡包, for card freezes, extensions, adjustments and pass activation.

## Not covered yet

Publishing or archiving a notice, signing in, and CSV exports still appear only as sample entries. Notices live inside the 通知公告 page, and logins and exports never reach the shared store. Member profile edits name the fields changed but don't record the old and new values.

## Checks

- Typecheck is clean apart from the known old warnings.
- 182 tests pass, 8 of them new. They cover:
  - every line in the sample history, and every line an action can write, has a rule (none falls through to a default);
  - lines are filed by their most specific start;
  - 操作人 and 对象 ID are right;
  - the sample entries no longer include member actions.
- Build succeeds.
- In the browser, these six actions each appeared once as 本次 with the right type, operator and object, in time order:
  - a 签到 in 预约管理;
  - a card freeze in 套餐管理;
  - a refund in 订单管理;
  - a reminder in 数据报表;
  - a package put back on sale;
  - a coach stopped.
- The package row's detail showed 已下架 → 上架中.
- 林晓's 操作记录 showed the same check-in.
- Paging (1 / 5) and the object filter work. At 390 px the table scrolls inside the page. No console errors.
