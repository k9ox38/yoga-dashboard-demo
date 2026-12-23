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
