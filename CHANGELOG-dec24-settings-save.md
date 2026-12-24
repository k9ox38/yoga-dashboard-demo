# Yoga Admin Demo — 设置 and 个人资料 really save, and every change is logged (2026-12-24)

The 审计日志 check found that most save buttons on these two pages did nothing:
- **设置:** 基础资料, 预约规则, 套餐规则, 积分规则, 通知条配置, and the two 保存排序 under 照片资料 and 首页轮播图.
- **个人资料:** 保存修改 showed "已保存" but kept nothing.

Edits vanished on leaving the page, and none reached 审计日志. 设置 → 高级配置 changed its table but logged nothing and forgot it on leaving. 设置's "通知条滚动间隔 4000 毫秒" was a second copy of 通知管理's 切换间隔, and wasn't connected to it.

## What changed

**Every card in 设置 saves for real:**
- 保存 is greyed out until something is edited.
- While there are edits, the card says "有未保存的修改" and offers **撤销修改**.
- Saving checks the values first. The values stay when you leave and come back, and the card says "已保存，已记入审计日志".
- Each save adds one 审计日志 entry naming what changed, with the old and new values in its detail. For example, "更新预约规则：取消窗口 4 → 6 小时，预约截止时间 30 → 15 分钟".

**What each card checks:**
- **基础资料:** 馆所名称 (up to 20 characters), 联系电话 and 馆所地址 are required. The saved 馆所名称 shows in the side menu, in 概览's "欢迎回到…", on 个人资料, and on the exported 课程表 image.
- **照片资料 and 首页轮播图:**
  - **上传图片** picks pictures from the computer.
  - Each picture can be moved left or right, or deleted.
  - The walls are capped at 8 and 6 pictures.
  - The log says, for example, "上传 1 张、删除 1 张、调整排序，现共 3 张".
- **预约规则, 套餐规则, 积分规则:** whole numbers in a sensible range only, for example 取消窗口 0–72 小时. A bad value shows "请输入 0–72 之间的整数" under the field.
- **通知条配置:** now in seconds (1–30). It is the same setting as 通知管理's 切换间隔: saving here changes it there, and the reverse. **前往通知管理** now opens 通知管理.
- **高级配置:** each 新增, 修改 and 删除 is kept and logged, for example "修改配置 session.reminder_lead_minutes：30 → 45".
  - A key must be new and shaped like `feature.new_key`, and a value is required. The error shows under the row.
  - 删除 asks first, showing the current value.
  - Enter saves a row and Esc cancels.

**个人资料:**
- **What can be edited:** 昵称, 邮箱, 手机号, 个人简介 and the 偏好设置 switches and menus.
- **What is checked:** 邮箱 must look like an email, and 手机号 must be 11 digits. A new number is kept masked, for example 139****1234.
- **Saving:** 保存修改 and 取消 are greyed out until something is edited. One save covers both tabs and adds one entry, for example "更新个人资料：昵称 Linda → Lin …；偏好设置：日报推送 关 → 开".
- **What stays fixed:**
  - 姓名 is fixed, because 审计日志 records the operator by it.
  - 角色 and 员工编号 stay fixed as before.
- **Buttons that can't work in a demo** are now visibly greyed out, with a hover note: 修改 (password), 管理 (two-step), 解绑, and the avatar camera.

The rules live in `lib/settings.ts`: defaults, how a change reads, and what a save checks. The store keeps the saved values. Like everything else in the demo, they reset when the page is reloaded.

## Not wired in yet

These settings are now saved and logged, but the rest of the app doesn't read them yet:
- **预约规则:** booking doesn't apply 取消窗口 or 预约截止时间.
- **套餐规则 私教扣课时机:** the app always holds 1 次 at booking and uses it at 签到.
- **套餐规则 Pass / 月卡每日预约上限:** the limit comes from each pass in 套餐管理.
- **积分规则:** orders still earn 10 分 per ¥1.
- **高级配置 keys and 个人资料 偏好设置:** nothing reads them.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 271 tests pass, 6 of them new, covering:
  - how changes and photo edits read in the log;
  - number ranges;
  - required 馆所 fields;
  - email and phone checks and masking;
  - 高级配置 key rules.

  Two branding tests now look for the neutral demo name and example email in `lib/settings.ts`. They still check that no file carries a real studio name.
- In the browser at 1440 px and 390 px, the walk-through below added 10 entries in 审计日志, one per save, each saying what changed. There were no console errors.
  - **基础资料:** a blank 地址 was refused. Renaming to 安福路瑜伽 saved and showed in the side menu, 概览 and 个人资料.
  - **照片资料:** deleting, moving and uploading a picture, then 保存, kept the new set.
  - **预约规则:** 100 小时 was refused, then 6 / 15 saved.
  - **套餐规则, 积分规则:** 签到后扣 and 12 分 saved.
  - **通知条配置:** 6 秒 saved, and 通知管理 showed 6.
  - **高级配置:** a duplicate key and an empty value were refused. Adding, editing and deleting each worked.
  - **After leaving and coming back,** every value was still there.
  - **个人资料:** a bad email was refused. The new 昵称, email, masked phone and 日报推送 on saved and stayed after leaving.
