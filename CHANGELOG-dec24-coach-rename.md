# Yoga Admin Demo — renaming a coach keeps their classes (2026-12-24)

Classes name their coach. Renaming a coach in 编辑资料 changed only the coach record, so their classes kept the old name. The classes then:
- dropped off the coach's page;
- dropped out of 教练's counts and 教练绩效;
- listed a coach who no longer existed in 预约管理.

数据报表's sample 私教 history was also keyed by name, so it would have stayed under the old name too.

## What changed

- **A rename carries the coach's classes with it.** Every class that named the old name now names the new one, so 排课, 预约管理, the coach's page, 教练 and 教练绩效 all follow.
- **数据报表 keeps the coach's history.** The sample 私教 history is tied to the coach's record, not their name, so the renamed coach keeps it. Renaming 吴安雅 to 吴老师 leaves 教练绩效 at the same 46 节 (34 小班 + 12 私教) and 633 出勤, now under 吴老师.
- **No two coaches can share a name,** since classes find their coach by name. Saving a name another coach has is refused: "已有同名教练，请用其他姓名区分".
- **审计日志** says how many classes moved: "编辑教练资料「吴老师」，其 N 节排课已改为新姓名".

The store's coach save (`submitInstructor`) does the rename. `sampleCoachName` in `lib/reportSamples.ts` maps the sample coaches to their current names. The sample numbers themselves are unchanged.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 263 tests pass, one of them new: renaming a coach gives the same 教练绩效 rows (classes, 小班, 私教, 出勤) under the new name, and none under the old.
- In the browser at 1440 px and 390 px, renaming 吴安雅 to 吴老师:
  - **排课, 教练 and 教练绩效:** the same figures, now under 吴老师 (本周 3 节, 11 学员人次; last month 46 / 34 / 12 / 633; next 7 days 4 节 · 10/42). Nothing was left under 吴安雅.
  - **Her page** still showed her next class (晨间流动 today).
  - **预约管理** showed 吴老师 on 林晓's 晨间流动 booking.
  - **审计日志** had the entry.
  - **Renaming 陈丽 to 吴老师** was refused with the duplicate-name message.
  - No console errors.
