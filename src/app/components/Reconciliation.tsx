import { useState, useMemo, useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { useStore } from "../store-context";
import { RefreshCw, Upload, Download, Zap, X, Eraser, Eye, Link2, Unlink, FileText } from "lucide-react";
import { downloadCsv } from "../lib/csv";
import { demoReconRecords, ordersRefFromDemo, type DemoOrder, type DemoReconRecord } from "../lib/demoCommerce";
import { autoMatch as matchAutomatically, claimedOrders, isRefund, matchTo, matchWarnings, reconChanges, statementCsvRows, unmatchRecord, type ReconLink } from "../lib/reconciliation";
import { localDateTime } from "../lib/dates";
import { DateRangePicker } from "./DatePicker";
import { SelectMenu } from "./SelectMenu";

/* ─── Types ──────────────────────────────────────── */

type Channel     = "微信支付" | "银行" | "现金" | "其他";
type MatchStatus = "已匹配" | "未匹配" | "金额不符";

/** Records live in the shared store, so 数据报表 counts what is still to reconcile. */
type ReconRecord = DemoReconRecord;

type ModalState =
  | { kind: "none" }
  | { kind: "import" }
  | { kind: "detail";        record: ReconRecord }
  | { kind: "manual_match";  record: ReconRecord }
  | { kind: "unmatch";       record: ReconRecord }
  | { kind: "reset" };

/* ─── Style maps ─────────────────────────────────── */

const statusBadge: Record<MatchStatus, string> = {
  "已匹配":   "bg-emerald-50 text-emerald-700 border border-emerald-200",
  "未匹配":   "bg-amber-50 text-amber-700 border border-amber-200",
  "金额不符": "bg-rose-50 text-rose-600 border border-rose-200",
};

const statusRowLeft: Record<MatchStatus, string> = {
  "已匹配":   "border-l-4 border-l-transparent",
  "未匹配":   "border-l-4 border-l-amber-400",
  "金额不符": "border-l-4 border-l-rose-400",
};

const statusRowBg: Record<MatchStatus, string> = {
  "已匹配":   "",
  "未匹配":   "bg-amber-50/30",
  "金额不符": "bg-rose-50/30",
};

const channelBadge: Record<Channel, string> = {
  "微信支付": "bg-teal-50 text-teal-700",
  "银行":     "bg-sky-50 text-sky-700",
  "现金":     "bg-stone-100 text-stone-600",
  "其他":     "bg-stone-100 text-stone-500",
};

/* ─── Main component ─────────────────────────────── */

export function Reconciliation() {
  const { orders, reconRecords: records, updateReconRecords, resetReconRecords, recordAudit } = useStore();
  // How a payment and an order read in 审计日志.
  const paymentLabel = (r: ReconRecord) => `${r.channelTradeNo}（${r.channel} ${isRefund(r) ? "退款 −" : ""}¥${r.amount.toLocaleString()}）`;
  // What a line can be matched to: paid orders for a payment, refunded orders (at their refund amount) for a refund.
  const optionsFor = (r: ReconRecord) => isRefund(r)
    ? orders.filter((o) => o.status === "已退款").map((o) => ({ no: o.orderNo, amount: o.refundAmount ?? o.actualAmount }))
    : ORDERS_REF;
  const orderLabel = (orderNo: string) => { const o = orders.find((item) => item.orderNo === orderNo); return o ? `${orderNo}（${o.userName} · ${o.packageName}）` : orderNo; };
  // Orders that can be matched, from the same ledger as 订单管理.
  const ORDERS_REF = useMemo(() => ordersRefFromDemo(orders), [orders]);
  const setRecords = updateReconRecords;
  const [modal, setModal]     = useState<ModalState>({ kind: "none" });
  const [fChannel, setFChannel] = useState<"" | Channel>("");
  const [fStatus,  setFStatus]  = useState<"" | MatchStatus>("");
  const [fKind,    setFKind]    = useState<"" | "收款" | "退款">("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo,   setDateTo]   = useState("");
  const [autoMsg,  setAutoMsg]  = useState("");
  // 恢复演示数据 puts the sample statement back; it says what it will undo, and is logged.
  const changes = reconChanges(records, demoReconRecords);
  const changeParts = [
    changes.added ? `移除新增流水 ${changes.added} 笔` : "",
    changes.rematched ? `${changes.rematched} 笔流水的匹配恢复原状` : "",
    changes.removed ? `找回 ${changes.removed} 笔流水` : "",
  ].filter(Boolean);
  const doReset = () => {
    resetReconRecords();
    recordAudit({ actionType: "更新", objectType: "对账", objectId: "演示数据", description: `恢复对账演示数据：${changeParts.join("，")}` });
    setModal({ kind: "none" });
    setAutoMsg(`已恢复演示数据：${changeParts.join("，")}`);
    setTimeout(() => setAutoMsg(""), 3500);
  };
  // Opened from an order in 订单管理 (去对账管理 / 查看流水): its payment, or the payments where its money most likely is.
  const location = useLocation();
  const navigate = useNavigate();
  const [focus, setFocus] = useState<ReconLink | null>(null);
  useEffect(() => {
    const link = location.state as ReconLink | null;
    if (!link?.orderNo) return;
    const record = link.recordId ? records.find((item) => item.id === link.recordId) : undefined;
    if (record) { setFocus(null); setModal({ kind: "detail", record }); }
    else if (link.channel && link.day) { setFocus(link); setFChannel(link.channel); setFStatus(""); setDateFrom(link.day); setDateTo(link.day); }
    // Only once: coming back to this page later shows the whole statement.
    navigate(".", { replace: true, state: null });
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const clearFocus = () => { setFocus(null); setDateFrom(""); setDateTo(""); setFChannel(""); setFStatus(""); setFKind(""); };

  const filtered = useMemo(() => records.filter((r) => {
    if (fChannel && r.channel     !== fChannel) return false;
    if (fStatus  && r.matchStatus !== fStatus)  return false;
    if (fKind    && (isRefund(r) ? "退款" : "收款") !== fKind) return false;
    if (dateFrom && r.tradeTime.slice(0,10) < dateFrom) return false;
    if (dateTo   && r.tradeTime.slice(0,10) > dateTo)   return false;
    return true;
  }), [records, fChannel, fStatus, fKind, dateFrom, dateTo]);

  const stats = useMemo(() => ({
    total:       filtered.length,
    matched:     filtered.filter(r => r.matchStatus === "已匹配").length,
    unmatched:   filtered.filter(r => r.matchStatus === "未匹配").length,
    mismatch:    filtered.filter(r => r.matchStatus === "金额不符").length,
  }), [filtered]);

  /* Auto-match */
  // Only when amount, channel and day all agree with an order no payment stands for yet.
  const autoMatch = () => {
    const { records: next, matched: count } = matchAutomatically(records, orders);
    setRecords(() => next);
    const pairs = next.filter((r, i) => r !== records[i]);
    if (pairs.length) recordAudit({ actionType: "更新", objectType: "对账", objectId: pairs.length === 1 ? pairs[0].channelTradeNo : "自动匹配",
      description: `自动匹配 ${pairs.length} 条流水：${pairs.map((r) => `${r.channelTradeNo} → ${orderLabel(r.matchedOrderNo!)}`).join("；")}` });
    setAutoMsg(count > 0 ? `自动匹配完成，共匹配 ${count} 条记录（金额、渠道、日期均一致）` : "未找到金额、渠道、日期均一致的订单，请手动匹配");
    setTimeout(() => setAutoMsg(""), 3500);
  };

  /* Manual match */
  const doManualMatch = (record: ReconRecord, orderNo: string) => {
    // One payment, and one refund, per order: an order another line of the same kind stands for can't be matched again.
    if (claimedOrders(records, record.id, isRefund(record) ? "退款" : "收款").has(orderNo)) return;
    const order = orders.find(o => o.orderNo === orderNo);
    if (!order) { setModal({ kind: "none" }); return; }
    const matched = matchTo(record, order);
    setRecords(prev => prev.map(r => r.id === record.id ? matched : r));
    recordAudit({ actionType: "更新", objectType: "对账", objectId: record.channelTradeNo,
      description: `手动匹配流水 ${paymentLabel(record)} → 订单 ${orderLabel(order.orderNo)}，状态「${matched.matchStatus}」`,
      before: { 匹配状态: record.matchStatus, 匹配订单: record.matchedOrderNo ?? "—" }, after: { 匹配状态: matched.matchStatus, 匹配订单: order.orderNo } });
    setModal({ kind: "none" });
  };

  /* Undo a match: the payment goes back to 未匹配 and the order is free again. */
  const doUnmatch = (record: ReconRecord, reason: string) => {
    if (record.matchStatus === "未匹配" || !record.matchedOrderNo) return;
    setRecords(prev => prev.map(r => r.id === record.id ? unmatchRecord(r) : r));
    recordAudit({ actionType: "更新", objectType: "对账", objectId: record.channelTradeNo,
      description: `取消匹配：流水 ${paymentLabel(record)} 与订单 ${orderLabel(record.matchedOrderNo)}，原因：${reason}`,
      before: { 匹配状态: record.matchStatus, 匹配订单: record.matchedOrderNo }, after: { 匹配状态: "未匹配", 匹配订单: "—" } });
    setModal({ kind: "none" });
    setAutoMsg(`已取消匹配，流水 ${record.channelTradeNo} 回到「未匹配」`);
    setTimeout(() => setAutoMsg(""), 3500);
  };

  /* Export: the lines the filter shows, as a CSV, logged like the other exports. */
  const doExport = () => {
    const scope = { channel: fChannel, status: fStatus, kind: fKind, from: dateFrom, to: dateTo };
    const now = localDateTime();
    const parts = [fChannel, fStatus, fKind, dateFrom || dateTo ? `${dateFrom || "最早"} 至 ${dateTo || "最近"}` : ""].filter(Boolean);
    // The file is named after what it holds, e.g. 对账单-退款-2026-12-01至2026-12-23.csv.
    downloadCsv(`对账单-${parts.length ? parts.join("-").replace(/ 至 /g, "至") : "全部"}.csv`, statementCsvRows(filtered, orders, scope, now));
    recordAudit({ actionType: "导出", objectType: "对账", objectId: "对账单", description: `导出对账单（${parts.length ? parts.join("，") : "全部流水"}），共 ${filtered.length} 笔流水` });
    setAutoMsg(`已导出 ${filtered.length} 笔流水`);
    setTimeout(() => setAutoMsg(""), 3000);
  };

  /* Import */
  const doImport = (channel: Channel, csv: string) => {
    const lines = csv.trim().split("\n").filter(l => l.trim());
    const now = localDateTime();
    const imported: ReconRecord[] = lines.map((line, i) => {
      const parts = line.split(",");
      return {
        id: `imp_${Date.now()}_${i}`,
        channel,
        channelTradeNo: parts[0]?.trim() ?? `IMP-${Date.now()}-${i}`,
        // A negative amount is money paid back: a refund line.
        amount: Math.abs(parseFloat(parts[1]?.trim() ?? "0") || 0),
        ...((parseFloat(parts[1]?.trim() ?? "0") || 0) < 0 ? { kind: "退款" as const } : {}),
        currency: "CNY",
        tradeTime: parts[3]?.trim() ?? now,
        matchStatus: "未匹配",
        rawData: line.trim(),
      };
    });
    setRecords(prev => [...imported, ...prev]);
    if (imported.length) recordAudit({ actionType: "创建", objectType: "对账", objectId: `导入-${channel}`, description: `导入${channel}对账单 ${imported.length} 条流水` });
    setModal({ kind: "none" });
  };

  return (
    <div className="space-y-4 sm:space-y-5 p-4 sm:p-6 lg:p-8">

      {/* Auto-match toast */}
      {autoMsg && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 bg-stone-900 text-white text-sm px-5 py-2.5 rounded-xl shadow-lg">
          {autoMsg}
        </div>
      )}

      {/* Filter bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <Sel value={fChannel} onChange={(v) => setFChannel(v as "" | Channel)}>
          <option value="">全部渠道</option>
          {(["微信支付","银行","现金","其他"] as Channel[]).map(c => <option key={c}>{c}</option>)}
        </Sel>
        <Sel value={fStatus} onChange={(v) => setFStatus(v as "" | MatchStatus)}>
          <option value="">全部状态</option>
          {(["已匹配","未匹配","金额不符"] as MatchStatus[]).map(s => <option key={s}>{s}</option>)}
        </Sel>
        <Sel value={fKind} onChange={(v) => setFKind(v as "" | "收款" | "退款")}>
          <option value="">收款与退款</option>
          <option value="收款">收款</option>
          <option value="退款">退款</option>
        </Sel>
        <DateRangePicker from={dateFrom} to={dateTo} onChange={(from, to) => { setDateFrom(from); setDateTo(to); }} />
        <div className="flex-1" />
        <button onClick={clearFocus}
          className="h-9 px-3 rounded-lg border border-stone-200 hover:bg-stone-50 text-sm text-stone-600 flex items-center gap-1.5">
          <Eraser className="w-3.5 h-3.5" /> 清除范围
        </button>
        <button onClick={autoMatch}
          className="h-9 px-3 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-sm text-emerald-700 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5" /> 自动匹配
        </button>
        <button onClick={doExport} disabled={filtered.length === 0} title={filtered.length === 0 ? "当前筛选下没有流水" : "导出当前筛选的流水"}
          className="h-9 px-3 rounded-lg border border-stone-200 hover:bg-stone-50 text-sm text-stone-700 flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50">
          <Download className="w-3.5 h-3.5" /> 导出
        </button>
        <button onClick={() => setModal({ kind: "import" })}
          className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm flex items-center gap-1.5">
          <Upload className="w-3.5 h-3.5" /> 导入对账单
        </button>
        <button onClick={() => setModal({ kind: "reset" })} disabled={!changes.total}
          title={changes.total ? "撤销本次在对账管理中的改动，恢复为演示初始流水" : "对账数据与演示初始数据一致，无需恢复"}
          className="h-9 px-3 rounded-lg border border-stone-200 hover:bg-stone-50 text-sm text-stone-600 flex items-center gap-1.5 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50">
          <RefreshCw className="w-3.5 h-3.5" /> 恢复演示数据
        </button>
      </div>

      {focus && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {claimedOrders(records).has(focus.orderNo)
            ? <span>订单 <span className="font-mono text-xs">{focus.orderNo}</span> 已与流水 <span className="font-mono text-xs">{claimedOrders(records).get(focus.orderNo)}</span> 匹配</span>
            : <span>订单 <span className="font-mono text-xs">{focus.orderNo}</span> 尚无对应流水 · 显示 {focus.day} 的{focus.channel}流水 {filtered.length} 笔{filtered.some((r) => r.matchStatus === "未匹配") ? "，点「匹配」将预选该订单"
              : focus.channel === "微信支付" ? "，均已匹配其他订单" : "，没有未匹配的，可回到订单详情「登记收款」"}</span>}
          <button onClick={clearFocus} className="text-xs text-emerald-700 hover:underline">查看全部流水</button>
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <StatCard label="总记录数" value={stats.total} sub="当前筛选范围" accent="bg-stone-700" />
        <StatCard label="已匹配"  value={stats.matched}   sub={`占比 ${stats.total ? ((stats.matched/stats.total)*100).toFixed(0) : 0}%`} accent="bg-emerald-600" highlight="emerald" />
        <StatCard label="未匹配"  value={stats.unmatched} sub="待处理" accent="bg-amber-500" highlight="amber" />
        <StatCard label="金额不符" value={stats.mismatch} sub="需人工核查" accent="bg-rose-500" highlight="rose" />
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-stone-500">
        <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 rounded bg-transparent" /> 无色边框 = 已匹配</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-amber-400" /> 左侧橙线 = 未匹配</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-rose-400" /> 左侧红线 = 金额不符</span>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-stone-200 overflow-hidden"><div className="hidden overflow-x-auto md:block"><div className="min-w-[860px]">
        <div className="grid grid-cols-[76px_minmax(0,1fr)_104px_150px_84px_minmax(0,1fr)_128px] gap-x-3 px-4 py-2.5 bg-stone-50 border-b border-stone-100 text-xs text-stone-500">
          <div>渠道</div><div>渠道流水号</div><div className="text-right">金额（CNY）</div>
          <div>交易时间</div><div>匹配状态</div><div>匹配订单</div><div className="text-right">操作</div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-stone-400">暂无匹配记录</div>
        ) : filtered.map((r) => (
          <div key={r.id}
            className={`grid grid-cols-[76px_minmax(0,1fr)_104px_150px_84px_minmax(0,1fr)_128px] gap-x-3 items-center px-4 py-3 border-b border-stone-100 last:border-0 hover:brightness-95 transition-all ${statusRowLeft[r.matchStatus]} ${statusRowBg[r.matchStatus]}`}>
            {/* Channel */}
            <span><span className={`text-xs px-2 py-0.5 rounded ${channelBadge[r.channel]}`}>{r.channel}</span></span>
            {/* Trade no */}
            <span className="font-mono text-xs text-stone-600 truncate pr-2">{r.channelTradeNo}</span>
            {/* Amount */}
            <div className="text-right">
              <span className={`text-sm tabular-nums ${isRefund(r) ? "text-rose-600" : "text-stone-900"}`}>{isRefund(r) ? "−" : ""}¥{r.amount.toLocaleString()}</span>
              {isRefund(r) && <div className="text-[11px] text-rose-500">退款</div>}
              {r.matchStatus === "金额不符" && r.matchedAmount && (
                <div className="text-xs text-rose-500">≠ ¥{r.matchedAmount.toLocaleString()}</div>
              )}
            </div>
            {/* Trade time */}
            <span className="text-xs text-stone-500 font-mono tabular-nums whitespace-nowrap">{r.tradeTime}</span>
            {/* Status */}
            <span><span className={`whitespace-nowrap text-xs px-2 py-0.5 rounded-full ${statusBadge[r.matchStatus]}`}>{r.matchStatus}</span></span>
            {/* Matched order */}
            <span className="text-xs font-mono text-stone-500 truncate pr-2">
              {r.matchedOrderNo ?? <span className="text-stone-300">—</span>}
            </span>
            {/* Actions */}
            <div className="flex items-center gap-1.5 justify-end">
              <button onClick={() => setModal({ kind: "detail", record: r })}
                className="h-7 px-2 rounded border border-stone-200 bg-white hover:bg-stone-100 text-xs text-stone-600 flex shrink-0 items-center gap-1 whitespace-nowrap">
                <Eye className="w-3 h-3" /> 详情
              </button>
              {r.matchStatus !== "已匹配" && (
                <button onClick={() => setModal({ kind: "manual_match", record: r })}
                  className="h-7 px-2 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs flex shrink-0 items-center gap-1 whitespace-nowrap">
                  <Link2 className="w-3 h-3" /> 匹配
                </button>
              )}
            </div>
          </div>
        ))}
        </div></div>
        {/* On a phone each payment is a card: channel, amount, status, order and its buttons. */}
        <ul aria-label="对账流水" className="divide-y divide-stone-100 md:hidden">
          {filtered.length === 0 && <li className="py-16 text-center text-sm text-stone-400">暂无匹配记录</li>}
          {filtered.map((r) => (
            <li key={r.id} className={`px-4 py-3 ${statusRowLeft[r.matchStatus]} ${statusRowBg[r.matchStatus]}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><span className={`text-xs px-2 py-0.5 rounded ${channelBadge[r.channel]}`}>{r.channel}</span><div className="mt-1 truncate font-mono text-xs text-stone-500">{r.channelTradeNo}</div></div>
                <div className="shrink-0 text-right"><span className={`text-sm font-medium tabular-nums ${isRefund(r) ? "text-rose-600" : "text-stone-900"}`}>{isRefund(r) ? "−" : ""}¥{r.amount.toLocaleString()}</span>{isRefund(r) && <div className="text-[11px] text-rose-500">退款</div>}{r.matchStatus === "金额不符" && r.matchedAmount && <div className="text-xs text-rose-500">≠ ¥{r.matchedAmount.toLocaleString()}</div>}</div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500"><span className={`whitespace-nowrap px-2 py-0.5 rounded-full ${statusBadge[r.matchStatus]}`}>{r.matchStatus}</span>{r.matchedOrderNo && <span className="font-mono">→ {r.matchedOrderNo}</span>}<span className="font-mono tabular-nums">{r.tradeTime}</span></div>
              <div className="mt-2 flex gap-2">
                <button onClick={() => setModal({ kind: "detail", record: r })} className="h-8 px-3 rounded-md border border-stone-200 bg-white text-xs text-stone-700 flex items-center gap-1"><Eye className="w-3 h-3" /> 详情</button>
                {r.matchStatus !== "已匹配" && <button onClick={() => setModal({ kind: "manual_match", record: r })} className="h-8 px-3 rounded-md border border-emerald-200 bg-emerald-50 text-xs text-emerald-700 flex items-center gap-1"><Link2 className="w-3 h-3" /> 匹配</button>}
              </div>
            </li>
          ))}
        </ul>

        <div className="px-4 py-2.5 bg-stone-50 border-t border-stone-100 flex items-center justify-between text-xs text-stone-400">
          <span>共 {filtered.length} 条记录</span>
          <span>对账数据只读，匹配操作须经授权人员执行</span>
        </div>
      </div>

      {/* Modals */}
      {modal.kind === "reset"        && (
        <Modal title="恢复演示数据" subtitle="对账管理" onClose={() => setModal({ kind: "none" })}>
          <div className="p-6 space-y-4 text-sm text-stone-700">
            <div>将撤销本次在对账管理中的改动，流水恢复为演示初始数据：</div>
            <ul className="rounded-lg border border-stone-200 divide-y divide-stone-100">
              {changes.added > 0 && <li className="px-4 py-3">移除新增流水 {changes.added} 笔<span className="text-xs text-stone-500">（导入的对账单、登记收款、登记退款）</span></li>}
              {changes.rematched > 0 && <li className="px-4 py-3">{changes.rematched} 笔流水的匹配恢复原状<span className="text-xs text-stone-500">（自动匹配、手动匹配、取消匹配）</span></li>}
              {changes.removed > 0 && <li className="px-4 py-3">找回 {changes.removed} 笔流水</li>}
            </ul>
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
              订单本身不变：本次确认支付或退款的订单，如没有对应流水，会重新显示为「未对账」。此操作将记入审计日志，且无法撤回。
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-stone-200 bg-stone-50 rounded-b-2xl shrink-0">
            <button onClick={() => setModal({ kind: "none" })} className="h-9 px-4 rounded-lg border border-stone-200 hover:bg-white text-sm">返回</button>
            <button onClick={doReset} className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm">确认恢复</button>
          </div>
        </Modal>
      )}
      {modal.kind === "import"       && <ImportModal onClose={() => setModal({ kind: "none" })} onSubmit={doImport} />}
      {modal.kind === "detail"       && <DetailModal record={modal.record} onClose={() => setModal({ kind: "none" })} onMatchClick={() => setModal({ kind: "manual_match", record: modal.record })} onUnmatchClick={() => setModal({ kind: "unmatch", record: modal.record })} />}
      {modal.kind === "unmatch"      && <UnmatchModal record={modal.record} order={orders.find((o) => o.orderNo === modal.record.matchedOrderNo)} onClose={() => setModal({ kind: "detail", record: modal.record })} onSubmit={(reason) => doUnmatch(modal.record, reason)} />}
      {modal.kind === "manual_match" && <ManualMatchModal record={modal.record} orders={optionsFor(modal.record)} fullOrders={orders} claimed={claimedOrders(records, modal.record.id, isRefund(modal.record) ? "退款" : "收款")} initialOrderNo={focus && !isRefund(modal.record) && !claimedOrders(records, modal.record.id).has(focus.orderNo) ? focus.orderNo : undefined} onClose={() => setModal({ kind: "none" })} onSubmit={(no) => doManualMatch(modal.record, no)} />}
    </div>
  );
}

/* ─── Import modal ───────────────────────────────── */

function ImportModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (ch: Channel, csv: string) => void }) {
  const [channel, setChannel] = useState<Channel>("微信支付");
  const [csv, setCsv] = useState("");
  const [err, setErr] = useState("");

  const handle = () => {
    if (!csv.trim()) { setErr("请粘贴 CSV 数据"); return; }
    onSubmit(channel, csv);
  };

  return (
    <Modal title="导入对账单" subtitle="支持批量导入渠道账单流水" onClose={onClose} wide>
      <div className="p-6 space-y-5">
        <MF label="渠道">
          <Sel value={channel} onChange={(v) => setChannel(v as Channel)} full>
            {(["微信支付","银行","现金","其他"] as Channel[]).map(c => <option key={c}>{c}</option>)}
          </Sel>
        </MF>

        <MF label="CSV 数据" error={err}>
          <textarea
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            rows={8}
            placeholder={"4200001234567901,1200.00,CNY,2026-06-22 10:00:00,SUCCESS\n4200001234567902,680.00,CNY,2026-06-22 11:30:00,SUCCESS"}
            className={`w-full px-3 py-2 rounded-lg border font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 resize-none ${err ? "border-rose-300" : "border-stone-200 focus:border-emerald-500"}`}
          />
        </MF>

        <div className="bg-stone-50 border border-stone-200 rounded-lg p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs text-stone-600 mb-2">
            <FileText className="w-3.5 h-3.5" /> CSV 格式说明
          </div>
          <div className="font-mono text-xs text-stone-500 space-y-0.5">
            <div className="text-stone-400">流水号, 金额, 币种, 交易时间, 状态</div>
            <div className="text-emerald-700">4200001234567890, 1200.00, CNY, 2026-06-22 09:12:58, SUCCESS</div>
            <div className="text-emerald-700">BANK-202606220001, 680.00, CNY, 2026-06-22 10:00:00, CREDIT</div>
          </div>
          <div className="text-xs text-stone-400 mt-2">第 1 列流水号、第 2 列金额为必填；时间格式 YYYY-MM-DD HH:mm:ss</div>
        </div>
      </div>
      <ModalFooter onClose={onClose} onSubmit={handle} label="导入" />
    </Modal>
  );
}

/* ─── Detail modal ───────────────────────────────── */

function DetailModal({ record: r, onClose, onMatchClick, onUnmatchClick }: {
  record: ReconRecord; onClose: () => void; onMatchClick: () => void; onUnmatchClick: () => void;
}) {
  const diff = r.matchStatus === "金额不符" && r.matchedAmount
    ? r.amount - r.matchedAmount
    : null;

  return (
    <Modal title="对账记录详情" subtitle={r.channelTradeNo} onClose={onClose} wide>
      <div className="p-6 space-y-5">
        {/* Status banner */}
        <div className={`flex items-center gap-3 px-4 py-3 rounded-lg border text-sm ${statusBadge[r.matchStatus]}`}>
          <span className="font-medium">{r.matchStatus}</span>
          {r.matchStatus === "金额不符" && diff !== null && (
            <span className="text-xs">渠道金额与订单金额差异：{diff > 0 ? "+" : ""}{diff.toLocaleString()} 元</span>
          )}
        </div>

        {/* Info grid */}
        <div className="grid grid-cols-2 gap-x-10 gap-y-3.5">
          <DR label="渠道"><span className={`text-xs px-2 py-0.5 rounded ${channelBadge[r.channel]}`}>{r.channel}</span></DR>
          <DR label="币种">{r.currency}</DR>
          <DR label="渠道流水号"><span className="font-mono text-xs">{r.channelTradeNo}</span></DR>
          <DR label="交易时间"><span className="font-mono text-xs">{r.tradeTime}</span></DR>
          <DR label="类型"><span className={isRefund(r) ? "text-rose-600" : "text-stone-900"}>{isRefund(r) ? "退款（支出）" : "收款"}</span></DR>
          <DR label="渠道金额"><span className="text-stone-900">{isRefund(r) ? "−" : ""}¥{r.amount.toLocaleString()}</span></DR>
          {r.matchedAmount !== undefined && (
            <DR label={isRefund(r) ? "退款金额" : "订单金额"}>
              <span className={r.matchStatus === "金额不符" ? "text-rose-600" : "text-stone-900"}>
                ¥{r.matchedAmount.toLocaleString()}
              </span>
              {r.matchStatus === "金额不符" && (
                <span className="text-xs text-rose-500 ml-1">（差 {(r.amount - r.matchedAmount).toLocaleString()} 元）</span>
              )}
            </DR>
          )}
          <DR label="匹配订单">
            {r.matchedOrderNo
              ? <span className="font-mono text-xs text-stone-700">{r.matchedOrderNo}</span>
              : <span className="text-stone-300 text-xs">暂无匹配订单</span>
            }
          </DR>
        </div>

        {/* Raw data */}
        <div>
          <div className="text-xs text-stone-400 mb-2">原始数据</div>
          <pre className="bg-stone-950 text-stone-300 text-xs font-mono rounded-lg px-4 py-3 overflow-x-auto">{r.rawData}</pre>
        </div>
      </div>

      <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 rounded-b-2xl flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {r.matchStatus !== "已匹配" && (
            <button onClick={onMatchClick} className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" /> {r.matchStatus === "金额不符" ? "重新匹配" : "手动匹配"}
            </button>
          )}
          {r.matchStatus !== "未匹配" && r.matchedOrderNo && (
            <button onClick={onUnmatchClick} className="h-9 px-4 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-sm flex items-center gap-1.5">
              <Unlink className="w-3.5 h-3.5" /> 取消匹配
            </button>
          )}
        </div>
        <button onClick={onClose} className="h-9 px-4 rounded-lg border border-stone-200 hover:bg-white text-sm">关闭</button>
      </div>
    </Modal>
  );
}

/* ─── Unmatch modal ──────────────────────────────── */

function UnmatchModal({ record: r, order, onClose, onSubmit }: {
  record: ReconRecord; order?: DemoOrder; onClose: () => void; onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const paid = order ? ["已支付", "退款中", "已退款"].includes(order.status) : false;
  const handle = () => {
    if (!reason.trim()) { setErr("请填写取消原因，将记入审计日志"); return; }
    onSubmit(reason.trim());
  };
  return (
    <Modal title="取消匹配" subtitle={r.channelTradeNo} onClose={onClose}>
      <div className="p-6 space-y-4">
        <div className="rounded-lg border border-stone-200 divide-y divide-stone-100 text-sm">
          <div className="flex items-center justify-between gap-3 px-4 py-3"><span className="shrink-0 whitespace-nowrap text-xs text-stone-500">渠道流水</span><span className="text-right text-stone-800">{r.channel} · ¥{r.amount.toLocaleString()} · <span className="font-mono text-xs">{r.tradeTime.slice(0, 16)}</span></span></div>
          <div className="flex items-center justify-between gap-3 px-4 py-3"><span className="shrink-0 whitespace-nowrap text-xs text-stone-500">当前匹配订单</span><span className="text-right text-stone-800"><span className="font-mono text-xs">{r.matchedOrderNo}</span>{order && <span className="block text-xs text-stone-500">{order.userName} · {order.packageName} · ¥{order.actualAmount.toLocaleString()} · {order.status}</span>}</span></div>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
          <div>取消后，这笔流水回到「未匹配」，订单 {r.matchedOrderNo} {paid ? "变为「未对账」" : "不再有对应流水"}，可重新匹配其他流水。</div>
          <div>自动匹配不会再把这笔流水配给该订单；如需恢复，可手动匹配。</div>
        </div>
        <MF label="取消原因" error={err}>
          <input value={reason} onChange={(e) => { setReason(e.target.value); setErr(""); }} placeholder="例如：匹配错误，该流水属于其他会员"
            className="mt-1 h-9 w-full rounded-lg border border-stone-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500" />
        </MF>
      </div>
      <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-stone-200 bg-stone-50 rounded-b-2xl shrink-0">
        <button onClick={onClose} className="h-9 px-4 rounded-lg border border-stone-200 hover:bg-white text-sm">返回</button>
        <button onClick={handle} className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm">确认取消匹配</button>
      </div>
    </Modal>
  );
}

/* ─── Manual match modal ─────────────────────────── */

function ManualMatchModal({ record: r, orders: ORDERS_REF, fullOrders, claimed, initialOrderNo, onClose, onSubmit }: {
  record: ReconRecord; orders: Array<{ no: string; amount: number }>; fullOrders: DemoOrder[]; claimed: Map<string, string>;
  /** The order staff came from in 订单管理, chosen to start with. */
  initialOrderNo?: string;
  onClose: () => void; onSubmit: (orderNo: string) => void;
}) {
  const [orderNo, setOrderNo] = useState(r.matchedOrderNo ?? initialOrderNo ?? "");
  const [err, setErr] = useState("");

  const previewOrder = ORDERS_REF.find(o => o.no === orderNo.trim());
  const fullOrder = fullOrders.find(o => o.orderNo === orderNo.trim());
  const warnings = fullOrder ? matchWarnings(r, fullOrder) : [];

  const handle = () => {
    if (!orderNo.trim()) { setErr("请输入订单号"); return; }
    if (claimed.has(orderNo.trim())) { setErr(`该订单已被流水 ${claimed.get(orderNo.trim())} 匹配，一笔订单只能对应一笔流水`); return; }
    onSubmit(orderNo.trim());
  };

  return (
    <Modal title="手动匹配" subtitle={r.channelTradeNo} onClose={onClose}>
      <div className="p-6 space-y-5">
        {/* Record summary */}
        <div className="bg-stone-50 border border-stone-200 rounded-lg px-4 py-3.5 grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
          <div><span className="text-stone-400">流水号</span><div className="font-mono text-stone-700 mt-0.5">{r.channelTradeNo}</div></div>
          <div><span className="text-stone-400">对账金额</span><div className="text-stone-900 mt-0.5 text-sm">¥{r.amount.toLocaleString()}</div></div>
          <div><span className="text-stone-400">渠道</span><div className="mt-0.5"><span className={`px-1.5 py-0.5 rounded ${channelBadge[r.channel]}`}>{r.channel}</span></div></div>
          <div><span className="text-stone-400">当前状态</span><div className="mt-0.5"><span className={`px-1.5 py-0.5 rounded-full ${statusBadge[r.matchStatus]}`}>{r.matchStatus}</span></div></div>
        </div>

        <MF label="订单号" error={err}>
          <Sel value={orderNo} onChange={(v) => { setOrderNo(v); setErr(""); }} full>
            <option value="">— 选择或输入订单 —</option>
            {/* Orders still free first (newest first within each group); taken ones stay listed, greyed out. */}
            {[...ORDERS_REF].sort((a, b) => Number(claimed.has(a.no)) - Number(claimed.has(b.no))).map(o => (
              <option key={o.no} value={o.no} disabled={claimed.has(o.no)}>{o.no}（¥{o.amount}）{claimed.has(o.no) ? ` · 已被 ${claimed.get(o.no)} 匹配` : ""}</option>
            ))}
          </Sel>
        </MF>

        {/* Preview */}
        {previewOrder && (
          <div className={`px-4 py-3 rounded-lg border text-sm ${
            previewOrder.amount === r.amount
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}>
            {previewOrder.amount === r.amount
              ? `✓ 金额匹配：${isRefund(r) ? "退款金额" : "订单金额"} ¥${previewOrder.amount.toLocaleString()}，匹配后状态将变为「已匹配」`
              : `⚠ 金额不符：${isRefund(r) ? "退款金额" : "订单金额"} ¥${previewOrder.amount.toLocaleString()}，差异 ${(r.amount - previewOrder.amount).toLocaleString()} 元，匹配后状态将变为「金额不符」`
            }
          </div>
        )}
        {warnings.length > 0 && (
          <div className="px-4 py-3 rounded-lg border border-amber-200 bg-amber-50 text-xs leading-5 text-amber-800">
            {warnings.map((warning) => <div key={warning}>⚠ {warning}</div>)}
            <div className="mt-1 text-amber-700">请确认后再匹配。</div>
          </div>
        )}
      </div>
      <ModalFooter onClose={onClose} onSubmit={handle} label="确认匹配" />
    </Modal>
  );
}

/* ─── Primitives ─────────────────────────────────── */

function StatCard({ label, value, sub, accent, highlight }: {
  label: string; value: number; sub?: string; accent: string; highlight?: "emerald" | "amber" | "rose";
}) {
  const border = highlight === "emerald" ? "border-emerald-200" : highlight === "amber" ? "border-amber-200" : highlight === "rose" ? "border-rose-200" : "border-stone-200";
  return (
    <div className={`min-w-0 bg-white rounded-xl border p-4 sm:p-5 ${border}`}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs text-stone-500">{label}</span>
        <div className={`w-2 h-2 rounded-full ${accent}`} />
      </div>
      <div className="text-3xl text-stone-900 font-light tracking-tight">{value}</div>
      {sub && <div className="text-xs text-stone-400 mt-1">{sub}</div>}
    </div>
  );
}

function Modal({ title, subtitle, onClose, children, wide }: {
  title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-stone-900/40 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative bg-white rounded-2xl shadow-xl flex flex-col max-h-[90vh] w-full ${wide ? "max-w-2xl" : "max-w-lg"}`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 shrink-0">
          <div>
            <div className="text-stone-900">{title}</div>
            {subtitle && <div className="font-mono text-xs text-stone-400 mt-0.5">{subtitle}</div>}
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-stone-100 flex items-center justify-center text-stone-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

function ModalFooter({ onClose, onSubmit, label }: { onClose: () => void; onSubmit: () => void; label: string }) {
  return (
    <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-stone-200 bg-stone-50 rounded-b-2xl shrink-0">
      <button onClick={onClose} className="h-9 px-4 rounded-lg border border-stone-200 hover:bg-white text-sm">取消</button>
      <button onClick={onSubmit} className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm">{label}</button>
    </div>
  );
}

function Sel({ value, onChange, children, full }: {
  value: string; onChange: (v: string) => void; children: React.ReactNode; full?: boolean;
}) {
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

function DR({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-stone-400">{label}</div>
      <div className="text-sm text-stone-800 mt-0.5 flex items-center gap-1.5">{children}</div>
    </div>
  );
}
