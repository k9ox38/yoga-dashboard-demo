# Yoga Admin Demo — 审计日志 shows what a profile edit changed (2026-12-22)

A member profile edit appeared in 审计日志 as "编辑会员资料：手机号、备注", naming the fields but not their values. Edits to notices, courses, 排课, coaches and packages already showed 变更前 / 变更后.

## What changed

- **Profile edits** now keep each changed field's old and new value. 审计日志's detail shows them under the field's name, for example:
  - 变更前: 手机号 "138****6201" · 微信绑定 "已绑定" · 备注 "偏好晚间课程"
  - 变更后: 手机号 "139****0000" · 微信绑定 "未绑定" · 备注 "改为早课"
- **Values read as on the page:** 已绑定 / 未绑定 rather than true / false, and （空） for an empty note.
- **A new member's** 登记会员资料 entry shows 新建数据: 姓名 and 手机号.
- **会员详情's 操作记录 is unchanged:** it still reads "编辑会员资料：手机号、微信绑定、备注". The values are only in 审计日志's detail.
- **No entry** is added for a save that changes nothing, as before.

## Checks

- Typecheck is clean apart from the known old warnings.
- 196 tests pass, 2 of them new:
  - each changed field's before and after value is kept, as people read it, and nothing is kept when nothing changed;
  - an audit row carries an edit's values into 变更前 / 变更后.
- Build succeeds.
- In the browser at 1440 px and 390 px:
  - editing 林晓's 手机号, 微信绑定 and 备注 showed all three before and after in the detail;
  - adding 测试员 showed 姓名 and 手机号 as 新建数据;
  - her 操作记录 read "编辑会员资料：手机号、微信绑定、备注";
  - no console errors.
