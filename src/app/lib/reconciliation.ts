import type { DemoOrder, DemoReconRecord, PayChannel, ReconChannel } from "./demoCommerce";

/*
 * 对账管理's matching rules. A channel payment stands for at most one order, and an order is
 * matched by at most one payment (whether 已匹配 or 金额不符). 自动匹配 only pairs a payment with an
 * order when amount, channel and day all agree; anything less is left for a person to decide.
 *
 * Money goes both ways: a refund is its own line (kind 退款), matched to the order it refunds. The
 * rules hold for each direction separately: an order has at most one payment in and one refund out,
 * and a refund is checked against the order's refund amount and refund day.
 */

/** The statement channel an order's payment method shows up on. */
export const RECON_CHANNEL: Record<PayChannel, ReconChannel> = { 微信支付: "微信支付", 银行卡: "银行", 现金: "现金", 其他: "其他" };

const PAID: DemoOrder["status"][] = ["已支付", "退款中", "已退款"];
const minutes = (stamp: string) => new Date(stamp.replace(" ", "T")).getTime() / 60000;

export type ReconKind = NonNullable<DemoReconRecord["kind"]>;
/** A refund line: money paid back to the member. */
export const isRefund = (record: Pick<DemoReconRecord, "kind">) => record.kind === "退款";
const kindOf = (record: Pick<DemoReconRecord, "kind">): ReconKind => record.kind ?? "收款";
/** What the order says a line should be: the amount paid, or for a refund what was paid back. */
export const expectedAmount = (record: Pick<DemoReconRecord, "kind">, order: Pick<DemoOrder, "actualAmount" | "refundAmount">) =>
  isRefund(record) ? order.refundAmount ?? order.actualAmount : order.actualAmount;
/** When the order says the money moved: paid, or for a refund, refunded. */
const expectedTime = (record: Pick<DemoReconRecord, "kind">, order: DemoOrder) => isRefund(record) ? order.refundedAt ?? "" : order.paidAt ?? order.createdAt;
/** Whether the order can have such a line: paid for a payment, refunded for a refund. */
const canMatch = (record: Pick<DemoReconRecord, "kind">, order: DemoOrder) => isRefund(record) ? order.status === "已退款" : PAID.includes(order.status);

/**
 * Orders a line already stands for, in one direction: order number → that line's trade number.
 * `except` leaves one line out (the one being re-matched). Payments by default; refunds with `kind`.
 */
export function claimedOrders(records: DemoReconRecord[], except?: string, kind: ReconKind = "收款"): Map<string, string> {
  return new Map(records
    .filter((record) => kindOf(record) === kind && record.id !== except && record.matchStatus !== "未匹配" && record.matchedOrderNo)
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
  const record = records.find((item) => !isRefund(item) && item.matchStatus !== "未匹配" && item.matchedOrderNo === order.orderNo);
  if (record) return { status: record.matchStatus === "已匹配" ? "已对账" : "金额不符", record, difference: record.amount - order.actualAmount };
  return { status: PAID.includes(order.status) ? "未对账" : "无需对账" };
}

export type RefundRecon =
  | { status: "已对账" | "金额不符"; record: DemoReconRecord; difference: number }
  | { status: "未对账" };

/**
 * The refund side of a refunded (已退款) order: its refund line, and how far it is off the order's
 * refund amount; 未对账 when there is none. Undefined for orders not refunded, 退款中 included.
 */
export function refundRecon(order: Pick<DemoOrder, "orderNo" | "status" | "actualAmount" | "refundAmount">, records: DemoReconRecord[]): RefundRecon | undefined {
  if (order.status !== "已退款") return undefined;
  const record = records.find((item) => isRefund(item) && item.matchStatus !== "未匹配" && item.matchedOrderNo === order.orderNo);
  if (!record) return { status: "未对账" };
  return { status: record.matchStatus === "已匹配" ? "已对账" : "金额不符", record, difference: record.amount - (order.refundAmount ?? order.actualAmount) };
}

/**
 * An order's 对账 status with both directions counted, as 订单管理's list and filter and 数据报表 show
 * it: 未对账 when its payment or its refund has no line, else 金额不符 when either is off.
 */
export function orderReconOverall(order: Pick<DemoOrder, "orderNo" | "status" | "actualAmount" | "refundAmount">, records: DemoReconRecord[]): OrderRecon["status"] {
  const payment = orderReconStatus(order, records).status;
  const refund = refundRecon(order, records)?.status;
  if (payment === "未对账" || refund === "未对账") return "未对账";
  if (payment === "金额不符" || refund === "金额不符") return "金额不符";
  return payment;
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
  const day = expectedTime(record, order).slice(0, 10);
  if (day && day !== record.tradeTime.slice(0, 10)) warnings.push(`日期不同：流水 ${record.tradeTime.slice(0, 10)}，${isRefund(record) ? "退款" : "订单"} ${day}`);
  if (!canMatch(record, order)) warnings.push(isRefund(record) ? `订单状态为「${order.status}」，尚未完成退款` : `订单状态为「${order.status}」，尚未确认收款`);
  return warnings;
}

/**
 * 自动匹配: each 未匹配 payment gets the paid order with the same amount, channel and day that no
 * payment stands for yet, the nearest in time when there are several; each 未匹配 refund likewise
 * gets the refunded order with the same refund amount, channel and refund day. Lines with no such
 * order stay 未匹配.
 */
export function autoMatch(records: DemoReconRecord[], orders: DemoOrder[]): { records: DemoReconRecord[]; matched: number } {
  const claimed: Record<ReconKind, Map<string, string>> = { 收款: claimedOrders(records), 退款: claimedOrders(records, undefined, "退款") };
  let matched = 0;
  const next = records.map((record) => {
    if (record.matchStatus !== "未匹配") return record;
    const taken = claimed[kindOf(record)];
    const candidates = orders.filter((order) => canMatch(record, order) && !taken.has(order.orderNo) && !record.rejectedOrderNos?.includes(order.orderNo)
      && expectedAmount(record, order) === record.amount
      && RECON_CHANNEL[order.payChannel] === record.channel
      && expectedTime(record, order).slice(0, 10) === record.tradeTime.slice(0, 10));
    const gap = (order: DemoOrder) => Math.abs(minutes(expectedTime(record, order)) - minutes(record.tradeTime));
    const order = candidates.sort((a, b) => gap(a) - gap(b))[0];
    if (!order) return record;
    taken.set(order.orderNo, record.channelTradeNo);
    matched += 1;
    return { ...record, matchStatus: "已匹配" as const, matchedOrderNo: order.orderNo, matchedAmount: expectedAmount(record, order) };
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
  return records.filter((record) => !isRefund(record) && record.matchStatus === "未匹配" && record.channel === RECON_CHANNEL[order.payChannel]
    && record.amount === order.actualAmount && !record.rejectedOrderNos?.includes(order.orderNo));
}

/** A line matched to an order by hand: 已匹配 when the amounts agree (a refund's against the order's refund), otherwise 金额不符. */
export function matchTo(record: DemoReconRecord, order: DemoOrder): DemoReconRecord {
  const expected = expectedAmount(record, order);
  return { ...record, matchStatus: record.amount === expected ? "已匹配" : "金额不符", matchedOrderNo: order.orderNo, matchedAmount: expected };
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
  const record = records.find((item) => !isRefund(item) && item.matchStatus !== "未匹配" && item.matchedOrderNo === order.orderNo);
  if (record) return { orderNo: order.orderNo, recordId: record.id };
  return { orderNo: order.orderNo, channel: RECON_CHANNEL[order.payChannel], day: (order.paidAt ?? order.createdAt).slice(0, 10) };
}

/**
 * Paid orders not fully reconciled (no payment, or a refund with no refund line): the same orders
 * 订单管理's 对账 filter calls 未对账, with
 * what they add up to and how they were paid (WeChat ones are matched in 对账管理; bank and cash
 * ones are entered with 登记收款).
 */
export function unreconciledOrders(orders: DemoOrder[], records: DemoReconRecord[]) {
  const open = orders.filter((order) => orderReconOverall(order, records) === "未对账");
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

/** A WeChat refund's number, as WeChat reports it: the payment's transaction number with the refund prefix. */
export function wechatRefundNo(order: Pick<DemoOrder, "transactionNo" | "orderNo">): string {
  return order.transactionNo?.startsWith("42") ? `50${order.transactionNo.slice(2)}` : `50${order.orderNo.replace(/\D/g, "")}`;
}

/** A refund line for a refunded order, matched to it: what WeChat reports, or what staff record when paying back cash or by bank. */
export function refundLine(order: DemoOrder, tradeNo: string, tradeTime: string, id = `refund-${order.id}`): DemoReconRecord {
  const amount = order.refundAmount ?? order.actualAmount;
  return {
    id, kind: "退款", channel: RECON_CHANNEL[order.payChannel], channelTradeNo: tradeNo, amount, currency: "CNY", tradeTime,
    matchStatus: "已匹配", matchedOrderNo: order.orderNo, matchedAmount: amount,
    rawData: `${tradeNo},-${amount.toFixed(2)},CNY,${tradeTime},REFUND`,
  };
}

/**
 * 确认退款's refund line. WeChat refunds go back the way they came and are numbered by WeChat; cash
 * and bank refunds need the 收据号 or 流水号 staff give. Gives the problem instead when there's no
 * number, it's already in 对账管理, or the order already has its refund line.
 */
export function confirmRefundLine(order: DemoOrder, tradeNo: string, records: DemoReconRecord[], now: string): { record: DemoReconRecord } | { error: string } {
  const no = order.payChannel === "微信支付" ? wechatRefundNo(order) : tradeNo.trim();
  if (!no) return { error: "请填写退款凭证号" };
  if (claimedOrders(records, undefined, "退款").has(order.orderNo)) return { error: "该订单已有退款流水" };
  if (records.some((record) => record.channelTradeNo === no)) return { error: "该凭证号已在对账管理中，请勿重复登记" };
  return { record: refundLine({ ...order, status: "已退款", refundedAt: now }, no, now, `refund-${order.id}-${no}`) };
}

export type StatementScope = { channel?: string; status?: string; kind?: string; from?: string; to?: string };

/**
 * 导出对账单: the lines shown, as CSV rows. A heading with the filter and totals (money in, money
 * out, net, lines still to check), then one row per line: refunds as negative amounts, with the
 * order each line is matched to, what the order says it should be, and the difference.
 */
export function statementCsvRows(records: DemoReconRecord[], orders: DemoOrder[], scope: StatementScope, exportedAt: string): Array<Array<string | number>> {
  const byNo = new Map(orders.map((order) => [order.orderNo, order]));
  const sum = (list: DemoReconRecord[]) => list.reduce((total, record) => total + record.amount, 0);
  const incoming = records.filter((record) => !isRefund(record));
  const outgoing = records.filter(isRefund);
  const range = scope.from || scope.to ? `${scope.from || "最早"} 至 ${scope.to || "最近"}` : "全部日期";
  return [
    ["对账单", `导出时间 ${exportedAt}`],
    ["筛选", `渠道 ${scope.channel || "全部"}`, `状态 ${scope.status || "全部"}`, `类型 ${scope.kind || "收款与退款"}`, range],
    ["合计", `收款 ${incoming.length} 笔 ¥${sum(incoming).toFixed(2)}`, `退款 ${outgoing.length} 笔 ¥${sum(outgoing).toFixed(2)}`, `净额 ¥${(sum(incoming) - sum(outgoing)).toFixed(2)}`,
      `待处理 ${records.filter((record) => record.matchStatus !== "已匹配").length} 笔`],
    [],
    ["类型", "渠道", "渠道流水号", "金额", "币种", "交易时间", "匹配状态", "匹配订单", "会员", "套餐", "订单应收/应退", "差额"],
    ...records.map((record) => {
      const order = record.matchedOrderNo ? byNo.get(record.matchedOrderNo) : undefined;
      const sign = isRefund(record) ? -1 : 1;
      return [
        isRefund(record) ? "退款" : "收款", record.channel, record.channelTradeNo, (sign * record.amount).toFixed(2), record.currency, record.tradeTime, record.matchStatus,
        record.matchedOrderNo ?? "", order?.userName ?? "", order?.packageName ?? "",
        record.matchedAmount !== undefined ? (sign * record.matchedAmount).toFixed(2) : "",
        record.matchedAmount !== undefined ? (sign * (record.amount - record.matchedAmount)).toFixed(2) : "",
      ];
    }),
  ];
}

/**
 * What has been done to 对账 since `initial` (the sample statement): lines added (imported,
 * 登记收款, refunds registered) and lines whose match changed (自动 / 手动匹配, 取消匹配).
 * 恢复演示数据 undoes exactly these.
 */
export function reconChanges(current: DemoReconRecord[], initial: DemoReconRecord[]) {
  const before = new Map(initial.map((record) => [record.id, record]));
  const added = current.filter((record) => !before.has(record.id)).length;
  const rematched = current.filter((record) => {
    const was = before.get(record.id);
    return !!was && (was.matchStatus !== record.matchStatus || was.matchedOrderNo !== record.matchedOrderNo
      || (was.rejectedOrderNos ?? []).join() !== (record.rejectedOrderNos ?? []).join());
  }).length;
  const removed = initial.filter((record) => !current.some((item) => item.id === record.id)).length;
  return { added, rematched, removed, total: added + rematched + removed };
}
