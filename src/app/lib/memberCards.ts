import { addDays, daysBetween } from "./dates";
import { computeMonthlyStatus } from "./cardStatus";
import type { CardKind, Member, MemberActivity, MemberCard, PackageProduct } from "../components/data";
import type { DemoOrder } from "./demoCommerce";

/*
 * Cards follow orders: paying an order gives the member the card it bought, and refunding the
 * order ends that card. The member's summary fields (current pass, private balance) move with
 * the cards, so 预收余额, the member pages and booking all see the change.
 */

type OrderRef = Pick<DemoOrder, "id" | "orderNo">;

const stamp = () => new Date().toLocaleString("zh-CN", { hour12: false });

export function memberActivity(description: string, actor: string): MemberActivity {
  return { id: crypto.randomUUID(), time: stamp(), description, actor };
}

const orderSuffix = (order?: Pick<DemoOrder, "orderNo">) => order ? `（订单 ${order.orderNo}）` : "";

/** Gives a member the card a purchase paid for, and makes it their current pass or private pack. */
export function grantCard(
  member: Member,
  product: PackageProduct,
  { today, actor, order }: { today: string; actor: string; order?: OrderRef },
): Member {
  const isPass = product.type === "pass";
  const isPrivate = product.scope === "private";
  // A renewal starts when the current pass ends.
  const expiryBase = isPass && member.expiry && member.expiry > today ? member.expiry : today;
  const card: MemberCard = {
    id: `${member.id}-${product.id}-${crypto.randomUUID().slice(0, 8)}`,
    packageId: product.id,
    ...(order ? { orderId: order.id } : {}),
    remainingSessions: product.type === "class_pack" ? product.sessions ?? 0 : undefined,
    totalSessions: product.type === "class_pack" ? product.sessions ?? 0 : undefined,
    expireAt: product.validDays ? addDays(expiryBase, product.validDays) : undefined,
    purchasedAt: today,
    activatedAt: today,
    frozen: false,
    refunded: false,
    activities: [],
  };
  const verb = isPass && member.monthlyStatus !== "暂无月卡" ? "续费" : "办理";
  const next: Member = {
    ...member,
    cards: [card, ...member.cards],
    monthlyPackageId: isPass ? product.id : member.monthlyPackageId,
    monthlyPurchasedAt: isPass ? today : member.monthlyPurchasedAt,
    monthlyActivatedAt: isPass ? today : member.monthlyActivatedAt,
    expiry: isPass ? card.expireAt : member.expiry,
    monthlyFrozen: isPass ? false : member.monthlyFrozen,
    monthlyRefunded: isPass ? false : member.monthlyRefunded,
    privatePackageId: isPrivate ? product.id : member.privatePackageId,
    privatePurchasedAt: isPrivate ? today : member.privatePurchasedAt,
    privateActivatedAt: isPrivate ? today : member.privateActivatedAt,
    privateRemaining: isPrivate ? member.privateRemaining + (product.sessions ?? 0) : member.privateRemaining,
    privateFrozen: isPrivate ? false : member.privateFrozen,
    privateRefunded: isPrivate ? false : member.privateRefunded,
    activities: [memberActivity(`${verb}：${product.name}${orderSuffix(order)}`, actor), ...member.activities],
  };
  return { ...next, monthlyStatus: computeMonthlyStatus(next, today) };
}

/**
 * The card an order paid for: the one it created, else (for seed orders that predate the link)
 * the member's newest card of the same package that no other order owns.
 */
export function cardForOrder(member: Member | undefined, order: Pick<DemoOrder, "id" | "packageId">): MemberCard | undefined {
  if (!member) return undefined;
  return member.cards.find((card) => card.orderId === order.id)
    ?? member.cards
      .filter((card) => card.packageId === order.packageId && !card.orderId && !card.refunded)
      .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt))[0];
}

/** What is left on a card, for dialogs: 剩余 3/10 次 or 有效期至 2027-01-07. */
export function cardBalanceText(card: MemberCard, product?: PackageProduct): string {
  if (product?.type === "class_pack") return `剩余 ${card.remainingSessions ?? 0}/${card.totalSessions ?? product.sessions ?? 0} 次`;
  if (!card.activatedAt) return "待激活";
  return card.expireAt ? `有效期至 ${card.expireAt}` : "长期有效";
}

/**
 * Ends a refunded card. A refunded pass hands over to the member's next unrefunded pass (or leaves
 * them with none); a refunded private pack takes its unused sessions off the private balance.
 */
export function refundCard(
  member: Member,
  cardId: string,
  packages: PackageProduct[],
  { today, actor, order, amount }: { today: string; actor: string; order?: Pick<DemoOrder, "orderNo">; amount?: number },
): Member {
  const card = member.cards.find((item) => item.id === cardId);
  if (!card || card.refunded) return member;
  const productOf = (item: MemberCard) => packages.find((product) => product.id === item.packageId);
  const product = productOf(card);
  const kind: CardKind = product?.type === "pass" ? "monthly" : "private";
  const money = amount != null ? ` ¥${amount.toLocaleString()}` : "";
  const cards = member.cards.map((item) => item.id === cardId ? {
    ...item,
    refunded: true,
    frozen: false,
    activities: [{ id: crypto.randomUUID(), cardKind: kind, time: stamp(), description: `退款${money}，卡包失效`, actor }, ...item.activities],
  } : item);
  let next: Member = { ...member, cards };

  if (product?.type === "pass") {
    const current = cards
      .filter((item) => productOf(item)?.type === "pass" && !item.refunded)
      .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt) || (b.expireAt ?? "").localeCompare(a.expireAt ?? ""))[0];
    next = current
      ? { ...next, monthlyPackageId: current.packageId, monthlyPurchasedAt: current.purchasedAt, monthlyActivatedAt: current.activatedAt, expiry: current.expireAt, monthlyFrozen: current.frozen, monthlyRefunded: false }
      : { ...next, expiry: undefined, monthlyFrozen: false, monthlyRefunded: true };
  }
  if (product?.scope === "private") {
    const othersLeft = cards.some((item) => productOf(item)?.scope === "private" && !item.refunded);
    next = {
      ...next,
      privateRemaining: Math.max(0, member.privateRemaining - (card.remainingSessions ?? 0)),
      privateFrozen: othersLeft ? member.privateFrozen : false,
      privateRefunded: !othersLeft,
    };
  }
  next = { ...next, activities: [memberActivity(`退款：${product?.name ?? "卡包"}${money}${orderSuffix(order)}，卡包已失效`, actor), ...member.activities] };
  return { ...next, monthlyStatus: computeMonthlyStatus(next, today) };
}

const SOLD = new Set<DemoOrder["status"]>(["已支付", "退款中", "已退款"]);

/**
 * Seeds the group class-pack cards that the demo's paid class-pack orders bought, linked to their
 * orders. (Passes and private packs are already on the seed members.) About one class a week has
 * been used since purchase; a refunded order's card is already refunded.
 */
export function withOrderCards(members: Member[], orders: DemoOrder[], packages: PackageProduct[], today: string): Member[] {
  const cardsByMember = new Map<string, MemberCard[]>();
  for (const order of orders) {
    const product = packages.find((item) => item.id === order.packageId);
    if (!product || product.type !== "class_pack" || product.scope === "private" || !SOLD.has(order.status) || !order.paidAt) continue;
    const day = order.paidAt.slice(0, 10);
    const sessions = product.sessions ?? 0;
    const refunded = order.status === "已退款";
    const used = refunded ? 0 : Math.min(sessions - 1, Math.floor(daysBetween(day, today) / 7));
    const card: MemberCard = {
      id: `${order.memberId}-order-${order.id}`,
      packageId: product.id,
      orderId: order.id,
      remainingSessions: sessions - used,
      totalSessions: sessions,
      expireAt: product.validDays ? addDays(day, product.validDays) : undefined,
      purchasedAt: day,
      activatedAt: day,
      frozen: false,
      refunded,
      activities: [],
    };
    cardsByMember.set(order.memberId, [...(cardsByMember.get(order.memberId) ?? []), card]);
  }
  return members.map((member) => {
    const extra = cardsByMember.get(member.id);
    return extra ? { ...member, cards: [...member.cards, ...extra] } : member;
  });
}
