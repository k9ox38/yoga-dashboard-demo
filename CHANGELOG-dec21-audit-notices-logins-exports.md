# Yoga Admin Demo — 审计日志 records notices, sign-ins and exports (2026-12-21)

The 2026-12-21 审计日志 round left three things out: notices, sign-ins and exports. They showed only as sample entries, because none of them went through the shared store. They do now.

## What is recorded

| Action | 操作类型 · 对象 | Example |
|---|---|---|
| New notice | 创建 · 通知 | 新增通知「元旦课程安排」 |
| Edited notice | 更新 · 通知 | 编辑通知「…」, with the changed fields before and after |
| Published notice | 发布 · 通知 | 发布通知「…」 (草稿 → 已发布) |
| Archived notice | 归档 · 通知 | 归档通知「…」 (已发布 → 已归档) |
| Banner interval | 更新 · 系统配置 | 更新首页通知条轮播间隔：4 秒 → 5 秒 |
| Sign-in | 登录 · 系统配置 | 管理员登录系统 |
| Failed sign-in | 登录 · 系统配置 | 登录失败：用户名或密码错误（用户名「admin」）, with the typed name as 操作人 and 未登录 as role |
| Sign-out | 登录 · 系统配置 | 管理员退出登录 |
| Report CSV | 导出 · 报表 (new type) | 导出数据报表「会员与留存」（2026-11-01 至 2026-11-30），共 22 行明细 |
| Timetable picture | 导出 · 排课 | 导出课程表图片（2026-12-21 至 2026-12-27，10 节课） |

## 通知公告 changes

- **Notices and the banner interval live in the shared store** now, not in the page. A new, edited, published or archived notice, and a changed interval, are still there after leaving the page. Before, they reset to the sample notices.
- **刷新 is now 重置.** It used to replace every notice with the samples, which would have wiped real changes. It now only clears the search and status filter, like 审计日志's 重置.

## Not covered

Visiting /logout directly (not via 退出登录) signs out without an entry. The live entries have no IP address, which a browser can't know. The sample entries keep theirs.

## Checks

- Typecheck is clean apart from the known old warnings. All 190 tests pass; these changes are store and page wiring, checked in the browser. Build succeeds.
- In the browser at 1440 px and 390 px, ten actions each appeared once under 仅本次操作, in time order, with the right operator, type and object:
  - a failed and a good sign-in;
  - a new notice, then publishing it;
  - archiving a published notice, whose detail shows 已发布 → 已归档;
  - an interval change;
  - a report CSV and a timetable picture, both downloaded;
  - signing out and back in.
- The new notice was still listed after leaving 通知公告. Raising the interval twice and leaving kept it at 6; the live site before this change went back to 4.
- No errors. The dev server logs a React ref warning from the shared dialog components (`ui/dialog.tsx`, `ui/alert-dialog.tsx`) when the timetable-export and sign-out dialogs open. Those components are unchanged, and production builds don't print it.
