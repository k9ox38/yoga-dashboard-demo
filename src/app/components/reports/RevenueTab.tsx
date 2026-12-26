import { AlertTriangle, ArrowLeftRight, Clock, Receipt, RotateCcw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DemoOrder, DemoReconRecord } from "../../lib/demoCommerce";
import { orderTodos, passCardsNote, pendingRecon, type PrepaidBalance, type PrepaidMember } from "../../lib/reportMetrics";
import { unreconciledOrders } from "../../lib/reconciliation";
import { rangeDays } from "../../lib/reportPeriods";
import type { DayRecognition } from "../../lib/recognition";
import type { ChannelRow, CourseType, FinanceMonth, PeriodFigures, SalesRow } from "../../lib/reportSamples";
import {
  CardHeader, EMERALD, GRID, Insight, KpiGrid, LinkButton, LiveBadge, Meter, MetricDefinitions, SKY, TypeTag,
  axisTick, cardClass, legendProps, liveRecognisedNote, seriesKpi, tableHeadClass, tooltipProps, yuan, yuanAxis, type Kpi, type PeriodSeries,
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
  /** How many months of recognised revenue the whole balance covers; null when a course type is picked or nothing was recognised. */
  prepaidMonths: number | null;
  todos: ReturnType<typeof orderTodos>;
  recon: ReturnType<typeof pendingRecon>;
  /** Paid orders with no payment matched yet: 订单管理's 未对账. */
  unreconciled: ReturnType<typeof unreconciledOrders>;
  /** First day whose sales and refunds come from 订单管理. */
  ledgerFrom: string;
  /** Where this period's sales and refunds come from. */
  source: PeriodFigures["salesSource"];
  /** Today's 消课, live from members' cards and 签到. */
  today: DayRecognition;
  csv: Array<Array<string | number>>;
};

/** Revenue recognised per 30 days at the period's pace. */
const monthlyPace = (series: PeriodSeries) => {
  const days = rangeDays(series.now.range);
  return days ? (series.now.recognised / days) * 30 : 0;
};

export function buildRevenueReport(input: {
  series: PeriodSeries;
  months: FinanceMonth[];
  prepaid: PrepaidBalance;
  prepaidMembers: PrepaidMember[];
  orders: DemoOrder[];
  reconRecords: DemoReconRecord[];
  type: CourseType;
  ledgerFrom: string;
  todayRecognition: DayRecognition;
}): RevenueReport {
  const { series, months, prepaid, prepaidMembers, type } = input;
  const { sales, gross, orders, channels } = series.now;
  const fromOrders = (f: PeriodFigures) => f.salesSource === "orders";
  const ticket = (orderCount: number, amount: number) => (orderCount ? amount / orderCount : null);
  const refundRate = (refund: number, amount: number) => (amount ? Math.round((refund / amount) * 1000) / 10 : 0);
  // The live balance, narrowed to the course type when one is picked.
  const balance = type === "私教" ? prepaid.privateValue : type === "小班课" ? prepaid.passValue + prepaid.packValue : prepaid.total;
  const pace = monthlyPace(series);
  const coverage = (amount: number) => (pace ? Math.round((amount / pace) * 10) / 10 : null);
  const balanceMonths = coverage(balance);

  const kpis: Kpi[] = [
    seriesKpi(series, "现金收入", (f) => f.cash, { format: yuan, live: fromOrders }),
    seriesKpi(series, "消课确认收入", (f) => f.recognised, { format: yuan, note: liveRecognisedNote, live: (f) => f.recognisedSource === "live" }),
    seriesKpi(series, "净增预收", (f) => f.cash - f.recognised, { format: signedYuan, change: "yuan" }),
    {
      label: type === "全部" ? "预收余额" : `预收余额 · ${type}`,
      value: yuan(balance),
      previous: balanceMonths == null ? "本期暂无消课确认收入" : `约 ${balanceMonths} 个月的确认收入`,
      live: true,
    },
    seriesKpi(series, "退款", (f) => f.refund, { format: yuan, higherIsGood: false, note: (f) => `退款率 ${refundRate(f.refund, f.gross)}%`, live: fromOrders }),
    seriesKpi(series, "客单价", (f) => ticket(f.orders, f.gross), { format: yuan, empty: "本期暂无已支付订单", note: (f) => `${f.orders} 单`, live: fromOrders }),
  ];

  const csv: Array<Array<string | number>> = [
    ["月度收入明细（示例）"],
    ["月份", "订单数", "销售额", "退款", "现金收入", "消课确认收入", "净增预收", "销售与退款来源"],
    ...[...months].reverse().map((month) => [month.partial ? `${month.key}（截至今天）` : month.key, month.orders, month.gross, month.refund, month.cash, month.recognised, month.netPrepaid, SOURCE_LABEL[month.source]]),
    [],
    [`产品销售（${SOURCE_LABEL[series.now.salesSource]}）`],
    ["产品", "类型", "单价", "订单数", "销售额"],
    ...sales.map((row) => [row.name, row.type === "private" ? "私教" : "小班", row.price, row.orders, row.amount]),
    [],
    [`支付渠道（${SOURCE_LABEL[series.now.salesSource]}）`],
    ["渠道", "订单数", "金额", "占比"],
    ...channels.map((row) => [row.channel, row.orders, row.amount, `${row.share}%`]),
    [],
    ["今日消课（实时）", Math.round(input.todayRecognition.total)],
    ["月卡 / 季卡按天确认", Math.round(input.todayRecognition.passes.amount)],
    ["私教签到", Math.round(input.todayRecognition.privateClasses.amount)],
    ["课时包签到", Math.round(input.todayRecognition.groupPacks.amount)],
    [],
    ["预收余额（实时）", prepaid.total],
    ["会员", "私教剩余节数", "私教金额", "卡种", "剩余天数", "卡金额", "课时包剩余节数", "课时包金额", "合计"],
    ...prepaidMembers.map((row) => [row.name, row.privateSessions, Math.round(row.privateValue), row.passName ?? "—", row.passPending ? "待激活" : row.passDaysLeft ?? "—", Math.round(row.passValue), row.packSessions, Math.round(row.packValue), Math.round(row.total)]),
  ];

  return {
    kpis, months, sales, gross, orders, channels, prepaid, prepaidMembers, prepaidMonths: type === "全部" ? coverage(prepaid.total) : null,
    todos: orderTodos(input.orders), recon: pendingRecon(input.reconRecords), unreconciled: unreconciledOrders(input.orders, input.reconRecords), ledgerFrom: input.ledgerFrom, source: series.now.salesSource,
    today: input.todayRecognition, csv,
  };
}

const signedYuan = (value: number) => `${value < 0 ? "−" : "+"}${yuan(Math.abs(value))}`;

const SOURCE_LABEL: Record<PeriodFigures["salesSource"], string> = { orders: "订单管理", mixed: "订单管理 + 示例", sample: "示例" };

const revenueMetrics = (ledgerFrom: string): Array<[string, string]> => [
  ["数据来源", `${ledgerFrom} 起的订单、销售额与退款取自订单管理；今天的消课确认收入取自会员卡包与签到；更早的月份与消课为示例`],
  ["销售额", "已支付订单实付金额合计（含之后退款的订单），按支付日计"],
  ["现金收入", "销售额 − 已退款金额（按退款日计；退款中的订单确认后才扣除）"],
  ["消课确认收入", "按卡的实付金额确认（无订单的卡按售价）：月卡/季卡逐日（÷ 有效天数），私教与课时包按签到（÷ 节数）；私教在「预约即扣」时缺席也确认；预约、取消不确认"],
  ["净增预收", "现金收入 − 消课确认收入"],
  ["预收余额", "私教与课时包未上课节数（可用 + 预约冻结）× 每节实付价，加上有效月卡/季卡今天之后的天数 × 每天实付价"],
  ["客单价", "销售额 ÷ 已支付订单数"],
];

export function RevenueTab({ report, onNavigate }: { report: RevenueReport; onNavigate: (path: string, options?: { state?: unknown }) => void }) {
  return (
    <div className="space-y-5">
      <KpiGrid kpis={report.kpis} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[2fr_1fr]">
        <MonthlyFinance months={report.months} ledgerFrom={report.ledgerFrom} />
        <PrepaidBreakdown report={report} onMembers={() => onNavigate("/members")} />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[3fr_2fr]">
        <ProductSales report={report} onPackages={() => onNavigate("/packages")} />
        <FinanceTodos report={report} onNavigate={onNavigate} />
      </div>
      <MetricDefinitions metrics={revenueMetrics(report.ledgerFrom)} />
    </div>
  );
}

function MonthlyFinance({ months, ledgerFrom }: { months: FinanceMonth[]; ledgerFrom: string }) {
  const recent = months.slice(-6);
  const rows = [...recent].reverse();
  const totals = recent.reduce((sum, month) => ({
    orders: sum.orders + month.orders, gross: sum.gross + month.gross, refund: sum.refund + month.refund,
    cash: sum.cash + month.cash, recognised: sum.recognised + month.recognised, netPrepaid: sum.netPrepaid + month.netPrepaid,
  }), { orders: 0, gross: 0, refund: 0, cash: 0, recognised: 0, netPrepaid: 0 });
  const running = recent.find((month) => month.partial);
  const axis = yuanAxis(Math.max(...recent.flatMap((month) => [month.cash, month.recognised])));
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="月度收入明细" subtitle={`近 6 个月 · 单位：元 · 销售与退款 ${Number(ledgerFrom.slice(5, 7))} 月起取自订单管理，之前为示例 · 消课确认收入今天取自签到与卡包${running ? ` · ${running.month}截至今天` : ""}`} />
      <div className="h-[220px] px-3 pt-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={recent} margin={{ top: 4, right: 12, left: 4, bottom: 0 }} barGap={2}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis domain={axis.domain} ticks={axis.ticks} tickFormatter={axis.tickFormatter} tick={axisTick} axisLine={false} tickLine={false} width={42} />
            <Tooltip {...tooltipProps} cursor={{ fill: "#F5F5F4" }} formatter={(value, name) => [yuan(Number(value)), name]} />
            <Legend verticalAlign="top" align="left" height={28} {...legendProps} />
            <Bar dataKey="cash" name="现金收入" fill={EMERALD} radius={[3, 3, 0, 0]} maxBarSize={28} />
            <Bar dataKey="recognised" name="消课确认收入" fill={SKY} radius={[3, 3, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* A table from 768px up; on a phone each month is a card. */}
      <div className="relative mt-2 hidden overflow-x-auto md:block">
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
            {rows.map((month) => (
              <tr key={month.key} className="border-t border-stone-100 tabular-nums text-stone-700">
                <td className="px-5 py-2.5 text-stone-900">{month.key}{month.source === "orders" ? <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">订单</span> : <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">示例</span>}{month.partial && <span className="ml-1 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">截至今天</span>}</td>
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
      <ul aria-label="月度收入明细" className="mt-2 divide-y divide-stone-100 md:hidden">
        {rows.map((month) => (
          <li key={month.key} className="px-5 py-3 tabular-nums">
            <div className="flex items-start justify-between gap-3"><div className="text-stone-900">{month.key}{month.source === "orders" ? <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">订单</span> : <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">示例</span>}{month.partial && <span className="ml-1 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">截至今天</span>}</div><div className="shrink-0 text-right"><div className="font-medium text-stone-900">{yuan(month.cash)}</div><div className="text-[11px] text-stone-500">现金收入</div></div></div>
            <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-stone-600">
              <div className="flex justify-between gap-2"><dt>订单</dt><dd className="text-stone-800">{month.orders}</dd></div>
              <div className="flex justify-between gap-2"><dt>销售额</dt><dd className="text-stone-800">{yuan(month.gross)}</dd></div>
              <div className="flex justify-between gap-2"><dt>退款</dt><dd>{month.refund ? <span className="text-rose-700">−{yuan(month.refund)}</span> : "—"}</dd></div>
              <div className="flex justify-between gap-2"><dt>消课确认</dt><dd className="text-stone-800">{yuan(month.recognised)}</dd></div>
              <div className="flex justify-between gap-2"><dt>净增预收</dt><dd className="text-stone-800">{month.netPrepaid >= 0 ? "+" : "−"}{yuan(Math.abs(month.netPrepaid))}</dd></div>
            </dl>
          </li>
        ))}
        <li className="bg-stone-50 px-5 py-3 font-medium tabular-nums">
          <div className="flex items-start justify-between gap-3"><div className="text-stone-900">近 6 个月合计</div><div className="shrink-0 text-right"><div className="text-stone-900">{yuan(totals.cash)}</div><div className="text-[11px] font-normal text-stone-500">现金收入</div></div></div>
          <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-stone-600">
              <div className="flex justify-between gap-2"><dt>订单</dt><dd className="text-stone-800">{totals.orders}</dd></div>
              <div className="flex justify-between gap-2"><dt>销售额</dt><dd className="text-stone-800">{yuan(totals.gross)}</dd></div>
              <div className="flex justify-between gap-2"><dt>退款</dt><dd>{totals.refund ? <span className="text-rose-700">−{yuan(totals.refund)}</span> : "—"}</dd></div>
              <div className="flex justify-between gap-2"><dt>消课确认</dt><dd className="text-stone-800">{yuan(totals.recognised)}</dd></div>
              <div className="flex justify-between gap-2"><dt>净增预收</dt><dd className="text-stone-800">{totals.netPrepaid >= 0 ? "+" : "−"}{yuan(Math.abs(totals.netPrepaid))}</dd></div>
            </dl>
        </li>
      </ul>
    </section>
  );
}

function PrepaidBreakdown({ report, onMembers }: { report: RevenueReport; onMembers: () => void }) {
  const { prepaid } = report;
  const share = (value: number) => (prepaid.total ? (value / prepaid.total) * 100 : 0);
  const privateShare = Math.round(share(prepaid.privateValue));
  const top = report.prepaidMembers.slice(0, 5);
  const detail = (row: PrepaidMember) => [
    row.privateSessions ? `私教剩 ${row.privateSessions} 节` : "",
    row.passName ? `${row.passName}${row.passPending ? "待激活" : ` 剩 ${row.passDaysLeft} 天`}` : "",
    row.packSessions ? `课时包剩 ${row.packSessions} 节` : "",
  ].filter(Boolean).join(" · ");
  return (
    <section className={`${cardClass} flex flex-col overflow-hidden`}>
      <CardHeader title="预收余额" subtitle="已收款、尚未消课的金额" badge={<LiveBadge />} />
      <div className="px-5 pt-4">
        <div className="text-[28px] font-semibold leading-none tabular-nums tracking-tight">{yuan(prepaid.total)}</div>
        <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-stone-100">
          <div className="bg-amber-600" style={{ width: `${share(prepaid.privateValue)}%` }} />
          <div className="bg-emerald-700" style={{ width: `${share(prepaid.passValue)}%` }} />
          <div className="flex-1 bg-emerald-400" />
        </div>
        <div className="mt-3 space-y-1.5 text-xs text-stone-600">
          <div className="flex justify-between gap-3"><span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-amber-600" />私教剩余 {prepaid.privateSessions} 节</span><span className="tabular-nums">{yuan(prepaid.privateValue)}</span></div>
          <div className="flex justify-between gap-3"><span className="min-w-0"><span className="flex items-center gap-1.5"><i className="size-2.5 shrink-0 rounded-sm bg-emerald-700" />月卡 / 季卡 {prepaid.activePasses} 张未用天数</span>{passCardsNote(prepaid) && <span className="block pl-4 text-stone-400">{passCardsNote(prepaid).slice(1, -1)}</span>}</span><span className="tabular-nums">{yuan(prepaid.passValue)}</span></div>
          <div className="flex justify-between gap-3"><span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-emerald-400" />小班课时包剩余 {prepaid.packSessions} 节</span><span className="tabular-nums">{yuan(prepaid.packValue)}</span></div>
        </div>
        <Insight>{report.prepaidMonths == null ? `预收余额中私教占 ${privateShare}%` : `预收余额约等于 ${report.prepaidMonths} 个月的消课确认收入，其中私教占 ${privateShare}%`}，需要排够私教课，会员才能在有效期内用完。</Insight>
        <TodayRecognition today={report.today} />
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
      <CardHeader title="产品销售" subtitle={`本期已支付订单 · 按产品${report.source === "orders" ? " · 取自订单管理" : report.source === "mixed" ? "（订单管理 + 示例）" : "（示例）"}`} badge={report.source === "orders" ? <LiveBadge /> : undefined} action={{ label: "套餐管理", onClick: onPackages }} />
      {/* A table from 768px up; on a phone each product is a card. */}
      <div className="relative hidden overflow-x-auto md:block">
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
            {report.sales.length === 0 && <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-stone-500">本期当前筛选下暂无已支付订单</td></tr>}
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
              <td className="px-5 text-right">{report.gross ? "100%" : "—"}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <ul aria-label="产品销售" className="divide-y divide-stone-100 md:hidden">
        {report.sales.length === 0 && <li className="px-5 py-10 text-center text-sm text-stone-500">本期当前筛选下暂无已支付订单</li>}
        {report.sales.map((row) => (
          <li key={row.packageId} className="px-5 py-3 tabular-nums">
            <div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-2"><span className="font-medium text-stone-900">{row.name}</span><TypeTag type={row.type === "private" ? "私教" : "小班"} /></div><div className="shrink-0 text-right"><div className="text-stone-900">{yuan(row.amount)}</div><div className="text-[11px] text-stone-500">占 {report.gross ? Math.round((row.amount / report.gross) * 100) : 0}%</div></div></div>
            <div className="mt-2 flex items-center gap-3"><Meter value={(row.amount / max) * 100} tone={row.type === "private" ? "amber" : "emerald"} /><span className="shrink-0 text-xs text-stone-500">{yuan(row.price)} × {row.orders} 单</span></div>
          </li>
        ))}
        {report.sales.length > 0 && <li className="flex justify-between bg-stone-50 px-5 py-3 font-medium tabular-nums text-stone-700"><span>合计 · {report.orders} 单</span><span>{yuan(report.gross)}</span></li>}
      </ul>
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

type Todo = { icon: typeof Clock; tone: string; title: string; detail: string; action: string; path: string; state?: unknown };

function FinanceTodos({ report, onNavigate }: { report: RevenueReport; onNavigate: (path: string, options?: { state?: unknown }) => void }) {
  const { todos, recon, unreconciled } = report;
  const items: Todo[] = [];
  if (todos.pending.count) items.push({ icon: Clock, tone: "bg-sky-50 text-sky-700", title: `${todos.pending.count} 笔订单待支付`, detail: `合计 ${yuan(todos.pending.amount)} · 超时未付会自动关闭`, action: "去跟进", path: "/orders" });
  if (todos.refunding.count) items.push({ icon: RotateCcw, tone: "bg-rose-50 text-rose-700", title: `${todos.refunding.count} 笔退款处理中`, detail: `退款金额 ${yuan(todos.refunding.amount)}`, action: "去处理", path: "/orders" });
  if (todos.failed.count) items.push({ icon: AlertTriangle, tone: "bg-rose-50 text-rose-700", title: `${todos.failed.count} 笔订单支付失败`, detail: `涉及 ${yuan(todos.failed.amount)} · 可联系会员重新下单`, action: "查看", path: "/orders" });
  if (recon.count) items.push({ icon: ArrowLeftRight, tone: "bg-amber-50 text-amber-700", title: `${recon.count} 笔渠道流水待对账`, detail: `未匹配 ${recon.unmatched} · 金额不符 ${recon.mismatched} · 合计 ${yuan(recon.amount)}`, action: "去对账", path: "/reconciliation" });
  // The other side of 对账: orders whose money came in but no payment is matched to them yet.
  if (unreconciled.count) items.push({ icon: Receipt, tone: "bg-orange-50 text-orange-700", title: `${unreconciled.count} 笔已收款订单未对账`, detail: `${unreconciled.byChannel.map(([channel, count]) => `${channel} ${count}`).join(" · ")} · 合计 ${yuan(unreconciled.amount)}`, action: "去核对", path: "/orders", state: { recon: "未对账" } });
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="财务待办" subtitle="来自订单管理与对账管理的当前状态" />
      {items.length === 0 ? <div className="px-5 py-10 text-center text-sm text-stone-500">没有待处理的订单或流水</div> : items.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.title} className="flex items-center gap-3 border-t border-stone-100 px-5 py-3 first:border-0">
            <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${item.tone}`}><Icon className="size-4" aria-hidden /></span>
            <div className="min-w-0 flex-1"><div className="text-[13px] font-medium leading-5">{item.title}</div><div className="mt-0.5 text-xs text-stone-500">{item.detail}</div></div>
            <button onClick={() => onNavigate(item.path, item.state ? { state: item.state } : undefined)} className="inline-flex min-h-11 shrink-0 items-center text-xs font-medium text-emerald-700 hover:text-emerald-900">{item.action}</button>
          </div>
        );
      })}
    </section>
  );
}

/** Today's 消课: what the balance above is turning into revenue today. */
function TodayRecognition({ today }: { today: DayRecognition }) {
  const { passes, privateClasses, groupPacks } = today;
  return (
    <div className="mt-4 rounded-lg border border-stone-200 p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-medium text-stone-700">今日消课确认</span>
        <span className="text-base font-semibold tabular-nums text-stone-900">{yuan(today.total)}</span>
      </div>
      <div className="mt-2 space-y-1.5 text-xs text-stone-600">
        <div className="flex justify-between gap-3"><span>月卡 / 季卡 {passes.cards} 张按天确认</span><span className="tabular-nums">{yuan(passes.amount)}</span></div>
        <div className="flex justify-between gap-3"><span>私教签到 {privateClasses.sessions - privateClasses.noShows} 节{privateClasses.noShows ? ` · 缺席扣次 ${privateClasses.noShows} 节` : ""}{privateClasses.waiting ? ` · 待签到 ${privateClasses.waiting} 节` : ""}</span><span className="tabular-nums">{yuan(privateClasses.amount)}</span></div>
        {groupPacks.sessions > 0 && <div className="flex justify-between gap-3"><span>课时包签到 {groupPacks.sessions} 节</span><span className="tabular-nums">{yuan(groupPacks.amount)}</span></div>}
      </div>
      <p className="mt-2 text-[11px] leading-4 text-stone-500">私教课与课时包小班课签到后确认收入，并从预收余额中扣除；取消不扣次，缺席仅在私教「预约即扣」时扣次。</p>
    </div>
  );
}
