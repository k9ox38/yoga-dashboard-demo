# Yoga Admin Demo — windows close when you leave the page (2026-12-21)

The class window (排课), the course window (课程) and the coach window (教练) are drawn once for the whole app. If one was open and you pressed Back or typed another address, it stayed on top of the next page with its dark backdrop. That page couldn't be clicked until the window was closed.

## What changed

Changing page now closes whichever of these windows is open. Anything typed into it and not saved is dropped, as when closing it by hand. Opening them without leaving the page works as before:

- 排课 / 新建课程 / 新增教练 in the top bar;
- a class on 排课;
- 安排排课 on a course;
- 新增排课 on a coach's page.

## Checks

- Typecheck is clean apart from the known old warnings.
- All 184 tests pass. There's no new unit test: the change is one page-change effect in the app layout, so it was checked in the browser.
- Build succeeds.
- In the browser at 1440 px and 390 px:
  - opening 深度放松 on 排课 and pressing Back closed the window, and 预约管理's 代学员预约 could be clicked;
  - typing /members did the same, and 新增会员 could be clicked;
  - 排课 from the top bar on 概览 and 新增排课 on a coach's page still opened the class window, and it was gone after moving to 课程;
  - 创建课程 opened there and closed on Back;
  - no console errors.
- The same first step on the live site before this change left the window open and 代学员预约 blocked.
