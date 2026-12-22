# Yoga Admin Demo — dialog backdrops fade out again (2026-12-22)

Opening the timetable-export dialog (排课 → 导出课程表) or the sign-out dialog (退出登录) made React warn in the console: "Function components cannot be given refs", pointing at `DialogOverlay` and `AlertDialogOverlay`.

## Why it happened

The shared dialog components in `components/ui/` are written for React 19, where a component receives a ref like any other prop. The demo runs React 18, where a component has to forward it explicitly.

Radix hands each overlay a ref so it can watch the closing animation. Without it, the dark backdrop vanished the moment a dialog closed instead of fading out.

## What changed

`DialogOverlay` (`ui/dialog.tsx`) and `AlertDialogOverlay` (`ui/alert-dialog.tsx`) now forward the ref with `React.forwardRef`. Nothing else in them changed.

The app's other uses of the shared components were checked:

- The date and time pickers wrap plain `<button>`s, which take a ref.
- The popover content is a Radix element itself.

## Checks

- Typecheck is clean apart from the known old warnings. All 200 tests pass. Build succeeds.
- **Before:** in the browser, both backdrops were already gone on the first sample after closing (sign-out by 取消, export by Escape), and both warnings appeared.
- **After:**
  - each backdrop stays marked "closed" for about 150–200 ms while it fades, then is removed;
  - no warnings;
  - no backdrop is left behind.
- The timetable export still downloads the picture, and signing out and back in still works and is logged, at 1440 px and 390 px. No console errors.
