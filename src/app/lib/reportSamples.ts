import type { ClassSession, ClassTemplate, Instructor, PackageProduct } from "../components/data";
import type { PayChannel } from "./demoCommerce";
import type { UpcomingSession } from "./reportMetrics";

/* ─── Sample history ─────────────────────────────────────────────────────────
 * The demo store has members, cards, schedule, orders and reconciliation records,
 * but no attendance or finance history. Report trends use these sample series
 * (oldest → newest, last value = selected period). Names always come from the store.
 *
 * Every class-level figure (sessions, attendance, fill) is derived from SAMPLE_SLOTS,
 * so the course table, the coach table and the 出勤人次 / 授课节数 KPIs always add up.
 */

/** Days in the sample period: each weekly slot runs PERIOD_DAYS / 7 times. */
export const PERIOD_DAYS = 31;
const WEEKS_PER_PERIOD = PERIOD_DAYS / 7;

export const SAMPLE_CASH_HISTORY = [11200, 10400, 14600, 9800, 12100, 13500, 12900, 14200, 15300, 13800, 15200];
export const SAMPLE_RECOGNISED = [10600, 10100, 11700, 10900, 11800, 12400, 12800, 13100, 13700, 13500, 14300, 14900];
export const SAMPLE_REFUND = 680;
/** Refunds in the 11 months before the selected period. */
export const SAMPLE_REFUND_HISTORY = [0, 680, 0, 1200, 680, 0, 0, 680, 0, 1360, 1360];
/** Paid orders in the 11 months before the selected period. */
export const SAMPLE_ORDER_HISTORY = [8, 8, 10, 8, 9, 10, 9, 11, 11, 11, 11];
/** Paid orders in the selected period, by package id (amount = current package price). */
export const SAMPLE_SALES: Array<{ packageId: string; orders: number }> = [
  { packageId: "p6", orders: 2 }, { packageId: "p4", orders: 6 }, { packageId: "p5", orders: 2 },
  { packageId: "p3", orders: 1 }, { packageId: "p2", orders: 1 },
];
export const SAMPLE_CHANNEL_SHARES: Array<{ channel: PayChannel; share: number }> = [
  { channel: "微信支付", share: 0.83 }, { channel: "现金", share: 0.08 }, { channel: "银行卡", share: 0.09 },
];

/** Last 8 weeks, oldest first. Weekly attendance matches the slot model (~400 a week). */
export const SAMPLE_WEEKS = [
  { attended: 352, absent: 26, cancelled: 36 }, { attended: 366, absent: 21, cancelled: 33 },
  { attended: 341, absent: 31, cancelled: 44 }, { attended: 378, absent: 24, cancelled: 30 },
  { attended: 395, absent: 28, cancelled: 39 }, { attended: 388, absent: 25, cancelled: 35 },
  { attended: 409, absent: 30, cancelled: 41 }, { attended: 402, absent: 27, cancelled: 34 },
];
/** Average fill per weekday (Mon → Sun) for each recurring slot; null = not scheduled. */
export const SAMPLE_SLOTS: Array<{ time: string; classId: string; values: Array<number | null> }> = [
  { time: "06:30", classId: "t4", values: [52, null, 61, null, 58, null, null] },
  { time: "07:00", classId: "t1", values: [84, 88, 79, 90, 86, null, null] },
  { time: "09:30", classId: "t2", values: [66, 58, 71, 62, 69, 92, 88] },
  { time: "10:00", classId: "t6", values: [null, 42, null, 38, null, 46, null] },
  { time: "18:00", classId: "t7", values: [91, null, 88, null, 93, null, null] },
  { time: "18:30", classId: "t3", values: [86, 91, 83, 94, 78, null, null] },
  { time: "20:00", classId: "t3", values: [72, 79, null, 81, null, null, 63] },
];
export const SAMPLE_COURSE_ATTENDANCE: Record<string, number> = { t1: 94, t2: 92, t3: 95, t4: 90, t6: 88, t7: 93, t8: 96 };
/** Private sessions taught (消课) in the period, by coach. Every one counts as attended. */
export const SAMPLE_PRIVATE_BY_COACH: Record<string, number> = { 吴安雅: 15, 陈丽: 11 };
export const SAMPLE_PRIVATE_SESSIONS = Object.values(SAMPLE_PRIVATE_BY_COACH).reduce((sum, value) => sum + value, 0);

export const SAMPLE_FILL_PREVIOUS = 70;
export const SAMPLE_FILL_MONTHS = [61, 63, 65, 62, 66, 67, 68, 69, 71, 70];
export const SAMPLE_ATTENDANCE_PREVIOUS = 1684;
export const SAMPLE_ATTENDANCE_MONTHS = [1418, 1452, 1497, 1476, 1540, 1573, 1601, 1622, 1665, 1702];
export const SAMPLE_SESSIONS_PREVIOUS = 148;
export const SAMPLE_SESSIONS_MONTHS = [128, 131, 135, 133, 139, 142, 140, 145, 147, 150];
export const SAMPLE_PRIVATE_PREVIOUS = 22;
export const SAMPLE_PRIVATE_MONTHS = [14, 15, 17, 16, 18, 19, 18, 20, 21, 23];

export const SAMPLE_RENEWALS = [
  { name: "月卡", due: 9, renewed: 6, type: "group" },
  { name: "季卡", due: 3, renewed: 2, type: "group" },
  { name: "私教 10 次课时包", due: 5, renewed: 3, type: "private" },
  { name: "10 / 20 节课时包", due: 5, renewed: 3, type: "group" },
];
export const SAMPLE_RENEWAL_HISTORY = [59, 61, 62, 65, 66, 64, 68, 69, 66, 68, 67];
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
export const filled = (values: Array<number | null>) => values.filter((value): value is number => value != null);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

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

/* ─── Slot model: the basis for every class-level figure ── */

export type SlotRow = {
  time: string;
  classId: string;
  className: string;
  capacity: number;
  /** Coach who teaches this slot on the current schedule (same class and start time). */
  coach: string;
  values: Array<number | null>;
  classesPerWeek: number;
  /** Average fill across the weekdays this slot runs, in %. */
  fill: number;
  /** Classes held in the period. */
  sessions: number;
  /** Attendances in the period: fill × capacity, every week of the period. */
  attended: number;
};

export function slotCoach(classId: string, time: string, sessions: ClassSession[]): string {
  const exact = sessions.find((session) => session.classId === classId && session.start === time);
  const any = sessions.find((session) => session.classId === classId);
  return (exact ?? any)?.instructor ?? "未分配";
}

export function slotRows(templates: ClassTemplate[], sessions: ClassSession[]): SlotRow[] {
  return SAMPLE_SLOTS.flatMap((slot) => {
    const template = templates.find((item) => item.id === slot.classId);
    if (!template) return [];
    const cells = filled(slot.values);
    const weeklyAttended = cells.reduce((total, value) => total + (value / 100) * template.capacity, 0);
    return [{
      time: slot.time,
      classId: slot.classId,
      className: template.name,
      capacity: template.capacity,
      coach: slotCoach(slot.classId, slot.time, sessions),
      values: slot.values,
      classesPerWeek: cells.length,
      fill: Math.round(avg(cells)),
      sessions: Math.round(cells.length * WEEKS_PER_PERIOD),
      attended: Math.round(weeklyAttended * WEEKS_PER_PERIOD),
    }];
  });
}

/** Group-class fill across every scheduled slot, in %. */
export function groupFill(slots: SlotRow[]): number {
  return Math.round(avg(slots.flatMap((slot) => filled(slot.values))));
}

export type CourseRow = {
  id: string;
  name: string;
  meta: string;
  type: "小班" | "私教";
  sessions: number;
  fill: number | null;
  attendance: number;
  attended: number;
  low: boolean;
};

export function courseRows(templates: ClassTemplate[], sessions: ClassSession[]): CourseRow[] {
  const slots = slotRows(templates, sessions);
  const coaches = (classId: string) => [...new Set(sessions.filter((session) => session.classId === classId).map((session) => session.instructor))].join("、") || "—";
  const group = templates.flatMap((template): CourseRow[] => {
    const own = slots.filter((slot) => slot.classId === template.id);
    if (!own.length) return [];
    const fill = Math.round(avg(own.flatMap((slot) => filled(slot.values))));
    return [{
      id: template.id,
      name: template.name,
      meta: `${coaches(template.id)} · ${own.map((slot) => slot.time).join(" / ")}`,
      type: "小班",
      sessions: sum(own.map((slot) => slot.sessions)),
      fill,
      attendance: SAMPLE_COURSE_ATTENDANCE[template.id] ?? 90,
      attended: sum(own.map((slot) => slot.attended)),
      low: fill < 50,
    }];
  }).sort((a, b) => (b.fill ?? 0) - (a.fill ?? 0));
  const privateTemplate = templates.find((template) => template.format === "私教");
  const privateRow: CourseRow[] = privateTemplate ? [{
    id: privateTemplate.id,
    name: privateTemplate.name,
    meta: `${coaches(privateTemplate.id)} · 灵活预约`,
    type: "私教",
    sessions: SAMPLE_PRIVATE_SESSIONS,
    fill: null,
    attendance: SAMPLE_COURSE_ATTENDANCE[privateTemplate.id] ?? 95,
    attended: SAMPLE_PRIVATE_SESSIONS,
    low: false,
  }] : [];
  return [...group, ...privateRow];
}

/** Classes held in the period: group sessions from the slot model plus private sessions. */
export function periodSessions(slots: SlotRow[]) {
  const group = sum(slots.map((slot) => slot.sessions));
  return { group, private: SAMPLE_PRIVATE_SESSIONS, total: group + SAMPLE_PRIVATE_SESSIONS };
}

/** Attendances in the period: group attendances from the slot model plus private sessions. */
export function periodAttended(slots: SlotRow[]): number {
  return sum(slots.map((slot) => slot.attended)) + SAMPLE_PRIVATE_SESSIONS;
}

/* ─── Coaches ─────────────────────────────────────── */

export type CoachRow = {
  id?: string;
  name: string;
  status: Instructor["status"] | "—";
  specialty: string[];
  groupSessions: number;
  privateSessions: number;
  sessions: number;
  attended: number;
  /** Average fill of the coach's group slots, in %; null when they only teach private classes. */
  fill: number | null;
  /** Attendance rate weighted by attendances, in %. */
  attendanceRate: number | null;
  courses: string[];
  /** The coach's weakest group slot, for insights. */
  weakestSlot?: SlotRow;
};

/**
 * Coach figures for the period, from the same slot model as the course table, so
 * the coaches' sessions and attendances add up to the period totals. Coaches with
 * no classes in the period (such as a disabled coach) are left out.
 */
export function coachRows(instructors: Instructor[], templates: ClassTemplate[], sessions: ClassSession[]): CoachRow[] {
  const slots = slotRows(templates, sessions);
  const privateRate = SAMPLE_COURSE_ATTENDANCE[templates.find((template) => template.format === "私教")?.id ?? ""] ?? 95;
  const names = [...new Set([...slots.map((slot) => slot.coach), ...Object.keys(SAMPLE_PRIVATE_BY_COACH)])];
  return names.flatMap((name): CoachRow[] => {
    const own = slots.filter((slot) => slot.coach === name);
    const privateSessions = SAMPLE_PRIVATE_BY_COACH[name] ?? 0;
    if (!own.length && !privateSessions) return [];
    const instructor = instructors.find((item) => item.name === name);
    const groupSessions = sum(own.map((slot) => slot.sessions));
    const groupAttended = sum(own.map((slot) => slot.attended));
    const attended = groupAttended + privateSessions;
    const weighted = sum(own.map((slot) => slot.attended * (SAMPLE_COURSE_ATTENDANCE[slot.classId] ?? 90))) + privateSessions * privateRate;
    const cells = own.flatMap((slot) => filled(slot.values));
    return [{
      id: instructor?.id,
      name,
      status: instructor?.status ?? "—",
      specialty: instructor?.specialty ?? [],
      groupSessions,
      privateSessions,
      sessions: groupSessions + privateSessions,
      attended,
      fill: cells.length ? Math.round(avg(cells)) : null,
      attendanceRate: attended ? Math.round(weighted / attended) : null,
      courses: [...new Set([...own.map((slot) => slot.className), ...(privateSessions ? ["一对一私教"] : [])])],
      weakestSlot: [...own].sort((a, b) => a.fill - b.fill)[0],
    }];
  }).sort((a, b) => b.attended - a.attended);
}

/* ─── Schedule suggestions ────────────────────────── */

export const HOT_SLOT_FILL = 85;
export const COLD_SLOT_FILL = 50;
export const LOW_UPCOMING_RATE = 60;

export type Suggestion = { kind: "机会" | "预警"; title: string; detail: string; live: boolean };

/**
 * Rules over the next 7 days (live) and the period's slots (sample): full or thinly booked
 * classes coming up, slots that are usually full, and slots that usually run half empty.
 */
export function scheduleSuggestions(slots: SlotRow[], upcoming: UpcomingSession[]): Suggestion[] {
  const md = (date: string) => date.slice(5);
  const group = upcoming.filter((session) => session.format === "团课" && session.isVisible && session.rate != null);
  const full = group.filter((session) => session.full);
  const thin = group.filter((session) => !session.full && (session.rate ?? 100) < LOW_UPCOMING_RATE).sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0));
  return [
    ...full.map((session): Suggestion => ({ kind: "机会", title: `${md(session.date)} ${session.start}「${session.className}」已约满 ${session.booked}/${session.capacity}`, detail: `${session.instructor} · 可开放候补或加开一场`, live: true })),
    ...thin.map((session): Suggestion => ({ kind: "预警", title: `${md(session.date)} ${session.start}「${session.className}」仅约 ${session.booked}/${session.capacity}`, detail: `${session.instructor} · 预约率 ${session.rate}%，开课前可推送提醒`, live: true })),
    ...slots.filter((slot) => slot.fill >= HOT_SLOT_FILL).sort((a, b) => b.fill - a.fill).map((slot): Suggestion => ({ kind: "机会", title: `${slot.time}「${slot.className}」平均满班 ${slot.fill}%`, detail: `${slot.coach} · 每周 ${slot.classesPerWeek} 节，可考虑加开或换更大的教室`, live: false })),
    ...slots.filter((slot) => slot.fill < COLD_SLOT_FILL).sort((a, b) => a.fill - b.fill).map((slot): Suggestion => ({ kind: "预警", title: `${slot.time}「${slot.className}」平均满班仅 ${slot.fill}%`, detail: `${slot.coach} · 每周 ${slot.classesPerWeek} 节，可减少场次或调整时段`, live: false })),
  ];
}

/* ─── Finance ─────────────────────────────────────── */

export type SalesRow = { packageId: string; name: string; price: number; amount: number; orders: number; type: "group" | "private" };

export function salesRows(packages: PackageProduct[]): SalesRow[] {
  return SAMPLE_SALES.flatMap((sale): SalesRow[] => {
    const product = packages.find((item) => item.id === sale.packageId);
    if (!product) return [];
    return [{ packageId: product.id, name: product.name, price: product.price, amount: product.price * sale.orders, orders: sale.orders, type: product.scope === "private" ? "private" : "group" }];
  }).sort((a, b) => b.amount - a.amount);
}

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
  orders: number;
  gross: number;
  refund: number;
  cash: number;
  recognised: number;
  /** Cash taken minus revenue recognised: how much the prepaid balance grew. */
  netPrepaid: number;
};

/** Twelve months of finance figures ending with the selected period (oldest first). */
export function financeMonths(
  months: Array<{ key: string; label: string }>,
  current: { cash: number; orders: number; refund: number },
): FinanceMonth[] {
  const cash = [...SAMPLE_CASH_HISTORY, current.cash];
  const refunds = [...SAMPLE_REFUND_HISTORY, current.refund];
  const orders = [...SAMPLE_ORDER_HISTORY, current.orders];
  return months.map((month, index) => ({
    key: month.key,
    month: month.label,
    orders: orders[index],
    gross: cash[index] + refunds[index],
    refund: refunds[index],
    cash: cash[index],
    recognised: SAMPLE_RECOGNISED[index],
    netPrepaid: cash[index] - SAMPLE_RECOGNISED[index],
  }));
}

/* ─── Weekly attendance ───────────────────────────── */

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
  const base = totals.attended + totals.absent;
  return base ? Math.round((totals.attended / base) * 1000) / 10 : 0;
}

/** 取消 ÷（出勤 + 缺席 + 取消）, in % with one decimal. */
export function cancelRate(totals: WeekTotals): number {
  const base = totals.attended + totals.absent + totals.cancelled;
  return base ? Math.round((totals.cancelled / base) * 1000) / 10 : 0;
}

/** 缺席 ÷（出勤 + 缺席）, in % with one decimal. */
export function noShowRate(totals: WeekTotals): number {
  const base = totals.attended + totals.absent;
  return base ? Math.round((totals.absent / base) * 1000) / 10 : 0;
}
