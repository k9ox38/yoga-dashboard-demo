# Yoga Admin Demo

Public **frontend-only** clickable prototype for Yoga Admin Demo UI demos.

- **Demo data only** — member names, masked phones, packages, and orders are fictional mock seed data, not a live studio database.
- No backend, no authentication against real systems, no API keys.
- Built with React + Vite + Tailwind.

## Live demo

After GitHub Pages is enabled: https://k9ox38.github.io/yoga-dashboard-demo/

## Demo sign-in

The admin pages sit behind a demo login page. Use **admin** / **demo1234** (the login page shows them and can fill them in).
The check runs in the browser only — there is no server, and it protects nothing. The session lasts for the browser tab,
or 7 days with “7 天内自动登录”. Sign out from the icon next to the profile at the bottom of the sidebar, or from 管理员资料.

## Local development

```bash
pnpm install
pnpm exec vite --config vite.config.ts
```

## Build

```bash
pnpm install
pnpm exec vite build --config vite.config.ts
pnpm test
```

## Browser checks

`e2e/` holds Playwright checks that use the app the way staff do: booking, 签到, cards, orders, 对账, settings, the reports, and every page at phone width (390px) and desktop width (1440px). Each test starts the browser clock at 16:00 today, so the results don't depend on when you run them.

```bash
pnpm e2e        # against the dev server (started on port 5199 for the run, or reused)
pnpm e2e:live   # against the published site
pnpm e2e e2e/reports.e2e.ts   # one file
```

The first time on a new machine, install the browser with `pnpm exec playwright install chromium`. A failed test keeps a trace in `test-results/`; open it with `pnpm exec playwright show-trace <path>`.

- `audit-log` — each kind of action leaves one clear 审计日志 entry.
- `reports` — 经营总览, 营收与财务, 课程与排课, 教练绩效 and 概览 agree, and move by what an action should (预收余额 by exactly 现金 − 消课).
- `rules` — 预约截止时间, 取消窗口 (迟取消), 私教扣课时机 (预约即扣) and 积分规则 take effect.
- `settings` — 设置 and 个人资料 save, check what is typed, and log each change.
- `orders` — 线下录入 amounts and order numbers, and 对账's 恢复演示数据.
- `coaches` — 停用 waits for upcoming classes, renaming keeps the classes, the coach page's upcoming list.
- `members` — 违约 counts and 权益处理.
- `layout`, `phone-cards` — every screen at both widths fits; on a phone the tables are cards.

These aren't run by the deploy workflow; run them before pushing a change that touches the app's behaviour.

## License / attributions

See `ATTRIBUTIONS.md` (shadcn/ui MIT; Unsplash photos where applicable).
