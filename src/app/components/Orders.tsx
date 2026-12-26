import { useEffect, useState, useMemo } from "react";
import { useLocation, useNavigate } from "react-router";
import { Search, RefreshCw, Plus, X, ChevronRight, AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { useStore } from "../store-context";
import { localDate, localDateTime } from "../lib/dates";
import { cashReceived, nextOrderNo, offlineAmounts, otherDiscount, type DemoOrder, type OrderStatus, type PayChannel } from "../lib/demoCommerce";
import { pointsEarned, pointsForDeduction } from "../lib/studioRules";
import { HAND_ENTERED, RECON_CHANNEL, confirmRefundLine, insertByTime, matchTo, matchWarnings, orderReconOverall, orderReconStatus, payConfirmNote, refundRecon, wechatRefundNo, type RefundRecon, possibleDuplicates, reconLink, recordPayment, type OrderRecon, type PaymentEntry } from "../lib/reconciliation";
import type { DemoReconRecord } from "../lib/demoCommerce";
import { cardBalanceText, cardForOrder } from "../lib/memberCards";
import { DateRangePicker } from "./DatePicker";
import { SelectMenu } from "./SelectMenu";
import { ORDER_STATUS_BADGE } from "./orderStatus";

/* ─── Types ──────────────────────────────────────── */

/** Orders live in the shared store, so the reports and 对账管理 see every change made here. */
type Order = DemoOrder;

type ModalState =
  | { kind: "none" }
  | { kind: "offline" }
  | { kind: "confirm_pay";    order: Order }
  | { kind: "refund";         order: Order }
  | { kind: "confirm_refund"; order: Order }
  | { kind: "close_order";    order: Order }
  | { kind: "record_payment"; order: Order };

/* ─── Style maps ─────────────────────────────────── */

const statusBadge = ORDER_STATUS_BADGE;

/* ─── Main component ─────────────────────────────── */

export function Orders() {
  const { members, packages, orders, addOrder, updateOrder, payOrder, refundOrder, reconRecords, updateReconRecords, recordAudit, settings } = useStore();
  const memberOptions = members.map((member) => ({ id: member.id, name: member.name, phone: member.phone }));
  const packageOptions = packages.filter((item) => item.status === "上架中").map((item) => ({ id: item.id, code: item.code, name: item.name, price: item.price }));
  const [modal, setModal]       = useState<ModalState>({ kind: "none" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch]     = useState("");
  const [fStatus, setFStatus]   = useState<"" | OrderStatus>("");
  const [fChannel, setFChannel] = useState<"" | PayChannel>("");
  const [fRecon, setFRecon]     = useState<"" | OrderRecon["status"]>("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo]     = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // 登记收款 from an order: the payment is added to 对账管理, matched to the order, and logged.
  const paymentLabel = (record: DemoReconRecord) => `${record.channelTradeNo}（${record.channel} ¥${record.amount.toLocaleString()}）`;
  const recordOrderPayment = (order: Order, entry: PaymentEntry) => {
    const result = recordPayment(order, entry, reconRecords, localDateTime());
    if ("errors" in result) return result.errors;
    updateReconRecords((prev) => insertByTime(prev, result.record));
    recordAudit({ actionType: "创建", objectType: "对账", objectId: result.record.channelTradeNo,
      description: `登记收款流水 ${paymentLabel(result.record)} → 订单 ${order.orderNo}（${order.userName} · ${order.packageName}），状态「${result.record.matchStatus}」`,
      after: { 渠道: result.record.channel, 流水号: result.record.channelTradeNo, 到账金额: result.record.amount, 到账时间: result.record.tradeTime, 匹配状态: result.record.matchStatus } });
    setModal({ kind: "none" });
    return undefined;
  };
  // The money may already be in 对账管理 as an unmatched payment: match that one instead of entering it twice.
  const matchExistingPayment = (order: Order, record: DemoReconRecord) => {
    const matched = matchTo(record, order);
    updateReconRecords((prev) => prev.map((item) => item.id === record.id ? matched : item));
    recordAudit({ actionType: "更新", objectType: "对账", objectId: record.channelTradeNo,
      description: `手动匹配流水 ${paymentLabel(record)} → 订单 ${order.orderNo}（${order.userName} · ${order.packageName}），状态「${matched.matchStatus}」`,
      before: { 匹配状态: record.matchStatus, 匹配订单: "—" }, after: { 匹配状态: matched.matchStatus, 匹配订单: order.orderNo } });
    setModal({ kind: "none" });
  };

  // Another page can open an order's detail (a member's 购卡记录, by its id) or the list filtered by 对账 status.
  useEffect(() => {
    const state = location.state as { orderId?: string; recon?: OrderRecon["status"] } | null;
    if (state?.orderId) setSelectedId(state.orderId);
    // 数据报表's 财务待办 opens the list filtered to one 对账 status.
    if (state?.recon) { setFRecon(state.recon); setFStatus(""); setFChannel(""); setSearch(""); setDateFrom(""); setDateTo(""); }
  }, [location.key, location.state]);

  // Each order's 对账 status, from the same records as 对账管理.
  // Both directions count: a refunded order is 已对账 only when its refund is on the statement too.
  const reconOf = useMemo(() => new Map(orders.map((o) => [o.id, orderReconOverall(o, reconRecords)])), [orders, reconRecords]);
  const reconCount = (status: OrderRecon["status"]) => orders.filter((o) => reconOf.get(o.id) === status).length;
  const filtered = useMemo(() => orders.filter((o) => {
    if (search && !o.orderNo.includes(search) && !o.userName.includes(search)) return false;
    if (fStatus  && o.status     !== fStatus)  return false;
    if (fChannel && o.payChannel !== fChannel) return false;
    if (fRecon   && reconOf.get(o.id) !== fRecon) return false;
    if (dateFrom && o.createdAt.slice(0, 10) < dateFrom) return false;
    if (dateTo   && o.createdAt.slice(0, 10) > dateTo)   return false;
    return true;
  }), [orders, search, fStatus, fChannel, fRecon, reconOf, dateFrom, dateTo]);

  const stats = useMemo(() => ({
    total:         orders.length,
    // The same 现金收入 as 数据报表 and 概览: money taken, less refunds paid out.
    revenue:       cashReceived(orders),
    pendingPay:    orders.filter(o => o.status === "待支付").length,
    pendingRefund: orders.filter(o => o.status === "退款中").length,
  }), [orders]);
  const selectedOrder = orders.find((order) => order.id === selectedId) ?? null;

  /* ── Mutations ── */
  const update = (id: string, patch: Partial<Order>) => updateOrder(id, patch);

  const confirmPay = (o: Order) => {
    // Confirming despite a short or over payment is a decision worth keeping in 审计日志.
    const note = payConfirmNote(o, reconRecords);
    const recon = orderReconStatus(o, reconRecords);
    if (note.tone === "warn" && "record" in recon) recordAudit({ actionType: "更新", objectType: "对账", objectId: o.orderNo,
      description: `确认支付时流水金额不符：订单 ${o.orderNo}（${o.userName} · ${o.packageName}）¥${o.actualAmount.toLocaleString()}，流水 ${recon.record.channelTradeNo} ¥${recon.record.amount.toLocaleString()}（${recon.difference < 0 ? "少" : "多"} ¥${Math.abs(recon.difference).toLocaleString()}）` });
    payOrder(o.id);
    setModal({ kind: "none" });
  };
  // 确认退款 pays the money back, so its refund line goes into 对账管理, matched to the order.
  const confirmRefund = (o: Order, tradeNo: string): string | undefined => {
    const result = confirmRefundLine(o, tradeNo, reconRecords, localDateTime());
    if ("error" in result) return result.error;
    refundOrder(o.id);
    updateReconRecords((prev) => insertByTime(prev, result.record));
    recordAudit({ actionType: "创建", objectType: "对账", objectId: result.record.channelTradeNo,
      description: `登记退款流水 ${result.record.channelTradeNo}（${result.record.channel} 退款 −¥${result.record.amount.toLocaleString()}）→ 订单 ${o.orderNo}（${o.userName} · ${o.packageName}）`,
      after: { 类型: "退款", 渠道: result.record.channel, 流水号: result.record.channelTradeNo, 退款金额: result.record.amount, 匹配状态: result.record.matchStatus } });
    setModal({ kind: "none" });
    return undefined;
  };
  /** What paying or refunding this order does to the member's cards, in words. */
  const cardNote = (o: Order, step: "pay" | "refund_request" | "refund"): string => {
    const member = members.find((item) => item.id === o.memberId);
    if (!member) return "该订单未关联会员，不涉及会员卡包。";
    if (step === "pay") {
      const product = packages.find((item) => item.id === o.packageId);
      const effect = product?.type === "pass"
        ? member.expiry && member.expiry > localDate() && !member.monthlyRefunded ? `，接在当前有效期（至 ${member.expiry}）之后` : "，立即生效"
        : product?.sessions ? `，增加 ${product.sessions} 次` : "";
      return `将同时为 ${member.name} 开通「${o.packageName}」${effect}。`;
    }
    const card = cardForOrder(member, o);
    if (!card) return "未找到该订单对应的会员卡包，仅退款，会员卡包不变。";
    const product = packages.find((item) => item.id === card.packageId);
    const name = product?.name ?? o.packageName;
    if (card.refunded) return `${member.name} 的「${name}」已是退款状态。`;
    const balance = cardBalanceText(card, product);
    return step === "refund"
      ? `${member.name} 的「${name}」（${balance}）将同时失效，不能再用于预约。`
      : `对应卡包：「${name}」· ${balance}。确认退款后该卡包失效。`;
  };
  const refresh = () => {
    setRefreshing(true);
    window.setTimeout(() => setRefreshing(false), 500);
  };
  const closeOrder = (o: Order) => {
    update(o.id, { status: "已关闭" });
    setModal({ kind: "none" });
  };
  const submitRefund = (o: Order, amount: number, reason: string) => {
    update(o.id, { status: "退款中", refundAmount: amount, refundReason: reason });
    setModal({ kind: "none" });
  };
  const submitOffline = (draft: Partial<Order>) => {
    const now = localDateTime();
    const pkg = packageOptions.find(p => p.code === draft.packageCode);
    const member = memberOptions.find(m => m.name === draft.userName);
    const newOrder: Order = {
      id: `o_${Date.now()}`,
      memberId:       member?.id        ?? "",
      packageId:      pkg?.id           ?? "",
      // Numbered like every other order (ORD-日期-序号), so 订单管理 and 审计日志 show it the same way.
      orderNo:        nextOrderNo(orders, localDate()),
      userName:       draft.userName    ?? "",
      userPhone:      member?.phone     ?? "—",
      packageName:    pkg?.name         ?? "",
      packageCode:    draft.packageCode ?? "",
      payChannel:     draft.payChannel  ?? "现金",
      // 原价 is the package's price; 实付 is 原价 − 积分抵扣, or less with a 其他优惠.
      totalAmount:    pkg?.price ?? draft.actualAmount ?? 0,
      pointsDeduction: draft.pointsDeduction ?? 0,
      actualAmount:   draft.actualAmount ?? 0,
      // 设置 → 积分规则, at the time the order is made.
      pointsEarned:   pointsEarned(draft.actualAmount ?? 0, settings.points.purchaseRate),
      ...(draft.pointsDeduction ? { pointsUsed: pointsForDeduction(draft.pointsDeduction, settings.points.redeemRate) } : {}),
      status:         "已支付",
      transactionNo:  `OFFLINE-${Date.now()}`,
      createdAt:      now,
      paidAt:         now,
      remark:         draft.remark,
    };
    addOrder(newOrder);
    setModal({ kind: "none" });
  };

  // An order's amount and its buttons, the same in the table and in the phone cards.
  const amountOf = (o: Order) => { const received = !["待支付", "支付失败", "已关闭"].includes(o.status); return received ? o.status === "已退款" ? <><div className="whitespace-nowrap text-sm font-medium text-[#6B7280] line-through">¥{o.actualAmount.toLocaleString()}</div><div className="mt-0.5 whitespace-nowrap text-right text-xs text-[#6B7280]">已退 ¥{(o.refundAmount ?? o.actualAmount).toLocaleString()}</div></> : <><div className="whitespace-nowrap text-sm font-semibold text-stone-900">¥{o.actualAmount.toLocaleString()}</div>{o.pointsDeduction > 0 && <div className="mt-0.5 whitespace-nowrap text-right text-xs text-[#6B7280]">积分 -¥{o.pointsDeduction.toLocaleString()}</div>}</> : <span className="text-sm text-[#6B7280]">—</span>; };
  const orderActions = (o: Order) => <>
    {o.status === "待支付" && <button onClick={(event) => { event.stopPropagation(); setModal({ kind: "confirm_pay", order: o }); }} className="h-7 rounded bg-emerald-600 px-2 text-xs text-white hover:bg-emerald-700">确认支付</button>}
    {o.status === "退款中" && <button onClick={(event) => { event.stopPropagation(); setModal({ kind: "confirm_refund", order: o }); }} className="h-7 rounded bg-rose-600 px-2 text-xs text-white hover:bg-rose-700">确认退款</button>}
    {o.status === "支付失败" && <button onClick={(event) => { event.stopPropagation(); setModal({ kind: "close_order", order: o }); }} className="h-7 px-1 text-xs text-stone-600 hover:text-stone-900">关闭</button>}
  </>;
  return (
    <div className="space-y-4 sm:space-y-5 p-4 sm:p-6 lg:p-8">
      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <StatCard selected={fStatus === "已支付"} onClick={() => setFStatus(fStatus === "已支付" ? "" : "已支付")} icon={<span className="text-base font-semibold leading-none text-white">¥</span>} accent="bg-emerald-600" label="总收入" value={`¥${stats.revenue.toLocaleString()}`} sub="已收款 − 已退款" />
        <StatCard selected={!fStatus} onClick={() => setFStatus("")} icon={<CheckCircle2 className="w-4 h-4 text-white" />} accent="bg-teal-500" label="总订单数" value={String(stats.total)} sub="全部状态" />
        <StatCard selected={fStatus === "待支付"} onClick={() => setFStatus(fStatus === "待支付" ? "" : "待支付")} icon={<Clock className="w-4 h-4 text-white" />} accent="bg-amber-500" label="待支付" value={String(stats.pendingPay)} sub="等待用户支付" />
        <StatCard selected={fStatus === "退款中"} onClick={() => setFStatus(fStatus === "退款中" ? "" : "退款中")} icon={<AlertCircle className="w-4 h-4 text-white" />} accent="bg-sky-500" label="退款中" value={String(stats.pendingRefund)} sub="退款处理中" />
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索订单号 / 用户"
            className="h-9 pl-8 pr-3 w-52 rounded-lg border border-stone-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
          />
        </div>
        <Sel value={fStatus} onChange={(v) => setFStatus(v as "" | OrderStatus)}>
          <option value="">全部状态</option>
          {(["待支付","已支付","退款中","已退款","支付失败","已关闭"] as OrderStatus[]).map(s => <option key={s}>{s}</option>)}
        </Sel>
        <Sel value={fChannel} onChange={(v) => setFChannel(v as "" | PayChannel)}>
          <option value="">全部渠道</option>
          {(["微信支付","现金","银行卡","其他"] as PayChannel[]).map(c => <option key={c}>{c}</option>)}
        </Sel>
        <Sel value={fRecon} onChange={(v) => setFRecon(v as "" | OrderRecon["status"])}>
          <option value="">全部对账状态</option>
          {RECON_STATUSES.map(status => <option key={status} value={status}>{status}（{reconCount(status)}）</option>)}
        </Sel>
        <DateRangePicker from={dateFrom} to={dateTo} onChange={(from, to) => { setDateFrom(from); setDateTo(to); }} />
        <div className="flex-1" />
        <button onClick={() => setModal({ kind: "offline" })} className="h-9 px-3 rounded-lg border border-stone-200 hover:bg-stone-50 text-sm text-stone-700 flex items-center gap-1.5">
          <Plus className="w-3.5 h-3.5" /> 线下录入
        </button>
        <button onClick={refresh} className="h-9 px-3 rounded-lg border border-stone-200 hover:bg-stone-50 text-sm text-stone-600 flex items-center gap-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} /> 刷新
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
        {/* A table from 768px up; on a phone each order is a card with its amount, status and buttons. */}
        <div className="hidden overflow-x-auto md:block">
          {/* Columns size to their content and share any spare width; the table only scrolls when the content itself is wider than the panel. */}
          <table className="w-full min-w-max text-left">
            <thead><tr className="whitespace-nowrap bg-stone-50 border-b border-stone-100 text-xs text-[#6B7280]">
              <th className="px-4 py-2.5 font-normal">订单号</th><th className="px-4 py-2.5 font-normal">用户</th><th className="px-4 py-2.5 font-normal">套餐</th><th className="px-4 py-2.5 font-normal">渠道</th><th className="px-4 py-2.5 text-right font-normal">实付金额</th><th className="py-2.5 pl-6 pr-4 font-normal">状态</th><th className="px-4 py-2.5 font-normal">对账</th><th className="px-4 py-2.5 font-normal">创建时间</th><th className="sticky right-0 z-10 w-[110px] bg-stone-50 px-4 py-2.5 font-normal">操作</th>
            </tr></thead>
            <tbody>{filtered.map((o) => {
              return <tr key={o.id} onClick={() => setSelectedId(o.id)} className="group h-[62px] cursor-pointer border-b border-stone-100 last:border-0 transition-colors hover:bg-[#f4fbf7]">
                <td className="px-4 py-3"><span className="whitespace-nowrap font-mono text-xs text-[#6B7280]">{o.orderNo}</span></td>
                <td className="px-4 py-3"><div className="whitespace-nowrap text-sm text-stone-900">{o.userName}</div><div className="whitespace-nowrap text-xs text-[#6B7280]">{o.userPhone}</div></td>
                <td className="px-4 py-3"><div title={o.packageName} className="max-w-[200px] truncate text-sm text-stone-700">{o.packageName}</div><div className="whitespace-nowrap font-mono text-xs text-[#6B7280]">{o.packageCode}</div></td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-stone-700">{o.payChannel}</td>
                <td className="px-4 py-3 text-right tabular-nums">{amountOf(o)}</td>
                <td className="py-3 pl-6 pr-4"><span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${statusBadge[o.status]}`}>{o.status}</span></td>
                <td className="px-4 py-3">{reconOf.get(o.id) === "无需对账" ? <span className="text-xs text-stone-300">—</span> : <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${RECON_BADGE[reconOf.get(o.id)!]}`}>{reconOf.get(o.id)}</span>}</td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-[#6B7280]">{o.createdAt.slice(0, 16)}</td>
                <td className="sticky right-0 w-[110px] bg-white px-3 py-3 transition-colors group-hover:bg-[#f4fbf7]"><div className="flex items-center justify-end gap-2 whitespace-nowrap">
                  {orderActions(o)}
                  <ChevronRight className="size-4 shrink-0 text-stone-400" />
                </div></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <ul aria-label="订单列表" className="divide-y divide-stone-100 md:hidden">{filtered.map((o) => (
          <li key={o.id} onClick={() => setSelectedId(o.id)} className="cursor-pointer px-4 py-3 active:bg-[#f4fbf7]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><div className="text-sm text-stone-900">{o.userName} <span className="text-xs text-[#6B7280]">{o.userPhone}</span></div><div className="mt-0.5 truncate text-sm text-stone-700">{o.packageName}</div></div>
              {/* Unlike the 实付 column, a card shows what an unpaid order is for: the amount due. */}
              <div className="shrink-0 text-right tabular-nums">{["待支付", "支付失败", "已关闭"].includes(o.status)
                ? <><div className="whitespace-nowrap text-sm text-[#6B7280]">¥{o.actualAmount.toLocaleString()}</div><div className="mt-0.5 text-xs text-[#6B7280]">{o.status === "待支付" ? "待付" : "未收款"}</div></>
                : amountOf(o)}</div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs"><span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 ${statusBadge[o.status]}`}>{o.status}</span>{reconOf.get(o.id) !== "无需对账" && <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 ${RECON_BADGE[reconOf.get(o.id)!]}`}>{reconOf.get(o.id)}</span>}<span className="text-[#6B7280]">{o.payChannel}</span></div>
            <div className="mt-1 font-mono text-[11px] text-[#6B7280]">{o.orderNo} · {o.createdAt.slice(0, 16)}</div>
            <div className="mt-2 flex items-center gap-2">{orderActions(o)}<button onClick={(event) => { event.stopPropagation(); setSelectedId(o.id); }} className="ml-auto flex h-7 items-center gap-0.5 rounded border border-stone-200 px-2 text-xs text-stone-600">详情<ChevronRight className="size-3.5" /></button></div>
          </li>
        ))}</ul>
        {filtered.length === 0 && <div className="py-16 text-center text-sm text-[#6B7280]">{fRecon ? `暂无${fRecon}的订单` : "暂无匹配订单"}</div>}
      </div>

      {/* Modals */}
      {selectedOrder && <OrderDetailDrawer order={selectedOrder} recon={orderReconStatus(selectedOrder, reconRecords)} refund={refundRecon(selectedOrder, reconRecords)} overall={orderReconOverall(selectedOrder, reconRecords)} onReconcile={() => navigate("/reconciliation", { state: reconLink(selectedOrder, reconRecords) })} onRecordPayment={HAND_ENTERED.includes(selectedOrder.payChannel) ? () => setModal({ kind: "record_payment", order: selectedOrder }) : undefined} onClose={() => setSelectedId(null)} onOpenMember={members.some((member) => member.id === selectedOrder.memberId) ? () => navigate("/members", { state: { memberId: selectedOrder.memberId, tab: "购卡记录" } }) : undefined} onAction={(action) => { if (action === "pay") setModal({ kind: "confirm_pay", order: selectedOrder }); else if (action === "refund") setModal({ kind: "refund", order: selectedOrder }); else if (action === "confirm_refund") setModal({ kind: "confirm_refund", order: selectedOrder }); else setModal({ kind: "close_order", order: selectedOrder }); }} />}
      {modal.kind === "record_payment" && <RecordPaymentModal order={modal.order} records={reconRecords} onClose={() => setModal({ kind: "none" })} onRecord={recordOrderPayment} onMatchExisting={matchExistingPayment} />}
      {modal.kind === "offline"        && <OfflineOrderModal members={memberOptions} packages={packageOptions} onClose={() => setModal({ kind: "none" })} onSubmit={submitOffline} />}
      {modal.kind === "confirm_pay"    && <ConfirmModal title="确认支付" desc={`确认将订单 ${modal.order.orderNo} 标记为「已支付」？\n实付金额 ¥${modal.order.actualAmount.toLocaleString()}。\n${cardNote(modal.order, "pay")}`} note={payConfirmNote(modal.order, reconRecords)} confirmLabel={payConfirmNote(modal.order, reconRecords).tone === "warn" ? "仍确认已支付" : "确认已支付"} confirmCls="bg-emerald-600 hover:bg-emerald-700 text-white" onClose={() => setModal({ kind: "none" })} onConfirm={() => confirmPay(modal.order)} />}
      {modal.kind === "refund"         && <RefundModal order={modal.order} cardNote={cardNote(modal.order, "refund_request")} onClose={() => setModal({ kind: "none" })} onSubmit={(amount, reason) => submitRefund(modal.order, amount, reason)} />}
      {modal.kind === "confirm_refund" && <RefundConfirmModal order={modal.order} desc={`确认向 ${modal.order.userName} 退款 ¥${(modal.order.refundAmount ?? modal.order.actualAmount).toLocaleString()}？\n退款原因：${modal.order.refundReason ?? "—"}\n${cardNote(modal.order, "refund")}\n操作不可撤销，请确认无误。`} onClose={() => setModal({ kind: "none" })} onConfirm={(tradeNo) => confirmRefund(modal.order, tradeNo)} />}
      {modal.kind === "close_order"    && <ConfirmModal title="关闭订单" desc={`确认关闭订单 ${modal.order.orderNo}？\n关闭后订单无法恢复，用户将无法继续支付。`} confirmLabel="确认关闭" confirmCls="bg-rose-600 hover:bg-rose-700 text-white" onClose={() => setModal({ kind: "none" })} onConfirm={() => closeOrder(modal.order)} />}
    </div>
  );
}

/* ─── Order detail drawer ────────────────────────── */

function OrderDetailDrawer({ order: o, recon, refund, overall, onReconcile, onRecordPayment, onClose, onAction, onOpenMember }: {
  order: Order; onClose: () => void;
  /** Where the order's payment stands in 对账管理. */
  recon: OrderRecon;
  /** Its refund line, for a refunded order. */
  refund?: RefundRecon;
  /** Both directions together, as the list shows it. */
  overall: OrderRecon["status"];
  onReconcile: () => void;
  /** 登记收款: offered for orders paid by bank, cash or other, whose payments staff enter by hand. */
  onRecordPayment?: () => void;
  onAction: (a: "pay" | "refund" | "confirm_refund" | "close") => void;
  /** Opens the buyer's member page; absent when the order has no member. */
  onOpenMember?: () => void;
}) {
  useEffect(() => {
    const handle = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 bg-stone-900/35" onMouseDown={onClose}>
      <aside role="dialog" aria-modal="true" aria-label="订单详情" className="animate-in slide-in-from-right absolute inset-y-0 right-0 flex w-full max-w-[480px] flex-col bg-white shadow-2xl duration-300" onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-stone-200 px-6 py-5">
          <div><div className="text-sm font-medium text-stone-900">订单详情</div><div className="mt-2 flex items-center gap-2"><span className="font-mono text-xs text-[#6B7280]">{o.orderNo}</span><span className={`rounded-full px-2 py-0.5 text-xs ${statusBadge[o.status]}`}>{o.status}</span></div></div>
          <button onClick={onClose} className="flex size-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100" aria-label="关闭"><X className="size-4" /></button>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          <section><div className="text-xs text-[#6B7280]">用户</div><div className="mt-2 flex items-center justify-between gap-3"><div><div className="text-sm font-medium text-stone-900">{o.userName}</div><div className="mt-1 text-xs text-[#6B7280]">{o.userPhone}</div></div>{onOpenMember && <button onClick={onOpenMember} className="inline-flex items-center gap-0.5 text-xs text-emerald-700 hover:underline">查看会员<ChevronRight className="size-3.5" /></button>}</div></section>
          <section><div className="text-xs text-[#6B7280]">套餐</div><div className="mt-2 text-sm font-medium text-stone-900">{o.packageName}</div><div className="mt-1 font-mono text-xs text-[#6B7280]">{o.packageCode}</div></section>
          <section className="rounded-xl bg-stone-50 p-4"><div className="space-y-3 text-sm"><AmountRow label="原价" value={`¥${o.totalAmount.toLocaleString()}`} /><AmountRow label="积分抵扣" value={o.pointsDeduction ? `-¥${o.pointsDeduction.toLocaleString()}${o.pointsUsed ? `（${o.pointsUsed.toLocaleString()} 积分）` : ""}` : "—"} />{otherDiscount(o) > 0 && <AmountRow label="其他优惠" value={`-¥${otherDiscount(o).toLocaleString()}`} />}<div className="border-t border-stone-200 pt-3"><AmountRow label="实付金额" value={`¥${o.actualAmount.toLocaleString()}`} bold /></div>{o.pointsEarned > 0 && <AmountRow label="获得积分" value={`${o.pointsEarned.toLocaleString()} 分`} />}</div></section>
          <section><div className="text-xs text-[#6B7280]">支付渠道</div><div className="mt-2 text-sm text-stone-800">{o.payChannel}</div></section>
          <ReconSection recon={recon} refund={refund} overall={overall} onReconcile={onReconcile} onRecordPayment={onRecordPayment} />
          <section><div className="mb-4 text-sm font-medium text-stone-900">订单进度</div><div className="relative space-y-6 pl-7 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-stone-200"><Timeline label="创建时间" time={o.createdAt} active />{o.paidAt && <Timeline label="支付时间" time={o.paidAt} />}{o.refundedAt && <Timeline label="退款时间" time={o.refundedAt} />}</div></section>
          {o.refundReason && <section className="rounded-lg border border-stone-200 p-4"><div className="text-xs text-[#6B7280]">退款原因</div><div className="mt-2 text-sm leading-6 text-stone-800">{o.refundReason}</div></section>}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-stone-200 bg-stone-50 px-6 py-4">
          {o.status === "待支付"   && <button onClick={() => onAction("pay")}            className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm">确认支付</button>}
          {o.status === "已支付"   && <button onClick={() => onAction("refund")}         className="h-9 px-4 rounded-lg border border-rose-300 hover:bg-rose-50 text-sm text-rose-600">发起退款</button>}
          {o.status === "退款中"   && <button onClick={() => onAction("confirm_refund")} className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm">确认退款</button>}
          {o.status === "支付失败" && <button onClick={() => onAction("close")}          className="h-9 px-4 rounded-lg text-stone-600 hover:bg-stone-100 text-sm">关闭订单</button>}
          <button onClick={onClose} className="h-9 px-4 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-sm">关闭</button>
        </div>
      </aside>
    </div>
  );
}

/** 对账: the channel payment that stands for the order, how far it is off, or that none does yet. */
const RECON_STATUSES: OrderRecon["status"][] = ["未对账", "金额不符", "已对账", "无需对账"];
const RECON_BADGE: Record<OrderRecon["status"], string> = {
  已对账: "bg-emerald-50 text-emerald-700", 金额不符: "bg-rose-50 text-rose-600", 未对账: "bg-amber-50 text-amber-700", 无需对账: "bg-stone-100 text-stone-500",
};

function ReconSection({ recon, refund, overall, onReconcile, onRecordPayment }: { recon: OrderRecon; refund?: RefundRecon; overall: OrderRecon["status"]; onReconcile: () => void; onRecordPayment?: () => void }) {
  return (
    <section>
      <div className="flex items-center justify-between gap-3"><div className="text-xs text-[#6B7280]">对账</div><button onClick={onReconcile} className="text-xs text-emerald-700 hover:underline">{"record" in recon ? "查看流水" : "去对账管理"}</button></div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <span className={`rounded-full px-2 py-0.5 text-xs ${RECON_BADGE[overall]}`}>{overall}</span>
        {refund && <span className="text-xs text-stone-400">收款</span>}
        {"record" in recon
          ? <span className="text-stone-700">{recon.record.channel} · <span className="font-mono text-xs">{recon.record.channelTradeNo}</span> · ¥{recon.record.amount.toLocaleString()} · {recon.record.tradeTime.slice(5, 16)}</span>
          : <span className="text-stone-500">{recon.status === "未对账" ? "已收款，暂无对应的渠道流水" : "未收款，无需对账"}</span>}
      </div>
      {"record" in recon && recon.difference !== 0 && (
        <div className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{refund ? "收款" : ""}流水比订单{recon.difference < 0 ? "少" : "多"} ¥{Math.abs(recon.difference).toLocaleString()}，需人工核查</div>
      )}
      {recon.status === "未对账" && (onRecordPayment
        ? <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800"><span>银行转账、现金需手工登记收款</span><button onClick={onRecordPayment} className="h-7 rounded-md bg-emerald-600 px-2.5 text-xs text-white hover:bg-emerald-700">登记收款</button></div>
        : <div className="mt-2 text-xs text-stone-400">微信流水由对账单导入，请在对账管理中匹配</div>)}
      {refund && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-xs text-stone-400">退款</span>
          {"record" in refund
            ? <span className="text-stone-700">{refund.record.channel} · <span className="font-mono text-xs">{refund.record.channelTradeNo}</span> · <span className="text-rose-600">−¥{refund.record.amount.toLocaleString()}</span> · {refund.record.tradeTime.slice(5, 16)}</span>
            : <span className="text-xs text-amber-700">退款未对账：对账管理中暂无该订单的退款流水</span>}
        </div>
      )}
      {refund && "record" in refund && refund.difference !== 0 && (
        <div className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">退款流水比应退金额{refund.difference < 0 ? "少" : "多"} ¥{Math.abs(refund.difference).toLocaleString()}，需人工核查</div>
      )}
    </section>
  );
}

/* ─── Record a payment (登记收款) ─────────────────── */

function RecordPaymentModal({ order: o, records, onClose, onRecord, onMatchExisting }: {
  order: Order; records: DemoReconRecord[]; onClose: () => void;
  /** Gives the problems back when the payment can't be recorded. */
  onRecord: (order: Order, entry: PaymentEntry) => Partial<Record<keyof PaymentEntry, string>> | undefined;
  onMatchExisting: (order: Order, record: DemoReconRecord) => void;
}) {
  const [tradeNo, setTradeNo] = useState(o.transactionNo ?? "");
  const [amount, setAmount] = useState(o.actualAmount);
  const [time, setTime] = useState((o.paidAt ?? o.createdAt).slice(0, 16).replace(" ", "T"));
  const [errors, setErrors] = useState<Partial<Record<keyof PaymentEntry, string>>>({});
  const channel = RECON_CHANNEL[o.payChannel];
  const duplicates = possibleDuplicates(o, records);
  const entry: PaymentEntry = { channelTradeNo: tradeNo, amount, tradeTime: time.replace("T", " ") };
  const difference = amount - o.actualAmount;
  // The day and status checks 手动匹配 uses; the channel always agrees here.
  const warnings = amount > 0 && time ? matchWarnings({ id: "preview", channel, channelTradeNo: tradeNo, amount, currency: "CNY", tradeTime: entry.tradeTime, matchStatus: "未匹配", rawData: "" }, o) : [];
  const submit = () => setErrors(onRecord(o, entry) ?? {});
  return (
    <Modal title="登记收款" subtitle={o.orderNo} onClose={onClose}>
      <div className="p-6 space-y-4">
        <div className="rounded-lg bg-stone-50 px-4 py-3 text-sm">
          <div className="text-stone-900">{o.userName} · {o.packageName}</div>
          <div className="mt-1 text-xs text-stone-500">实付 ¥{o.actualAmount.toLocaleString()} · {o.payChannel} · 支付于 {(o.paidAt ?? o.createdAt).slice(0, 16)}</div>
        </div>
        {duplicates.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            <div>对账管理中已有 {duplicates.length} 笔未匹配的{channel}流水，金额同为 ¥{o.actualAmount.toLocaleString()}。如果是同一笔钱，请直接匹配，避免重复登记：</div>
            <div className="mt-2 space-y-1.5">
              {duplicates.map((record) => (
                <div key={record.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white px-3 py-2">
                  <span className="text-stone-700"><span className="font-mono">{record.channelTradeNo}</span> · {record.tradeTime.slice(0, 16)}</span>
                  <button onClick={() => onMatchExisting(o, record)} className="h-7 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 text-xs text-emerald-700 hover:bg-emerald-100">匹配这笔</button>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <MF label="收款渠道"><div className="flex h-9 items-center rounded-lg border border-stone-200 bg-stone-50 px-3 text-sm text-stone-600">{channel}</div></MF>
          <MF label={channel === "现金" ? "收据号" : "流水号"} error={errors.channelTradeNo}>
            <input value={tradeNo} onChange={(e) => { setTradeNo(e.target.value); setErrors((prev) => ({ ...prev, channelTradeNo: undefined })); }} placeholder={channel === "现金" ? "例如 CASH-20261223-01" : "银行回单上的流水号"} className={`${inp(errors.channelTradeNo)} font-mono`} />
          </MF>
          <MF label="到账金额（元）" error={errors.amount}>
            <input type="number" min={0.01} step={0.01} value={amount || ""} onChange={(e) => { setAmount(Number(e.target.value)); setErrors((prev) => ({ ...prev, amount: undefined })); }} className={inp(errors.amount)} />
          </MF>
          <MF label="到账时间" error={errors.tradeTime}>
            <input type="datetime-local" value={time} max={localDateTime().slice(0, 16).replace(" ", "T")} onChange={(e) => { setTime(e.target.value); setErrors((prev) => ({ ...prev, tradeTime: undefined })); }} className={inp(errors.tradeTime)} />
          </MF>
        </div>
        {amount > 0 && (
          <div className={`rounded-lg px-4 py-3 text-xs leading-5 ${difference === 0 && !warnings.length ? "bg-emerald-50 text-emerald-700" : "border border-amber-200 bg-amber-50 text-amber-800"}`}>
            {difference === 0 ? <div>✓ 金额一致，登记后订单变为「已对账」</div> : <div>⚠ 流水比订单{difference < 0 ? "少" : "多"} ¥{Math.abs(difference).toLocaleString()}，登记后状态为「金额不符」，需人工核查</div>}
            {warnings.map((warning) => <div key={warning}>⚠ {warning}</div>)}
          </div>
        )}
      </div>
      <ModalFooter onClose={onClose} onSubmit={submit} label="登记并匹配" />
    </Modal>
  );
}

/* ─── 确认退款 ─────────────────────────────────────── */

/** 确认退款, with the refund line it puts into 对账管理: WeChat numbers its own refunds; cash and bank need staff's 收据号 or 流水号. */
function RefundConfirmModal({ order: o, desc, onClose, onConfirm }: {
  order: Order; desc: string; onClose: () => void;
  /** Gives the problem back when the refund line can't be recorded. */
  onConfirm: (tradeNo: string) => string | undefined;
}) {
  const wechat = o.payChannel === "微信支付";
  const [tradeNo, setTradeNo] = useState(wechat ? wechatRefundNo(o) : `${o.transactionNo ?? o.orderNo}-R`);
  const [err, setErr] = useState("");
  const amount = o.refundAmount ?? o.actualAmount;
  const channel = RECON_CHANNEL[o.payChannel];
  return (
    <Modal title="确认退款" onClose={onClose}>
      <div className="p-6 space-y-4">
        <p className="text-sm text-stone-700 whitespace-pre-line leading-relaxed">{desc}</p>
        <div className="rounded-lg bg-stone-50 px-4 py-3 text-xs leading-5 text-stone-600">
          <div className="mb-1 font-medium text-stone-700">对账</div>
          {wechat
            ? <><div>退款原路退回微信，退款流水 <span className="font-mono">{tradeNo}</span>（−¥{amount.toLocaleString()}）将记入对账管理并自动匹配该订单。</div>{err && <div className="mt-1 text-rose-600">{err}</div>}</>
            : <>
                <div className="mb-2">确认后记入对账管理：{channel} 退款 −¥{amount.toLocaleString()}，自动匹配该订单。</div>
                <MF label={channel === "现金" ? "退款收据号" : "退款流水号"} error={err}>
                  <input value={tradeNo} onChange={(e) => { setTradeNo(e.target.value); setErr(""); }} className={`${inp(err)} font-mono`} />
                </MF>
              </>}
        </div>
      </div>
      <ModalFooter onClose={onClose} onSubmit={() => setErr(onConfirm(tradeNo) ?? "")} label="确认退款" cls="bg-rose-600 hover:bg-rose-700 text-white" />
    </Modal>
  );
}

/* ─── Offline order modal ────────────────────────── */

function OfflineOrderModal({ members, packages, onClose, onSubmit }: {
  members: Array<{ name: string; phone: string }>;
  packages: Array<{ code: string; name: string; price: number }>;
  onClose: () => void;
  onSubmit: (d: Partial<Order>) => void;
}) {
  const { settings } = useStore();
  const { purchaseRate, redeemRate } = settings.points;
  const [v, setV] = useState<{ userName: string; packageCode: string; payChannel: PayChannel; actualAmount: number; pointsDeduction: number; remark: string }>({
    userName: members[0]?.name ?? "", packageCode: packages[0]?.code ?? "", payChannel: "现金",
    actualAmount: packages[0]?.price ?? 0, pointsDeduction: 0, remark: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const price = packages.find(p => p.code === v.packageCode)?.price ?? 0;
  const amounts = offlineAmounts(price, v.pointsDeduction, v.actualAmount);
  // Picking a package or changing 积分抵扣 sets 实付 back to 原价 − 积分抵扣; staff can then lower it.
  const setPkg = (code: string) => {
    const next = packages.find(p => p.code === code)?.price ?? 0;
    setV(p => ({ ...p, packageCode: code, actualAmount: Math.max(0, next - p.pointsDeduction) }));
    setErrors((e) => ({ ...e, pkg: "", amount: "", deduction: "" }));
  };
  const setDeduction = (value: number) => {
    setV(p => ({ ...p, pointsDeduction: value, actualAmount: Math.max(0, price - (Number.isFinite(value) ? value : 0)) }));
    setErrors((e) => ({ ...e, amount: "", deduction: "" }));
  };

  const handleSubmit = () => {
    const e: Record<string, string> = {};
    if (!v.userName)          e.userName = "请选择用户";
    if (!v.packageCode)       e.pkg = "请选择套餐";
    if (amounts.errors.deduction) e.deduction = amounts.errors.deduction;
    if (amounts.errors.paid)  e.amount = amounts.errors.paid;
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    onSubmit(v);
  };

  return (
    <Modal title="线下录入订单" subtitle="录入后订单状态自动标记为「已支付」" onClose={onClose}>
      <div className="p-6 space-y-4">
        <MF label="用户" error={errors.userName}>
          <Sel value={v.userName} onChange={(val) => setV(p => ({ ...p, userName: val }))} full>
            {members.map(m => <option key={m.name}>{m.name}</option>)}
          </Sel>
        </MF>
        <MF label="套餐产品" error={errors.pkg}>
          <Sel value={v.packageCode} onChange={setPkg} full>
            {packages.map(p => <option key={p.code} value={p.code}>{p.name}（¥{p.price}）</option>)}
          </Sel>
        </MF>
        <MF label="支付渠道">
          <Sel value={v.payChannel} onChange={(val) => setV(p => ({ ...p, payChannel: val as PayChannel }))} full>
            {(["微信支付","现金","银行卡","其他"] as PayChannel[]).map(c => <option key={c}>{c}</option>)}
          </Sel>
        </MF>
        <div className="grid grid-cols-2 gap-4">
          <MF label="积分抵扣（¥）" error={errors.deduction}>
            <input type="number" min={0} value={v.pointsDeduction} onChange={(e) => setDeduction(Number(e.target.value))} className={inp(errors.deduction)} />
            {!errors.deduction && <div className="mt-1 text-xs text-stone-500">{v.pointsDeduction > 0 ? `需 ${pointsForDeduction(v.pointsDeduction, redeemRate).toLocaleString()} 积分` : "不使用积分"}（每 {redeemRate} 分抵 ¥1）</div>}
          </MF>
          <MF label="实付金额（¥）" error={errors.amount}>
            <input type="number" min={0} value={v.actualAmount} onChange={(e) => { setV(p => ({ ...p, actualAmount: Number(e.target.value) })); setErrors((x) => ({ ...x, amount: "" })); }} className={inp(errors.amount)} />
            {!errors.amount && <div className="mt-1 text-xs text-stone-500">将获得 {pointsEarned(v.actualAmount || 0, purchaseRate).toLocaleString()} 积分（每 ¥1 积 {purchaseRate} 分）</div>}
          </MF>
        </div>
        <div aria-label="金额明细" className="rounded-lg bg-stone-50 px-4 py-3 text-sm text-stone-600">
          原价 ¥{price.toLocaleString()}{v.pointsDeduction > 0 && !amounts.errors.deduction ? ` − 积分抵扣 ¥${v.pointsDeduction.toLocaleString()}` : ""}{amounts.otherDiscount > 0 && !amounts.errors.paid ? ` − 其他优惠 ¥${amounts.otherDiscount.toLocaleString()}` : ""} = <span className="font-medium text-stone-900">实付 ¥{(amounts.errors.paid ? amounts.due : v.actualAmount).toLocaleString()}</span>
        </div>
        <MF label="备注">
          <textarea value={v.remark} onChange={(e) => setV(p => ({ ...p, remark: e.target.value }))} rows={2} className={inp() + " h-auto py-2 resize-none"} placeholder="可选，用于记录线下收款说明" />
        </MF>
      </div>
      <ModalFooter onClose={onClose} onSubmit={handleSubmit} label="录入订单" />
    </Modal>
  );
}

/* ─── Refund modal ───────────────────────────────── */

function RefundModal({ order: o, cardNote, onClose, onSubmit }: { order: Order; cardNote: string; onClose: () => void; onSubmit: (amount: number, reason: string) => void }) {
  const [amount, setAmount] = useState(o.actualAmount);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const handle = () => {
    if (amount <= 0 || amount > o.actualAmount) { setErr(`退款金额应在 0 至 ¥${o.actualAmount.toLocaleString()} 之间`); return; }
    if (!reason.trim()) { setErr("请填写退款原因"); return; }
    onSubmit(amount, reason);
  };
  return (
    <Modal title="发起退款" subtitle={`${o.userName} · ${o.packageName} · ¥${o.actualAmount.toLocaleString()}`} onClose={onClose}>
      <div className="p-6 space-y-4">
        <div className="px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
          发起退款后订单状态将变更为「退款中」，需再次确认退款后方可完成。
        </div>
        <p className="text-xs leading-5 text-stone-600">{cardNote}</p>
        <MF label="退款金额（¥）">
          <input autoFocus type="number" min={0.01} max={o.actualAmount} step={0.01} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className={inp(err)} />
        </MF>
        <MF label="退款原因" error={err}>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={inp(err) + " h-auto py-2 resize-none"} placeholder="请填写退款原因，将同步给用户" />
        </MF>
      </div>
      <ModalFooter onClose={onClose} onSubmit={handle} label="发起退款" cls="bg-rose-600 hover:bg-rose-700 text-white" />
    </Modal>
  );
}

/* ─── Confirm modal ──────────────────────────────── */

function ConfirmModal({ title, desc, note, confirmLabel, confirmCls, onClose, onConfirm }: {
  title: string; desc: string; confirmLabel: string; confirmCls: string;
  /** 对账: what the statement says about this order's money. */
  note?: { tone: "ok" | "warn" | "none"; lines: string[] };
  onClose: () => void; onConfirm: () => void;
}) {
  const noteCls = { ok: "bg-emerald-50 text-emerald-700", warn: "border border-amber-200 bg-amber-50 text-amber-800", none: "bg-stone-50 text-stone-600" };
  return (
    <Modal title={title} onClose={onClose}>
      <div className="p-6 space-y-4">
        <p className="text-sm text-stone-700 whitespace-pre-line leading-relaxed">{desc}</p>
        {note && (
          <div className={`rounded-lg px-4 py-3 text-xs leading-5 ${noteCls[note.tone]}`}>
            <div className="mb-0.5 font-medium">对账</div>
            {note.lines.map((line) => <div key={line}>{note.tone === "warn" ? "⚠ " : note.tone === "ok" ? "✓ " : ""}{line}</div>)}
          </div>
        )}
      </div>
      <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-stone-200 bg-stone-50 rounded-b-2xl">
        <button onClick={onClose} className="h-9 px-4 rounded-lg border border-stone-200 hover:bg-white text-sm">取消</button>
        <button onClick={onConfirm} className={`h-9 px-4 rounded-lg text-sm ${confirmCls}`}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}

/* ─── Primitives ─────────────────────────────────── */

function StatCard({ icon, accent, label, value, sub, selected, onClick }: { icon: React.ReactNode; accent: string; label: string; value: string; sub: string; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} className={`rounded-xl border p-4 sm:p-5 flex w-full min-w-0 items-start gap-3 sm:gap-4 text-left transition-colors ${selected ? "border-emerald-500 bg-emerald-50/70" : "border-stone-200 bg-white hover:border-stone-300"}`}>
      <div className={`size-8 sm:size-9 rounded-lg flex items-center justify-center shrink-0 ${accent}`}>{icon}</div>
      <div className="min-w-0">
        <div className="text-xs text-stone-500">{label}</div>
        <div className="text-xl text-stone-900 mt-0.5">{value}</div>
        <div className="text-xs text-[#6B7280] mt-0.5">{sub}</div>
      </div>
    </button>
  );
}

function AmountRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return <div className="flex items-center justify-between"><span className="text-[#6B7280]">{label}</span><span className={`tabular-nums ${bold ? "font-semibold text-stone-950" : "text-stone-700"}`}>{value}</span></div>;
}

function Timeline({ label, time, active }: { label: string; time: string; active?: boolean }) {
  return <div className="relative"><span className={`absolute -left-7 top-1 size-3 rounded-full ring-4 ring-white ${active ? "bg-emerald-600" : "bg-stone-400"}`} /><div className="text-sm text-stone-800">{label}</div><div className="mt-1 text-xs tabular-nums text-[#6B7280]">{time}</div></div>;
}

function Modal({ title, subtitle, onClose, children, wide }: {
  title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    const handle = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative bg-white rounded-2xl shadow-xl flex flex-col max-h-[90vh] w-full ${wide ? "max-w-2xl" : "max-w-lg"}`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 shrink-0">
          <div>
            <div className="text-stone-900">{title}</div>
            {subtitle && <div className="text-xs text-stone-400 font-mono mt-0.5">{subtitle}</div>}
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-stone-100 flex items-center justify-center text-stone-500"><X className="w-4 h-4" /></button>
        </div>
        <div className="overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

function ModalFooter({ onClose, onSubmit, label, cls = "bg-emerald-600 hover:bg-emerald-700 text-white" }: { onClose: () => void; onSubmit: () => void; label: string; cls?: string }) {
  return (
    <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-stone-200 bg-stone-50 rounded-b-2xl shrink-0">
      <button onClick={onClose} className="h-9 px-4 rounded-lg border border-stone-200 hover:bg-white text-sm">取消</button>
      <button onClick={onSubmit} className={`h-9 px-4 rounded-lg text-sm ${cls}`}>{label}</button>
    </div>
  );
}

function Sel({ value, onChange, children, full }: { value: string; onChange: (v: string) => void; children: React.ReactNode; full?: boolean }) {
  return (
    <SelectMenu value={value} onValueChange={onChange} className={`text-stone-700 ${full ? "w-full" : ""}`}>
      {children}
    </SelectMenu>
  );
}

function MF({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs text-stone-600">{label}</span>
      <div className="mt-1">{children}</div>
      {error && <div className="text-xs text-rose-600 mt-1">{error}</div>}
    </label>
  );
}

function DR({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="text-xs text-stone-400">{label}</div>
      <div className="text-sm text-stone-800 mt-0.5 flex items-center gap-1.5">{children}</div>
    </div>
  );
}

function inp(error?: string) {
  return `w-full h-9 px-3 rounded-lg border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 ${error ? "border-rose-300" : "border-stone-200 focus:border-emerald-500"}`;
}
