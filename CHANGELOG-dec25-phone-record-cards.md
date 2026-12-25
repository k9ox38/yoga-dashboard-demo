# Yoga Admin Demo — the record tables become cards on a phone (2026-12-25)

The last item from the phone-width check. On a phone, these tables showed their first columns and hid the rest off to the right:
- **对账管理:** status, matched order and the buttons were off-screen.
- **审计日志:** what happened and when were off-screen.
- **权益流水:** the change, the balance and the reason were off-screen.
- **课程表现:** the figures were off-screen.

The member page's other three tabs, 预约记录, 购卡记录 and 操作记录, had the same problem, so they are included.

## What changed

Narrower than 768 px, each row is now a card. Wider screens keep the table.

- **对账管理:**
  - **Card contents:** channel and trade number, amount (with 退款 or ≠ the order's amount), status, matched order and trade time.
  - **Buttons:** 详情, and 匹配 when not yet matched.
  - **The coloured left edge stays:** amber for 未匹配, red for 金额不符.
- **审计日志:**
  - **Card contents:** action and object type (with 本次 for this visit), then what happened, then who and when.
  - **Tapping a card** opens its detail, as the table's eye button does.
- **会员详情:**
  - **预约记录:** class and coach, status with 迟取消 / 已扣次, time, 权益处理, and 查看 to expand the details.
  - **购卡记录:** package and order number, status, date · amount · channel (and 积分抵扣), the card it gave, and 查看订单 / 去支付.
  - **权益流水:** card and change, then date and 变动后, then the reason and who. 期初余额 rows stay shaded.
  - **操作记录:** what was done, then when and by whom.
- **数据报表 → 课程表现:** course, coach and time, the 满班率 bar (with 偏低), 节数, 出勤率, plus 出勤人次 and a 合计 line on 课程与排课.

**Also:** at desktop width the 权益流水 table was slightly wider than the member page's left column and scrolled. Its minimum width is now 640 px, so it fits.

**Still scrolling on purpose:** the report tab strip, and the 7-day 小班课时段热力图.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds. 285 tests pass.
- In the browser at 390 px:
  - **Every table above shows cards and none scrolls sideways.** That covered 对账管理 (46), 审计日志 (20 per page), 林晓's 预约记录 (3), 购卡记录 (5), 权益流水 (8) and 操作记录 (8), and 课程表现 on 经营总览 (7) and 课程与排课 (8).
  - **对账管理:** 详情 on a card opens the record.
  - **审计日志:** tapping an entry opens its detail (LOG-0126).
  - No console errors.
- At 1440 px every table is unchanged, none of them scrolls sideways (权益流水 included now), and there are no console errors.
