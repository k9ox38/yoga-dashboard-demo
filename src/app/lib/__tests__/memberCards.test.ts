import { describe, expect, it } from "vitest";
import { members, packageProducts, type Member } from "../../components/data";
import { demoOrders } from "../demoCommerce";
import { isMonthlyBookable } from "../cardStatus";
import { addDays, localDate } from "../dates";
import { prepaidBalance, prepaidByMember } from "../reportMetrics";
import { cardForOrder, grantCard, refundCard, withOrderCards } from "../memberCards";

// Seed members are dated from the real today, so these tests are too.
const today = localDate();
const opts = { today, actor: "测试" };
const pkg = (id: string) => packageProducts.find((item) => item.id === id)!;
const member = (id: string) => members.find((item) => item.id === id)!;
const order = (id: string) => demoOrders.find((item) => item.id === id)!;
const replace = (list: Member[], next: Member) => list.map((item) => item.id === next.id ? next : item);
const balance = (list: Member[]) => prepaidBalance(list, packageProducts, today);

describe("paying an order gives the member its card", () => {
  it("a 季卡 renewal starts when the current pass ends, and 预收余额 rises by its full price", () => {
    const o03 = order("o03");
    expect(o03.status).toBe("待支付");
    const before = member(o03.memberId);
    const after = grantCard(before, pkg(o03.packageId), { ...opts, order: o03 });
    const card = after.cards[0];
    expect(card.orderId).toBe("o03");
    expect(card.expireAt).toBe(addDays(before.expiry!, 90));
    expect(after.expiry).toBe(card.expireAt);
    expect(after.activities[0].description).toContain(o03.orderNo);
    expect(cardForOrder(after, o03)).toBe(card);
    expect(balance(replace(members, after)).passValue - balance(members).passValue).toBe(1800);
  });

  it("a private pack adds its sessions and their value", () => {
    const before = { ...member("M000129"), privateRefunded: true };
    const after = grantCard(before, pkg("p6"), opts);
    expect(after.privateRemaining).toBe(before.privateRemaining + 10);
    expect(after.privateRefunded).toBe(false);
    expect(balance(replace(members, after)).privateValue - balance(replace(members, before)).privateValue).toBe(3200);
  });
});

describe("refunding an order ends its card", () => {
  it("refunding the only 月卡 leaves the member with no pass and nothing prepaid on it", () => {
    const o02 = order("o02");
    const before = member(o02.memberId);
    const card = cardForOrder(before, o02)!;
    expect(card.packageId).toBe("p4");
    const after = refundCard(before, card.id, packageProducts, { ...opts, order: o02, amount: o02.actualAmount });
    expect(after.cards.find((item) => item.id === card.id)?.refunded).toBe(true);
    expect(after.monthlyStatus).toBe("暂无月卡");
    expect(after.expiry).toBeUndefined();
    expect(isMonthlyBookable(after, today)).toBe(false);
    expect(prepaidByMember(replace(members, after), packageProducts, today).find((row) => row.id === before.id)?.passName).toBeUndefined();
    expect(after.activities[0].description).toContain(o02.orderNo);
    expect(refundCard(after, card.id, packageProducts, opts)).toBe(after);
  });

  it("refunding a renewal hands back to the pass it extended", () => {
    const before = member("M000140");
    const renewed = grantCard(before, pkg("p5"), { ...opts, order: { id: "x1", orderNo: "ORD-X1" } });
    const after = refundCard(renewed, renewed.cards[0].id, packageProducts, opts);
    expect(after.expiry).toBe(before.expiry);
    expect(after.monthlyStatus).toBe(before.monthlyStatus);
    expect(after.monthlyRefunded).toBe(false);
    expect(balance(replace(members, after))).toEqual(balance(members));
  });

  it("refunding a private pack takes off only its unused sessions", () => {
    const before = member("M000128");
    const bought = grantCard(before, pkg("p6"), { ...opts, order: { id: "x2", orderNo: "ORD-X2" } });
    expect(bought.privateRemaining).toBe(before.privateRemaining + 10);
    const one = refundCard(bought, bought.cards[0].id, packageProducts, opts);
    expect(one.privateRemaining).toBe(before.privateRemaining);
    expect(one.privateRefunded).toBe(false);
    const both = refundCard(one, `${before.id}-private`, packageProducts, opts);
    expect(both.privateRemaining).toBe(0);
    expect(both.privateRefunded).toBe(true);
  });

  it("finds an older order's card by package, but never a card another order owns", () => {
    const before = member("M000134");
    const withOther = grantCard(before, pkg("p4"), { ...opts, order: { id: "other", orderNo: "ORD-OTHER" } });
    expect(cardForOrder(withOther, order("o02"))?.id).toBe(`${before.id}-pass`);
    expect(cardForOrder(withOther, { id: "none", packageId: "p2" })).toBeUndefined();
    expect(cardForOrder(undefined, order("o02"))).toBeUndefined();
  });
});

describe("seed class-pack cards", () => {
  const seeded = withOrderCards(members, demoOrders, packageProducts, today);
  const packOrders = demoOrders.filter((item) =>
    ["p1", "p2", "p3"].includes(item.packageId) && ["已支付", "退款中", "已退款"].includes(item.status));

  it("give every sold group class-pack order exactly one card", () => {
    expect(packOrders.length).toBeGreaterThan(3);
    for (const item of packOrders) {
      const cards = seeded.find((m) => m.id === item.memberId)!.cards.filter((card) => card.orderId === item.id);
      expect(cards, item.orderNo).toHaveLength(1);
      expect(cards[0].refunded).toBe(item.status === "已退款");
      expect(cards[0].remainingSessions).toBeGreaterThan(0);
    }
    const packCards = seeded.flatMap((m) => m.cards).filter((card) => card.orderId && ["p1", "p2", "p3"].includes(card.packageId));
    expect(packCards).toHaveLength(packOrders.length);
  });

  it("date a pass bought but not yet activated by the order that bought it", () => {
    const pending = members.filter((m) => m.monthlyPackageId && !m.monthlyActivatedAt);
    expect(pending.length).toBeGreaterThan(0);
    let linked = 0;
    for (const before of pending) {
      const after = seeded.find((m) => m.id === before.id)!;
      const card = after.cards.find((item) => item.id === `${before.id}-pass`)!;
      const bought = demoOrders.filter((item) => item.memberId === before.id && item.packageId === before.monthlyPackageId && item.status === "已支付");
      if (!bought.length) {
        expect(card.orderId).toBeUndefined();
        continue;
      }
      const latest = bought.map((item) => item.paidAt!).sort().at(-1)!;
      expect(card.orderId).toBe(bought.find((item) => item.paidAt === latest)!.id);
      expect(card.purchasedAt).toBe(latest.slice(0, 10));
      expect(after.monthlyPurchasedAt).toBe(card.purchasedAt);
      expect(card.activatedAt).toBeUndefined();
      linked += 1;
    }
    expect(linked).toBeGreaterThan(0);
    // Only passes that were never activated get an order.
    const passLinks = seeded.flatMap((m) => m.cards).filter((card) => card.orderId && ["p4", "p5"].includes(card.packageId));
    expect(passLinks).toHaveLength(linked);
  });

  it("leave passes, private packs and 预收余额 as they were", () => {
    expect(balance(seeded)).toEqual(balance(members));
    const unlinked = (cards: Member["cards"]) => cards.map(({ orderId: _orderId, purchasedAt: _purchasedAt, ...rest }) => rest);
    seeded.forEach((m, index) => expect(unlinked(m.cards.slice(0, members[index].cards.length))).toEqual(unlinked(members[index].cards)));
  });

  it("let o04's refund end the 体验包 it bought, and nothing else", () => {
    const o04 = order("o04");
    const owner = seeded.find((m) => m.id === o04.memberId)!;
    const card = cardForOrder(owner, o04)!;
    expect(card.orderId).toBe("o04");
    const after = refundCard(owner, card.id, packageProducts, { ...opts, order: o04, amount: o04.refundAmount });
    expect(after.cards.find((item) => item.id === card.id)?.refunded).toBe(true);
    expect(after.privateRemaining).toBe(owner.privateRemaining);
    expect(after.monthlyStatus).toBe(owner.monthlyStatus);
    expect(after.expiry).toBe(owner.expiry);
  });
});
