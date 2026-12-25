import { addDays } from "./dates";
import type { ClassSession, ClassTemplate, Member, PackageProduct, Reservation } from "../components/data";
import { cardPaid, sessionValue, type PricedOrder } from "./memberCards";

/*
 * 消课确认收入 from the live store. A 月卡 / 季卡 is earned by the day: what it was bought for ÷ valid
 * days for each day it runs. A class pack (私教 or 小班) is earned by the class: what it was bought
 * for ÷ sessions at 签到. "Bought for" is the order's 实付 (lib/memberCards cardPaid).
 * These are exactly the amounts 预收余额 (lib/reportMetrics) loses, so a day's 消课 equals the fall
 * in the balance that day when nothing is bought or refunded.
 */

export type RecognitionSource = {
  members: Member[];
  packages: PackageProduct[];
  reservations: Reservation[];
  sessions: ClassSession[];
  templates: ClassTemplate[];
  /** The order ledger, so a card is earned at what was paid for it. */
  orders?: PricedOrder[];
};

export type DayRecognition = {
  /** Passes running that day. */
  passes: { cards: number; amount: number };
  /** Private sessions used: checked in, or `noShows` charged under 预约即扣; `waiting` are booked for the day and not checked in yet. */
  privateClasses: { sessions: number; amount: number; waiting: number; noShows: number };
  /** Checked-in group classes paid from a class pack. */
  groupPacks: { sessions: number; amount: number };
  total: number;
};

/** The days a pass card earns on: from its activation or its last `validDays` days, whichever is later, to its expiry. */
function passEarns(day: string, activatedAt: string | undefined, expireAt: string | undefined, validDays: number): boolean {
  if (!activatedAt || !expireAt || activatedAt > day || day > expireAt) return false;
  return day >= addDays(expireAt, -(validDays - 1));
}

export function recognitionOn(day: string, { members, packages, reservations, sessions, templates, orders = [] }: RecognitionSource): DayRecognition {
  const product = (id?: string) => packages.find((item) => item.id === id);
  const passes = { cards: 0, amount: 0 };
  for (const member of members) {
    for (const card of member.cards) {
      const pass = product(card.packageId);
      if (pass?.type !== "pass" || !pass.validDays || card.refunded || card.frozen) continue;
      if (!passEarns(day, card.activatedAt, card.expireAt, pass.validDays)) continue;
      passes.cards += 1;
      passes.amount += cardPaid(card, pass, orders) / pass.validDays;
    }
  }

  const privateClasses = { sessions: 0, amount: 0, waiting: 0, noShows: 0 };
  const groupPacks = { sessions: 0, amount: 0 };
  for (const booking of reservations) {
    if (booking.date !== day || booking.benefit !== "扣次 1 次") continue;
    const session = sessions.find((item) => item.id === booking.sessionId);
    const template = templates.find((item) => item.id === session?.classId) ?? templates.find((item) => item.name === booking.className);
    const isPrivate = template?.format === "私教";
    if (booking.status === "已确认" && isPrivate) privateClasses.waiting += 1;
    // Under 预约即扣 a 私教 no-show used its 次 too, so it is earned like a 签到.
    const chargedNoShow = booking.status === "未到" && booking.noShowCharged && isPrivate;
    if (booking.status !== "已签到" && !chargedNoShow) continue;
    if (chargedNoShow) privateClasses.noShows += 1;
    const value = booking.chargeValue ?? unitValue(members.find((item) => item.id === booking.memberId), packages, booking.cardId, orders);
    const bucket = isPrivate ? privateClasses : groupPacks;
    bucket.sessions += 1;
    bucket.amount += value;
  }

  return { passes, privateClasses, groupPacks, total: passes.amount + privateClasses.amount + groupPacks.amount };
}

/** A session's worth for bookings made before the charge was recorded: on the booking's card, else the member's private pack. */
function unitValue(member: Member | undefined, packages: PackageProduct[], cardId: string | undefined, orders: PricedOrder[]): number {
  const card = member?.cards.find((item) => item.id === cardId);
  if (card) return sessionValue(card, packages.find((item) => item.id === card.packageId), orders);
  const pack = packages.find((item) => item.id === member?.privatePackageId);
  return pack?.sessions ? pack.price / pack.sessions : 0;
}
