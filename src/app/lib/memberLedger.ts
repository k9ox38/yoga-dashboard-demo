import { daysBetween, localDate, localDateTime } from "./dates";
import { privateStatus } from "./cardStatus";
import { currentPassCard, openGroupPacks } from "./memberCards";
import type { BenefitEntry, BenefitKind, Member, MemberActivity, MemberCard, PackageProduct, Reservation } from "../components/data";
import type { DemoOrder } from "./demoCommerce";

/*
 * The member page's 权益流水 (what each card gained, used or held) and 操作记录 (who did what).
 *
 * 权益流水 is worked out by comparing the member before and after an action, so any action that
 * moves a card is recorded with the balance it left, whatever the action was. The demo's records
 * from before it was opened don't hold every class taken, so those members start from a 期初余额
 * line, as on a bank statement, with the purchases and refunds that have orders listed below it.
 */

type Note = Pick<BenefitEntry, "reason" | "actor">;
type Change = Pick<BenefitEntry, "change" | "direction">;

const PASS_USED: Change = { change: "上课 1 节", direction: "out" };
const PASS_USE_UNDONE: Change = { change: "撤销上课 1 节", direction: "in" };

const kindOf = (product: PackageProduct): BenefitKind =>
  product.type === "pass" ? "pass" : product.scope === "private" ? "private" : "group";

const packBalance = (available: number, held: number, frozen: boolean) =>
  `可用 ${available} 次${held ? ` · 冻结 ${held} 次` : ""}${frozen ? " · 卡包已冻结" : ""}`;

/** Whether the member holds another, still-valid card of the same product (two 私教 10 次课时包, say). */
const hasTwin = (card: MemberCard, member: Member) =>
  member.cards.some((other) => other.id !== card.id && other.packageId === card.packageId && !other.refunded);

/** A pack's name in 权益流水, with its purchase date when the member holds two of it, as 用户卡包 tells them apart. */
export function packLabel(card: MemberCard, product: PackageProduct, member: Member): string {
  return product.type !== "pass" && hasTwin(card, member) ? `${product.name}（${card.purchasedAt.slice(5, 10)} 购）` : product.name;
}

function cardBalance(card: MemberCard, product: PackageProduct, member: Member, today: string, packages: PackageProduct[]): string {
  const kind = kindOf(product);
  if (kind === "private") {
    if (member.privateRefunded || card.refunded) return "已失效";
    const total = packBalance(member.privateRemaining, member.frozen, member.privateFrozen);
    // With more than one 私教 pack, this pack's own 可用 first (as 用户卡包 shows it), then the member's
    // total (会员管理's figure); sessions held by bookings are kept on the member, not on a pack.
    const privatePacks = member.cards.filter((other) => !other.refunded && packages.find((item) => item.id === other.packageId)?.scope === "private").length;
    return privatePacks > 1 ? `可用 ${card.remainingSessions ?? 0} 次 · 私教合计 ${total}` : total;
  }
  if (card.refunded) return "已失效";
  if (kind === "group") return packBalance(card.remainingSessions ?? 0, card.heldSessions ?? 0, card.frozen);
  if (!card.activatedAt) return "待激活";
  if (!card.expireAt) return "长期有效";
  return `${card.expireAt < today ? "已到期 " : "有效期至 "}${card.expireAt}${card.frozen ? " · 已冻结" : ""}`;
}

/** How a move in free (可用) and held (预约冻结) sessions reads; undefined when neither moved. */
function sessionChange(available: number, held: number): Change | undefined {
  const total = available + held;
  if (total) return { change: `${total > 0 ? "+" : ""}${total} 次`, direction: total > 0 ? "in" : "out" };
  if (!held) return undefined;
  return { change: held > 0 ? `冻结 ${held} 次` : `退回 ${-held} 次`, direction: "none" };
}

function passChange(before: MemberCard | undefined, after: MemberCard, product: PackageProduct): Change | undefined {
  if (!before) return { change: `+${product.validDays ?? 0} 天`, direction: "in" };
  if (after.refunded && !before.refunded) return { change: "退款失效", direction: "out" };
  if (after.activatedAt !== before.activatedAt) {
    if (!after.activatedAt) return { change: "恢复待激活", direction: "none" };
    return { change: before.activatedAt ? "起算日变更" : "激活", direction: "none" };
  }
  if (after.expireAt && before.expireAt && after.expireAt !== before.expireAt) {
    const days = daysBetween(before.expireAt, after.expireAt);
    return { change: `${days > 0 ? "+" : ""}${days} 天`, direction: days > 0 ? "in" : "out" };
  }
  return undefined;
}

const freezeChange = (before: MemberCard | undefined, after: MemberCard): Change | undefined =>
  before && before.frozen !== after.frozen && !after.refunded ? { change: after.frozen ? "冻结卡包" : "解冻卡包", direction: "none" } : undefined;

/** What an action did to the member's cards, one entry for each card it moved. */
export function benefitChanges(before: Member, after: Member, packages: PackageProduct[], note: Note, now: string = localDateTime()): BenefitEntry[] {
  const productOf = (card: MemberCard) => packages.find((product) => product.id === card.packageId);
  const earlier = new Map(before.cards.map((card) => [card.id, card]));
  const entry = (kind: BenefitKind, card: string, change: Change, balance: string): BenefitEntry =>
    ({ id: crypto.randomUUID(), time: now, kind, card, ...change, balance, ...note });
  const entries: BenefitEntry[] = [];

  for (const card of after.cards) {
    const product = productOf(card);
    const previous = earlier.get(card.id);
    if (!product || card === previous || kindOf(product) === "private" || previous?.refunded) continue;
    const kind = kindOf(product);
    let change: Change | undefined;
    if (kind === "pass") change = passChange(previous, card, product);
    else if (card.refunded) change = sessionChange(-(card.remainingSessions ?? 0) - (card.heldSessions ?? 0), 0) ?? { change: "退款失效", direction: "out" };
    else change = sessionChange((card.remainingSessions ?? 0) - (previous?.remainingSessions ?? 0), (card.heldSessions ?? 0) - (previous?.heldSessions ?? 0));
    change ??= freezeChange(previous, card);
    if (change) entries.push(entry(kind, packLabel(card, product, after), change, cardBalance(card, product, after, now.slice(0, 10), packages)));
  }

  // Private sessions are one balance on the member, whichever pack they came from.
  const privateCards = after.cards.filter((card) => { const product = productOf(card); return product && kindOf(product) === "private"; });
  const moved = privateCards.find((card) => card !== earlier.get(card.id))
    ?? privateCards.find((card) => card.packageId === after.privatePackageId) ?? privateCards[0];
  const product = moved && productOf(moved);
  if (moved && product) {
    const previous = earlier.get(moved.id);
    const change = sessionChange(after.privateRemaining - before.privateRemaining, after.frozen - before.frozen)
      ?? (moved.refunded && previous && !previous.refunded ? { change: "退款失效", direction: "out" as const } : freezeChange(previous, moved));
    if (change) entries.push(entry("private", packLabel(moved, product, after), change, cardBalance(moved, product, after, now.slice(0, 10), packages)));
  }
  return entries;
}

/** Adds what an action did to the member's 权益流水. Says why with `note`, or else with the action it just logged. */
export function withBenefitLog(before: Member, after: Member, packages: PackageProduct[], note?: Note): Member {
  const logged = after.activities[0];
  const entries = benefitChanges(before, after, packages, note ?? { reason: logged?.description ?? "", actor: logged?.actor ?? "" });
  return entries.length ? { ...after, benefitLog: [...entries, ...after.benefitLog] } : after;
}

/**
 * A class taken on a pass (or that 签到 undone). It moves no balance, so comparing cards can't see
 * it, but it is what the pass was used for.
 */
export function withPassUse(member: Member, packages: PackageProduct[], undone: boolean, note: Note, now: string = localDateTime()): Member {
  const card = currentPassCard(member.cards, packages);
  const product = packages.find((item) => item.id === card?.packageId);
  if (!card || !product) return member;
  const entry: BenefitEntry = {
    id: crypto.randomUUID(), time: now, kind: "pass", card: product.name,
    ...(undone ? PASS_USE_UNDONE : PASS_USED), balance: cardBalance(card, product, member, now.slice(0, 10), packages), ...note,
  };
  return { ...member, benefitLog: [entry, ...member.benefitLog] };
}

/* ─── 操作记录 wording ─────────────────────────────── */

/** A class with when it is, e.g. 进阶强化（12-21 06:30）. */
export const classWithTime = (booking: Pick<Reservation, "className" | "date" | "time">) =>
  `${booking.className}（${booking.date.slice(5)} ${booking.time}）`;

/** How an order that hasn't given the member a card reads; undefined for a paid or refunded one. */
export function orderActivity(order: Pick<DemoOrder, "status" | "packageName" | "orderNo">): string | undefined {
  const what = `${order.packageName}（订单 ${order.orderNo}）`;
  if (order.status === "待支付") return `创建订单，待支付：${what}`;
  if (order.status === "支付失败") return `订单支付失败：${what}`;
  if (order.status === "已关闭") return `关闭订单：${what}`;
  if (order.status === "退款中") return `申请退款：${what}`;
  return undefined;
}

const PROFILE_FIELDS = { name: "姓名", phone: "手机号", wechat: "微信绑定", notes: "备注" } as const;

type ProfileField = keyof typeof PROFILE_FIELDS;
/** A profile value as people read it: 已绑定 rather than true, （空） for an empty note. */
const profileValue = (field: ProfileField, value: unknown) =>
  field === "wechat" ? (value ? "已绑定" : "未绑定") : value === "" || value == null ? "（空）" : value;

/**
 * What a profile edit changed: the 操作记录 line (编辑会员资料：手机号、备注) and, under each field's name,
 * its value before and after for 审计日志. Undefined when the edit changed nothing.
 */
export function profileChange(before: Member, changes: Partial<Member>): Pick<MemberActivity, "description" | "before" | "after"> | undefined {
  const changed = (Object.keys(PROFILE_FIELDS) as ProfileField[]).filter((field) => field in changes && changes[field] !== before[field]);
  if (!changed.length) return undefined;
  const values = (source: Partial<Member>) => Object.fromEntries(changed.map((field) => [PROFILE_FIELDS[field], profileValue(field, source[field])]));
  return { description: `编辑会员资料：${changed.map((field) => PROFILE_FIELDS[field]).join("、")}`, before: values(before), after: values(changes) };
}

/** Which profile fields an edit changed, e.g. 编辑会员资料：手机号、备注; undefined when it changed none. */
export const profileActivity = (before: Member, changes: Partial<Member>): string | undefined => profileChange(before, changes)?.description;

/* ─── What the demo's records already say ───────────── */

const ORDER_DESK = "管理员 · 订单管理";
const BOOKING_END: Partial<Record<Reservation["status"], string>> = { 已签到: "，已签到", 已取消: "，已取消", 未到: "，已标记缺席" };
const newestFirst = (a: { time: string }, b: { time: string }) => b.time.localeCompare(a.time);

/**
 * Fills both logs from the demo's own orders and bookings. Only things with a recorded time are
 * listed; when a booking was cancelled or marked 缺席 isn't recorded, so that is said on the booking.
 */
export function withSeedHistory(members: Member[], orders: DemoOrder[], bookings: Reservation[], packages: PackageProduct[], today: string = localDate()): Member[] {
  const productOf = (id?: string) => packages.find((item) => item.id === id);
  return members.map((member) => {
    const activities: MemberActivity[] = [{ id: `${member.id}-joined`, time: member.joinedAt, description: "登记会员资料", actor: "管理员" }];
    const history: BenefitEntry[] = [];

    for (const order of orders.filter((item) => item.memberId === member.id)) {
      const product = productOf(order.packageId);
      const what = `${order.packageName}（订单 ${order.orderNo}）`;
      const log = (key: string, time: string, description: string, change?: Change, balance?: string) => {
        activities.push({ id: `${order.id}-${key}`, time, description, actor: ORDER_DESK });
        if (change && product) history.push({ id: `${order.id}-${key}-benefit`, time, kind: kindOf(product), card: product.name, ...change, ...(balance ? { balance } : {}), reason: description, actor: ORDER_DESK });
      };
      if (!order.paidAt) {
        const description = orderActivity(order);
        if (description) log("order", order.createdAt, description);
        continue;
      }
      const amount = product?.type === "pass" ? `${product.validDays ?? 0} 天` : `${product?.sessions ?? 0} 次`;
      log("paid", order.paidAt, `办理：${what}`, { change: `+${amount}`, direction: "in" });
      if (order.refundedAt) {
        log("refunded", order.refundedAt, `退款：${order.packageName} ¥${(order.refundAmount ?? order.actualAmount).toLocaleString()}（订单 ${order.orderNo}），卡包已失效`,
          product?.type === "pass" ? { change: "退款失效", direction: "out" } : { change: `-${amount}`, direction: "out" }, "已失效");
      }
    }

    for (const booking of bookings.filter((item) => item.memberId === member.id)) {
      const held = booking.benefit === "扣次 1 次" && booking.status === "已确认";
      const description = `预约课程：${classWithTime(booking)}${held ? "，冻结 1 次" : BOOKING_END[booking.status] ?? ""}`;
      activities.push({ id: `${booking.id}-booked`, time: booking.bookedAt, description, actor: "学员自行操作", ref: booking.id });
      const product = productOf(member.cards.find((card) => card.id === booking.cardId)?.packageId);
      if (held && product) history.push({ id: `${booking.id}-held`, time: booking.bookedAt, kind: kindOf(product), card: product.name, change: "冻结 1 次", direction: "none", reason: description, actor: "学员自行操作" });
    }

    const opening = (card: MemberCard): BenefitEntry[] => {
      const product = productOf(card.packageId);
      return product ? [{
        id: `${card.id}-opening`, time: today, kind: kindOf(product), card: packLabel(card, product, member), change: "期初余额", direction: "none",
        balance: cardBalance(card, product, member, today, packages), reason: product.type === "pass" && !card.activatedAt ? "已购卡，首次上课后起算" : "此前的上课未逐笔记录，已计入余额", actor: "系统", opening: true,
      }] : [];
    };
    const pass = currentPassCard(member.cards, packages);
    const privateCard = privateStatus(member) === "有次数" ? member.cards.find((card) => card.packageId === member.privatePackageId && !card.refunded) : undefined;
    const openings = [...(pass ? [pass] : []), ...openGroupPacks(member, packages, today).map((item) => item.card), ...(privateCard ? [privateCard] : [])].flatMap(opening);

    return { ...member, activities: activities.sort(newestFirst), benefitLog: [...openings, ...history.sort(newestFirst)] };
  });
}
