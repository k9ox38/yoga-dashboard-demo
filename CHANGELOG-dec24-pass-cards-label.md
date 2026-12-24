# Yoga Admin Demo — 预收余额 says what its 月卡 / 季卡 count includes (2026-12-24)

The card and package consistency check found that 经营总览's 预收余额 line read "有效小班卡 17 张", while 会员管理 read "有效月卡 12" and 今日消课 "月卡 / 季卡 12 张按天确认".

The 17 is right for 预收余额, but "有效" wasn't. It also counts:
- the 4 cards bought but not activated yet (待激活);
- 王蕾's renewal, bought ahead to start when her current pass ends (续期).

Both are money already received for days not yet used.

## What changed

- **经营总览:** "有效小班卡 17 张" → "**月卡 / 季卡 17 张（含待激活 4 · 续期 1）**".
- **营收与财务 → 预收余额构成:** "月卡 / 季卡 17 张未用天数" now has the same note, "含待激活 4 · 续期 1", on a line of its own so it reads cleanly on a phone.
- **The counts follow the cards.** A renewal is any valid pass card whose term starts after today. When there is nothing pending or bought ahead, no note is shown.
  - Selling 赵清 her first 月卡: 18 张（含待激活 4 · 续期 1）, with 有效月卡 13.
  - Selling 林晓 a 月卡 while her current one runs: 19 张（含待激活 4 · 续期 2）, with 有效月卡 still 13.

The counts come from `prepaidBalance` (`pendingPasses`, `renewalPasses`) and the wording from `passCardsNote`, both in `lib/reportMetrics.ts`.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 256 tests pass, 2 of them new:
  - the count splits into passes in effect today (the same number as 会员管理's 有效月卡), 待激活 cards and 续期 terms;
  - the note's wording, including no note when there is nothing extra.
- In the browser at 1440 px and 390 px: 17 = 12 + 4 + 1 at the start, then 18 and 19 after the two sales as above, on both 经营总览 and 营收与财务. No console errors.
