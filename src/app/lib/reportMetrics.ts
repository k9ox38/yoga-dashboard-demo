import { addDays, daysBetween, localDate, parseLocalDate } from "./dates";
import { computeMonthlyStatus, isMonthlyBookable } from "./cardStatus";
import { cardPaid, groupPackFor, openGroupPacks, sessionValue, type PricedOrder } from "./memberCards";
import type { ClassSession, ClassTemplate, Member, PackageProduct, Reservation } from "../components/data";
import type { DemoOrder, DemoReconRecord } from "./demoCommerce";

/* ─── Report periods ─────────────────────────────── */

export const PERIOD_PRESETS = ["本周", "本月", "上月", "本季度", "本年"] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

export type PeriodRange = {
  preset: PeriodPreset;
  start: string;
  end: string;
  label: string;
  compareLabel: string;
};

const monthName = (date: Date) => `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`;
const monthDay = (day: string) => day.slice(5);
const noon = (year: number, month: number, day: number) => new Date(year, month, day, 12, 0, 0, 0);

/** Calendar range for a preset, relative to the local `today` (weeks start on Monday). */
export function periodRange(preset: PeriodPreset, today: Date = new Date()): PeriodRange {
  const todayKey = localDate(today);
  const y = today.getFullYear();
  const m = today.getMonth();
  switch (preset) {
    case "本周": {
      const start = addDays(todayKey, -((today.getDay() + 6) % 7));
      const end = addDays(start, 6);
      return { preset, start, end, label: `本周 ${monthDay(start)} – ${monthDay(end)}`, compareLabel: "上周" };
    }
    case "本月":
      return {
        preset,
        start: localDate(noon(y, m, 1)),
        end: localDate(noon(y, m + 1, 0)),
        label: `${monthName(noon(y, m, 1))}（截至 ${monthDay(todayKey)}）`,
        compareLabel: monthName(noon(y, m - 1, 1)),
      };
    case "上月":
      return {
        preset,
        start: localDate(noon(y, m - 1, 1)),
        end: localDate(noon(y, m, 0)),
        label: monthName(noon(y, m - 1, 1)),
        compareLabel: monthName(noon(y, m - 2, 1)),
      };
    case "本季度": {
      const q = Math.floor(m / 3);
      const prev = noon(y, q * 3 - 3, 1);
      return {
        preset,
        start: localDate(noon(y, q * 3, 1)),
        end: localDate(noon(y, q * 3 + 3, 0)),
        label: `${y} 年第 ${q + 1} 季度`,
        compareLabel: `${prev.getFullYear()} 年第 ${Math.floor(prev.getMonth() / 3) + 1} 季度`,
      };
    }
    case "本年":
      return { preset, start: `${y}-01-01`, end: `${y}-12-31`, label: `${y} 年`, compareLabel: `${y - 1} 年` };
  }
}

export function rangeText(range: Pick<PeriodRange, "start" | "end">): string {
  return range.start.slice(0, 4) === range.end.slice(0, 4)
    ? `${range.start} – ${monthDay(range.end)}`
    : `${range.start} – ${range.end}`;
}

/** Last day of the range that has already happened (charts never run into the future). */
export function rangeAnchor(range: Pick<PeriodRange, "end">, today: Date = new Date()): Date {
  const todayKey = localDate(today);
  return parseLocalDate(range.end < todayKey ? range.end : todayKey);
}

/** Monday-start labels (M/D) for the `count` weeks ending with the week containing `anchor`. */
export function recentWeekLabels(count: number, anchor: Date = new Date()): string[] {
  const anchorKey = localDate(anchor);
  const monday = addDays(anchorKey, -((anchor.getDay() + 6) % 7));
  return Array.from({ length: count }, (_, index) => {
    const day = parseLocalDate(addDays(monday, (index - count + 1) * 7));
    return `${day.getMonth() + 1}/${day.getDate()}`;
  });
}

/** Nightly batch runs at 08:00 local; before that the latest data is from yesterday. */
export function dataUpdatedStamp(now: Date = new Date()): string {
  const day = now.getHours() >= 8 ? localDate(now) : addDays(localDate(now), -1);
  return `${monthDay(day)} 08:00`;
}

/* ─── Member-derived metrics ─────────────────────── */

export const AT_RISK_DAYS = 30;

export type RiskStatus = "卡包有效" | "已过期";

export type RiskMember = {
  id: string;
  name: string;
  phone: string;
  lastClass: string;
  daysSince: number;
  status: RiskStatus;
  cards: Array<{ label: string; kind: "group" | "private" }>;
};

export function daysSinceLastClass(member: Pick<Member, "lastClass">, today: string = localDate()): number | undefined {
  return member.lastClass ? daysBetween(member.lastClass, today) : undefined;
}

function hasUsablePrivate(member: Member): boolean {
  return member.privateRemaining > 0 && !member.privateFrozen && !member.privateRefunded;
}

/** Holds a 小班课 card: a pass that is running or waiting to be activated, or a class pack with classes left. */
export function holdsGroupCard(member: Member, packages: PackageProduct[], today: string = localDate()): boolean {
  const status = computeMonthlyStatus(member, today);
  return status === "有效" || status === "即将到期" || status === "待激活" || openGroupPacks(member, packages, today).length > 0;
}

/** Holds private sessions that are free to book. */
export const holdsPrivateCard = (member: Member): boolean => member.privateRemaining > 0;

/** Members with a still-valid card or pack, 小班课 or 私教 (the dashboard's 持卡会员 and the reports' 持有效卡包). */
export function membersWithValidCards(members: Member[], packages: PackageProduct[], today: string = localDate()): Member[] {
  return members.filter((member) => holdsGroupCard(member, packages, today) || holdsPrivateCard(member));
}

/** At least one class within the last AT_RISK_DAYS days. */
export function recentlyActiveMembers(members: Member[], today: string = localDate()): Member[] {
  return members.filter((member) => {
    const days = daysSinceLastClass(member, today);
    return days !== undefined && days <= AT_RISK_DAYS;
  });
}

/** Members who have attended before but not in the last AT_RISK_DAYS days, longest absence first. */
export function atRiskMembers(members: Member[], packages: PackageProduct[], today: string = localDate()): RiskMember[] {
  const productName = (id?: string) => packages.find((item) => item.id === id)?.name;
  return members
    .flatMap((member) => {
      const daysSince = daysSinceLastClass(member, today);
      if (daysSince === undefined || daysSince <= AT_RISK_DAYS || !member.lastClass) return [];
      const monthlyStatus = computeMonthlyStatus(member, today);
      const cards: RiskMember["cards"] = [];
      if (member.monthlyPackageId && monthlyStatus !== "暂无月卡") {
        cards.push({ label: `${productName(member.monthlyPackageId) ?? "月卡"} · ${monthlyStatus}`, kind: "group" });
      }
      const packClasses = openGroupPacks(member, packages, today).reduce((sum, pack) => sum + pack.left, 0);
      if (packClasses > 0) {
        cards.push({ label: `课时包剩 ${packClasses} 节`, kind: "group" });
      }
      if (member.privateRemaining > 0) {
        cards.push({ label: `私教剩 ${member.privateRemaining} 次`, kind: "private" });
      }
      const usable = isMonthlyBookable(member, today) || Boolean(groupPackFor(member, packages, today)) || hasUsablePrivate(member);
      const status: RiskStatus = usable ? "卡包有效" : "已过期";
      return [{ id: member.id, name: member.name, phone: member.phone, lastClass: member.lastClass, daysSince, status, cards }];
    })
    .sort((a, b) => b.daysSince - a.daysSince);
}

export type AwaitingMember = {
  id: string;
  name: string;
  phone: string;
  passName: string;
  /** What the pass cost: held in 预收余额 until it starts. */
  price: number;
  purchasedAt: string;
  daysWaiting: number;
  /** The first class they have booked with the pass and not yet attended, if any. */
  firstClass?: Pick<Reservation, "date" | "time" | "className">;
};

/**
 * Members who bought a pass that is still waiting for their first class (待激活), longest wait
 * first. A frozen or refunded pass is left out: there is nothing to follow up.
 */
export function awaitingFirstClass(members: Member[], packages: PackageProduct[], reservations: Reservation[], today: string = localDate()): AwaitingMember[] {
  return members
    .flatMap((member): AwaitingMember[] => {
      if (member.monthlyFrozen || computeMonthlyStatus(member, today) !== "待激活") return [];
      const pass = packages.find((item) => item.id === member.monthlyPackageId);
      const purchasedAt = member.monthlyPurchasedAt ?? today;
      const firstClass = reservations
        .filter((booking) => booking.memberId === member.id && booking.benefit === "月卡权益" && booking.status === "已确认" && booking.date >= today)
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0];
      return [{
        id: member.id,
        name: member.name,
        phone: member.phone,
        passName: pass?.name ?? "月卡",
        price: pass?.price ?? 0,
        purchasedAt,
        daysWaiting: Math.max(0, daysBetween(purchasedAt, today)),
        ...(firstClass ? { firstClass: { date: firstClass.date, time: firstClass.time, className: firstClass.className } } : {}),
      }];
    })
    .sort((a, b) => b.daysWaiting - a.daysWaiting || a.name.localeCompare(b.name, "zh"));
}

/** From this many days of waiting, a pass bought but not started is shown in amber. */
export const FIRST_CLASS_NUDGE_DAYS = 7;

/** When a booked first class is, e.g. 12月21日 06:30. */
export const firstClassWhen = (firstClass: NonNullable<AwaitingMember["firstClass"]>) =>
  `${firstClass.date.slice(5, 7)}月${firstClass.date.slice(8, 10)}日 ${firstClass.time}`;

export function lowPrivateBalanceMembers(members: Member[], max = 2): Member[] {
  return members.filter((member) => member.privateRemaining > 0 && member.privateRemaining <= max);
}

export function expiringPassMembers(members: Member[], today: string = localDate()): Member[] {
  return members
    .filter((member) => computeMonthlyStatus(member, today) === "即将到期")
    .sort((a, b) => (a.expiry ?? "").localeCompare(b.expiry ?? ""));
}

export type PrepaidBalance = {
  total: number;
  privateSessions: number;
  privateValue: number;
  /** Pass cards holding value: terms in effect, plus those waiting to start (pending) and bought ahead (renewal). */
  activePasses: number;
  pendingPasses: number;
  renewalPasses: number;
  passValue: number;
  /** Unused classes on 小班课 class packs (可用 + 预约冻结). */
  packSessions: number;
  packValue: number;
};

export type PrepaidMember = {
  id: string;
  name: string;
  privateSessions: number;
  /** Unrounded, so the per-member values add up exactly to the balance. */
  privateValue: number;
  passName?: string;
  /** Days left on active passes, renewals included; undefined while the only pass waits to be activated. */
  passDaysLeft?: number;
  passPending: boolean;
  /** Pass cards holding value: the current term, a renewal bought ahead, or one waiting to start. */
  passCards: number;
  /** Of those, cards not activated yet (待激活) and terms bought ahead that start after today (续期). */
  passPendingCards: number;
  passRenewalCards: number;
  passValue: number;
  packSessions: number;
  /** Unrounded, like privateValue. */
  packValue: number;
  total: number;
};

/**
 * What 预收余额 prices cards from: the order ledger (each card at what was paid for it), and the
 * bookings, so a held 私教 session counts at the value its 签到 will earn (the booking's charge).
 */
export type PrepaidPricing = { orders?: PricedOrder[]; reservations?: Pick<Reservation, "memberId" | "status" | "benefit" | "cardId" | "chargeValue">[] };

/** Each member's share of the prepaid balance, largest first; members who are owed nothing are left out. */
export function prepaidByMember(members: Member[], packages: PackageProduct[], today: string = localDate(), { orders = [], reservations }: PrepaidPricing = {}): PrepaidMember[] {
  const product = (id?: string) => packages.find((item) => item.id === id);
  return members
    .flatMap((member): PrepaidMember[] => {
      let privateSessions = 0;
      let privateValue = 0;
      const privatePack = product(member.privatePackageId);
      // Sessions held for a booking (预约冻结) are not used until 签到, so they still count.
      const unused = member.privateRemaining + member.frozen;
      if (unused > 0 && !member.privateRefunded) {
        privateSessions = unused;
        const listUnit = privatePack?.sessions ? privatePack.price / privatePack.sessions : 0;
        // 可用: each private card's sessions at that card's price; any not on a card at the list price.
        const cards = member.cards.filter((card) => product(card.packageId)?.scope === "private" && product(card.packageId)?.type === "class_pack" && !card.refunded);
        let available = member.privateRemaining;
        for (const card of cards) {
          const left = Math.min(available, Math.max(0, card.remainingSessions ?? 0));
          privateValue += left * sessionValue(card, product(card.packageId), orders);
          available -= left;
        }
        privateValue += available * listUnit;
        // 预约冻结: each held booking at its charge, which is what its 签到 will earn.
        const cardIds = new Set(cards.map((card) => card.id));
        const held = (reservations ?? []).filter((booking) => booking.memberId === member.id && booking.status === "已确认" && booking.benefit === "扣次 1 次" && booking.cardId && cardIds.has(booking.cardId)).slice(0, member.frozen);
        const mainCard = cards.find((card) => card.packageId === member.privatePackageId) ?? cards[0];
        const mainUnit = mainCard ? sessionValue(mainCard, product(mainCard.packageId), orders) : listUnit;
        privateValue += held.reduce((sum, booking) => {
          const card = cards.find((item) => item.id === booking.cardId)!;
          return sum + (booking.chargeValue ?? sessionValue(card, product(card.packageId), orders));
        }, 0) + (member.frozen - held.length) * mainUnit;
      }
      let passValue = 0;
      let passDaysLeft: number | undefined;
      let passPending = false;
      let passName: string | undefined;
      let passCardCount = 0;
      let passPendingCards = 0;
      let passRenewalCards = 0;
      // Each pass card is valued over its own window, so a renewal that starts when the current
      // pass ends counts in full. Refunded, expired and frozen passes count for nothing.
      const passCards = member.cards
        .filter((card) => product(card.packageId)?.type === "pass" && !card.refunded)
        .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt));
      for (const card of passCards) {
        const pass = product(card.packageId);
        if (!pass?.validDays) continue;
        if (!card.activatedAt) {
          passPending = true;
          passPendingCards += 1;
          passValue += cardPaid(card, pass, orders);
        } else if (!card.frozen && card.expireAt && card.expireAt >= today) {
          const days = Math.min(pass.validDays, daysBetween(today, card.expireAt) + 1);
          passDaysLeft = (passDaysLeft ?? 0) + days;
          // Today's day is already in 消课确认 (含今日), so the balance holds only the days after today:
          // it then moves by exactly 现金收入 − 消课确认, today included.
          const unearned = Math.min(pass.validDays, daysBetween(today, card.expireAt));
          passValue += (cardPaid(card, pass, orders) * unearned) / pass.validDays;
          // A term runs validDays days ending on expireAt; one starting after today was bought ahead.
          if (addDays(card.expireAt, -(pass.validDays - 1)) > today) passRenewalCards += 1;
        } else continue;
        passName ??= pass.name;
        passCardCount += 1;
      }
      if (passDaysLeft != null) passPending = false;
      // 小班课 class packs: classes not yet used (booked ones included) at the pack's price per class.
      let packSessions = 0;
      let packValue = 0;
      for (const { card, product: pack, left } of openGroupPacks(member, packages, today)) {
        if (!pack.sessions) continue;
        packSessions += left;
        packValue += sessionValue(card, pack, orders) * left;
      }
      if (!privateSessions && !passName && !packSessions) return [];
      return [{ id: member.id, name: member.name, privateSessions, privateValue, passName, passDaysLeft, passPending, passCards: passCardCount, passPendingCards, passRenewalCards, passValue, packSessions, packValue, total: privateValue + passValue + packValue }];
    })
    .sort((a, b) => b.total - a.total);
}

/**
 * Unearned balance still owed to members: unused private sessions and 小班课 class-pack classes
 * (可用 + 预约冻结) at their pack's unit price, plus the unused share of active passes
 * (pending-activation passes count in full).
 */
/**
 * What the 月卡 / 季卡 count includes beyond passes in effect today, e.g. "（含待激活 4 · 续期 1）", so it
 * doesn't read as more than 会员管理's 有效月卡. Empty when it is only passes in effect.
 */
export function passCardsNote(prepaid: Pick<PrepaidBalance, "pendingPasses" | "renewalPasses">): string {
  const parts = [prepaid.pendingPasses ? `待激活 ${prepaid.pendingPasses}` : "", prepaid.renewalPasses ? `续期 ${prepaid.renewalPasses}` : ""].filter(Boolean);
  return parts.length ? `（含${parts.join(" · ")}）` : "";
}

export function prepaidBalance(members: Member[], packages: PackageProduct[], today: string = localDate(), pricing: PrepaidPricing = {}): PrepaidBalance {
  const rows = prepaidByMember(members, packages, today, pricing);
  const privateValue = Math.round(rows.reduce((sum, row) => sum + row.privateValue, 0));
  const passValue = Math.round(rows.reduce((sum, row) => sum + row.passValue, 0));
  const packValue = Math.round(rows.reduce((sum, row) => sum + row.packValue, 0));
  return {
    total: privateValue + passValue + packValue,
    privateSessions: rows.reduce((sum, row) => sum + row.privateSessions, 0),
    privateValue,
    // Cards, not members: a member with a renewal bought ahead holds two.
    activePasses: rows.reduce((sum, row) => sum + row.passCards, 0),
    pendingPasses: rows.reduce((sum, row) => sum + row.passPendingCards, 0),
    renewalPasses: rows.reduce((sum, row) => sum + row.passRenewalCards, 0),
    passValue,
    packSessions: rows.reduce((sum, row) => sum + row.packSessions, 0),
    packValue,
  };
}

/* ─── Schedule / reconciliation alerts ───────────── */

export type FillAlert = {
  className: string;
  instructor: string;
  date: string;
  start: string;
  booked: number;
  capacity: number;
  rate: number;
};

/** Lowest-booked visible group session in the next 7 days. */
export function lowestUpcomingFill(
  sessions: ClassSession[],
  templates: ClassTemplate[],
  today: string = localDate(),
): FillAlert | undefined {
  const lastDay = addDays(today, 6);
  const rows = sessions.flatMap((session) => {
    const template = templates.find((item) => item.id === session.classId);
    if (!template || template.format !== "团课" || !session.isVisible) return [];
    if (session.date < today || session.date > lastDay || template.capacity <= 0) return [];
    return [{
      className: template.name,
      instructor: session.instructor,
      date: session.date,
      start: session.start,
      booked: session.booked,
      capacity: template.capacity,
      rate: Math.round((session.booked / template.capacity) * 100),
    }];
  });
  return rows.sort((a, b) => a.rate - b.rate || a.date.localeCompare(b.date))[0];
}

export type UpcomingSession = {
  id: string;
  date: string;
  start: string;
  end: string;
  className: string;
  format: ClassTemplate["format"];
  instructor: string;
  room: string;
  booked: number;
  capacity: number;
  /** Booked ÷ capacity in %; null for private classes. */
  rate: number | null;
  full: boolean;
  isVisible: boolean;
};

/** Every class on the schedule from today through the next `days - 1` days, in time order. */
export function upcomingSessions(
  sessions: ClassSession[],
  templates: ClassTemplate[],
  today: string = localDate(),
  days = 7,
): UpcomingSession[] {
  const lastDay = addDays(today, days - 1);
  return sessions
    .flatMap((session): UpcomingSession[] => {
      if (session.date < today || session.date > lastDay) return [];
      const template = templates.find((item) => item.id === session.classId);
      if (!template) return [];
      const group = template.format === "团课" && template.capacity > 0;
      return [{
        id: session.id,
        date: session.date,
        start: session.start,
        end: session.end,
        className: template.name,
        format: template.format,
        instructor: session.instructor,
        room: session.room,
        booked: session.booked,
        capacity: template.capacity,
        rate: group ? Math.round((session.booked / template.capacity) * 100) : null,
        full: session.booked >= template.capacity,
        isVisible: session.isVisible,
      }];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

/** Booked seats and capacity across visible group classes. */
export function upcomingGroupLoad(rows: UpcomingSession[]) {
  const group = rows.filter((row) => row.format === "团课" && row.isVisible);
  const booked = group.reduce((sum, row) => sum + row.booked, 0);
  const capacity = group.reduce((sum, row) => sum + row.capacity, 0);
  return { classes: group.length, booked, capacity, rate: capacity ? Math.round((booked / capacity) * 100) : 0 };
}

/** A class this full is never 偏低, however full the rest of the week is. */
export const LOW_FILL_CEILING = 60;
/** 偏低 means booked under this share of the next 7 days' booking rate. */
export const LOW_FILL_SHARE = 0.75;

/**
 * The 偏低 line in words, for the bell and 课程与排课 alike: "低于 18%（未来 7 天平均 24% 的 3/4，最高 60%）".
 * The threshold is 3/4 of the next 7 days' average, but never above LOW_FILL_CEILING.
 */
export function lowFillRule(low: { average: number; threshold: number }): string {
  return `低于 ${Math.round(low.threshold)}%（未来 7 天平均 ${Math.round(low.average)}% 的 3/4，最高 ${LOW_FILL_CEILING}%）`;
}

/**
 * The upcoming classes to mark 偏低: public group classes that haven't started or filled, booked under
 * three quarters of the next 7 days' average (upcomingGroupLoad) and under 60%. Measured against the
 * week, a quiet week flags only the class that stands out, and a class that catches up loses the mark.
 * `now` is "YYYY-MM-DD HH:MM" (seconds are ignored).
 */
export function lowFillClasses(rows: UpcomingSession[], now: string): { ids: Set<string>; average: number; threshold: number } {
  const load = upcomingGroupLoad(rows);
  const average = load.capacity ? (load.booked / load.capacity) * 100 : 0;
  const threshold = Math.min(LOW_FILL_CEILING, average * LOW_FILL_SHARE);
  const ids = new Set(rows
    .filter((row) => row.format === "团课" && row.isVisible && !row.full && row.capacity > 0
      && `${row.date} ${row.start}` > now.slice(0, 16)
      && (row.booked / row.capacity) * 100 < threshold)
    .map((row) => row.id));
  return { ids, average, threshold };
}

/** Orders that still need someone to act on them. */
export function orderTodos(orders: DemoOrder[]) {
  const pick = (status: DemoOrder["status"]) => orders.filter((order) => order.status === status);
  const pending = pick("待支付");
  const refunding = pick("退款中");
  const failed = pick("支付失败");
  return {
    pending: { count: pending.length, amount: pending.reduce((sum, order) => sum + order.actualAmount, 0) },
    refunding: { count: refunding.length, amount: refunding.reduce((sum, order) => sum + (order.refundAmount ?? order.actualAmount), 0) },
    failed: { count: failed.length, amount: failed.reduce((sum, order) => sum + order.actualAmount, 0) },
  };
}

export function pendingRecon(records: DemoReconRecord[]) {
  const pending = records.filter((record) => record.matchStatus !== "已匹配");
  return {
    count: pending.length,
    unmatched: pending.filter((record) => record.matchStatus === "未匹配").length,
    mismatched: pending.filter((record) => record.matchStatus === "金额不符").length,
    amount: pending.reduce((sum, record) => sum + record.amount, 0),
  };
}
