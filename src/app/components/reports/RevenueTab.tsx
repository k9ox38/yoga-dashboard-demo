import { AlertTriangle, ArrowLeftRight, Clock, RotateCcw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DemoOrder, DemoReconRecord } from "../../lib/demoCommerce";
import { orderTodos, pendingRecon, type PrepaidBalance, type PrepaidMember } from "../../lib/reportMetrics";
import { channelSplit, financeMonths, type ChannelRow, type FinanceMonth, type SalesRow } from "../../lib/reportSamples";
import {
  CardHeader, EMERALD, GRID, Insight, KpiGrid, LinkButton, LiveBadge, Meter, MetricDefinitions, SKY, TypeTag,
  axisTick, cardClass, legendProps, pctChange, tableHeadClass, tooltipProps, yuan, type Kpi,
} from "./ReportUi";

export type RevenueReport = {
  kpis: Kpi[];
  months: FinanceMonth[];
  sales: SalesRow[];
  gross: number;
  orders: number;
  channels: ChannelRow[];
  prepaid: PrepaidBalance;
  prepaidMembers: PrepaidMember[];
  /** How many months of recognised revenue the prepaid balance covers. */
  prepaidMonths: number;
  todos: ReturnType<typeof orderTodos>;
  recon: ReturnType<typeof pendingRecon>;
  csv: Array<Array<string | number>>;
};

export function buildRevenueReport(input: {
  months: Array<{ key: string; label: string }>;
  sales: SalesRow[];
  refund: number;
  prepaid: PrepaidBalance;
  prepaidMembers: PrepaidMember[];
  orders: DemoOrder[];
  reconRecords: DemoReconRecord[];
}): RevenueReport {
  const { sales, refund, prepaid, prepaidMembers } = input;
  const gross = sales.reduce((sum, item) => sum + item.amount, 0);
  const orders = sales.reduce((sum, item) => sum + item.orders, 0);
  const months = financeMonths(input.months, { cash: gross - refund, orders, refund });
  const now = months[months.length - 1];
  const prev = months[months.length - 2];
  const ticket = (month: FinanceMonth) => (month.orders ? month.gross / month.orders : 0);
  const refundRate = (month: FinanceMonth) => (month.gross ? Math.round((month.refund / month.gross) * 1000) / 10 : 0);
  const prepaidMonths = now.recognised ? Math.round((prepaid.total / now.recognised) * 10) / 10 : 0;

  const kpis: Kpi[] = [
    { label: "现金收入", value: yuan(now.cash), previous: `上期 ${yuan(prev.cash)}`, change: pctChange(now.cash, prev.cash), values: months.map((month) => month.cash) },
    { label: "消课确认收入", value: yuan(now.recognised), previous: `上期 ${yuan(prev.recognised)}`, change: pctChange(now.recognised, prev.recognised), values: months.map((month) => month.recognised) },
    { label: "净增预收", value: yuan(now.netPrepaid), previous: `上期 ${yuan(prev.netPrepaid)}`, change: pctChange(now.netPrepaid, prev.netPrepaid), values: months.map((month) => month.netPrepaid) },
    { label: "预收余额", value: yuan(prepaid.total), previous: `约 ${prepaidMonths} 个月的确认收入`, live: true },
    { label: "退款", value: yuan(now.refund), previous: `上期 ${yuan(prev.refund)} · 退款率 ${refundRate(now)}%`, change: pctChange(now.refund, prev.refund, false), values: months.map((month) => month.refund) },
    { label: "客单价", value: yuan(ticket(now)), previous: `上期 ${yuan(ticket(prev))} · ${now.orders} 单`, change: pctChange(ticket(now), ticket(prev)), values: months.map(ticket) },
  ];

  const channels = channelSplit(gross, orders);
  const csv: Array<Array<string | number>> = [
    ["月度收入明细（示例）"],
    ["月份", "订单数", "销售额", "退款", "现金收入", "消课确认收入", "净增预收"],
    ...[...months].reverse().map((month) => [month.key, month.orders, month.gross, month.refund, month.cash, month.recognised, month.netPrepaid]),
    [],
    ["产品销售（示例）"],
    ["产品", "类型", "单价", "订单数", "销售额"],
    ...sales.map((row) => [row.name, row.type === "private" ? "私教" : "小班", row.price, row.orders, row.amount]),
    [],
    ["支付渠道（示例）"],
    ["渠道", "订单数", "金额", "占比"],
    ...channels.map((row) => [row.channel, row.orders, row.amount, `${row.share}%`]),
    [],
    ["预收余额（实时）", prepaid.total],
    ["会员", "私教剩余节数", "私教金额", "卡种", "剩余天数", "卡金额", "合计"],
    ...prepaidMembers.map((row) => [row.name, row.privateSessions, Math.round(row.privateValue), row.passName ?? "—", row.passPending ? "待激活" : row.passDaysLeft ?? "—", Math.round(row.passValue), Math.round(row.total)]),
  ];

  return {
    kpis, months, sales, gross, orders, channels, prepaid, prepaidMembers, prepaidMonths,
    todos: orderTodos(input.orders), recon: pendingRecon(input.reconRecords), csv,
  };
}

export const REVENUE_METRICS: Array<[string, string]> = [
  ["销售额", "已支付订单标价合计（含后续退款）"],
  ["现金收入", "销售额 − 退款"],
  ["消课确认收入", "出勤课时 × 课包单价，月卡按天摊销"],
  ["净增预收", "现金收入 − 消课确认收入"],
  ["预收余额", "私教剩余节数 × 单节价 + 有效月卡/季卡未使用天数折算"],
  ["客单价", "销售额 ÷ 已支付订单数"],
];

export function RevenueTab({ report, onNavigate }: { report: RevenueReport; onNavigate: (path: string) => void }) {
  return (
    <div className="space-y-5">
      <KpiGrid kpis={report.kpis} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[2fr_1fr]">
        <MonthlyFinance months={report.months} />
        <PrepaidBreakdown report={report} onMembers={() => onNavigate("/members")} />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[3fr_2fr]">
        <ProductSales report={report} onPackages={() => onNavigate("/packages")} />
        <FinanceTodos report={report} onNavigate={onNavigate} />
      </div>
      <MetricDefinitions metrics={REVENUE_METRICS} />
    </div>
  );
}

function MonthlyFinance({ months }: { months: FinanceMonth[] }) {
  const recent = months.slice(-6);
  const rows = [...recent].reverse();
  const totals = recent.reduce((sum, month) => ({
    orders: sum.orders + month.orders, gross: sum.gross + month.gross, refund: sum.refund + month.refund,
    cash: sum.cash + month.cash, recognised: sum.recognised + month.recognised, netPrepaid: sum.netPrepaid + month.netPrepaid,
  }), { orders: 0, gross: 0, refund: 0, cash: 0, recognised: 0, netPrepaid: 0 });
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="月度收入明细" subtitle="近 6 个月 · 单位：元（示例）" />
      <div className="h-[220px] px-3 pt-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={recent} margin={{ top: 4, right: 12, left: 4, bottom: 0 }} barGap={2}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 20000]} ticks={[0, 5000, 10000, 15000, 20000]} tickFormatter={(value) => (value === 0 ? "0" : `${value / 10000}万`)} tick={axisTick} axisLine={false} tickLine={false} width={42} />
            <Tooltip {...tooltipProps} cursor={{ fill: "#F5F5F4" }} formatter={(value, name) => [yuan(Number(value)), name]} />
            <Legend verticalAlign="top" align="left" height={28} {...legendProps} />
            <Bar dataKey="cash" name="现金收入" fill={EMERALD} radius={[3, 3, 0, 0]} maxBarSize={28} />
            <Bar dataKey="recognised" name="消课确认收入" fill={SKY} radius={[3, 3, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="relative mt-2 overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead className={tableHeadClass}>
            <tr>
              <th className="px-5 py-3 font-medium">月份</th>
              <th className="px-4 text-right font-medium">订单</th>
              <th className="px-4 text-right font-medium">销售额</th>
              <th className="px-4 text-right font-medium">退款</th>
              <th className="px-4 text-right font-medium">现金收入</th>
              <th className="px-4 text-right font-medium">消课确认</th>
              <th className="px-5 text-right font-medium">净增预收</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((month, index) => (
              <tr key={month.key} className="border-t border-stone-100 tabular-nums text-stone-700">
                <td className="px-5 py-2.5 text-stone-900">{month.key}{index === 0 && <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">本期</span>}</td>
                <td className="px-4 text-right">{month.orders}</td>
                <td className="px-4 text-right">{yuan(month.gross)}</td>
                <td className="px-4 text-right">{month.refund ? <span className="text-rose-700">−{yuan(month.refund)}</span> : "—"}</td>
                <td className="px-4 text-right font-medium text-stone-900">{yuan(month.cash)}</td>
                <td className="px-4 text-right">{yuan(month.recognised)}</td>
                <td className="px-5 text-right">{month.netPrepaid >= 0 ? "+" : "−"}{yuan(Math.abs(month.netPrepaid))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-stone-200 bg-stone-50 font-medium tabular-nums text-stone-700">
              <td className="px-5 py-2.5">近 6 个月合计</td>
              <td className="px-4 text-right">{totals.orders}</td>
              <td className="px-4 text-right">{yuan(totals.gross)}</td>
              <td className="px-4 text-right">{totals.refund ? `−${yuan(totals.refund)}` : "—"}</td>
              <td className="px-4 text-right text-stone-900">{yuan(totals.cash)}</td>
              <td className="px-4 text-right">{yuan(totals.recognised)}</td>
              <td className="px-5 text-right">{totals.netPrepaid >= 0 ? "+" : "−"}{yuan(Math.abs(totals.netPrepaid))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function PrepaidBreakdown({ report, onMembers }: { report: RevenueReport; onMembers: () => void }) {
  const { prepaid } = report;
  const privateShare = prepaid.total ? Math.round((prepaid.privateValue / prepaid.total) * 100) : 0;
  const top = report.prepaidMembers.slice(0, 5);
  const detail = (row: PrepaidMember) => [
    row.privateSessions ? `私教剩 ${row.privateSessions} 节` : "",
    row.passName ? `${row.passName}${row.passPending ? "待激活" : ` 剩 ${row.passDaysLeft} 天`}` : "",
  ].filter(Boolean).join(" · ");
  return (
    <section className={`${cardClass} flex flex-col overflow-hidden`}>
      <CardHeader title="预收余额" subtitle="已收款、尚未消课的金额" badge={<LiveBadge />} />
      <div className="px-5 pt-4">
        <div className="text-[28px] font-semibold leading-none tabular-nums tracking-tight">{yuan(prepaid.total)}</div>
        <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-stone-100">
          <div className="bg-amber-600" style={{ width: `${privateShare}%` }} />
          <div className="flex-1 bg-emerald-700" />
        </div>
        <div className="mt-3 space-y-1.5 text-xs text-stone-600">
          <div className="flex justify-between gap-3"><span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-amber-600" />私教剩余 {prepaid.privateSessions} 节</span><span className="tabular-nums">{yuan(prepaid.privateValue)}</span></div>
          <div className="flex justify-between gap-3"><span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-emerald-700" />月卡 / 季卡 {prepaid.activePasses} 张未用天数</span><span className="tabular-nums">{yuan(prepaid.passValue)}</span></div>
        </div>
        <Insight>预收余额约等于 {report.prepaidMonths} 个月的消课确认收入，其中私教占 {privateShare}%，需要排够私教课，会员才能在有效期内用完。</Insight>
      </div>
      <div className="mt-4 flex-1 border-t border-stone-100">
        <div className="px-5 pb-1 pt-3 text-[11px] uppercase tracking-wider text-stone-500">余额最多的会员</div>
        {top.map((row) => (
          <div key={row.id} className="flex items-center gap-3 px-5 py-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-xs text-stone-600">{row.name[0]}</span>
            <div className="min-w-0 flex-1"><div className="text-sm font-medium">{row.name}</div><div className="truncate text-xs text-stone-500">{detail(row)}</div></div>
            <span className="shrink-0 text-sm tabular-nums text-stone-700">{yuan(row.total)}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-stone-100 px-5 py-2 text-xs text-stone-500">
        <span>共 {report.prepaidMembers.length} 位会员有余额</span>
        <LinkButton onClick={onMembers}>查看会员</LinkButton>
      </div>
    </section>
  );
}

function ProductSales({ report, onPackages }: { report: RevenueReport; onPackages: () => void }) {
  const max = Math.max(1, ...report.sales.map((row) => row.amount));
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="产品销售" subtitle="本期已支付订单 · 按产品（示例）" action={{ label: "套餐管理", onClick: onPackages }} />
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[600px] text-sm">
          <thead className={tableHeadClass}>
            <tr>
              <th className="px-5 py-3 font-medium">产品</th>
              <th className="px-4 font-medium">类型</th>
              <th className="px-4 text-right font-medium">单价</th>
              <th className="px-4 text-right font-medium">订单</th>
              <th className="w-44 px-4 font-medium">销售额</th>
              <th className="px-5 text-right font-medium">占比</th>
            </tr>
          </thead>
          <tbody>
            {report.sales.map((row) => (
              <tr key={row.packageId} className="border-t border-stone-100 tabular-nums text-stone-700">
                <td className="px-5 py-3 font-medium text-stone-900">{row.name}</td>
                <td className="px-4"><TypeTag type={row.type === "private" ? "私教" : "小班"} /></td>
                <td className="px-4 text-right">{yuan(row.price)}</td>
                <td className="px-4 text-right">{row.orders}</td>
                <td className="px-4"><div className="flex items-center gap-2"><Meter value={(row.amount / max) * 100} tone={row.type === "private" ? "amber" : "emerald"} /><span className="w-16 text-right">{yuan(row.amount)}</span></div></td>
                <td className="px-5 text-right">{report.gross ? Math.round((row.amount / report.gross) * 100) : 0}%</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-stone-200 bg-stone-50 font-medium tabular-nums text-stone-700">
              <td className="px-5 py-2.5" colSpan={3}>合计</td>
              <td className="px-4 text-right">{report.orders}</td>
              <td className="px-4"><span className="block w-full text-right">{yuan(report.gross)}</span></td>
              <td className="px-5 text-right">100%</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="border-t border-stone-100 px-5 py-4">
        <div className="mb-3 text-[11px] uppercase tracking-wider text-stone-500">支付渠道</div>
        <div className="space-y-3">
          {report.channels.map((row) => (
            <div key={row.channel} className="grid grid-cols-[64px_minmax(0,1fr)_150px] items-center gap-3 text-xs">
              <span className="text-stone-700">{row.channel}</span>
              <Meter value={row.share} tone="sky" />
              <span className="text-right tabular-nums text-stone-600">{yuan(row.amount)} · {row.orders} 单 · {row.share}%</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

type Todo = { icon: typeof Clock; tone: string; title: string; detail: string; action: string; path: string };

function FinanceTodos({ report, onNavigate }: { report: RevenueReport; onNavigate: (path: string) => void }) {
  const { todos, recon } = report;
  const items: Todo[] = [];
  if (todos.pending.count) items.push({ icon: Clock, tone: "bg-sky-50 text-sky-700", title: `${todos.pending.count} 笔订单待支付`, detail: `合计 ${yuan(todos.pending.amount)} · 超时未付会自动关闭`, action: "去跟进", path: "/orders" });
  if (todos.refunding.count) items.push({ icon: RotateCcw, tone: "bg-rose-50 text-rose-700", title: `${todos.refunding.count} 笔退款处理中`, detail: `退款金额 ${yuan(todos.refunding.amount)}`, action: "去处理", path: "/orders" });
  if (todos.failed.count) items.push({ icon: AlertTriangle, tone: "bg-rose-50 text-rose-700", title: `${todos.failed.count} 笔订单支付失败`, detail: `涉及 ${yuan(todos.failed.amount)} · 可联系会员重新下单`, action: "查看", path: "/orders" });
  if (recon.count) items.push({ icon: ArrowLeftRight, tone: "bg-amber-50 text-amber-700", title: `${recon.count} 笔渠道流水待对账`, detail: `未匹配 ${recon.unmatched} · 金额不符 ${recon.mismatched} · 合计 ${yuan(recon.amount)}`, action: "去对账", path: "/reconciliation" });
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="财务待办" subtitle="来自订单管理与对账管理的当前状态" />
      {items.length === 0 ? <div className="px-5 py-10 text-center text-sm text-stone-500">没有待处理的订单或流水</div> : items.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.title} className="flex items-center gap-3 border-t border-stone-100 px-5 py-3 first:border-0">
            <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${item.tone}`}><Icon className="size-4" aria-hidden /></span>
            <div className="min-w-0 flex-1"><div className="text-[13px] font-medium leading-5">{item.title}</div><div className="mt-0.5 text-xs text-stone-500">{item.detail}</div></div>
            <button onClick={() => onNavigate(item.path)} className="inline-flex min-h-11 shrink-0 items-center text-xs font-medium text-emerald-700 hover:text-emerald-900">{item.action}</button>
          </div>
        );
      })}
    </section>
  );
}
