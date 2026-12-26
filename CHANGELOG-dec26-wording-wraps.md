# Yoga Admin Demo — wording that matches the rules, and no lone characters on a wrapped line (2026-12-26)

The second phone-width check turned up two out-of-date labels and a few lines of text that left a single character on their last line.

## What changed

**指标口径 says cards are valued at what was paid.** On 经营总览 and 营收与财务, the definitions still said 消课 is earned at "售价 ÷ 节数 / 有效天数". Since 12-25, cards are valued at their order's 实付. They now read:
- **消课确认收入:** 按卡的实付金额确认（无订单的卡按售价）：月卡/季卡逐日（÷ 有效天数），私教与课时包按签到（÷ 节数）. 营收与财务 keeps its note about 预约即扣 no-shows.
- **预收余额:** 私教与课时包未上课节数（可用 + 预约冻结）× 每节实付价，加上有效月卡/季卡今天之后的天数 × 每天实付价.

**设置 → 首页内容** now says the interval is the same setting as 通知管理's 「切换间隔」, the name that page uses, instead of 「轮播间隔」.

**Wrapped text no longer leaves one character alone:**
- **概览's tile title** wraps as "近 30 天 / 到访会员", not "近 30 天到访会 / 员".
- **The coach page's stat** wraps as "未来 7 天 / 课程数", not "未来 7 天课程 / 数".
- **Everywhere else**, the app now uses the browser's `text-wrap: pretty`, which avoids a one-character last line. That fixed:
  - 概览's 营收趋势 subtitle ("…浅色为示 / 例");
  - the coach bios on 教练;
  - two 审计日志 entries ending "…已取 / 消";
  - the 退出登录 dialog's text.

## Checks

- Typecheck is clean, including `e2e/`, apart from the known old warnings. 285 unit tests pass and the build succeeds.
- **The browser suite gained three checks:**
  - The layout test now also fails on any paragraph whose last line is a single character, on every screen at both widths. Run against the live site (old code), it flagged exactly the cases above, and none remain locally.
  - The reports test checks the new 指标口径 wording on both tabs.
  - The settings test checks "「切换间隔」".
- **The coach rename test was tightened.** It failed once under heavy load because it typed before the editor showed the current name. It now waits for the current name, and passed 9 of 9 repeats.
- **`pnpm e2e`:** 31 passed.
- **In the browser at 390 px,** the two labels show as "近 30 天 / 到访会员" and "未来 7 天 / 课程数".
