import { addDays, daysBetween, localDate, localDateTime } from "./dates";
import { computeMonthlyStatus, isMonthlyBookable } from "./cardStatus";
import { holdsSeat, seatsLeft } from "./liveClasses";
import type { CardKind, ClassFormat, ClassSession, ClassTemplate, Member, MemberActivity, MemberCard, PackageProduct, Reservation } from "../components/data";
import type { DemoOrder } from "./demoCommerce";

/*
 * Cards follow orders: paying an order gives the member the card it bought, and refunding the
 * order ends that card. The member's summary fields (current pass, private balance) move with
 * the cards, so 预收余额, the member pages and booking all see the change.
 */

type OrderRef = Pick<DemoOrder, "id" | "orderNo">;

const stamp = () => localDateTime();

export function memberActivity(description: string, actor: string, ref?: string): MemberActivity {
  return { id: crypto.randomUUID(), time: stamp(), description, actor, ...(ref ? { ref } : {}) };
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
  // A card runs validDays days counting its first (a 月卡 bought 12-22 runs to 01-20). A renewal
  // starts the day after the current pass's last day, so it adds exactly validDays days.
  const renewsAfter = isPass && member.expiry && member.expiry >= today ? member.expiry : undefined;
  const lastDay = (days: number) => (renewsAfter ? addDays(renewsAfter, days) : addDays(today, days - 1));
  const card: MemberCard = {
    id: `${member.id}-${product.id}-${crypto.randomUUID().slice(0, 8)}`,
    packageId: product.id,
    ...(order ? { orderId: order.id } : {}),
    remainingSessions: product.type === "class_pack" ? product.sessions ?? 0 : undefined,
    totalSessions: product.type === "class_pack" ? product.sessions ?? 0 : undefined,
    expireAt: product.validDays ? lastDay(product.validDays) : undefined,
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
  if (product?.type === "class_pack") return `剩余 ${card.remainingSessions ?? 0}/${card.totalSessions ?? product.sessions ?? 0} 次${card.heldSessions ? ` · 预约冻结 ${card.heldSessions} 次` : ""}`;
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
  const kind: CardKind = product?.type === "pass" ? "monthly" : product?.scope === "private" ? "private" : "group";
  const money = amount != null ? ` ¥${amount.toLocaleString()}` : "";
  const cards = member.cards.map((item) => item.id === cardId ? {
    ...item,
    refunded: true,
    frozen: false,
    activities: [{ id: crypto.randomUUID(), cardKind: kind, time: stamp(), description: `退款${money}，卡包失效`, actor }, ...item.activities],
  } : item);
  let next: Member = { ...member, cards };

  if (product?.type === "pass") {
    const current = currentPassCard(cards, packages);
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
      // With no private pack left, nothing is held for bookings either.
      frozen: othersLeft ? member.frozen : 0,
    };
  }
  next = { ...next, activities: [memberActivity(`退款：${product?.name ?? "卡包"}${money}${orderSuffix(order)}，卡包已失效`, actor), ...member.activities] };
  return { ...next, monthlyStatus: computeMonthlyStatus(next, today) };
}

/** The member's current pass: their newest unrefunded one, which the member's 月卡 fields describe. */
export function currentPassCard(cards: MemberCard[], packages: PackageProduct[]): MemberCard | undefined {
  return cards
    .filter((item) => packages.find((product) => product.id === item.packageId)?.type === "pass" && !item.refunded)
    .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt) || (b.expireAt ?? "").localeCompare(a.expireAt ?? ""))[0];
}

const SOLD = new Set<DemoOrder["status"]>(["已支付", "退款中", "已退款"]);

/**
 * Seeds the group class-pack cards that the demo's paid class-pack orders bought, linked to their
 * orders. (Passes and private packs are already on the seed members.) About one class a week has
 * been used since purchase; a refunded order's card is already refunded. A pass bought but not yet
 * activated is linked to, and dated by, the order that bought it.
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
      expireAt: product.validDays ? addDays(day, product.validDays - 1) : undefined,
      purchasedAt: day,
      activatedAt: day,
      frozen: false,
      refunded,
      activities: [],
    };
    cardsByMember.set(order.memberId, [...(cardsByMember.get(order.memberId) ?? []), card]);
  }
  // A pass bought but not yet activated was bought by the member's latest paid order for it.
  const pendingPassOrder = new Map<string, DemoOrder>();
  for (const order of orders) {
    if (order.status !== "已支付" || !order.paidAt || packages.find((item) => item.id === order.packageId)?.type !== "pass") continue;
    const previous = pendingPassOrder.get(order.memberId);
    if (!previous || order.paidAt > (previous.paidAt ?? "")) pendingPassOrder.set(order.memberId, order);
  }
  return members.map((member) => {
    const extra = cardsByMember.get(member.id) ?? [];
    const order = pendingPassOrder.get(member.id);
    const pending = order && !member.monthlyActivatedAt && member.monthlyPackageId === order.packageId
      ? member.cards.find((card) => card.packageId === order.packageId && !card.activatedAt && !card.refunded && !card.orderId)
      : undefined;
    if (!extra.length && !pending) return member;
    const day = order?.paidAt?.slice(0, 10);
    const cards = member.cards.map((card) => card === pending && order && day ? { ...card, orderId: order.id, purchasedAt: day } : card);
    return { ...member, ...(pending && day ? { monthlyPurchasedAt: day } : {}), cards: [...cards, ...extra] };
  });
}

/* ─── Bookings ───────────────────────────────────── */

/** A 小班课 class pack (such as 10 节课时包), as opposed to a pass or a private pack. */
/** Orders a card can be priced from: the ledger 订单管理 shows. */
export type PricedOrder = Pick<DemoOrder, "id" | "actualAmount">;

/**
 * What a card was bought for: its order's 实付 when it came from one (so a 积分抵扣 or 其他优惠
 * lowers it), else the package's list price. 预收余额 and 消课确认 both value a card at this, so
 * the balance always moves by exactly 现金收入 − 消课确认.
 */
export function cardPaid(card: Pick<MemberCard, "orderId">, product: Pick<PackageProduct, "price"> | undefined, orders: PricedOrder[] = []): number {
  const order = card.orderId ? orders.find((item) => item.id === card.orderId) : undefined;
  return order && order.actualAmount > 0 ? order.actualAmount : product?.price ?? 0;
}

/** One session's worth on a class-pack card: what it was bought for ÷ its sessions. */
export const sessionValue = (card: Pick<MemberCard, "orderId">, product: Pick<PackageProduct, "price" | "sessions"> | undefined, orders: PricedOrder[] = []) =>
  product?.sessions ? cardPaid(card, product, orders) / product.sessions : 0;

export const isGroupPack = (product?: PackageProduct): product is PackageProduct =>
  product?.type === "class_pack" && product.scope !== "private";

/**
 * The 小班课 class pack a booking draws on: not refunded, frozen or expired, with a class left.
 * The one that expires first goes first, then the oldest.
 */
export function groupPackFor(member: Member, packages: PackageProduct[], today: string = localDate()): MemberCard | undefined {
  return member.cards
    .filter((card) => isGroupPack(packages.find((product) => product.id === card.packageId))
      && !card.refunded && !card.frozen && (card.remainingSessions ?? 0) > 0 && (!card.expireAt || card.expireAt >= today))
    .sort((a, b) => (a.expireAt ?? "9999").localeCompare(b.expireAt ?? "9999") || a.purchasedAt.localeCompare(b.purchasedAt))[0];
}

/**
 * The member's 小班课 class packs that still hold classes (可用 or 预约冻结), leaving out refunded
 * and expired ones. A frozen pack still counts: its classes are owed, just paused.
 */
export function openGroupPacks(member: Member, packages: PackageProduct[], today: string = localDate()): Array<{ card: MemberCard; product: PackageProduct; left: number }> {
  return member.cards.flatMap((card) => {
    const product = packages.find((item) => item.id === card.packageId);
    const left = (card.remainingSessions ?? 0) + (card.heldSessions ?? 0);
    return isGroupPack(product) && !card.refunded && left > 0 && (!card.expireAt || card.expireAt >= today) ? [{ card, product, left }] : [];
  });
}

/**
 * The card a 扣次 booking takes its session from, and what one session is worth: the member's
 * private pack for a 私教 session, their 小班课 class pack for a group class.
 */
export function chargeForBooking(
  member: Member,
  packages: PackageProduct[],
  format: ClassFormat = "私教",
  today: string = localDate(),
  orders: PricedOrder[] = [],
): { cardId: string; value: number } | undefined {
  const productOf = (card: MemberCard) => packages.find((product) => product.id === card.packageId);
  const usable = (card: MemberCard) => !card.refunded && (card.remainingSessions ?? 0) > 0;
  const card = format === "团课"
    ? groupPackFor(member, packages, today)
    : member.cards.find((item) => item.packageId === member.privatePackageId && usable(item))
      ?? member.cards.find((item) => productOf(item)?.scope === "private" && usable(item));
  if (!card) return undefined;
  const product = productOf(card);
  return { cardId: card.id, value: sessionValue(card, product, orders) };
}

export type BookingEligibility = {
  ok: boolean;
  reason: string;
  benefit: Reservation["benefit"];
  /** What the booking will use, for the booking forms: 月卡权益, or 扣次 1 次 and what is left. */
  label: string;
  /** Why a 小班课 is paid from a class pack although the member has a pass. */
  note?: string;
  /**
   * The class can't take this booking (课程已满, or 已预约此课程): another class would do, a new card
   * wouldn't, so the forms say 请选择其他课程 rather than 请先办卡.
   */
  otherClass?: boolean;
};

/** Whether the member already holds a seat in the class (booked, checked in or marked 缺席), leaving out one booking. */
export const alreadyBooked = (memberId: string, sessionId: string, reservations: Array<Pick<Reservation, "id" | "memberId" | "sessionId" | "status">>, except?: string) =>
  reservations.some((item) => item.id !== except && item.memberId === memberId && item.sessionId === sessionId && holdsSeat(item.status));

/**
 * Whether a member can book a class, and what it will use: the class must have a seat left and not
 * already hold one of theirs, and they need a card that pays for it (bookingEligibility).
 */
export function canBookClass(
  member: Member,
  session: Pick<ClassSession, "id" | "classId" | "date" | "booked">,
  { templates, packages, reservations, today = localDate() }: { templates: Pick<ClassTemplate, "id" | "capacity" | "format">[]; packages: PackageProduct[]; reservations: Reservation[]; today?: string },
): BookingEligibility {
  const refuse = (reason: string): BookingEligibility => ({ ok: false, reason, benefit: "无", label: "", otherClass: true });
  if (alreadyBooked(member.id, session.id, reservations)) return refuse("已预约此课程");
  if (seatsLeft(session, templates) <= 0) return refuse("课程已满");
  const format = templates.find((template) => template.id === session.classId)?.format ?? "团课";
  return bookingEligibility(member, { date: session.date, format }, { packages, reservations, today });
}

/**
 * Whether a member can book a class, and what pays for it. A 私教 session comes out of the private
 * pack. A 小班课 uses the member's pass while it is valid and has a class left for that day
 * (月卡 and 季卡 allow one a day); otherwise one class comes out of a 小班课 class pack.
 */
export function bookingEligibility(
  member: Member,
  session: { date: string; format: ClassFormat },
  { packages, reservations, today = localDate() }: { packages: PackageProduct[]; reservations: Reservation[]; today?: string },
): BookingEligibility {
  if (session.format === "私教") {
    return member.privateRemaining > 0 && !member.privateFrozen
      ? { ok: true, reason: "", benefit: "扣次 1 次", label: `扣次 1 次（剩余 ${member.privateRemaining} 次）` }
      : { ok: false, reason: "私教次数不足", benefit: "无", label: "" };
  }
  // A pass waiting for its first class (待激活) can pay: that class's 签到 starts it.
  const passPending = computeMonthlyStatus(member, today) === "待激活" && !member.monthlyFrozen && !member.monthlyRefunded;
  const passBookable = isMonthlyBookable(member, today) || passPending;
  const passProduct = packages.find((item) => item.id === member.monthlyPackageId);
  const dailyLimit = passProduct?.dailyLimit;
  const passBookedThatDay = reservations.filter((item) =>
    item.memberId === member.id && item.date === session.date && item.benefit === "月卡权益" && holdsSeat(item.status)).length;
  const dayUsed = passBookable && dailyLimit != null && passBookedThatDay >= dailyLimit;
  if (passBookable && !dayUsed) {
    return {
      ok: true,
      reason: "",
      benefit: "月卡权益",
      label: "月卡权益",
      ...(passPending ? { note: `${passProduct?.name ?? "月卡"}待激活：签到后从上课当天起算，有效 ${passProduct?.validDays ?? 30} 天` } : {}),
    };
  }

  const pack = groupPackFor(member, packages, today);
  const dayUsedText = `月卡当天已约 ${passBookedThatDay} 节小班课`;
  if (pack) {
    const name = packages.find((item) => item.id === pack.packageId)?.name ?? "课时包";
    return {
      ok: true,
      reason: "",
      benefit: "扣次 1 次",
      label: `扣次 1 次 · ${name}（剩余 ${pack.remainingSessions ?? 0} 次）`,
      ...(dayUsed ? { note: `${dayUsedText}（每天最多 ${dailyLimit} 节），本节从课时包扣次` } : {}),
    };
  }
  return { ok: false, reason: dayUsed ? dayUsedText : "无有效月卡或课时包", benefit: "无", label: "" };
}

/** The pack a 扣次 booking draws on, by name (such as 10 节课时包). */
export function bookingPackName(booking: Pick<Reservation, "benefit" | "cardId">, member: Member | undefined, packages: PackageProduct[]): string | undefined {
  if (booking.benefit !== "扣次 1 次" || !booking.cardId) return undefined;
  const card = member?.cards.find((item) => item.id === booking.cardId);
  return packages.find((item) => item.id === card?.packageId)?.name;
}

/**
 * What a booking's 权益 came to, as 预约管理, 会员详情 and 排课's roster show it. A 扣次 booking
 * holds 1 次 until 签到 uses it, or 缺席 does under 预约即扣; 取消 and an uncharged 缺席 give it
 * back. A pass booking is used by its 签到.
 */
export function bookingOutcome(booking: Pick<Reservation, "benefit" | "status" | "noShowCharged">): string {
  if (booking.benefit === "扣次 1 次") {
    if (booking.status === "已确认") return "冻结 1 次";
    if (booking.status === "已签到") return "已扣 1 次";
    if (booking.status === "未到" && booking.noShowCharged) return "已扣 1 次（缺席）";
    return "已退回 1 次";
  }
  if (booking.benefit === "月卡权益") {
    if (booking.status === "已确认") return "月卡权益";
    return booking.status === "已签到" ? "月卡权益 · 已使用" : "月卡权益 · 未使用";
  }
  return "无";
}

type Hold = "reserved" | "used" | "released";
const holdOf = (status: Reservation["status"] | null, noShowCharged = false): Hold =>
  status === "已确认" ? "reserved" : status === "已签到" || (status === "未到" && noShowCharged) ? "used" : "released";
/** What each state takes from the member's sessions, from before booking: [可用, 预约冻结]. */
const HOLD: Record<Hold, [number, number]> = { reserved: [-1, 1], used: [-1, 0], released: [0, 0] };

/**
 * Moves a 扣次 booking from one status to another (`from` = null for a new booking). Booking holds
 * a session (可用 → 预约冻结), 签到 uses it up, and cancelling or 未到 gives it back: the member page's
 * "完成上课后扣次；取消或缺席不扣次". Under 设置's 预约即扣 a 私教 未到 uses it up too: the booking's
 * `noShowCharged` says so for `from`, `toCharged` for `to`. A session from a refunded card is not given back.
 *
 * A private session moves the member's private balance (可用 and 预约冻结) along with its card. A
 * 小班课 class pack keeps its own count on the card (`remainingSessions` and `heldSessions`).
 */
export function applyBookingStatus(
  member: Member,
  booking: Pick<Reservation, "benefit" | "cardId" | "noShowCharged">,
  from: Reservation["status"] | null,
  to: Reservation["status"],
  packages: PackageProduct[],
  toCharged = false,
): Member {
  if (booking.benefit !== "扣次 1 次") return member;
  const [availableFrom, heldFrom] = HOLD[holdOf(from, booking.noShowCharged)];
  const [availableTo, heldTo] = HOLD[holdOf(to, toCharged)];
  const card = booking.cardId ? member.cards.find((item) => item.id === booking.cardId) : undefined;
  const available = card?.refunded ? 0 : availableTo - availableFrom;
  const held = heldTo - heldFrom;
  if (!available && !held) return member;
  if (card && isGroupPack(packages.find((product) => product.id === card.packageId))) {
    return {
      ...member,
      cards: member.cards.map((item) => item.id === card.id ? {
        ...item,
        remainingSessions: Math.max(0, (item.remainingSessions ?? 0) + available),
        heldSessions: Math.max(0, (item.heldSessions ?? 0) + held),
      } : item),
    };
  }
  return {
    ...member,
    privateRemaining: Math.max(0, member.privateRemaining + available),
    frozen: Math.max(0, member.frozen + held),
    cards: card && available
      ? member.cards.map((item) => item.id === card.id ? { ...item, remainingSessions: Math.max(0, (item.remainingSessions ?? 0) + available) } : item)
      : member.cards,
  };
}

/**
 * A member's 最近上课: the later of the date their record starts with (`baseline`) and their latest
 * 签到 dated today or earlier. A check-in for a future class doesn't count yet. It is worked out
 * from the bookings each time, so 撤销签到 falls back to the next latest class rather than to a
 * date remembered when that one was checked in.
 */
export function lastClassDate(
  baseline: string | undefined,
  bookings: Array<Pick<Reservation, "memberId" | "date" | "status">>,
  memberId: string,
  today: string = localDate(),
): string | undefined {
  return bookings.reduce<string | undefined>(
    (latest, booking) => booking.memberId === memberId && booking.status === "已签到" && booking.date <= today && (!latest || booking.date > latest)
      ? booking.date
      : latest,
    baseline,
  );
}

/**
 * Starts a pass that waits for the member's first class (`startsOnFirstClass`): it runs from the
 * earliest 月卡权益 class they were checked in to since buying it, for the pass's validDays, the
 * same span as a pass that starts when bought. It is worked out from the bookings each time, so
 * undoing that 签到 moves the start to the next class checked in, or back to 待激活. Only the
 * member's current pass is started this way, and the member's 月卡 fields follow it; passes that
 * started when bought, and an older pass left waiting behind a newer one, are left alone.
 */
export function withPassActivation(
  member: Member,
  bookings: Array<Pick<Reservation, "memberId" | "date" | "status" | "benefit">>,
  packages: PackageProduct[],
  today: string = localDate(),
): Member {
  const current = currentPassCard(member.cards, packages);
  const validDays = packages.find((product) => product.id === current?.packageId)?.validDays;
  if (!current?.startsOnFirstClass || !validDays) return member;
  const activatedAt = bookings
    .filter((booking) => booking.memberId === member.id && booking.benefit === "月卡权益" && booking.status === "已签到" && booking.date >= current.purchasedAt)
    .reduce<string | undefined>((first, booking) => !first || booking.date < first ? booking.date : first, undefined);
  // validDays days counting the first class's day, the same span as a pass that starts when bought.
  const expireAt = activatedAt ? addDays(activatedAt, validDays - 1) : undefined;
  if (current.activatedAt === activatedAt && current.expireAt === expireAt) return member;
  const next = {
    ...member,
    cards: member.cards.map((card) => card.id === current.id ? { ...card, activatedAt, expireAt } : card),
    monthlyActivatedAt: activatedAt,
    expiry: expireAt,
  };
  return { ...next, monthlyStatus: computeMonthlyStatus(next, today) };
}

/** How a pass starting, moving or going back to 待激活 reads in the member's activity log. */
export function passActivationText(before: Pick<Member, "monthlyActivatedAt" | "expiry">, after: Pick<Member, "monthlyActivatedAt" | "expiry">): string | undefined {
  if (before.monthlyActivatedAt === after.monthlyActivatedAt) return undefined;
  if (!after.monthlyActivatedAt) return "撤销首次签到，月卡恢复待激活";
  return `${before.monthlyActivatedAt ? "月卡起算日改为" : "首次签到，月卡激活：自"} ${after.monthlyActivatedAt} 起，有效期至 ${after.expiry}`;
}

/** How a status change reads in the member's activity log. */
export function bookingActivity(className: string, from: Reservation["status"], to: Reservation["status"], value?: number): string {
  if (to === "已签到") return `${from === "未到" ? "补签到" : "签到"}：${className}${value ? `，扣 1 次，确认消课 ¥${Math.round(value).toLocaleString()}` : ""}`;
  if (to === "已取消") return `取消预约：${className}`;
  if (to === "未到") return `标记缺席：${className}`;
  return `${from === "已签到" ? "撤销签到" : "恢复预约"}：${className}`;
}
