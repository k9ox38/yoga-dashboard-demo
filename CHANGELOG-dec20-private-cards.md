# Yoga Admin Demo — no private card for members who never bought one (2026-12-20)

Seven members (陈悦, 许晨, 赵清, 何静, 徐璐, 陆雪, 曹琳) have no private classes and no order for any, but 会员管理 said "已购卡，待激活" in their 私教次数 column.

## Why it happened

- **The sample data** gave every member a private card. For these seven it was empty, not activated and dated today.
- **The label** showed "已购卡，待激活" whenever the free count was 0. So it was also wrong for a newly added member, for a pack that was used up, and when the last sessions were held for bookings.

## What changed

- **Sample data:** only a member with private sessions, free or held, has a private card.
- **会员列表, 私教次数 column:**
  - "暂无私教卡" for a member who never bought a pack;
  - "私教次数已用完" when a pack is used up;
  - "私教卡已退款" as before;
  - "可用 0 次 · 冻结 2 次" when every session left is held for a booking.
- **会员详情, 私教卡:** the badge follows the same rule. It no longer says 待激活, because a private pack works from the day it is bought.
- **私教次数不足 chip:** lists only members who hold a private pack with fewer than 3 free sessions. It went from 12 members to 5, the same five as 数据报表's "私教学员剩余 ≤ 2 节".
- **套餐管理, 用户卡包:** the seven show "—" under 私教课时, and 调整次数 is no longer offered on a card they don't have. 卡包详情 says "暂无卡包" for a member with no cards.

## Checks

- Typecheck is clean apart from the known old warnings.
- 158 tests pass, 4 of them new:
  - only members with private sessions have a private card;
  - every private-pack order belongs to a member with a private card;
  - buying a first pack, then refunding it;
  - held sessions still count, and 已用完 comes only after the last is used.
- Build succeeds.
- In the browser at 1440 px:
  - the seven read "暂无私教卡", and so does a newly added member;
  - booking 李然's last free session shows "可用 0 次 冻结 2 次";
  - buying a pack for 陈悦 gives her 10 sessions.
- The list and the chip are the same at 390 px. No console errors.
- 工作台 and 数据报表 (经营总览, 会员与留存, 营收与财务) read the same as the live site before this change.
