# Yoga Admin Demo — a coach with upcoming classes can't be 停用 (2026-12-24)

The courses, coaches and scheduling consistency check found that 停用 a coach left their upcoming classes on 排课 and bookable, while the coach figures dropped them. After 停用 谭美, 教练's 本周授课节数 went from 7 to 6 and her row left 教练绩效, although her 深度放松 that evening was still scheduled. The confirmation already said "停用前需先处理待上课场次", but nothing enforced it.

## What changed

**停用 waits until the coach has no classes that haven't started.** The 停用教练 confirmation on the coach's page:
- lists those classes, soonest first, with how many are booked: "谭美还有 2 节未开始的排课，停用前请先改派给其他教练或取消：12-24 18:30 · 深度放松 已约 5 · 改派 ›".
- **改派 ›** opens that class in the editor, where the coach can be changed (or the class cancelled).
- **去排课** opens 排课 instead.
- Once nothing is left, it reads "已无待上课场次；停用后不在小程序展示，历史授课与预约记录保留" and **确认停用** appears.

**The same rule holds everywhere else a coach can be switched off:**
- **编辑资料 → 状态 → 禁用:** says "还有 2 节未开始的排课，请先在排课中改派或取消，再停用", and saving is refused.
- **删除教练:** refused for the same reason, so no class is left with a coach who no longer exists.
- **The store enforces it too**, whichever way the change comes in.

Classes that have already started don't hold a coach up. 启用 is never blocked.

The rule is `coachUpcomingClasses` in `lib/liveClasses.ts`.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 262 tests pass, one of them new: a coach's upcoming classes are exactly those not yet started, soonest first. A class that started this morning no longer counts.
- In the browser at 1440 px and 390 px:
  - **谭美:** 停用 was blocked, listing 深度放松 (12-24 18:30, 5 booked) and 产前产后 (12-26 10:00, 2 booked). Reassigning each to 陈丽 from the list cleared it, and 确认停用 set her to 禁用.
  - **拉吉:** blocked by tomorrow's 进阶强化.
  - **吴安雅:** in 编辑资料, choosing 禁用 showed the reason and saving left her 启用. 删除教练 was refused with the reason.
  - No console errors.

Noticed while here: classes refer to their coach by name, and renaming a coach in 编辑资料 doesn't update their classes.
