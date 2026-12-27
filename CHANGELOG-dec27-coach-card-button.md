# Yoga Admin Demo — the coach card's name is a button (2026-12-27)

## Why

On a phone, 数据报表 → 教练绩效 shows each coach as a card, and tapping the card opens the coach's page. The card had no button inside it, though:
- **Screen readers:** someone using VoiceOver or TalkBack might not hear that the card could be opened, and might not be able to open it reliably.
- **Keyboards:** someone using a keyboard, such as an iPad with a keyboard attached, couldn't reach the card with Tab at all.

The table on wider screens didn't have this problem, because the coach's name there is a button.

## What changed

The coach's name on the card is now a button, as in the table. It looks the same as before.
- **Tab** reaches it, with a focus outline around the name, and **Enter** opens the coach's page.
- **Screen readers** announce it as a button with the coach's name.
- **Tapping** anywhere on the card still opens the coach's page.

None of the other card lists had this gap. The 订单管理 cards also open when tapped, but each already has a 详情 button.

## Checks

- Typecheck is clean, apart from the known old warnings. 285 unit tests pass and the build succeeds.
- **`pnpm e2e`:** 34 passed.
  - The phone report test now reaches the coach's name by keyboard and opens it with Enter.
  - It also checks that tapping elsewhere on the card still opens the coach.
- **The same test, run against the live site (old card),** fails because it can't find the button. So the test does catch the gap.
- **By eye at 390 px:** the name looks as before, and the focus outline shows when it's reached by Tab.
