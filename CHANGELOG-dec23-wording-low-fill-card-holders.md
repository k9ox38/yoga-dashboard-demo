# Yoga Admin Demo — 偏低 wording and 持卡会员 (2026-12-23)

The last two findings from the consistency check of members, classes and bookings were both about wording.

## What changed

**The bell's 偏低 line says what the rule does**
- **Before:** the bell said "低于本周平均预约率的 3/4", but the rule uses the **next 7 days'** average, as 课程与排课 said. Neither mentioned the 60% cap: when the coming days are very full, a class counts as 偏低 below 60% rather than below 3/4 of the average.
- **Now both read the same,** from one shared function (`lowFillRule` in `lib/reportMetrics.ts`):
  - bell: "「产前产后」预约偏低 · 12-25 10:00 · 2/12，预约率低于 18%（未来 7 天平均 24% 的 3/4，最高 60%）"
  - 课程与排课: "偏低：尚未开课、预约率低于 18%（未来 7 天平均 24% 的 3/4，最高 60%）"

**概览's "活跃会员" is now "持卡会员"**
- The tile (22 · 小班课 19 · 私教 18) counts members holding a valid card. That's what 数据报表 calls "22 位持有效卡包".
- "活跃" read like members who actually come, which is the separate 近 30 天到访会员 (13).

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 245 tests pass, with new assertions:
  - the shared wording, normal and capped at 60%;
  - the bell's 偏低 line uses it.
- In the browser at 1440 px and 390 px: the bell and 课程与排课 showed the identical rule text, and 概览 showed 持卡会员 22. The bell line wraps cleanly at 390 px. No console errors.
