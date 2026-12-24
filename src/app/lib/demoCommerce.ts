import { addDays, addDaysFromToday, daysBetween, localDate, shiftLocalDateTime } from "./dates";
import { members, packageProducts, type Member, type PackageProduct } from "../components/data";
import { SAMPLE_CHANNEL_SHARES, SAMPLE_REFUND_PACKAGE, ledgerStart, planMonth, stableRandom } from "./reportSamples";
import { refundLine, wechatRefundNo } from "./reconciliation";

export type OrderStatus = "待支付" | "已支付" | "退款中" | "已退款" | "支付失败" | "已关闭";
export type PayChannel = "微信支付" | "现金" | "银行卡" | "其他";
export type ReconChannel = "微信支付" | "银行" | "现金" | "其他";
export type MatchStatus = "已匹配" | "未匹配" | "金额不符";

export type DemoOrder = {
  id: string;
  orderNo: string;
  memberId: string;
  userName: string;
  userPhone: string;
  packageId: string;
  packageName: string;
  packageCode: string;
  payChannel: PayChannel;
  totalAmount: number;
  pointsDeduction: number;
  actualAmount: number;
  pointsEarned: number;
  /** Points a 积分抵扣 took, at 设置's 积分抵扣比例 when the order was made (orders made before then don't say). */
  pointsUsed?: number;
  status: OrderStatus;
  transactionNo?: string;
  createdAt: string;
  paidAt?: string;
  refundedAt?: string;
  refundReason?: string;
  refundAmount?: number;
  remark?: string;
};

export type DemoReconRecord = {
  id: string;
  channel: ReconChannel;
  channelTradeNo: string;
  amount: number;
  currency: "CNY";
  tradeTime: string;
  matchStatus: MatchStatus;
  matchedOrderNo?: string;
  matchedAmount?: number;
  rawData: string;
  /** Orders this payment was matched to and then un-matched from (取消匹配): 自动匹配 won't pair them again. */
  rejectedOrderNos?: string[];
  /** Which way the money went: 收款 in (the default) or 退款 out. A refund's amount is what was paid back, kept positive. */
  kind?: "收款" | "退款";
};

type OrderSpec = {
  id: string;
  seq: string;
  memberId: string;
  packageId: string;
  payChannel: PayChannel;
  pointsDeduction?: number;
  status: OrderStatus;
  dayOffset: number;
  time: string;
  paidTime?: string;
  refundReason?: string;
  refundAmount?: number;
  refundDayOffset?: number;
  remark?: string;
  transactionNo?: string;
};

function orderNoFor(dayOffset: number, seq: string, today = new Date()): string {
  const day = addDaysFromToday(dayOffset, today).replace(/-/g, "");
  return `ORD-${day}-${seq}`;
}

function findMember(id: string) {
  const member = members.find((item) => item.id === id);
  if (!member) throw new Error(`Demo member missing: ${id}`);
  return member;
}

function findPackage(id: string) {
  const product = packageProducts.find((item) => item.id === id);
  if (!product) throw new Error(`Demo package missing: ${id}`);
  return product;
}

const ORDER_SPECS: OrderSpec[] = [
  { id: "o01", seq: "0001", memberId: "M000128", packageId: "p2", payChannel: "微信支付", status: "已支付", dayOffset: -2, time: "09:12:33", paidTime: "09:12:58", transactionNo: "4200002234567890" },
  { id: "o02", seq: "0007", memberId: "M000134", packageId: "p4", payChannel: "微信支付", pointsDeduction: 50, status: "已支付", dayOffset: -4, time: "14:22:10", paidTime: "14:22:45", transactionNo: "4200002234567891" },
  { id: "o03", seq: "0003", memberId: "M000140", packageId: "p5", payChannel: "银行卡", status: "待支付", dayOffset: -6, time: "16:05:44" },
  { id: "o04", seq: "0012", memberId: "M000132", packageId: "p1", payChannel: "现金", status: "退款中", dayOffset: -9, time: "11:30:00", paidTime: "11:30:00", refundReason: "学员个人原因无法继续上课，申请全额退款", refundAmount: 680, transactionNo: "CASH-DEMO-001" },
  { id: "o05", seq: "0009", memberId: "M000137", packageId: "p1", payChannel: "微信支付", status: "已退款", dayOffset: -14, time: "10:15:22", paidTime: "10:15:55", refundDayOffset: -14, refundReason: "课程不符合预期，协商退款", refundAmount: 680, transactionNo: "4200002234567892" },
  { id: "o06", seq: "0005", memberId: "M000130", packageId: "p2", payChannel: "微信支付", pointsDeduction: 100, status: "已支付", dayOffset: -16, time: "08:44:20", paidTime: "08:44:52", transactionNo: "4200002234567893" },
  { id: "o07", seq: "0002", memberId: "M000146", packageId: "p3", payChannel: "微信支付", pointsDeduction: 200, status: "已支付", dayOffset: -19, time: "19:33:10", paidTime: "19:33:48", transactionNo: "4200002234567894" },
  { id: "o08", seq: "0011", memberId: "M000149", packageId: "p4", payChannel: "现金", status: "已支付", dayOffset: -23, time: "10:22:00", paidTime: "10:22:00", transactionNo: "CASH-DEMO-002" },
  { id: "o09", seq: "0004", memberId: "M000133", packageId: "p2", payChannel: "微信支付", status: "支付失败", dayOffset: -28, time: "20:15:33" },
  { id: "o10", seq: "0008", memberId: "M000143", packageId: "p5", payChannel: "银行卡", pointsDeduction: 300, status: "已支付", dayOffset: -35, time: "07:08:44", paidTime: "07:09:12", transactionNo: "BANK-DEMO-001" },
  { id: "o11", seq: "0006", memberId: "M000128", packageId: "p1", payChannel: "微信支付", status: "已关闭", dayOffset: -40, time: "14:30:00", remark: "用户超时未支付，自动关闭（演示数据）" },
];

/** The hand-written orders: one of each status, referenced by the reconciliation records. */
function specialOrders(today: Date): DemoOrder[] {
  return ORDER_SPECS.map((spec) => {
    const member = findMember(spec.memberId);
    const product = findPackage(spec.packageId);
    const pointsDeduction = spec.pointsDeduction ?? 0;
    const totalAmount = product.price;
    const actualAmount = totalAmount - pointsDeduction;
    const createdAt = shiftLocalDateTime(spec.dayOffset, spec.time, today);
    const paidAt = spec.paidTime ? shiftLocalDateTime(spec.dayOffset, spec.paidTime, today) : undefined;
    const refundedAt = spec.status === "已退款"
      ? shiftLocalDateTime(spec.refundDayOffset ?? spec.dayOffset, "16:42:18", today)
      : undefined;
    return {
      id: spec.id,
      orderNo: orderNoFor(spec.dayOffset, spec.seq, today),
      memberId: member.id,
      userName: member.name,
      userPhone: member.phone,
      packageId: product.id,
      packageName: product.name,
      packageCode: product.code,
      payChannel: spec.payChannel,
      totalAmount,
      pointsDeduction,
      actualAmount,
      pointsEarned: ["已支付", "退款中"].includes(spec.status) ? Math.floor(actualAmount * 10) : 0,
      status: spec.status,
      transactionNo: spec.transactionNo,
      createdAt,
      paidAt,
      refundedAt,
      refundReason: spec.refundReason,
      refundAmount: spec.refundAmount,
      remark: spec.remark,
    };
  });
}

const SOLD_STATUSES: OrderStatus[] = ["已支付", "退款中", "已退款"];
const REFUND_REASONS = ["行程变动无法上课，协商全额退款", "办卡后未开卡，申请退款", "身体原因暂停练习，申请退款"];
const pad = (value: number, size = 2) => String(value).padStart(size, "0");

/** Who plausibly bought a package: private packs go to members with private sessions, passes to pass holders. */
function buyersOf(product: PackageProduct): Member[] {
  const fit = members.filter((member) => product.scope === "private" ? member.privateRemaining > 0
    : product.type === "pass" ? member.monthlyPackageId === product.id
    : true);
  return fit.length ? fit : members;
}

/** A 月卡/季卡 renewal is bought up to this many days before the term it pays for starts. */
const RENEWAL_LEAD_DAYS = 30;

/** A pass that is not activated yet was bought within this many days. */
const PENDING_WINDOW_DAYS = 30;

/**
 * The day a member's not-yet-activated pass was bought, 1 to 30 days ago. It stays the same from
 * day to day, so the wait grows by one a day; the day it would turn 31 days old, it moves a month on.
 */
function pendingPurchaseDay(memberId: string, todayKey: string): string {
  const phase = Math.floor(stableRandom(`${memberId}|pending-day`) * PENDING_WINDOW_DAYS);
  const cycleDay = (daysBetween("2000-01-01", todayKey) - phase) % PENDING_WINDOW_DAYS;
  return addDays(todayKey, -(1 + ((cycleDay + PENDING_WINDOW_DAYS) % PENDING_WINDOW_DAYS)));
}

/** One term of a member's pass: the purchase that paid for it is one sale in the order ledger. */
type PassTerm = { memberId: string; start: string };

/**
 * The pass terms a sale since `from` could have paid for, soonest first: each term of a holder's
 * card that starts on or after `from`, and for a card bought but not yet activated, the purchase
 * itself (so any sale in the last month can be it).
 */
function passTerms(product: PackageProduct, from: string, todayKey: string): PassTerm[] {
  const days = product.validDays ?? 0;
  const terms: PassTerm[] = [];
  for (const member of members) {
    if (!days || member.monthlyPackageId !== product.id || member.monthlyRefunded) continue;
    if (!member.monthlyActivatedAt || !member.expiry) {
      terms.push({ memberId: member.id, start: todayKey });
      continue;
    }
    for (let start = addDays(member.expiry, 1 - days); start >= from && start >= member.monthlyActivatedAt; start = addDays(start, -days)) {
      terms.push({ memberId: member.id, start });
    }
  }
  return terms.sort((a, b) => a.start.localeCompare(b.start));
}

/** Takes the soonest open term that a sale on `day` could have paid for. */
function claimTerm(terms: PassTerm[], day: string, fits: (term: PassTerm) => boolean = () => true): PassTerm | undefined {
  const latest = addDays(day, RENEWAL_LEAD_DAYS);
  const index = terms.findIndex((term) => term.start >= day && term.start <= latest && fits(term));
  return index >= 0 ? terms.splice(index, 1)[0] : undefined;
}

function channelFor(key: string): PayChannel {
  let roll = stableRandom(`${key}|channel`);
  for (const item of SAMPLE_CHANNEL_SHARES) {
    if (roll < item.share) return item.channel;
    roll -= item.share;
  }
  return SAMPLE_CHANNEL_SHARES[0].channel;
}

/**
 * Routine orders from the start of the order ledger to yesterday, generated from the same
 * monthly plan as the report's sample history, so sales do not jump where the ledger starts.
 * Each hand-written order takes the place of a planned sale of the same package in the same
 * month (and a hand-written refund the place of a planned refund), so monthly totals keep to the plan.
 * A 月卡/季卡 sale goes to a holder whose card has a term starting within a month after it, so a
 * member's 购卡记录 matches their card; a sale no term is left for goes to the holder who has bought
 * that pass least often.
 */
function routineOrders(specials: DemoOrder[], today: Date): DemoOrder[] {
  const todayKey = localDate(today);
  const from = ledgerStart(todayKey);
  const sales: Array<{ day: string; packageId: string; key: string }> = [];
  const refunds: Array<{ day: string; key: string }> = [];
  for (let month = from.slice(0, 7); month <= todayKey.slice(0, 7); month = addDays(`${month}-28`, 7).slice(0, 7)) {
    const plan = planMonth(month, todayKey);
    for (const [packageId, days] of Object.entries(plan.orders)) {
      days.forEach((dayOfMonth, index) => sales.push({ day: `${month}-${pad(dayOfMonth)}`, packageId, key: `${month}|${packageId}|${index}` }));
    }
    plan.refunds.forEach((dayOfMonth, index) => refunds.push({ day: `${month}-${pad(dayOfMonth)}`, key: `${month}|refund|${index}` }));
  }
  const inLedger = (day: string) => day >= from && day < todayKey;
  const takeSale = (packageId: string, day: string) => {
    const index = sales.findIndex((sale) => sale.packageId === packageId && sale.day.slice(0, 7) === day.slice(0, 7));
    if (index >= 0) sales.splice(index, 1);
  };
  const takeRefund = (day: string) => {
    const index = refunds.findIndex((item) => item.day.slice(0, 7) === day.slice(0, 7));
    if (index >= 0) refunds.splice(index, 1);
  };
  for (const order of specials) {
    if (SOLD_STATUSES.includes(order.status)) takeSale(order.packageId, (order.paidAt ?? order.createdAt).slice(0, 10));
    if (order.status === "已退款" && order.refundedAt) takeRefund(order.refundedAt.slice(0, 10));
  }

  const perDay: Record<string, number> = {};
  const orderNo = (day: string) => {
    perDay[day] = (perDay[day] ?? 0) + 1;
    return `ORD-${day.replace(/-/g, "")}-${pad(100 + perDay[day], 4)}`;
  };
  const clock = (key: string, from = 8, hours = 13) => {
    const minutes = Math.floor(stableRandom(key) * hours * 60);
    return `${pad(from + Math.floor(minutes / 60))}:${pad(minutes % 60)}:${pad(Math.floor(stableRandom(`${key}|s`) * 60))}`;
  };
  const order = (id: string, day: string, product: PackageProduct, key: string, buyer?: Member): DemoOrder => {
    const buyers = buyersOf(product);
    const member = buyer ?? buyers[Math.floor(stableRandom(`${key}|member`) * buyers.length)];
    const channel = channelFor(key);
    const pointsDeduction = stableRandom(`${key}|points`) < 0.2 ? 50 : 0;
    const actualAmount = product.price - pointsDeduction;
    const time = clock(`${key}|time`);
    const serial = Math.floor(stableRandom(`${key}|serial`) * 1e8);
    return {
      id,
      orderNo: orderNo(day),
      memberId: member.id,
      userName: member.name,
      userPhone: member.phone,
      packageId: product.id,
      packageName: product.name,
      packageCode: product.code,
      payChannel: channel,
      totalAmount: product.price,
      pointsDeduction,
      actualAmount,
      pointsEarned: Math.floor(actualAmount * 10),
      status: "已支付",
      transactionNo: channel === "微信支付" ? `42000022${pad(serial, 8)}` : channel === "现金" ? `CASH-${day.replace(/-/g, "")}-${pad(perDay[day], 2)}` : `BANK-${pad(serial, 8)}`,
      createdAt: `${day} ${time}`,
      paidAt: `${day} ${time}`,
    };
  };

  const out: DemoOrder[] = [];
  // Each planned refund is a 月卡 bought a few days before and refunded on the day.
  const refundProduct = packageProducts.find((item) => item.id === SAMPLE_REFUND_PACKAGE);
  for (const item of refunds.filter((entry) => inLedger(entry.day))) {
    if (!refundProduct) break;
    const bought = addDays(item.day, -(2 + Math.floor(stableRandom(`${item.key}|lag`) * 7)));
    if (inLedger(bought)) takeSale(refundProduct.id, bought);
    const sold = order(`g${pad(out.length + 1, 3)}`, bought, refundProduct, item.key);
    out.push({
      ...sold,
      status: "已退款",
      pointsEarned: 0,
      refundedAt: `${item.day} ${clock(`${item.key}|refund`, 10, 8)}`,
      refundAmount: sold.actualAmount,
      refundReason: REFUND_REASONS[Math.floor(stableRandom(`${item.key}|reason`) * REFUND_REASONS.length)],
    });
  }
  const ledgerSales = sales.filter((entry) => inLedger(entry.day));
  // Pass buyers: the hand-written sales claim their member's term first, then the rest in date order.
  const buyerOf = new Map<string, Member>();
  for (const product of packageProducts.filter((item) => item.type === "pass")) {
    const terms = passTerms(product, from, todayKey);
    for (const special of specials) {
      if (special.packageId === product.id && special.status === "已支付") {
        claimTerm(terms, (special.paidAt ?? special.createdAt).slice(0, 10), (term) => term.memberId === special.memberId);
      }
    }
    const bought = new Map<string, number>();
    const record = (member: Member) => bought.set(member.id, (bought.get(member.id) ?? 0) + 1);
    // Hand-written orders count too, an unpaid one included: that member is already buying this pass.
    specials.filter((special) => special.packageId === product.id && (SOLD_STATUSES.includes(special.status) || special.status === "待支付")).forEach((special) => record(findMember(special.memberId)));
    const productSales = ledgerSales.filter((sale) => sale.packageId === product.id).sort((a, b) => a.day.localeCompare(b.day));
    // A pass bought but not yet activated has the order that bought it, on its member's purchase day
    // (pendingPurchaseDay). The plan's sale of this pass nearest that day in the same month moves to it,
    // so monthly totals stay the plan's; the order's details come from the member and the day, so the
    // order stays the same from one day to the next.
    const moved = new Set<string>();
    for (const member of members.filter((item) => item.monthlyPackageId === product.id && !item.monthlyActivatedAt && !item.monthlyRefunded)) {
      if (bought.get(member.id)) continue; // a hand-written order already covers it
      const day = pendingPurchaseDay(member.id, todayKey);
      const nearest = (list: typeof sales) => list
        .filter((sale) => sale.packageId === product.id && !moved.has(sale.key))
        .sort((a, b) => Math.abs(daysBetween(a.day, day)) - Math.abs(daysBetween(b.day, day)) || a.day.localeCompare(b.day))[0];
      // Another month's sale only if this month has none left.
      const sale = nearest(sales.filter((item) => item.day.slice(0, 7) === day.slice(0, 7))) ?? nearest(productSales);
      if (!sale) continue;
      moved.add(sale.key);
      const inProduct = productSales.indexOf(sale);
      if (inProduct >= 0) productSales.splice(inProduct, 1);
      const purchase = { day, packageId: product.id, key: `${day}|${product.id}|pending|${member.id}` };
      const inLedgerAt = ledgerSales.indexOf(sale);
      if (inLedgerAt >= 0) ledgerSales[inLedgerAt] = purchase;
      else ledgerSales.push(purchase);
      const term = terms.findIndex((item) => item.memberId === member.id);
      if (term >= 0) terms.splice(term, 1);
      buyerOf.set(purchase.key, member);
      record(member);
    }
    const unmatched: typeof productSales = [];
    for (const sale of productSales) {
      const term = claimTerm(terms, sale.day);
      if (!term) { unmatched.push(sale); continue; }
      const member = findMember(term.memberId);
      buyerOf.set(sale.key, member);
      record(member);
    }
    // A sale no term is left for goes to the holder who has bought this pass least often.
    for (const sale of unmatched) {
      const holders = buyersOf(product).map((member) => ({ member, count: bought.get(member.id) ?? 0, tie: stableRandom(`${sale.key}|member|${member.id}`) }));
      const pick = holders.sort((a, b) => a.count - b.count || a.tie - b.tie)[0]?.member;
      if (pick) { buyerOf.set(sale.key, pick); record(pick); }
    }
  }
  for (const sale of ledgerSales) {
    const product = packageProducts.find((item) => item.id === sale.packageId);
    if (product) out.push(order(`g${pad(out.length + 1, 3)}`, sale.day, product, sale.key, buyerOf.get(sale.key)));
  }
  return out;
}

/** The seeded order ledger, newest first: the hand-written orders plus routine orders since ledgerStart. */
export function buildDemoOrders(today: Date = new Date()): DemoOrder[] {
  const specials = specialOrders(today);
  return [...specials, ...routineOrders(specials, today)].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const demoOrders = buildDemoOrders();

/** Next order number for `day` (YYYY-MM-DD) that is not already taken. */
/**
 * 线下录入's amounts. 原价 is the package price; 实付 starts as 原价 − 积分抵扣, as on every other
 * order, and may be lowered (the difference is 其他优惠) but never raised above it.
 */
export function offlineAmounts(price: number, deduction: number, paid: number) {
  const errors: { deduction?: string; paid?: string } = {};
  if (!Number.isInteger(deduction) || deduction < 0) errors.deduction = "请输入不小于 0 的整数金额";
  else if (deduction >= price) errors.deduction = `积分抵扣需小于原价 ¥${price.toLocaleString()}`;
  const due = Math.max(0, price - (errors.deduction ? 0 : deduction));
  if (!(paid > 0)) errors.paid = "实付金额需大于 0";
  else if (paid > due) errors.paid = `实付金额不能高于 ¥${due.toLocaleString()}（原价 − 积分抵扣）`;
  return { total: price, due, otherDiscount: Math.max(0, Math.round((due - paid) * 100) / 100), errors };
}

/** What an order's 原价 − 积分抵扣 − 实付 leaves: a 其他优惠 given on a 线下录入 order, else 0. */
export const otherDiscount = (order: Pick<DemoOrder, "totalAmount" | "pointsDeduction" | "actualAmount">) =>
  Math.max(0, Math.round((order.totalAmount - (order.pointsDeduction ?? 0) - order.actualAmount) * 100) / 100);

export function nextOrderNo(orders: DemoOrder[], day: string): string {
  const prefix = `ORD-${day.replace(/-/g, "")}-`;
  const taken = orders.filter((item) => item.orderNo.startsWith(prefix)).map((item) => Number(item.orderNo.slice(prefix.length)) || 0);
  return `${prefix}${pad(Math.max(200, ...taken) + 1, 4)}`;
}

type ReconSpec = {
  id: string;
  channel: ReconChannel;
  channelTradeNo: string;
  amount: number;
  dayOffset: number;
  time: string;
  matchStatus: MatchStatus;
  matchedOrderId?: string;
  matchedAmount?: number;
};

const RECON_SPECS: ReconSpec[] = [
  // The newest payment is imported but not matched yet: 自动匹配 pairs it with 林晓's order (o01), whatever the day,
  // since both are dated from today. (Payments dated from today can't rely on the generated orders, whose days are fixed.)
  { id: "r01", channel: "微信支付", channelTradeNo: "4200002234567890", amount: 1200, dayOffset: -2, time: "09:12:58", matchStatus: "未匹配" },
  { id: "r02", channel: "微信支付", channelTradeNo: "4200002234567891", amount: 630, dayOffset: -4, time: "14:22:45", matchStatus: "已匹配", matchedOrderId: "o02", matchedAmount: 630 },
  { id: "r03", channel: "微信支付", channelTradeNo: "4200002234567895", amount: 680, dayOffset: -3, time: "11:34:20", matchStatus: "未匹配" },
  { id: "r04", channel: "银行", channelTradeNo: "BANK-DEMO-UNMATCH", amount: 1800, dayOffset: -3, time: "09:05:00", matchStatus: "未匹配" },
  { id: "r05", channel: "微信支付", channelTradeNo: "4200002234567892", amount: 660, dayOffset: -14, time: "10:15:55", matchStatus: "金额不符", matchedOrderId: "o05", matchedAmount: 680 },
  // 孙菲 transferred ¥1,750 for her ¥1,800 季卡 (o03, by bank), so the order is still 待支付.
  { id: "r06", channel: "银行", channelTradeNo: "BANK-DEMO-MISMATCH", amount: 1750, dayOffset: -6, time: "16:10:00", matchStatus: "金额不符", matchedOrderId: "o03", matchedAmount: 1800 },
  { id: "r07", channel: "微信支付", channelTradeNo: "4200002234567893", amount: 1100, dayOffset: -16, time: "08:44:52", matchStatus: "已匹配", matchedOrderId: "o06", matchedAmount: 1100 },
  { id: "r08", channel: "微信支付", channelTradeNo: "4200002234567894", amount: 2000, dayOffset: -19, time: "19:33:48", matchStatus: "已匹配", matchedOrderId: "o07", matchedAmount: 2000 },
  { id: "r09", channel: "现金", channelTradeNo: "CASH-DEMO-002", amount: 680, dayOffset: -23, time: "10:22:00", matchStatus: "已匹配", matchedOrderId: "o08", matchedAmount: 680 },
  { id: "r10", channel: "现金", channelTradeNo: "CASH-DEMO-001", amount: 680, dayOffset: -9, time: "11:30:00", matchStatus: "已匹配", matchedOrderId: "o04", matchedAmount: 680 },
  { id: "r11", channel: "现金", channelTradeNo: "CASH-DEMO-UNMATCH", amount: 2200, dayOffset: -1, time: "14:00:00", matchStatus: "未匹配" },
  { id: "r12", channel: "银行", channelTradeNo: "BANK-DEMO-001", amount: 1500, dayOffset: -35, time: "07:09:12", matchStatus: "已匹配", matchedOrderId: "o10", matchedAmount: 1500 },
  { id: "r13", channel: "微信支付", channelTradeNo: "4200002234567899", amount: 1200, dayOffset: -5, time: "16:22:33", matchStatus: "未匹配" },
  // Payments with no order on the studio's side yet: for a person to look into.
  { id: "r14", channel: "其他", channelTradeNo: "OTH-DEMO-001", amount: 680, dayOffset: -7, time: "10:00:00", matchStatus: "未匹配" },
  { id: "r15", channel: "微信支付", channelTradeNo: "4200002234567897", amount: 1750, dayOffset: -6, time: "20:10:00", matchStatus: "未匹配" },
];

/**
 * The channel statement, newest first: the hand-written payments above, one for each routine order
 * paid by WeChat, and a refund line for each finished refund. WeChat Pay reports every payment, so those are on the statement and already
 * matched, each with its order's trade number, amount and time; they follow the orders from day to
 * day. Bank transfers and cash are entered by staff, and the routine ones were never entered: they
 * are the gaps 订单管理 shows as 未对账.
 */
export function buildDemoReconRecords(orders: DemoOrder[] = demoOrders, today: Date = new Date()): DemoReconRecord[] {
  const byId = Object.fromEntries(orders.map((order) => [order.id, order]));
  const handWritten = new Set(ORDER_SPECS.map((spec) => spec.id));
  const statement: DemoReconRecord[] = orders
    .filter((order) => !handWritten.has(order.id) && order.payChannel === "微信支付" && order.transactionNo && order.paidAt && SOLD_STATUSES.includes(order.status))
    .map((order) => ({
      id: `w-${order.id}`,
      channel: "微信支付",
      channelTradeNo: order.transactionNo!,
      amount: order.actualAmount,
      currency: "CNY",
      tradeTime: order.paidAt!,
      matchStatus: "已匹配",
      matchedOrderNo: order.orderNo,
      matchedAmount: order.actualAmount,
      rawData: `${order.transactionNo},${order.actualAmount.toFixed(2)},CNY,${order.paidAt},已匹配`,
    }));
  const specs: DemoReconRecord[] = RECON_SPECS.map((spec) => {
    const matched = spec.matchedOrderId ? byId[spec.matchedOrderId] : undefined;
    const tradeTime = shiftLocalDateTime(spec.dayOffset, spec.time, today);
    return {
      id: spec.id,
      channel: spec.channel,
      channelTradeNo: spec.channelTradeNo,
      amount: spec.amount,
      currency: "CNY",
      tradeTime,
      matchStatus: spec.matchStatus,
      matchedOrderNo: matched?.orderNo,
      matchedAmount: spec.matchedAmount ?? matched?.actualAmount,
      rawData: `${spec.channelTradeNo},${spec.amount.toFixed(2)},CNY,${tradeTime},${spec.matchStatus}`,
    };
  });
  // Every finished refund is on the statement too, matched to its order: WeChat reports its own
  // refunds, and cash or bank ones were recorded when staff confirmed them (确认退款).
  const refunds = orders
    .filter((order) => order.status === "已退款" && order.refundedAt)
    .map((order) => refundLine(order, order.payChannel === "微信支付" ? wechatRefundNo(order) : `${order.transactionNo ?? order.orderNo}-R`, order.refundedAt!, `wr-${order.id}`));
  return [...specs, ...statement, ...refunds].sort((a, b) => b.tradeTime.localeCompare(a.tradeTime));
}

export const demoReconRecords = buildDemoReconRecords();

export function ordersRefFromDemo(orders: DemoOrder[] = demoOrders) {
  return orders
    .filter((order) => !["支付失败", "已关闭"].includes(order.status))
    .map((order) => ({ no: order.orderNo, amount: order.actualAmount }));
}

/**
 * Money taken between two days, as 数据报表's 现金收入 counts it: sold orders (已支付, 退款中 and 已退款)
 * on the day they were paid, less refunds on the day the money went back. A 退款中 order's money is
 * still the studio's until the refund is confirmed. Days are YYYY-MM-DD, both ends included.
 */
export function cashReceived(orders: DemoOrder[], from = "", to = "9999-12-31"): number {
  const within = (stamp?: string) => stamp != null && stamp.slice(0, 10) >= from && stamp.slice(0, 10) <= to;
  const sales = orders.filter((order) => SOLD_STATUSES.includes(order.status) && within(order.paidAt ?? order.createdAt));
  const refunds = orders.filter((order) => order.status === "已退款" && within(order.refundedAt));
  return sales.reduce((sum, order) => sum + order.actualAmount, 0) - refunds.reduce((sum, order) => sum + (order.refundAmount ?? order.actualAmount), 0);
}

export { localDate };
