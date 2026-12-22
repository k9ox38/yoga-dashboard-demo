# Yoga Admin Demo — 管理员资料's 最近登录 matches 审计日志 (2026-12-22)

管理员资料's 最近登录 showed this session's sign-in and two made-up earlier ones (yesterday 19:54 and two days ago 09:03, with devices). 审计日志's sample entries had different times (yesterday 08:55 and six days ago 08:50). Neither page knew about the other.

## What changed

- **One source:** 最近登录 now lists the same successful sign-ins as 审计日志 (`recentSignIns`), newest first, at most five.
  - This session's sign-in reads "本设备 · 本次登录".
  - Earlier ones show their recorded IP.
  - Failed sign-ins and sign-outs aren't listed.
- **After a reload:** the app's data starts afresh when the page reloads, but the login session doesn't. The sign-in that started the session is now restored into the audit records, so both pages still show it.
- **Going straight to /logout** signs out as before, and now also logs "管理员退出登录".
  - It's logged only when there was a session to end.
  - So signing out with 退出登录 (which already logs it, then opens /logout) still logs it once.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 208 tests pass, 2 of them new:
  - 最近登录 takes successful sign-ins only, newest first, at most five;
  - the sample history has sign-ins to show.
- In the browser at 1440 px and 390 px:
  - after signing in, 最近登录 and 审计日志 both listed today's sign-in plus 12-21 08:55 and 12-16 08:50;
  - after a reload both still did;
  - opening /logout and signing in again added one 退出登录 and a second sign-in to both;
  - no console errors.
