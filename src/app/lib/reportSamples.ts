import type { ClassSession, ClassTemplate, Instructor, PackageProduct } from "../components/data";
import { addDays, localDate, parseLocalDate } from "./dates";
import type { DemoOrder, PayChannel } from "./demoCommerce";
import { lowFillClasses, type UpcomingSession } from "./reportMetrics";
import { rangeDays, type DayRange } from "./reportPeriods";
import type { DayRecognition } from "./recognition";
import type { DayClasses, LiveGroupClass } from "./liveClasses";

/* ─── Sample model ─────────────────────────────────────────────────────────────
 * The demo store has members, cards, the schedule, orders and reconciliation records, but no
 * history. Report history comes from a day-by-day sample model instead:
 *
 *  - each recurring slot in SAMPLE_SLOTS holds a class on its weekdays. Its headcount comes from
 *    the slot's usual fill, the studio's growth and season, and a little noise;
 *  - private sessions, orders, refunds and renewals happen at a steady rate a day.
 *
 * Sales and refunds from the 1st of the month two months back (ledgerStart) come from the
 * orders in 订单管理 instead, so the reports change when an order is added, paid or refunded.
 * The seeded orders for those months are generated from the same model (lib/demoCommerce),
 * so there is no step where the order data starts.
 *
 * 消课确认收入 from today (liveFrom) comes from members' cards and 签到 instead (lib/recognition),
 * so checking a member in, or selling or refunding a pass, changes today's figure. Today's classes
 * come from 排课 and 预约管理 (lib/liveClasses): a group class counts once it has started, and a
 * private session at 签到. The demo has no attendance before today, so earlier days stay on the model.
 *
 * Each day is worked out once and always gives the same figures, and a period is the sum of its
 * days. So any two periods compare fairly, a quarter is the sum of its months, and every table
 * adds up to its KPIs, whatever the period or filter. Names always come from the store.
 */

/** Usual fill per weekday (Mon → Sun) for each recurring slot, in % of capacity; null = not scheduled. */
export const SAMPLE_SLOTS: Array<{ time: string; classId: string; values: Array<number | null> }> = [
  { time: "06:30", classId: "t4", values: [52, null, 61, null, 58, null, null] },
  { time: "07:00", classId: "t1", values: [84, 88, 79, 90, 86, null, null] },
  { time: "09:30", classId: "t2", values: [66, 58, 71, 62, 69, 92, 88] },
  { time: "10:00", classId: "t6", values: [null, 42, null, 38, null, 46, null] },
  { time: "18:00", classId: "t7", values: [91, null, 88, null, 93, null, null] },
  { time: "18:30", classId: "t3", values: [86, 91, 83, 94, 78, null, null] },
  { time: "20:00", classId: "t3", values: [72, 79, null, 81, null, null, 63] },
];
/** Usual attendance rate (出勤 ÷ 出勤 + 缺席) per course, in %. */
const COURSE_ATTENDANCE: Record<string, number> = { t1: 94, t2: 92, t3: 95, t4: 90, t6: 88, t7: 93, t8: 96 };
/** Private sessions taught (消课) per 30 days, by coach. Keyed by the seed name, which also seeds the numbers. */
export const SAMPLE_PRIVATE_BY_COACH: Record<string, number> = { 吴安雅: 15, 陈丽: 11 };
/** The seed coaches behind SAMPLE_PRIVATE_BY_COACH, so a renamed coach keeps their sample history. */
export const SAMPLE_COACH_IDS: Record<string, string> = { 吴安雅: "i1", 陈丽: "i2" };

/** A sample coach's name today: whatever their record (by id) is called now, else the seed name. */
export const sampleCoachName = (instructors: Array<{ id: string; name: string }>) => (seedName: string) =>
  instructors.find((item) => item.id === SAMPLE_COACH_IDS[seedName])?.name ?? seedName;
/** Paid orders per 30 days, by package id. */
const SALES_PER_MONTH: Record<string, number> = { p6: 2.7, p4: 6, p5: 2, p3: 1, p2: 1 };
/** Refunds per 30 days; each one refunds a 月卡. */
const REFUNDS_PER_MONTH = 1;
/** Group-class revenue recognised per 30 days: passes by the day, class packs by the class. */
const GROUP_RECOGNISED_PER_MONTH = 6580;
const CANCEL_RATE = 0.085;
const PRIVATE_NO_SHOW = 0.04;
const PRIVATE_CANCEL = 0.06;
/** Packages that run out or expire per 30 days, and the share renewed within 14 days. */
export const SAMPLE_RENEWALS: Array<{ name: string; type: "group" | "private"; due: number; rate: number }> = [
  { name: "月卡", type: "group", due: 9, rate: 0.67 },
  { name: "季卡", type: "group", due: 3, rate: 0.67 },
  { name: "私教 10 次课时包", type: "private", due: 5, rate: 0.6 },
  { name: "10 / 20 节课时包", type: "group", due: 5, rate: 0.6 },
];
/** Activity by calendar month (Jan → Dec): quieter around 春节 and 国庆. */
const SEASON = [0.96, 0.86, 0.99, 1.02, 1.01, 0.98, 1.03, 1.02, 1.01, 0.96, 1, 0.98];
/** The studio grows about 2.5% a month. */
const MONTHLY_GROWTH = 0.025;

export const SAMPLE_CHANNEL_SHARES: Array<{ channel: PayChannel; share: number }> = [
  { channel: "微信支付", share: 0.83 }, { channel: "现金", share: 0.08 }, { channel: "银行卡", share: 0.09 },
];
export const SAMPLE_COHORTS = [
  [100, 79, 69, 62, 59, 55], [100, 82, 70, 64, 61], [100, 76, 66, 60], [100, 81, 73], [100, 77], [100],
];
export const SAMPLE_FUNNEL = [
  { label: "小程序注册", value: 12 }, { label: "首次购卡", value: 10 },
  { label: "首次上课", value: 8 }, { label: "首月上课 ≥ 3 次", value: 5 },
];
export const SAMPLE_VISIT_SHARES = [
  { range: "1 次", share: 0.15 }, { range: "2–3 次", share: 0.25 },
  { range: "4–7 次", share: 0.4 }, { range: "8 次以上", share: 0.2 },
];

/* ─── Helpers ─────────────────────────────────────── */

export const avg = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
/** Percentage with one decimal; null when there is nothing to divide by. */
const rate = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : null);

/** Largest-remainder split of `total` across shares so the parts always add up to `total`. */
export function splitByShare(total: number, shares: number[]): number[] {
  const raw = shares.map((share) => share * total);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((acc, value) => acc + value, 0);
  raw.map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest)
    .forEach(({ index }) => { if (left > 0) { out[index] += 1; left -= 1; } });
  return out;
}

/** A fixed value in [0, 1) for a key, so the same day always gives the same figures. */
function rand(key: string): number {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967296;
}
const wobble = (key: string) => rand(key) * 2 - 1;
/** A whole number whose average is `value`: 2.3 gives 2 seven times in ten and 3 otherwise. */
const whole = (value: number, key: string) => Math.max(0, Math.floor(value + rand(key)));

const monthIndex = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;

/** Studio activity in the month of `day`, relative to last month (1.0). */
export function activity(day: string, today: string): number {
  const last = monthIndex(today) - 1;
  const monthsBack = Math.max(-1, last - monthIndex(day));
  return (SEASON[monthIndex(day) % 12] / SEASON[last % 12]) / (1 + MONTHLY_GROWTH * monthsBack);
}

/** A fixed value in [0, 1) for a key, for seeded records (such as demo orders) that follow the model. */
export const stableRandom = rand;

/** First day of the order ledger: the 1st of the month two months back (1 October on 16 December). */
export function ledgerStart(today: string): string {
  const [year, month] = today.split("-").map(Number);
  return localDate(new Date(year, month - 3, 1, 12));
}

/** A month's rare events (orders, refunds, private no-shows and cancellations), as the days of the month they fall on. */
export type MonthPlan = { orders: Record<string, number[]>; refunds: number[]; privateAbsent: Record<string, number[]>; privateCancelled: Record<string, number[]> };

/**
 * Rare events are counted for the whole month first and then placed on its days, so monthly
 * figures stay steady (a small studio sells a handful of high-priced packages a month, and
 * a private client misses a session about once a month) while weeks still vary.
 */
export function planMonth(month: string, today: string): MonthPlan {
  const first = `${month}-01`;
  const start = parseLocalDate(first);
  const length = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const act = activity(first, today);
  const place = (count: number, key: string) => Array.from({ length: count }, (_, index) => 1 + Math.floor(rand(`${key}|${index}`) * length));
  const privateEvents = (rate: number, tag: string) => Object.fromEntries(Object.entries(SAMPLE_PRIVATE_BY_COACH).map(([coach, perMonth]) => {
    const expected = (perMonth / 30) * length * act;
    return [coach, place(whole((expected * rate) / (1 - rate), `${month}|${coach}|${tag}`), `${month}|${coach}|${tag}|day`)];
  }));
  return {
    orders: Object.fromEntries(Object.entries(SALES_PER_MONTH).map(([packageId, perMonth]) => {
      const count = whole((perMonth / 30) * length * act * (1 + 0.15 * wobble(`${month}|${packageId}`)), `${month}|${packageId}|n`);
      return [packageId, place(count, `${month}|${packageId}|day`)];
    })),
    refunds: place(whole((REFUNDS_PER_MONTH / 30) * length * act * (1 + 0.6 * wobble(`${month}|refund`)), `${month}|refund|n`), `${month}|refund|day`),
    privateAbsent: privateEvents(PRIVATE_NO_SHOW, "pn"),
    privateCancelled: privateEvents(PRIVATE_CANCEL, "pc"),
  };
}

/** The package refunded by sample refunds (a 月卡). */
export const SAMPLE_REFUND_PACKAGE = "p4";

/* ─── Types ───────────────────────────────────────── */

export type CourseType = "全部" | "小班课" | "私教";
export const COURSE_TYPES: CourseType[] = ["全部", "小班课", "私教"];
export const ALL_COACHES = "全部";
export type ReportFilter = { type: CourseType; coach: string };
export const NO_FILTER: ReportFilter = { type: "全部", coach: ALL_COACHES };

const formatOf = (filter: ReportFilter) => (filter.type === "小班课" ? "团课" : filter.type === "私教" ? "私教" : null);

/** Scheduled classes within the filter, for the live parts of the reports. */
export function sessionsInFilter(sessions: ClassSession[], templates: ClassTemplate[], filter: ReportFilter): ClassSession[] {
  const format = formatOf(filter);
  return sessions.filter((session) => {
    if (filter.coach !== ALL_COACHES && session.instructor !== filter.coach) return false;
    return !format || templates.find((template) => template.id === session.classId)?.format === format;
  });
}

/** Reservations whose class is within the filter. */
export function reservationsInFilter<T extends { sessionId: string; className: string }>(
  reservations: T[], sessions: ClassSession[], templates: ClassTemplate[], filter: ReportFilter,
): T[] {
  const format = formatOf(filter);
  if (!format && filter.coach === ALL_COACHES) return reservations;
  return reservations.filter((reservation) => {
    const session = sessions.find((item) => item.id === reservation.sessionId);
    const template = templates.find((item) => item.id === session?.classId) ?? templates.find((item) => item.name === reservation.className);
    if (filter.coach !== ALL_COACHES && session?.instructor !== filter.coach) return false;
    return !format || template?.format === format;
  });
}

export type SampleContext = {
  templates: ClassTemplate[];
  sessions: ClassSession[];
  packages: PackageProduct[];
  today: string;
  /** The order ledger (订单管理). Sales and refunds from `ledgerFrom` on come from these orders. */
  orders?: DemoOrder[];
  ledgerFrom?: string;
  /** 消课确认收入 from this day on comes from `recognition` (members' cards and 签到). */
  liveFrom?: string;
  recognition?: (day: string) => DayRecognition;
  /** Classes held from `liveFrom` on come from `classes` (排课 and 预约管理) instead of the slots. */
  classes?: (day: string) => DayClasses;
  /** The current name of a sample coach (see sampleCoachName), so renaming a coach keeps their history. */
  coachName?: (seedName: string) => string;
};

export type SlotRow = {
  time: string;
  classId: string;
  className: string;
  capacity: number;
  /** Coach who teaches this slot on the current schedule (same class and start time). */
  coach: string;
  /** Weekdays (Mon → Sun) the slot runs. */
  days: boolean[];
  /** Fill per weekday in the period, in %; null when the slot does not run that day or has not run yet. */
  cells: Array<number | null>;
  classesPerWeek: number;
  /** Classes held in the period. */
  sessions: number;
  attended: number;
  absent: number;
  cancelled: number;
  /** Attendances ÷ seats, in %; null before the slot's first class in the period. */
  fill: number | null;
};

/** `amount` is what was paid: list price less any points deduction. */
export type SalesRow = { packageId: string; name: string; price: number; amount: number; orders: number; type: "group" | "private" };
export type PrivateFigures = { sessions: number; absent: number; cancelled: number };
export type RenewalRow = { name: string; type: "group" | "private"; due: number; renewed: number };

/** Every sample figure for one span of days, within a filter. */
export type PeriodFigures = {
  range: DayRange;
  /** Group-class slots within the filter, with what they did in the period. */
  slots: SlotRow[];
  /** Private sessions by coach within the filter. */
  privateByCoach: Record<string, PrivateFigures>;
  groupSessions: number;
  privateSessions: number;
  /** Group classes held + private sessions taught. */
  sessions: number;
  /** Group attendances + private sessions taught. */
  attended: number;
  absent: number;
  cancelled: number;
  /** Group-class attendances ÷ seats, in %; null when no group class is in the filter. */
  fill: number | null;
  /** 出勤 ÷（出勤 + 缺席）, in % with one decimal. */
  attendanceRate: number | null;
  /** 取消 ÷（出勤 + 缺席 + 取消）, in % with one decimal. */
  cancelRate: number | null;
  /** 缺席 ÷（出勤 + 缺席）, in % with one decimal. */
  noShowRate: number | null;
  /** Paid orders by package; the course-type filter applies, the coach filter does not. */
  sales: SalesRow[];
  orders: number;
  /** Amount paid on orders, before refunds. */
  gross: number;
  refund: number;
  /** 现金收入 = gross − refunds. */
  cash: number;
  /** 消课确认收入. */
  recognised: number;
  /** The part of `recognised` taken from cards and 签到 (days from liveFrom); null when the period has none. */
  recognisedLive: number | null;
  /** Where 消课确认收入 comes from: all live, partly, or all from the sample model. */
  recognisedSource: "live" | "mixed" | "sample";
  /** The part of `sessions` and `attended` taken from 排课 and 预约管理 (days from liveFrom); null when the period has none. */
  classesLive: { sessions: number; attended: number } | null;
  /** Where classes and attendance come from: all live, partly, or all from the sample model. */
  classesSource: "live" | "mixed" | "sample";
  /** Sales by payment channel; adds up to `gross` and `orders`. */
  channels: ChannelRow[];
  /** Where sales and refunds come from: all from orders, partly, or all from the sample model. */
  salesSource: "orders" | "mixed" | "sample";
  renewals: RenewalRow[];
  /** Renewed ÷ due, in %; null when nothing was due. */
  renewRate: number | null;
};

type ClassDay = { slot: number; attended: number; absent: number; cancelled: number };
type DayRecord = {
  weekday: number;
  classes: ClassDay[];
  privateSessions: Array<PrivateFigures & { coach: string }>;
  /** Sample orders by package (days before the ledger). */
  orders: Record<string, number>;
  /** Sample refunds (days before the ledger). */
  refunds: number;
  recognisedGroup: number;
  renewals: Array<{ due: number; renewed: number }>;
};

/** A sale or refund taken from the order ledger. */
type LedgerEvent = { packageId: string; name: string; amount: number; channel: PayChannel };

type SlotMeta = { index: number; time: string; classId: string; className: string; capacity: number; coach: string; values: Array<number | null>; noShow: number };

export function slotCoach(classId: string, time: string, sessions: ClassSession[]): string {
  const exact = sessions.find((session) => session.classId === classId && session.start === time);
  const any = sessions.find((session) => session.classId === classId);
  return (exact ?? any)?.instructor ?? "未分配";
}

/* ─── The model ───────────────────────────────────── */

export type SampleModel = {
  figures: (range: DayRange, filter?: ReportFilter) => PeriodFigures;
  /** Price of one private session, for 消课确认收入. */
  privateUnitPrice: number;
};

export function createSampleModel(context: SampleContext): SampleModel {
  const { templates, sessions, packages, today } = context;
  const coachName = context.coachName ?? ((name: string) => name);
  const slots: SlotMeta[] = SAMPLE_SLOTS.flatMap((slot) => {
    const template = templates.find((item) => item.id === slot.classId);
    if (!template) return [];
    return [{
      time: slot.time,
      classId: slot.classId,
      className: template.name,
      capacity: template.capacity,
      coach: slotCoach(slot.classId, slot.time, sessions),
      values: slot.values,
      noShow: (100 - (COURSE_ATTENDANCE[slot.classId] ?? 92)) / 100,
    }];
  }).map((slot, index) => ({ ...slot, index }));
  // A live class that matches no sample slot (same course, start time and coach) gets a slot of its own.
  const extraSlots = new Map<string, SlotMeta>();
  const slotFor = (cls: LiveGroupClass, weekday: number): SlotMeta => {
    const base = slots.find((slot) => slot.classId === cls.classId && slot.time === cls.time && slot.coach === cls.coach);
    if (base) return base;
    const key = `${cls.time}|${cls.classId}|${cls.coach}`;
    const extra = extraSlots.get(key) ?? {
      index: slots.length + extraSlots.size, time: cls.time, classId: cls.classId, className: cls.className,
      capacity: cls.capacity, coach: cls.coach, values: Array.from({ length: 7 }, () => null), noShow: 0,
    };
    extra.values[weekday] ??= 0;
    extraSlots.set(key, extra);
    return extra;
  };
  const privatePack = packages.find((item) => item.scope === "private" && item.type === "class_pack" && item.sessions);
  const privateUnitPrice = privatePack?.sessions ? privatePack.price / privatePack.sessions : 0;
  const refundProduct = packages.find((item) => item.id === SAMPLE_REFUND_PACKAGE);
  const days = new Map<string, DayRecord>();
  const months = new Map<string, MonthPlan>();

  const monthPlan = (month: string): MonthPlan => {
    const cached = months.get(month);
    if (cached) return cached;
    const plan = planMonth(month, today);
    months.set(month, plan);
    return plan;
  };

  // The order ledger, by day: paid orders count on the day they were paid, refunds on the day the money went back.
  const ledgerFrom = context.ledgerFrom;
  const ledgerSales = new Map<string, LedgerEvent[]>();
  const ledgerRefunds = new Map<string, LedgerEvent[]>();
  const push = (map: Map<string, LedgerEvent[]>, day: string, event: LedgerEvent) => map.set(day, [...(map.get(day) ?? []), event]);
  for (const order of context.orders ?? []) {
    const base = { packageId: order.packageId, name: order.packageName, channel: order.payChannel };
    if (order.status === "已支付" || order.status === "退款中" || order.status === "已退款") {
      push(ledgerSales, (order.paidAt ?? order.createdAt).slice(0, 10), { ...base, amount: order.actualAmount });
    }
    if (order.status === "已退款" && order.refundedAt) {
      push(ledgerRefunds, order.refundedAt.slice(0, 10), { ...base, amount: order.refundAmount ?? order.actualAmount });
    }
  }
  const fromLedger = (day: string) => ledgerFrom != null && day >= ledgerFrom;
  const live = new Map<string, DayRecognition>();
  const liveOn = (day: string): DayRecognition | undefined => {
    if (!context.recognition || context.liveFrom == null || day < context.liveFrom) return undefined;
    const cached = live.get(day);
    if (cached) return cached;
    const value = context.recognition(day);
    live.set(day, value);
    return value;
  };

  const classDays = new Map<string, DayClasses>();
  const classesOn = (day: string): DayClasses | undefined => {
    if (!context.classes || context.liveFrom == null || day < context.liveFrom) return undefined;
    const cached = classDays.get(day);
    if (cached) return cached;
    const value = context.classes(day);
    classDays.set(day, value);
    return value;
  };
  const weekdayOf = (day: string) => (parseLocalDate(day).getDay() + 6) % 7;

  const dayRecord = (day: string): DayRecord => {
    const cached = days.get(day);
    if (cached) return cached;
    const act = activity(day, today);
    const weekday = (parseLocalDate(day).getDay() + 6) % 7;
    const week = addDays(day, -weekday);
    const month = day.slice(0, 7);
    const cancel = CANCEL_RATE + 0.015 * wobble(`${week}|cancel`);
    const classes = slots.flatMap((slot): ClassDay[] => {
      const usual = slot.values[weekday];
      if (usual == null) return [];
      const key = `${day}|${slot.time}|${slot.classId}`;
      const expected = slot.capacity * (usual / 100) * act * (1 + 0.08 * wobble(`${key}|fill`));
      const attended = Math.min(slot.capacity, whole(expected, `${key}|a`));
      const noShow = Math.max(0.005, slot.noShow + 0.015 * wobble(`${week}|${slot.classId}|noshow`));
      const absent = whole((attended * noShow) / (1 - noShow), `${key}|n`);
      const cancelled = whole(((attended + absent) * cancel) / (1 - cancel), `${key}|c`);
      return [{ slot: slot.index, attended, absent, cancelled }];
    });
    const plan = monthPlan(month);
    const dayOfMonth = Number(day.slice(8, 10));
    const onDay = (placed: number[] | undefined) => (placed ?? []).filter((value) => value === dayOfMonth).length;
    const privateSessions = Object.entries(SAMPLE_PRIVATE_BY_COACH).map(([coach, perMonth]) => ({
      coach: coachName(coach),
      sessions: whole((perMonth / 30) * act, `${day}|${coach}|p`),
      absent: onDay(plan.privateAbsent[coach]),
      cancelled: onDay(plan.privateCancelled[coach]),
    }));
    const orders: Record<string, number> = {};
    for (const [packageId, placed] of Object.entries(plan.orders)) {
      const count = onDay(placed);
      if (count) orders[packageId] = count;
    }
    const record: DayRecord = {
      weekday,
      classes,
      privateSessions,
      orders,
      refunds: onDay(plan.refunds),
      recognisedGroup: (GROUP_RECOGNISED_PER_MONTH / 30) * act,
      renewals: SAMPLE_RENEWALS.map((line, index) => {
        const due = whole((line.due / 30) * act, `${day}|renew${index}`);
        const chance = line.rate + 0.08 * wobble(`${month}|renew${index}`);
        let renewed = 0;
        for (let item = 0; item < due; item += 1) if (rand(`${day}|renew${index}|${item}`) < chance) renewed += 1;
        return { due, renewed };
      }),
    };
    days.set(day, record);
    return record;
  };

  const figures = (range: DayRange, filter: ReportFilter = NO_FILTER): PeriodFigures => {
    const coachOk = (name: string) => filter.coach === ALL_COACHES || filter.coach === name;
    // Live classes in the period that match no sample slot add slots of their own.
    const liveSlots = new Set<number>();
    if (context.liveFrom != null && range.end >= context.liveFrom) {
      for (let day = range.start > context.liveFrom ? range.start : context.liveFrom; day <= range.end; day = addDays(day, 1)) {
        for (const cls of classesOn(day)?.group ?? []) liveSlots.add(slotFor(cls, weekdayOf(day)).index);
      }
    }
    const inScope = [...slots, ...extraSlots.values()]
      .filter((slot) => slot.index < slots.length || liveSlots.has(slot.index))
      .filter((slot) => filter.type !== "私教" && coachOk(slot.coach));
    const scoped = new Set(inScope.map((slot) => slot.index));
    const privateCoaches = Object.keys(SAMPLE_PRIVATE_BY_COACH).map(coachName).filter((name) => filter.type !== "小班课" && coachOk(name));
    const showGroupSales = filter.type !== "私教";
    const showPrivateSales = filter.type !== "小班课";

    const perSlot = new Map<number, { sessions: number; attended: number; absent: number; cancelled: number; byDay: Array<{ held: number; attended: number }> }>();
    for (const slot of inScope) perSlot.set(slot.index, { sessions: 0, attended: 0, absent: 0, cancelled: 0, byDay: Array.from({ length: 7 }, () => ({ held: 0, attended: 0 })) });
    const privateByCoach: Record<string, PrivateFigures> = Object.fromEntries(privateCoaches.map((name) => [name, { sessions: 0, absent: 0, cancelled: 0 }]));
    let samplePrivateSessions = 0;
    let recognisedGroup = 0;
    let liveGroup = 0;
    let livePrivate = 0;
    let liveDays = 0;
    let liveClassDays = 0;
    const classesLive = { sessions: 0, attended: 0 };
    const typeOf = (packageId: string) => (packages.find((item) => item.id === packageId)?.scope === "private" ? "private" : "group");
    const inType = (packageId: string) => (typeOf(packageId) === "private" ? showPrivateSales : showGroupSales);
    const sold: Record<string, { name: string; orders: number; amount: number }> = {};
    const byChannel: Partial<Record<PayChannel, { orders: number; amount: number }>> = {};
    let sampleSales = { orders: 0, amount: 0 };
    let refund = 0;
    let ledgerDays = 0;
    let sampleDays = 0;
    const sell = (packageId: string, name: string, count: number, amount: number) => {
      const row = sold[packageId] ?? { name, orders: 0, amount: 0 };
      sold[packageId] = { name: row.name, orders: row.orders + count, amount: row.amount + amount };
    };
    const renewals = SAMPLE_RENEWALS.map((line) => ({ name: line.name, type: line.type, due: 0, renewed: 0 }));

    for (let day = range.start; day <= range.end; day = addDays(day, 1)) {
      const record = dayRecord(day);
      const liveClasses = classesOn(day);
      const held = liveClasses
        ? liveClasses.group.map((cls) => ({ slot: slotFor(cls, record.weekday).index, attended: cls.attended, absent: cls.absent, cancelled: cls.cancelled }))
        : record.classes;
      if (liveClasses) liveClassDays += 1;
      for (const item of held) {
        if (!scoped.has(item.slot)) continue;
        const totals = perSlot.get(item.slot);
        if (!totals) continue;
        totals.sessions += 1;
        totals.attended += item.attended;
        totals.absent += item.absent;
        totals.cancelled += item.cancelled;
        totals.byDay[record.weekday].held += 1;
        totals.byDay[record.weekday].attended += item.attended;
        if (liveClasses) {
          classesLive.sessions += 1;
          classesLive.attended += item.attended;
        }
      }
      const liveDay = liveOn(day);
      for (const item of record.privateSessions) {
        if (!liveDay) samplePrivateSessions += item.sessions;
      }
      const privateHeld = liveClasses ? liveClasses.private : record.privateSessions;
      for (const item of privateHeld) {
        if (filter.type === "小班课" || !coachOk(item.coach)) continue;
        const own = privateByCoach[item.coach] ?? { sessions: 0, absent: 0, cancelled: 0 };
        privateByCoach[item.coach] = own;
        own.sessions += item.sessions;
        own.absent += item.absent;
        own.cancelled += item.cancelled;
        if (liveClasses) {
          classesLive.sessions += item.sessions;
          classesLive.attended += item.sessions;
        }
      }
      if (fromLedger(day)) {
        ledgerDays += 1;
        for (const event of ledgerSales.get(day) ?? []) {
          if (!inType(event.packageId)) continue;
          sell(event.packageId, event.name, 1, event.amount);
          const channel = byChannel[event.channel] ?? { orders: 0, amount: 0 };
          byChannel[event.channel] = { orders: channel.orders + 1, amount: channel.amount + event.amount };
        }
        for (const event of ledgerRefunds.get(day) ?? []) if (inType(event.packageId)) refund += event.amount;
      } else {
        sampleDays += 1;
        for (const [packageId, count] of Object.entries(record.orders)) {
          const product = packages.find((item) => item.id === packageId);
          if (!product || !inType(packageId)) continue;
          sell(packageId, product.name, count, product.price * count);
          sampleSales = { orders: sampleSales.orders + count, amount: sampleSales.amount + product.price * count };
        }
        if (showGroupSales && refundProduct) refund += record.refunds * refundProduct.price;
      }
      if (liveDay) {
        liveDays += 1;
        liveGroup += liveDay.passes.amount + liveDay.groupPacks.amount;
        livePrivate += liveDay.privateClasses.amount;
      } else {
        recognisedGroup += record.recognisedGroup;
      }
      record.renewals.forEach((line, index) => {
        renewals[index].due += line.due;
        renewals[index].renewed += line.renewed;
      });
    }

    const slotRows: SlotRow[] = inScope.map((slot) => {
      const totals = perSlot.get(slot.index) ?? { sessions: 0, attended: 0, absent: 0, cancelled: 0, byDay: [] };
      return {
        time: slot.time,
        classId: slot.classId,
        className: slot.className,
        capacity: slot.capacity,
        coach: slot.coach,
        days: slot.values.map((value) => value != null),
        cells: slot.values.map((value, weekday) => {
          const cell = totals.byDay[weekday];
          return value == null || !cell?.held ? null : Math.round((cell.attended / (cell.held * slot.capacity)) * 100);
        }),
        classesPerWeek: slot.values.filter((value) => value != null).length,
        sessions: totals.sessions,
        attended: totals.attended,
        absent: totals.absent,
        cancelled: totals.cancelled,
        fill: totals.sessions ? Math.round((totals.attended / (totals.sessions * slot.capacity)) * 100) : null,
      };
    });

    const privateRows = Object.values(privateByCoach);
    const groupSessions = sum(slotRows.map((slot) => slot.sessions));
    const privateSessions = sum(privateRows.map((row) => row.sessions));
    const attended = sum(slotRows.map((slot) => slot.attended)) + privateSessions;
    const absent = sum(slotRows.map((slot) => slot.absent)) + sum(privateRows.map((row) => row.absent));
    const cancelled = sum(slotRows.map((slot) => slot.cancelled)) + sum(privateRows.map((row) => row.cancelled));
    const seats = sum(slotRows.map((slot) => slot.sessions * slot.capacity));

    const sales = Object.entries(sold).map(([packageId, row]): SalesRow => {
      const product = packages.find((item) => item.id === packageId);
      return { packageId, name: product?.name ?? row.name, price: product?.price ?? (row.orders ? row.amount / row.orders : 0), amount: row.amount, orders: row.orders, type: typeOf(packageId) };
    }).sort((a, b) => b.amount - a.amount);
    const gross = sum(sales.map((row) => row.amount));
    const orderCount = sum(sales.map((row) => row.orders));
    // Sample days split by the usual channel shares; ledger days use each order's own channel.
    for (const row of channelSplit(sampleSales.amount, sampleSales.orders)) {
      const channel = byChannel[row.channel] ?? { orders: 0, amount: 0 };
      byChannel[row.channel] = { orders: channel.orders + row.orders, amount: channel.amount + row.amount };
    }
    const channels: ChannelRow[] = (Object.entries(byChannel) as Array<[PayChannel, { orders: number; amount: number }]>)
      .filter(([, row]) => row.orders > 0)
      .map(([channel, row]) => ({ channel, orders: row.orders, amount: row.amount, share: gross ? Math.round((row.amount / gross) * 100) : 0 }))
      .sort((a, b) => b.amount - a.amount);
    const liveRecognised = (showGroupSales ? liveGroup : 0) + (showPrivateSales ? livePrivate : 0);
    const recognised = Math.round((showGroupSales ? recognisedGroup : 0) + (showPrivateSales ? samplePrivateSessions * privateUnitPrice : 0) + liveRecognised);
    const totalDays = rangeDays(range);
    const renewalRows = renewals.filter((line) => (line.type === "group" ? showGroupSales : showPrivateSales));
    const due = sum(renewalRows.map((line) => line.due));

    return {
      range,
      slots: slotRows,
      privateByCoach,
      groupSessions,
      privateSessions,
      sessions: groupSessions + privateSessions,
      attended,
      absent,
      cancelled,
      fill: inScope.length && seats ? Math.round((sum(slotRows.map((slot) => slot.attended)) / seats) * 100) : null,
      attendanceRate: rate(attended, attended + absent),
      cancelRate: rate(cancelled, attended + absent + cancelled),
      noShowRate: rate(absent, attended + absent),
      sales,
      orders: orderCount,
      gross,
      refund,
      cash: gross - refund,
      recognised,
      recognisedLive: liveDays ? Math.round(liveRecognised) : null,
      recognisedSource: liveDays === totalDays ? "live" : liveDays ? "mixed" : "sample",
      classesLive: liveClassDays ? classesLive : null,
      classesSource: liveClassDays === totalDays ? "live" : liveClassDays ? "mixed" : "sample",
      channels,
      salesSource: ledgerDays && sampleDays ? "mixed" : ledgerDays ? "orders" : "sample",
      renewals: renewalRows,
      renewRate: due ? Math.round((sum(renewalRows.map((line) => line.renewed)) / due) * 100) : null,
    };
  };

  return { figures, privateUnitPrice };
}

/* ─── Tables built from a period's figures ────────── */

export type CourseRow = {
  id: string;
  name: string;
  meta: string;
  type: "小班" | "私教";
  sessions: number;
  fill: number | null;
  /** Attendance rate in % with one decimal. */
  attendance: number | null;
  attended: number;
  low: boolean;
};

export const COLD_SLOT_FILL = 50;
export const HOT_SLOT_FILL = 85;

/** One row per course held in the period, busiest first, then private sessions. */
export function courseRows(figures: PeriodFigures, templates: ClassTemplate[]): CourseRow[] {
  const group = templates.flatMap((template): CourseRow[] => {
    const own = figures.slots.filter((slot) => slot.classId === template.id && slot.sessions > 0);
    if (!own.length) return [];
    const attended = sum(own.map((slot) => slot.attended));
    const absent = sum(own.map((slot) => slot.absent));
    const fill = Math.round((attended / sum(own.map((slot) => slot.sessions * slot.capacity))) * 100);
    return [{
      id: template.id,
      name: template.name,
      meta: `${[...new Set(own.map((slot) => slot.coach))].join("、")} · ${own.map((slot) => slot.time).join(" / ")}`,
      type: "小班",
      sessions: sum(own.map((slot) => slot.sessions)),
      fill,
      attendance: rate(attended, attended + absent),
      attended,
      low: fill < COLD_SLOT_FILL,
    }];
  }).sort((a, b) => (b.fill ?? 0) - (a.fill ?? 0));
  const privateTemplate = templates.find((template) => template.format === "私教");
  const coaches = Object.entries(figures.privateByCoach).filter(([, row]) => row.sessions > 0);
  if (!privateTemplate || !coaches.length) return group;
  const sessions = sum(coaches.map(([, row]) => row.sessions));
  const absent = sum(coaches.map(([, row]) => row.absent));
  return [...group, {
    id: privateTemplate.id,
    name: privateTemplate.name,
    meta: `${coaches.map(([name]) => name).join("、")} · 灵活预约`,
    type: "私教",
    sessions,
    fill: null,
    attendance: rate(sessions, sessions + absent),
    attended: sessions,
    low: false,
  }];
}

export type CoachRow = {
  id?: string;
  name: string;
  status: Instructor["status"] | "—";
  specialty: string[];
  groupSessions: number;
  privateSessions: number;
  sessions: number;
  attended: number;
  /** Attendances ÷ seats across the coach's group classes, in %; null when they taught none. */
  fill: number | null;
  /** Attendance rate in % with one decimal. */
  attendanceRate: number | null;
  courses: string[];
  /** The coach's emptiest group slot, for insights. */
  weakestSlot?: SlotRow;
};

/**
 * Coach figures for the period, from the same figures as the course table, so the coaches'
 * classes and attendances add up to the period totals. Coaches who taught nothing are left out.
 */
export function coachRows(figures: PeriodFigures, instructors: Instructor[]): CoachRow[] {
  const held = figures.slots.filter((slot) => slot.sessions > 0);
  const names = [...new Set([...held.map((slot) => slot.coach), ...Object.keys(figures.privateByCoach)])];
  return names.flatMap((name): CoachRow[] => {
    const own = held.filter((slot) => slot.coach === name);
    const personal = figures.privateByCoach[name] ?? { sessions: 0, absent: 0, cancelled: 0 };
    if (!own.length && !personal.sessions) return [];
    const instructor = instructors.find((item) => item.name === name);
    const groupSessions = sum(own.map((slot) => slot.sessions));
    const groupAttended = sum(own.map((slot) => slot.attended));
    const attended = groupAttended + personal.sessions;
    const absent = sum(own.map((slot) => slot.absent)) + personal.absent;
    const seats = sum(own.map((slot) => slot.sessions * slot.capacity));
    return [{
      id: instructor?.id,
      name,
      status: instructor?.status ?? "—",
      specialty: instructor?.specialty ?? [],
      groupSessions,
      privateSessions: personal.sessions,
      sessions: groupSessions + personal.sessions,
      attended,
      fill: seats ? Math.round((groupAttended / seats) * 100) : null,
      attendanceRate: rate(attended, attended + absent),
      courses: [...new Set([...own.map((slot) => slot.className), ...(personal.sessions ? ["一对一私教"] : [])])],
      weakestSlot: [...own].sort((a, b) => (a.fill ?? 0) - (b.fill ?? 0))[0],
    }];
  }).sort((a, b) => b.attended - a.attended);
}

/* ─── Schedule suggestions ────────────────────────── */

export type Suggestion = { kind: "机会" | "预警"; title: string; detail: string; live: boolean };

/**
 * Rules over the next 7 days (live) and the period's slots (sample): full or thinly booked
 * classes coming up, slots that are usually full, and slots that usually run half empty. A class
 * coming up is thin by the same 偏低 rule as 未来 7 天排课 (lowFillClasses), and a class that has
 * already started is left out: nothing can be done about it. `now` is "YYYY-MM-DD HH:MM".
 */
export function scheduleSuggestions(slots: SlotRow[], upcoming: UpcomingSession[], now: string): Suggestion[] {
  const md = (date: string) => date.slice(5);
  const held = slots.filter((slot): slot is SlotRow & { fill: number } => slot.fill != null);
  const group = upcoming.filter((session) => session.format === "团课" && session.isVisible && session.rate != null);
  const full = group.filter((session) => session.full && `${session.date} ${session.start}` > now.slice(0, 16));
  const low = lowFillClasses(upcoming, now).ids;
  const thin = group.filter((session) => low.has(session.id)).sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0));
  return [
    ...full.map((session): Suggestion => ({ kind: "机会", title: `${md(session.date)} ${session.start}「${session.className}」已约满 ${session.booked}/${session.capacity}`, detail: `${session.instructor} · 可开放候补或加开一场`, live: true })),
    ...thin.map((session): Suggestion => ({ kind: "预警", title: `${md(session.date)} ${session.start}「${session.className}」仅约 ${session.booked}/${session.capacity}`, detail: `${session.instructor} · 预约率 ${session.rate}%，开课前可推送提醒`, live: true })),
    ...held.filter((slot) => slot.fill >= HOT_SLOT_FILL).sort((a, b) => b.fill - a.fill).map((slot): Suggestion => ({ kind: "机会", title: `${slot.time}「${slot.className}」平均满班 ${slot.fill}%`, detail: `${slot.coach} · 每周 ${slot.classesPerWeek} 节，可考虑加开或换更大的教室`, live: false })),
    ...held.filter((slot) => slot.fill < COLD_SLOT_FILL).sort((a, b) => a.fill - b.fill).map((slot): Suggestion => ({ kind: "预警", title: `${slot.time}「${slot.className}」平均满班仅 ${slot.fill}%`, detail: `${slot.coach} · 每周 ${slot.classesPerWeek} 节，可减少场次或调整时段`, live: false })),
  ];
}

/* ─── Finance ─────────────────────────────────────── */

export type ChannelRow = { channel: PayChannel; orders: number; amount: number; share: number };

/** The period's sales split by payment channel; orders and amounts add up to the totals. */
export function channelSplit(gross: number, orders: number): ChannelRow[] {
  const shares = SAMPLE_CHANNEL_SHARES.map((item) => item.share);
  const amounts = splitByShare(Math.round(gross), shares);
  const counts = splitByShare(orders, shares);
  return SAMPLE_CHANNEL_SHARES.map((item, index) => ({ channel: item.channel, orders: counts[index], amount: amounts[index], share: Math.round(item.share * 100) }));
}

export type FinanceMonth = {
  key: string;
  month: string;
  /** The month is still running. */
  partial: boolean;
  /** Sales and refunds from 订单管理, the sample model, or both (the month the ledger starts in). */
  source: PeriodFigures["salesSource"];
  orders: number;
  gross: number;
  refund: number;
  cash: number;
  recognised: number;
  /** Cash taken minus revenue recognised: how much the prepaid balance grew. */
  netPrepaid: number;
};

export function financeMonth(month: { key: string; label: string; partial: boolean }, figures: PeriodFigures): FinanceMonth {
  return {
    key: month.key,
    month: month.label,
    partial: month.partial,
    source: figures.salesSource,
    orders: figures.orders,
    gross: figures.gross,
    refund: figures.refund,
    cash: figures.cash,
    recognised: figures.recognised,
    netPrepaid: figures.cash - figures.recognised,
  };
}

/* ─── Rates over weeks ────────────────────────────── */

export type WeekTotals = { attended: number; absent: number; cancelled: number };

export function weekTotals(weeks: WeekTotals[]): WeekTotals {
  return weeks.reduce((total, week) => ({
    attended: total.attended + week.attended,
    absent: total.absent + week.absent,
    cancelled: total.cancelled + week.cancelled,
  }), { attended: 0, absent: 0, cancelled: 0 });
}

/** 出勤 ÷（出勤 + 缺席）, in % with one decimal. */
export function attendanceRate(totals: WeekTotals): number {
  return rate(totals.attended, totals.attended + totals.absent) ?? 0;
}

/** 取消 ÷（出勤 + 缺席 + 取消）, in % with one decimal. */
export function cancelRate(totals: WeekTotals): number {
  return rate(totals.cancelled, totals.attended + totals.absent + totals.cancelled) ?? 0;
}

/** 缺席 ÷（出勤 + 缺席）, in % with one decimal. */
export function noShowRate(totals: WeekTotals): number {
  return rate(totals.absent, totals.attended + totals.absent) ?? 0;
}
