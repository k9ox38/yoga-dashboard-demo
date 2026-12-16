# Yoga Admin Demo — orders give and take back cards (2026-12-16)

Before this change, paying or refunding an order on 订单管理 changed only the order. The member kept the card they had, even though the 确认支付 dialog promised "将同时为用户激活对应卡包". Now each order controls its card.

## Paying an order gives the member the card

- **确认支付** on a 待支付 order and **线下录入** both open the card the order bought, the same way 办理购卡 on the member page does:
  - A 月卡 / 季卡 bought while a pass is still active starts when that pass ends.
  - A class pack adds its sessions.
  - The member's activity log records the order number.
- The 确认支付 dialog says what will happen, for example "将同时为 孙菲 开通「季卡」，接在当前有效期（至 2027-02-09）之后。"
- A paid order now also records its earned points.

## Refunding an order ends the card

- **确认退款** marks the order's card 已退款, and it can no longer be used to book.
  - **月卡 / 季卡:** a refunded pass hands back to the member's previous pass, if there is one. Otherwise they have no pass (暂无月卡), and the member list offers 开卡.
  - **私教 pack:** the pack's unused sessions come off the member's private balance.
- 发起退款 and 确认退款 both show the card that will end and what is left on it (for example "剩余 4/5 次" or "有效期至 2027-01-25"), so the admin can judge the refund amount.
- If no card is found for an order, the dialog says the refund covers money only.
- 确认退款 now shows the refund amount actually requested. It used to show the order total even for a partial refund.
- The member pages show a refunded private card as 私教卡已退款 / 已退款. 用户卡包 no longer offers 调整次数 on a refunded pack.

## Which card belongs to which order

- Cards now remember the order they came from. Orders made in this visit, and the seed's group class-pack orders, are linked to their cards exactly.
- The seed now includes the class-pack cards that its paid class-pack orders bought. For example, 苏晴's ¥680 5 节体验包 refund (o04) now ends a real card.
- Older seed orders for passes and private packs predate this link. Refunding one ends the member's newest card of the same package that no other order owns.

## 预收余额 follows

- 预收余额 now values each pass on its own dates. Before, a renewal bought while the current pass was still running was valued only up to the newest expiry date, capped at one pass length. Paying ¥1,800 for a 季卡 renewal added only ¥680 instead of ¥1,800.
- The seed's 预收余额 is unchanged at ¥38,656. Every member's line is the same as before.
- Checked in the browser:
  - Paying o03 (孙菲, 季卡 ¥1,800) raises 预收余额 by ¥1,800.
  - Refunding 王蕾's 月卡 (o02) lowers it by the ¥680 still unused.
  - An offline 私教 10 次课时包 for 陈悦 raises it by ¥3,200 and gives her 10 sessions.

## 刷新 no longer undoes changes

- 刷新 on 订单管理 used to reset the orders to the seed. With cards now following orders, that would leave members holding cards for orders that were back to 待支付.
- 刷新 now just refreshes the list.
- Reloading the page still restores all the demo data.

## Tests

100 tests pass. The new `lib/__tests__/memberCards.test.ts` checks:

- **Renewal:** a 季卡 renewal starts when the current pass ends, and raises 预收余额 by its full price.
- **Private pack:** buying one adds its sessions and their value.
- **Pass refund:** refunding the only pass leaves 暂无月卡 with nothing prepaid. Refunding a renewal hands back to the earlier pass.
- **Private refund:** refunding a private pack removes only its unused sessions.
- **Finding the card:** an order's card is found by link first, then by package, and never taken from another order.
- **Seed cards:** each sold group class-pack order has exactly one card, and seeding leaves 预收余额 unchanged.

## Still not connected

- 消课确认收入 is still sample data.
- The member page's 购卡记录 tab is empty. It could list the member's orders.
- Group class packs (体验包 / 课时包) are sold and refunded with their cards, but booking a group class still needs a 月卡. Their sessions can't be used yet, and they are not counted in 预收余额.
