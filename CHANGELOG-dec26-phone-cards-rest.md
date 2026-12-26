# Yoga Admin Demo — the remaining tables become cards on a phone (2026-12-26)

The second phone-width check found five more tables that hid their key columns on a phone:
- **套餐产品:** price, status and the 编辑 / 上下架 buttons were off to the right.
- **订单管理:** only order number and member showed beside the pinned 操作 column. The package, amount and status were hidden underneath.
- **通知公告:** the status was squeezed to a sliver.
- **The coach page's 近期排课 / 历史课程:** room, bookings, status and 查看名单 were off to the right.
- **设置 → 高级配置:** keys were cut short, and 修改 / 删除 were off to the right.

## What changed

Narrower than 768 px, each of these is now a list of cards. Wider screens keep the table, and the table and the cards share the same buttons.

- **套餐产品:** name and code, price, type and status, what the package gives and for how long, and 查看 / 编辑 / 上架·下架.
- **订单管理:**
  - **Card contents:** member and phone, package, amount, status and 对账 status, channel, order number and time.
  - **Buttons:** 确认支付 / 确认退款 / 关闭 where they apply, and 详情. Tapping the card also opens the order.
  - **Unpaid orders** show the amount due, greyed and marked 待付 (or 未收款 for failed and closed orders), where the table's 实付 column shows "—".
- **通知公告:** title with status and priority, the first lines of the text, the display dates (with 展示中 and so on), and 编辑·查看 / 发布 / 归档.
- **The coach page's class lists:** class, type and room, status (待上课 / 进行中 / 已结束), date, time and bookings, and 查看名单.
- **高级配置:** key, value and last update, with 修改 and 删除 always in view.
  - Editing, adding and confirming a delete happen on the card.
  - On a phone only the cards are rendered, so each input exists once.

## The layout test is stricter

On a phone, the layout test now fails if any table or wide grid scrolls sideways, unless the code marks it as meant to (`data-scroll-x`). Three things are marked, each because scrolling is the design:
- 排课's week view;
- the 小班课时段热力图;
- the 留存矩阵.

The 数据报表 tables still to convert are listed in the test as pending, to be removed one by one as they become cards: 月度收入明细, 产品销售, 流失风险会员, 已购卡未上课 and 教练绩效.

## Checks

- Typecheck is clean, including `e2e/`, apart from the known old warnings. 285 unit tests pass and the build succeeds.
- **`pnpm e2e`:** 32 passed. A new test checks at 390 px:
  - 确认支付 from an order card, and 详情 opening the order;
  - 发布 from a draft notice's card;
  - 编辑 from a package card;
  - 修改 and 删除 from a 高级配置 card;
  - 查看名单 from the coach page's 历史课程.

  At 1440 px all of these are still tables.
- **The stricter check, run against the live site (old code),** flagged exactly the five tables above. Locally none is flagged.
- **By eye at 390 px:** all five card lists fit, with their buttons in view.
