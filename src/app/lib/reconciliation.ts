import type { DemoOrder, DemoReconRecord, PayChannel, ReconChannel } from "./demoCommerce";

/*
 * 对账管理's matching rules. A channel payment stands for at most one order, and an order is
 * matched by at most one payment (whether 已匹配 or 金额不符). 自动匹配 only pairs a payment with an
 * order when amount, channel and day all agree; anything less is left for a person to decide.
 */

/** The statement channel an order's payment method shows up on. */
export const RECON_CHANNEL: Record<PayChannel, ReconChannel> = { 微信支付: "微信支付", 银行卡: "银行", 现金: "现金", 其他: "其他" };

const PAID: DemoOrder["status"][] = ["已支付", "退款中", "已退款"];
const paidDay = (order: DemoOrder) => (order.paidAt ?? order.createdAt).slice(0, 10);
const minutes = (stamp: string) => new Date(stamp.replace(" ", "T")).getTime() / 60000;

/** Orders a payment already stands for: order number → that payment's trade number. `except` leaves one payment out (the one being re-matched). */
export function claimedOrders(records: DemoReconRecord[], except?: string): Map<string, string> {
  return new Map(records
    .filter((record) => record.id !== except && record.matchStatus !== "未匹配" && record.matchedOrderNo)
    .map((record) => [record.matchedOrderNo!, record.channelTradeNo]));
}

export type OrderRecon =
  | { status: "已对账" | "金额不符"; record: DemoReconRecord; difference: number }
  | { status: "未对账" | "无需对账" };

/**
 * Where an order stands in 对账管理: matched by a channel payment (已对账, or 金额不符 with the
 * difference, payment minus order), not yet (未对账, for an order whose money was taken), or nothing
 * to reconcile (an unpaid, failed or closed order with no payment against it).
 */
export function orderReconStatus(order: Pick<DemoOrder, "orderNo" | "status" | "actualAmount">, records: DemoReconRecord[]): OrderRecon {
  const record = records.find((item) => item.matchStatus !== "未匹配" && item.matchedOrderNo === order.orderNo);
  if (record) return { status: record.matchStatus === "已匹配" ? "已对账" : "金额不符", record, difference: record.amount - order.actualAmount };
  return { status: PAID.includes(order.status) ? "未对账" : "无需对账" };
}

/**
 * 取消匹配: the payment goes back to 未匹配 and its order is free again. The order is remembered, so
 * 自动匹配 won't put the same pair back; staff can still match them by hand.
 */
export function unmatchRecord(record: DemoReconRecord): DemoReconRecord {
  if (record.matchStatus === "未匹配" || !record.matchedOrderNo) return record;
  const rejectedOrderNos = [...new Set([...(record.rejectedOrderNos ?? []), record.matchedOrderNo])];
  return { ...record, matchStatus: "未匹配", matchedOrderNo: undefined, matchedAmount: undefined, rejectedOrderNos };
}

/** What should make staff look twice before matching a payment to an order by hand. */
export function matchWarnings(record: DemoReconRecord, order: DemoOrder): string[] {
  const warnings: string[] = [];
  if (record.rejectedOrderNos?.includes(order.orderNo)) warnings.push("这笔流水曾与该订单取消匹配");
  if (RECON_CHANNEL[order.payChannel] !== record.channel) warnings.push(`渠道不同：流水为${record.channel}，订单为${order.payChannel}`);
  if (paidDay(order) !== record.tradeTime.slice(0, 10)) warnings.push(`日期不同：流水 ${record.tradeTime.slice(0, 10)}，订单 ${paidDay(order)}`);
  if (!PAID.includes(order.status)) warnings.push(`订单状态为「${order.status}」，尚未确认收款`);
  return warnings;
}

/**
 * 自动匹配: each 未匹配 payment gets the paid order with the same amount, channel and day that no
 * payment stands for yet, the nearest in time when there are several. Payments with no such order
 * stay 未匹配.
 */
export function autoMatch(records: DemoReconRecord[], orders: DemoOrder[]): { records: DemoReconRecord[]; matched: number } {
  const claimed = claimedOrders(records);
  let matched = 0;
  const next = records.map((record) => {
    if (record.matchStatus !== "未匹配") return record;
    const candidates = orders.filter((order) => PAID.includes(order.status) && !claimed.has(order.orderNo) && !record.rejectedOrderNos?.includes(order.orderNo)
      && order.actualAmount === record.amount
      && RECON_CHANNEL[order.payChannel] === record.channel
      && paidDay(order) === record.tradeTime.slice(0, 10));
    const order = candidates.sort((a, b) => Math.abs(minutes(a.paidAt ?? a.createdAt) - minutes(record.tradeTime)) - Math.abs(minutes(b.paidAt ?? b.createdAt) - minutes(record.tradeTime)))[0];
    if (!order) return record;
    claimed.set(order.orderNo, record.channelTradeNo);
    matched += 1;
    return { ...record, matchStatus: "已匹配" as const, matchedOrderNo: order.orderNo, matchedAmount: order.actualAmount };
  });
  return { records: next, matched };
}

/** Channels staff enter payments for by hand. WeChat payments come in on the imported statement. */
export const HAND_ENTERED: PayChannel[] = ["银行卡", "现金", "其他"];

export type PaymentEntry = { channelTradeNo: string; amount: number; tradeTime: string };

/**
 * 登记收款: a bank, cash or other payment staff enter for an order, matched to it straight away
 * (金额不符 when the amount differs). Gives the problems instead when it can't be recorded: no or a
 * repeated trade number, no amount, a time missing or still to come, or an order that already has
 * its payment.
 */
export function recordPayment(order: DemoOrder, entry: PaymentEntry, records: DemoReconRecord[], now: string):
  { record: DemoReconRecord } | { errors: Partial<Record<keyof PaymentEntry, string>> } {
  const errors: Partial<Record<keyof PaymentEntry, string>> = {};
  const tradeNo = entry.channelTradeNo.trim();
  const tradeTime = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(entry.tradeTime) ? `${entry.tradeTime}:00` : entry.tradeTime;
  if (!tradeNo) errors.channelTradeNo = "请填写流水号或收据号";
  else if (records.some((record) => record.channelTradeNo === tradeNo)) errors.channelTradeNo = "该流水号已在对账管理中，请勿重复登记";
  if (!(entry.amount > 0)) errors.amount = "请填写到账金额";
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(tradeTime)) errors.tradeTime = "请填写到账时间";
  else if (tradeTime > now) errors.tradeTime = "到账时间不能晚于现在";
  if (claimedOrders(records).has(order.orderNo)) errors.channelTradeNo = "该订单已有对应流水";
  if (Object.keys(errors).length) return { errors };
  return {
    record: {
      id: `man-${order.id}-${tradeNo}`,
      channel: RECON_CHANNEL[order.payChannel],
      channelTradeNo: tradeNo,
      amount: entry.amount,
      currency: "CNY",
      tradeTime,
      matchStatus: entry.amount === order.actualAmount ? "已匹配" : "金额不符",
      matchedOrderNo: order.orderNo,
      matchedAmount: order.actualAmount,
      rawData: `${tradeNo},${entry.amount.toFixed(2)},CNY,${tradeTime},手工登记`,
    },
  };
}

/**
 * Unmatched payments already in 对账管理 that may be this order's money: same channel and amount,
 * and not one staff have un-matched from this order before. Matching one of them is better than
 * entering the same money twice.
 */
export function possibleDuplicates(order: DemoOrder, records: DemoReconRecord[]): DemoReconRecord[] {
  return records.filter((record) => record.matchStatus === "未匹配" && record.channel === RECON_CHANNEL[order.payChannel]
    && record.amount === order.actualAmount && !record.rejectedOrderNos?.includes(order.orderNo));
}

/** A payment matched to an order by hand: 已匹配 when the amounts agree, otherwise 金额不符. */
export function matchTo(record: DemoReconRecord, order: DemoOrder): DemoReconRecord {
  return { ...record, matchStatus: record.amount === order.actualAmount ? "已匹配" : "金额不符", matchedOrderNo: order.orderNo, matchedAmount: order.actualAmount };
}

/** Puts a payment where it belongs in a newest-first list. */
export function insertByTime(records: DemoReconRecord[], record: DemoReconRecord): DemoReconRecord[] {
  const at = records.findIndex((item) => item.tradeTime < record.tradeTime);
  return at < 0 ? [...records, record] : [...records.slice(0, at), record, ...records.slice(at)];
}

/**
 * Where 订单管理's 去对账管理 takes staff: the payment that stands for the order, or else the
 * payments on the order's channel and paid day, where its money most likely is.
 */
export type ReconLink = { orderNo: string; recordId?: string; channel?: ReconChannel; day?: string };

export function reconLink(order: Pick<DemoOrder, "orderNo" | "payChannel" | "paidAt" | "createdAt">, records: DemoReconRecord[]): ReconLink {
  const record = records.find((item) => item.matchStatus !== "未匹配" && item.matchedOrderNo === order.orderNo);
  if (record) return { orderNo: order.orderNo, recordId: record.id };
  return { orderNo: order.orderNo, channel: RECON_CHANNEL[order.payChannel], day: (order.paidAt ?? order.createdAt).slice(0, 10) };
}

/**
 * Paid orders no payment stands for yet: the same orders 订单管理's 对账 filter calls 未对账, with
 * what they add up to and how they were paid (WeChat ones are matched in 对账管理; bank and cash
 * ones are entered with 登记收款).
 */
export function unreconciledOrders(orders: DemoOrder[], records: DemoReconRecord[]) {
  const open = orders.filter((order) => orderReconStatus(order, records).status === "未对账");
  const byChannel = (["微信支付", "银行卡", "现金", "其他"] as PayChannel[])
    .map((channel) => [channel, open.filter((order) => order.payChannel === channel).length] as const)
    .filter(([, count]) => count > 0);
  return { count: open.length, amount: open.reduce((sum, order) => sum + order.actualAmount, 0), byChannel };
}

/**
 * What 确认支付 should tell staff about the order's money: a matched payment that agrees (ok), one
 * that is short or over (warn: confirming still records the full amount, and the payment stays
 * 金额不符), or none yet (the order will show as 未对账).
 */
export function payConfirmNote(order: DemoOrder, records: DemoReconRecord[]): { tone: "ok" | "warn" | "none"; lines: string[] } {
  const recon = orderReconStatus(order, records);
  if ("record" in recon) {
    const { record, difference } = recon;
    const payment = `${record.channelTradeNo}（${record.channel} ¥${record.amount.toLocaleString()} · ${record.tradeTime.slice(5, 16)}）`;
    if (difference === 0) return { tone: "ok", lines: [`已有匹配流水 ${payment}，金额一致`] };
    return { tone: "warn", lines: [
      `对账管理中匹配的流水 ${payment}比订单${difference < 0 ? "少" : "多"} ¥${Math.abs(difference).toLocaleString()}`,
      `确认后订单记为已支付 ¥${order.actualAmount.toLocaleString()}，该流水仍为「金额不符」，需人工核查`,
    ] };
  }
  return { tone: "none", lines: [
    `对账管理中暂无该订单的流水，确认后订单显示为「未对账」${HAND_ENTERED.includes(order.payChannel) ? "，可在订单详情中「登记收款」" : ""}`,
  ] };
}
