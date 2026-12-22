# Yoga Admin Demo — 偏低 marks only the classes that stand out (2026-12-22)

In 数据报表 → 课程与排课 → 未来 7 天排课, a group class was marked 偏低 when under 60% full. Since every seat got a name (2026-12-21), the week averages 24%, so all seven classes carried the mark and it no longer pointed at anything. Classes that had already started were marked too, though nothing could be done about them.

## The new rule

A class is 偏低 when it:

- is a public group class that hasn't started yet and isn't full;
- is booked under **three quarters of the next 7 days' booking rate**, the same 未来 7 天预约率 shown at the top of the tab;
- and is under 60% full. A class at 60% or more is never 偏低, however full the rest of the week is.

## What it picks

| Week | 偏低 |
|---|---|
| Now (average 24%, so under 18%) | 产前产后 2/12 |
| The earlier, fuller seat counts (average 80%, so under 60%) | 进阶强化 9/16 and 产前产后 6/12, the same as the old rule |
| Now, after 2 more people book 产前产后 | none |

A note under the list says what the mark means with this week's numbers: "偏低：尚未开课、预约率低于未来 7 天平均 24% 的 3/4（即低于 18%）". 指标说明 lists the rule too.

## Unchanged

- The 预约率 alert in 经营总览 still names the emptiest class.
- The 偏低 mark in the course table still uses each course's past average and a 50% limit.

## Also fixed

A test from the 审计日志 round had "2026-12-22" written in as a pass's new start date. On 2026-12-22 that was no change, so the test failed. It now uses dates relative to today.

## Checks

- Typecheck is clean apart from the known old warnings.
- 194 tests pass, 4 of them new:
  - the sample week flags only 产前产后, before and after today's classes;
  - the earlier, fuller counts flag what the 60% rule did;
  - a class that catches up loses the mark;
  - started, full, hidden, private and 60%-or-more classes are never flagged.
- Build succeeds.
- In the browser at 1440 px and 390 px:
  - at 13:17, only 产前产后 2/12 was marked, with the note showing 24% and 18%;
  - after 林晓 and 孙菲 booked it, no class was marked;
  - no console errors.
- The live site before this change marked all seven.
