import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import {
  AlertTriangle, ArrowRight, BellRing, CalendarDays, Check, Download, Filter, Mail, RefreshCw, Sparkles, X,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { useStore } from "../store-context";
import { localDate, localDateTime, recentMonthKeys } from "../lib/dates";
import { downloadCsv } from "../lib/csv";
import {
  AT_RISK_DAYS, FIRST_CLASS_NUDGE_DAYS, PERIOD_PRESETS, atRiskMembers, awaitingFirstClass, dataUpdatedStamp, expiringPassMembers, firstClassWhen,
  lowPrivateBalanceMembers, lowestUpcomingFill, membersWithValidCards, passCardsNote, pendingRecon, periodRange,
  prepaidBalance, prepaidByMember, rangeText, recentlyActiveMembers, upcomingSessions,
  type AwaitingMember, type PeriodPreset, type RiskMember, type RiskStatus,
} from "../lib/reportMetrics";
import { COMPARE_MODES, monthRanges, reportWindow, weekRanges, type CompareMode } from "../lib/reportPeriods";
import { recognitionOn } from "../lib/recognition";
import { classStatus, classesOn } from "../lib/liveClasses";
import { ALL_COACHES, COURSE_TYPES, SAMPLE_COHORTS, SAMPLE_FUNNEL, SAMPLE_VISIT_SHARES, courseRows, createSampleModel, financeMonth, ledgerStart, reservationsInFilter, sessionsInFilter, splitByShare, type CourseType, type FinanceMonth, type PeriodFigures, type ReportFilter, sampleCoachName } from "../lib/reportSamples";
import { SelectMenu } from "./SelectMenu";
import { CourseTable, Heatmap } from "./reports/CourseViews";
import { CoursesTab, buildCoursesReport, type WeekRow } from "./reports/CoursesTab";
import { RevenueTab, buildRevenueReport, type RevenueReport } from "./reports/RevenueTab";
import { CoachesTab, buildCoachesReport } from "./reports/CoachesTab";
import {
  Card, CardHeader, EMERALD, GRID, Insight, KpiGrid, MetricDefinitions, MiniStat, NEUTRAL, SKY, axisTick, buttonClass,
  cardClass, heatClass, legendProps, liveAttendedNote, liveRecognisedNote, seriesKpi, tooltipProps, yuan, yuanAxis, type Kpi, type PeriodSeries,
} from "./reports/ReportUi";

type TabId = "overview" | "courses" | "members" | "revenue" | "coaches";

const sampleNote = (ledgerFrom: string) => `会员、卡包、排课、预约、订单与对账为演示数据；${ledgerFrom} 起的销售与退款取自订单管理，今天的消课确认收入取自会员卡包与签到，今天的课程与出勤取自排课与预约管理；更早的营收与出勤、满班、留存趋势为示例数值`;

/** What the course-type and coach filters leave out on each tab, if anything. */
function filterScope(tab: TabId, filter: ReportFilter): string[] {
  const notes: string[] = [];
  const byCoach = filter.coach !== ALL_COACHES;
  const byType = filter.type !== "全部";
  if (tab === "overview" && byCoach) notes.push("收入与续卡率不区分教练，为全店数据");
  if (tab === "overview" && (byCoach || byType)) notes.push("到访会员与需要关注为全店实时数据");
  if (tab === "members" && byCoach) notes.push("会员与留存不区分教练");
  if (tab === "members" && byType) notes.push("课程类型只作用于续卡率与续卡分析");
  if (tab === "revenue" && byCoach) notes.push("营收按订单统计，不区分教练");
  if (tab === "revenue" && byType) notes.push("预收余额卡片与财务待办为全店数据");
  return notes;
}

export function Reports() {
  const { members, packages, sessions, templates, instructors, reservations, orders, reconRecords, addMemberActivity, recordAudit } = useStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabId>("overview");
  const [period, setPeriod] = useState<PeriodPreset>("本月");
  const [compareMode, setCompareMode] = useState<CompareMode>("上一周期");
  const [courseType, setCourseType] = useState<CourseType>("全部");
  const [coach, setCoach] = useState<string>(ALL_COACHES);
  const [subscribed, setSubscribed] = useState(false);
  const [reminded, setReminded] = useState<Record<string, boolean>>({});
  const [firstReminded, setFirstReminded] = useState<Record<string, boolean>>({});

  const now = new Date();
  const today = localDate(now);
  /** Now to the minute: today's group classes count once they have started. */
  const nowStamp = localDateTime(now).slice(0, 16);
  const range = periodRange(period, now);
  const win = reportWindow(range, compareMode, today);
  const coachOptions = [ALL_COACHES, ...instructors.filter((item) => item.status === "启用").map((item) => item.name)];
  // A coach who has since been disabled drops back to all coaches.
  const activeCoach = coachOptions.includes(coach) ? coach : ALL_COACHES;
  const filter: ReportFilter = useMemo(() => ({ type: courseType, coach: activeCoach }), [courseType, activeCoach]);
  const filtered = filter.type !== "全部" || filter.coach !== ALL_COACHES;

  const ledgerFrom = ledgerStart(today);
  // Sales and refunds from ledgerFrom on come from 订单管理, today's 消课 from members' cards and
  // 签到, and today's classes from 排课 and 预约管理, so edits on those pages show here straight away.
  const model = useMemo(() => {
    const recognitionSource = { members, packages, reservations, sessions, templates, orders };
    return createSampleModel({
      templates, sessions, packages, today, orders, ledgerFrom,
      liveFrom: today,
      recognition: (day) => recognitionOn(day, recognitionSource),
      classes: (day) => classesOn(day, nowStamp, { sessions, templates, reservations }),
      coachName: sampleCoachName(instructors),
    });
  }, [templates, sessions, packages, today, nowStamp, orders, ledgerFrom, members, reservations, instructors]);

  const data = useMemo(() => {
    const series: PeriodSeries = {
      now: model.figures(win.current, filter),
      prev: model.figures(win.compare, filter),
      trend: win.trend.map((item) => model.figures(item, filter)),
      short: win.compare.short,
    };
    const anchor = win.current.end;
    const months = monthRanges(12, anchor).map((month) => financeMonth(month, model.figures(month, filter)));
    const weeks: WeekRow[] = weekRanges(8, anchor, win.partial).map((week) => {
      const figures = model.figures(week, filter);
      return { week: week.label, partial: week.partial, attended: figures.attended, absent: figures.absent, cancelled: figures.cancelled };
    });
    const courses = courseRows(series.now, templates);
    const liveSessions = sessionsInFilter(sessions, templates, filter);
    const upcoming = upcomingSessions(liveSessions, templates, today);

    const active = recentlyActiveMembers(members, today);
    const valid = membersWithValidCards(members, packages, today);
    const risk = atRiskMembers(members, packages, today);
    const lowPrivate = lowPrivateBalanceMembers(members);
    const expiring = expiringPassMembers(members, today);
    const awaiting = awaitingFirstClass(members, packages, reservations, today);
    // Cards at what was paid for them, held sessions at their booking's charge.
    const pricing = { orders, reservations };
    const prepaid = prepaidBalance(members, packages, today, pricing);
    const privatePrice = packages.find((item) => item.scope === "private" && item.type === "class_pack")?.price ?? 0;
    const fromOrders = (f: PeriodFigures) => f.salesSource === "orders";
    const renewKpi = seriesKpi(series, "续卡率", (f) => f.renewRate, { format: (value) => `${value}%`, change: "pt", empty: "本期没有到期或用完的卡包" });

    const overviewKpis: Kpi[] = [
      seriesKpi(series, "现金收入", (f) => f.cash, { format: yuan, live: fromOrders }),
      seriesKpi(series, "消课确认收入", (f) => f.recognised, { format: yuan, note: liveRecognisedNote, live: (f) => f.recognisedSource === "live" }),
      seriesKpi(series, "出勤人次", (f) => f.attended, { note: liveAttendedNote, live: (f) => f.classesSource === "live" }),
      seriesKpi(series, "小班课满班率", (f) => f.fill, { format: (value) => `${value}%`, change: "pt", empty: "私教为 1 对 1，不计满班率" }),
      { label: `近 ${AT_RISK_DAYS} 天到访会员`, value: String(active.length), previous: `共 ${members.length} 位会员`, live: true },
      renewKpi,
    ];
    const memberKpis: Kpi[] = [
      { label: "会员总数", value: String(members.length), previous: `${valid.length} 位持有效卡包`, live: true },
      { label: `近 ${AT_RISK_DAYS} 天到访`, value: String(active.length), previous: `占会员 ${members.length ? Math.round((active.length / members.length) * 100) : 0}%`, live: true },
      { label: "流失风险会员", value: `${risk.length} 人`, previous: `超过 ${AT_RISK_DAYS} 天未到访`, live: true },
      { label: "月卡 14 天内到期", value: `${expiring.length} 人`, previous: "可提前续费提醒", live: true },
      { label: "私教余课 ≤ 2 节", value: `${lowPrivate.length} 人`, previous: `续费机会约 ${yuan(lowPrivate.length * privatePrice)}`, live: true },
      renewKpi,
    ];
    return {
      figures: series.now, months, weeks, slots: series.now.slots, active, valid, risk, awaiting, lowPrivate, expiring, prepaid, privatePrice,
      overviewKpis, memberKpis, courses, type: filter.type,
      fillAlert: lowestUpcomingFill(sessions, templates, today), recon: pendingRecon(reconRecords),
      coursesReport: buildCoursesReport({
        series, courses, weeks, upcoming, type: filter.type, now: nowStamp,
        todayStatus: Object.fromEntries(upcoming.filter((row) => row.date === today).flatMap((row) => {
          const session = sessions.find((item) => item.id === row.id);
          return session ? [[row.id, classStatus(session, nowStamp, { templates, reservations })]] : [];
        })),
        reservations: reservationsInFilter(reservations, sessions, templates, filter),
      }),
      revenueReport: buildRevenueReport({
        series, months, prepaid, prepaidMembers: prepaidByMember(members, packages, today, pricing),
        orders, reconRecords, type: filter.type, ledgerFrom,
        todayRecognition: recognitionOn(today, { members, packages, reservations, sessions, templates, orders }),
      }),
      coachesReport: buildCoachesReport({ series, instructors, sessions: liveSessions, upcoming, filter, today }),
    };
    // win is rebuilt every render; its inputs are period, compareMode and today.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, filter, period, compareMode, today, nowStamp, members, packages, sessions, templates, instructors, reservations, orders, reconRecords, ledgerFrom]);

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "overview", label: "经营总览" }, { id: "courses", label: "课程与排课" },
    { id: "members", label: "会员与留存" }, { id: "revenue", label: "营收与财务" },
    { id: "coaches", label: "教练绩效" },
  ];
  const scope = filterScope(tab, filter);

  const remind = (member: RiskMember) => {
    addMemberActivity(member.id, { description: `发送回访提醒（${AT_RISK_DAYS} 天以上未到访）`, actor: "管理员 · 数据报表" });
    setReminded((prev) => ({ ...prev, [member.id]: true }));
  };

  const remindFirstClass = (member: AwaitingMember) => {
    const first = member.firstClass;
    addMemberActivity(member.id, {
      description: first
        ? `发送首课提醒（${first.date.slice(5)} ${first.time} ${first.className}）`
        : `发送首课邀约（已购${member.passName} ${member.daysWaiting} 天未上课）`,
      actor: "管理员 · 数据报表",
    });
    setFirstReminded((prev) => ({ ...prev, [member.id]: true }));
  };

  const clearFilters = () => { setCourseType("全部"); setCoach(ALL_COACHES); };

  const exportReport = () => {
    const riskRows = [
      [`流失风险会员（超过 ${AT_RISK_DAYS} 天未到访）`],
      ["会员", "手机号", "卡包", "最近到访", "未到访天数", "卡包状态"],
      ...data.risk.map((member) => [member.name, member.phone, member.cards.map((card) => card.label).join(" / ") || "暂无有效卡包", member.lastClass, member.daysSince, member.status]),
    ];
    const awaitingRows = [
      ["已购卡未上课（首次签到后起算）"],
      ["会员", "手机号", "卡包", "购卡日期", "已等天数", "首课预约"],
      ...data.awaiting.map((member) => [member.name, member.phone, member.passName, member.purchasedAt, member.daysWaiting, member.firstClass ? `${member.firstClass.date} ${member.firstClass.time} ${member.firstClass.className}` : "未预约"]),
    ];
    const renewalRows = [
      ["续卡分析（示例）"],
      ["卡包", "到期 / 用完", "已续购", "续卡率"],
      ...data.figures.renewals.map((line) => [line.name, line.due, line.renewed, line.due ? `${Math.round((line.renewed / line.due) * 100)}%` : "—"]),
    ];
    const byTab: Record<TabId, { kpis: Kpi[]; rows: Array<Array<string | number>> }> = {
      overview: { kpis: data.overviewKpis, rows: riskRows },
      members: { kpis: data.memberKpis, rows: [...renewalRows, [], ...riskRows, [], ...awaitingRows] },
      courses: { kpis: data.coursesReport.kpis, rows: data.coursesReport.csv },
      revenue: { kpis: data.revenueReport.kpis, rows: data.revenueReport.csv },
      coaches: { kpis: data.coachesReport.kpis, rows: data.coachesReport.csv },
    };
    const { kpis, rows } = byTab[tab];
    const label = tabs.find((item) => item.id === tab)?.label ?? "";
    downloadCsv(`数据报表-${label}-${win.current.start}-${win.current.end}.csv`, [
      ["数据报表", label, win.label, `对比 ${win.compare.label}（${rangeText(win.compare)}）`],
      ["筛选", `课程类型 ${filter.type}`, `教练 ${filter.coach}`, ...scope],
      ["说明", sampleNote(ledgerFrom)],
      [],
      ["指标", "数值", "说明"],
      ...kpis.map((kpi) => [kpi.label, kpi.value, kpi.previous]),
      [],
      ...rows,
    ]);
    recordAudit({ actionType: "导出", objectType: "报表", objectId: `REPORT-${tab}`, description: `导出数据报表「${label}」（${win.current.start} 至 ${win.current.end}），共 ${rows.length} 行明细` });
  };

  return (
    <div className="min-h-full bg-stone-100 p-4 sm:p-5 font-['Inter','PingFang_SC',sans-serif] text-stone-900 lg:p-7">
      <div className="mx-auto max-w-[1600px] space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2"><h1 className="text-2xl font-semibold">数据报表</h1><span className="rounded-full bg-stone-200 px-2.5 py-1 text-[11px] font-medium text-stone-600">示例数据</span></div>
            <p className="mt-1.5 text-sm text-stone-600">{win.label} · 对比 {win.compare.label}（{rangeText(win.compare)}）· 数据更新于 {dataUpdatedStamp(now)}</p>
            <p className="mt-1 text-xs text-stone-500">会员、卡包、排课、预约与订单取自演示数据（标「实时」）；{Number(ledgerFrom.slice(5, 7))} 月 {Number(ledgerFrom.slice(8, 10))} 日起的销售与退款与订单管理一致，今天的消课确认收入取自会员卡包与签到，今天的课程与出勤取自排课与预约管理；更早的营收和出勤、满班、留存趋势为示例数值。</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setSubscribed((value) => !value)} aria-pressed={subscribed} className={buttonClass}>{subscribed ? <Check className="size-4 text-emerald-700" /> : <Mail className="size-4" />}{subscribed ? "已订阅月报" : "订阅月报"}</button>
            <button onClick={exportReport} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700"><Download className="size-4" />导出报表</button>
          </div>
        </header>
        <div className={`${cardClass} p-3`}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap rounded-lg bg-stone-100 p-1" role="group" aria-label="统计周期">{PERIOD_PRESETS.map((item) => <button key={item} onClick={() => setPeriod(item)} aria-pressed={period === item} className={`min-h-11 rounded-md px-3 text-xs font-medium sm:min-h-9 ${period === item ? "bg-white text-stone-900 shadow-sm" : "text-stone-600 hover:text-stone-900"}`}>{item}</button>)}</div>
            <span className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-4 text-sm tabular-nums text-stone-700"><CalendarDays className="size-4 text-stone-500" />{/* The days counted: a running period stops at today, as the heading says. */}{rangeText(win.current)}</span>
            <FilterSelect label="对比" value={compareMode} options={[...COMPARE_MODES]} onChange={(value) => setCompareMode(value as CompareMode)} />
            <FilterSelect label="课程类型" value={courseType} options={COURSE_TYPES} onChange={(value) => setCourseType(value as CourseType)} highlight={courseType !== "全部"} />
            <FilterSelect label="教练" value={activeCoach} options={coachOptions} onChange={setCoach} highlight={activeCoach !== ALL_COACHES} />
          </div>
          {filtered && (
            <div role="status" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-stone-100 pt-3 text-xs text-stone-600">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800"><Filter className="size-3.5" aria-hidden />已筛选：{[filter.type !== "全部" ? filter.type : "", filter.coach !== ALL_COACHES ? `教练 ${filter.coach}` : ""].filter(Boolean).join(" · ")}</span>
              {scope.length > 0 && <span className="text-stone-500">{scope.join("；")}</span>}
              <button onClick={clearFilters} className="ml-auto inline-flex min-h-11 items-center gap-1 font-medium text-emerald-700 hover:text-emerald-900 sm:min-h-8"><X className="size-3.5" aria-hidden />清除筛选</button>
            </div>
          )}
        </div>
        <div className="overflow-x-auto border-b border-stone-200"><div role="tablist" aria-label="报表视图" className="flex min-w-max gap-7">{tabs.map((item) => <button key={item.id} id={`report-tab-${item.id}`} role="tab" aria-selected={tab === item.id} aria-controls="report-panel" onClick={() => setTab(item.id)} className={`-mb-px min-h-11 border-b-2 text-sm font-medium ${tab === item.id ? "border-emerald-700 text-emerald-700" : "border-transparent text-stone-600 hover:text-stone-900"}`}>{item.label}</button>)}</div></div>
        <div id="report-panel" role="tabpanel" aria-labelledby={`report-tab-${tab}`}>
          {tab === "overview" && <OverviewTab data={data} onMembers={() => setTab("members")} onNavigate={navigate} />}
          {tab === "members" && <MembersTab data={data} reminded={reminded} onRemind={remind} firstReminded={firstReminded} onRemindFirst={remindFirstClass} onNavigate={navigate} />}
          {tab === "courses" && <CoursesTab report={data.coursesReport} today={today} onNavigate={navigate} />}
          {tab === "revenue" && <RevenueTab report={data.revenueReport} onNavigate={navigate} />}
          {tab === "coaches" && <CoachesTab report={data.coachesReport} today={today} onNavigate={navigate} />}
        </div>
      </div>
    </div>
  );
}

function FilterSelect({ label, value, options, onChange, highlight = false }: { label: string; value: string; options: string[]; onChange: (value: string) => void; highlight?: boolean }) {
  return (
    <SelectMenu
      aria-label={label}
      prefix={label}
      value={value}
      onValueChange={onChange}
      className={`h-auto min-h-11 gap-2 px-4 font-medium ${highlight ? "border-emerald-600 bg-emerald-50 text-emerald-800 hover:border-emerald-700" : "border-stone-300 text-stone-700 hover:bg-stone-50"}`}
    >
      {options.map((option) => <option key={option} value={option}>{option}</option>)}
    </SelectMenu>
  );
}

type ReportData = {
  figures: PeriodFigures;
  months: FinanceMonth[];
  weeks: WeekRow[];
  slots: PeriodFigures["slots"];
  active: unknown[];
  risk: RiskMember[];
  awaiting: AwaitingMember[];
  lowPrivate: Array<{ name: string }>;
  expiring: Array<{ name: string; expiry?: string }>;
  prepaid: ReturnType<typeof prepaidBalance>;
  privatePrice: number;
  overviewKpis: Kpi[];
  memberKpis: Kpi[];
  courses: ReturnType<typeof courseRows>;
  type: CourseType;
  fillAlert: ReturnType<typeof lowestUpcomingFill>;
  recon: ReturnType<typeof pendingRecon>;
  /** 营收与财务's report: 需要关注 reads its 未对账 orders, so the two always agree. */
  revenueReport: Pick<RevenueReport, "unreconciled">;
};

function incomeInsight(months: FinanceMonth[]): string {
  const cash = months.reduce((sum, month) => sum + month.cash, 0);
  const recognised = months.reduce((sum, month) => sum + month.recognised, 0);
  return cash >= recognised
    ? `近 12 个月现金收入比消课确认收入多 ${yuan(cash - recognised)}，差额沉淀为预收余额。`
    : `近 12 个月消课确认收入比现金收入多 ${yuan(recognised - cash)}，预收余额在消耗，需要关注新卡销售。`;
}

function OverviewTab({ data, onMembers, onNavigate }: { data: ReportData; onMembers: () => void; onNavigate: (path: string, options?: { state?: unknown }) => void }) {
  const totals = data.weeks.reduce((sum, week) => ({ attended: sum.attended + week.attended, absent: sum.absent + week.absent, cancelled: sum.cancelled + week.cancelled }), { attended: 0, absent: 0, cancelled: 0 });
  const attendanceRate = totals.attended + totals.absent ? ((totals.attended / (totals.attended + totals.absent)) * 100).toFixed(1) : "—";
  const cancelRate = totals.attended + totals.absent + totals.cancelled ? ((totals.cancelled / (totals.attended + totals.absent + totals.cancelled)) * 100).toFixed(1) : "—";
  const income = data.months.map((month) => ({ month: month.month, cash: month.cash, recognised: month.recognised }));
  const runningMonth = data.months.find((month) => month.partial);
  const runningWeek = data.weeks.find((week) => week.partial);
  const axis = yuanAxis(Math.max(...income.flatMap((month) => [month.cash, month.recognised])));
  return <div className="space-y-5">
    <KpiGrid kpis={data.overviewKpis} />
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[2fr_1fr]">
      <Card title="收入趋势" subtitle={`近 12 个月 · 单位：元（示例）${runningMonth ? ` · ${runningMonth.month}截至今天` : ""}`}>
        <div className="h-[280px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={income} margin={{ top: 12, right: 42, left: 8, bottom: 0 }}><CartesianGrid stroke={GRID} vertical={false} /><XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} /><YAxis domain={axis.domain} ticks={axis.ticks} tickFormatter={axis.tickFormatter} tick={axisTick} axisLine={false} tickLine={false} width={42} /><Tooltip {...tooltipProps} formatter={(value, name) => [yuan(Number(value)), name]} /><Legend verticalAlign="top" align="left" height={32} iconType="line" {...legendProps} /><Line type="monotone" dataKey="cash" name="现金收入" stroke={EMERALD} strokeWidth={2} dot={false} activeDot={{ r: 4 }} label={(props: EndLabelProps) => <EndLabel {...props} count={income.length} />} /><Line type="monotone" dataKey="recognised" name="消课确认收入" stroke={SKY} strokeWidth={2} dot={false} activeDot={{ r: 4 }} label={(props: EndLabelProps) => <EndLabel {...props} count={income.length} />} /></LineChart></ResponsiveContainer></div>
        <Insight>{incomeInsight(data.months)}</Insight>
      </Card>
      <RevenueComposition data={data} />
    </div>
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <Card title="预约与出勤" subtitle={`最近 8 周（示例）${runningWeek ? ` · ${runningWeek.week} 当周截至今天，今天取自排课与预约管理` : ""}`} action={<div className="flex shrink-0 gap-4 text-xs text-stone-600"><span>出勤率 <b className="tabular-nums text-stone-900">{attendanceRate}%</b></span><span>取消率 <b className="tabular-nums text-stone-900">{cancelRate}%</b></span></div>}><div className="h-[270px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.weeks}><CartesianGrid stroke={GRID} vertical={false} /><XAxis dataKey="week" tick={axisTick} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} width={32} /><Tooltip {...tooltipProps} /><Legend verticalAlign="top" align="left" height={32} {...legendProps} /><Bar dataKey="attended" stackId="a" name="出勤" fill={EMERALD} stroke="#fff" strokeWidth={1} /><Bar dataKey="absent" stackId="a" name="缺席" fill={SKY} stroke="#fff" strokeWidth={1} /><Bar dataKey="cancelled" stackId="a" name="取消" fill={NEUTRAL} stroke="#fff" strokeWidth={1} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
      <Heatmap slots={data.slots} source={data.figures.classesSource} emptyText={data.type === "私教" ? "私教为 1 对 1 预约，不计入时段热力图" : undefined} />
    </div>
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[2fr_1fr]"><CourseTable rows={data.courses} source={data.figures.classesSource} onAll={() => onNavigate("/classes")} /><Alerts data={data} onMembers={onMembers} onNavigate={onNavigate} /></div>
    <MetricDefinitions metrics={OVERVIEW_METRICS} />
  </div>;
}

function MembersTab({ data, reminded, onRemind, firstReminded, onRemindFirst, onNavigate }: {
  data: ReportData;
  reminded: Record<string, boolean>;
  onRemind: (member: RiskMember) => void;
  firstReminded: Record<string, boolean>;
  onRemindFirst: (member: AwaitingMember) => void;
  onNavigate: (path: string, options?: { state?: unknown }) => void;
}) {
  const [riskFilter, setRiskFilter] = useState<"全部" | RiskStatus>("全部");
  return <div className="space-y-5">
    <KpiGrid kpis={data.memberKpis} />
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2"><ConversionFunnel /><VisitDistribution activeCount={data.active.length} /></div>
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[2fr_1fr]"><CohortMatrix /><RenewalAnalysis renewals={data.figures.renewals} /></div>
    <RiskList members={data.risk} filter={riskFilter} onFilter={setRiskFilter} reminded={reminded} onRemind={onRemind} onAll={() => onNavigate("/members")} />
    <AwaitingList members={data.awaiting} reminded={firstReminded} onRemind={onRemindFirst} onAll={() => onNavigate("/members", { state: { filter: "月卡待激活" } })} />
  </div>;
}

function RevenueComposition({ data }: { data: ReportData }) {
  const { sales, gross, orders, refund, channels, salesSource } = data.figures;
  const source = salesSource === "orders" ? "取自订单管理" : salesSource === "mixed" ? "订单管理 + 示例" : "示例";
  const group = sales.filter((item) => item.type === "group").reduce((sum, item) => sum + item.amount, 0);
  const privateAmount = gross - group;
  const groupShare = gross ? Math.round((group / gross) * 100) : 0;
  const max = Math.max(1, ...sales.map((item) => item.amount));
  return <Card title="收入构成" subtitle={`本期按产品 · 已支付订单（${source}）· 共 ${orders} 单，退款 ${yuan(refund)}`}>{gross ? <><div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-stone-100">{group > 0 && <div className="bg-emerald-700" style={{ width: `${groupShare}%` }} />}{privateAmount > 0 && <div className="flex-1 bg-amber-600" />}</div><div className="mt-2 flex justify-between text-xs text-stone-600"><span>小班课 {yuan(group)} · {groupShare}%</span><span>私教 {yuan(privateAmount)} · {100 - groupShare}%</span></div></> : <div className="rounded-lg bg-stone-50 py-6 text-center text-sm text-stone-500">本期当前筛选下暂无已支付订单</div>}<div className="mt-5 space-y-4">{sales.map((item) => <div key={item.name}><div className="mb-1.5 flex justify-between gap-3 text-xs"><span className="truncate text-stone-700">{item.name}</span><span className="shrink-0 tabular-nums text-stone-600">{yuan(item.amount)} · {item.orders} 单</span></div><div className="h-1.5 rounded-full bg-stone-100"><div className={`h-full rounded-full ${item.type === "group" ? "bg-emerald-700" : "bg-amber-600"}`} style={{ width: `${(item.amount / max) * 100}%` }} /></div></div>)}</div>{channels.length > 0 && <div className="mt-5 border-t border-stone-100 pt-4 text-xs text-stone-600">支付渠道：{channels.map((row) => `${row.channel} ${row.share}%`).join(" · ")}</div>}<div className="mt-4 rounded-lg bg-stone-100 p-3 text-xs leading-5 text-stone-600"><b className="text-stone-900">预收余额（未消课）{yuan(data.prepaid.total)}</b> — 私教剩余 {data.prepaid.privateSessions} 节 · 课时包剩余 {data.prepaid.packSessions} 节 · 月卡 / 季卡 {data.prepaid.activePasses} 张{passCardsNote(data.prepaid)}<span className="ml-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">实时</span></div></Card>;
}

const OVERVIEW_METRICS: Array<[string, string]> = [
  ["现金收入", "已支付订单实付 − 退款"], ["消课确认收入", "按卡的实付金额确认（无订单的卡按售价）：月卡/季卡逐日（÷ 有效天数），私教与课时包按签到（÷ 节数）"],
  ["满班率", "小班课出勤人次 ÷ 排课总容量"], ["出勤率", "出勤 ÷（出勤 + 缺席），取消不计入"],
  ["出勤人次", "区间内小班课出勤人次 + 私教消课节数"],
  ["到访会员", `近 ${AT_RISK_DAYS} 天内至少上课 1 次（按最近上课日期，签到后即更新）`], ["流失风险", `有上课记录但超过 ${AT_RISK_DAYS} 天未到访`],
  ["续卡率", "区间内到期/用完的卡包中，14 天内续购的比例"], ["预收余额", "私教与课时包未上课节数（可用 + 预约冻结）× 每节实付价，加上有效月卡/季卡今天之后的天数 × 每天实付价"],
];

type AlertItem = { kind: "预警" | "机会" | "待办"; title: string; detail: string; action: string; onClick: () => void };

function Alerts({ data, onMembers, onNavigate }: { data: ReportData; onMembers: () => void; onNavigate: (path: string, options?: { state?: unknown }) => void }) {
  const validRisk = data.risk.filter((member) => member.status === "卡包有效").length;
  const alerts: AlertItem[] = [];
  if (data.fillAlert) {
    const fill = data.fillAlert;
    alerts.push({ kind: "预警", title: `「${fill.className}」预约率 ${fill.rate}%（${fill.booked}/${fill.capacity}）`, detail: `${fill.date.slice(5)} ${fill.start} · ${fill.instructor} · 未来 7 天最低`, action: "调整排课", onClick: () => onNavigate("/schedule") });
  }
  if (data.risk.length) {
    alerts.push({ kind: "预警", title: `${data.risk.length} 位会员超过 ${AT_RISK_DAYS} 天未到访`, detail: `其中 ${validRisk} 位卡包仍有效`, action: "查看名单", onClick: onMembers });
  }
  if (data.awaiting.length) {
    const unbooked = data.awaiting.filter((member) => !member.firstClass).length;
    alerts.push({ kind: "待办", title: `${data.awaiting.length} 位会员已购卡未上课`, detail: `${unbooked ? `${unbooked} 位未预约首课` : "均已预约首课"} · 最久已等 ${data.awaiting[0].daysWaiting} 天`, action: "查看名单", onClick: onMembers });
  }
  if (data.lowPrivate.length) {
    alerts.push({ kind: "机会", title: `${data.lowPrivate.length} 位私教学员剩余 ≤ 2 节`, detail: `续费机会约 ${yuan(data.lowPrivate.length * data.privatePrice)}`, action: "续费跟进", onClick: () => onNavigate("/members") });
  }
  if (data.expiring.length) {
    const first = data.expiring[0];
    alerts.push({ kind: "机会", title: `${data.expiring.length} 张月卡 14 天内到期`, detail: `最早 ${first.expiry ?? "—"}（${first.name}）`, action: "查看会员", onClick: () => onNavigate("/members") });
  }
  if (data.recon.count) {
    alerts.push({ kind: "待办", title: `${data.recon.count} 笔渠道流水待对账`, detail: `未匹配 ${data.recon.unmatched} · 金额不符 ${data.recon.mismatched} · 合计 ${yuan(data.recon.amount)}`, action: "去对账", onClick: () => onNavigate("/reconciliation") });
  }
  // The other side of 对账, as in 营收与财务's 财务待办: paid orders no payment is matched to yet.
  const unreconciled = data.revenueReport.unreconciled;
  if (unreconciled.count) {
    alerts.push({ kind: "待办", title: `${unreconciled.count} 笔已收款订单未对账`, detail: `${unreconciled.byChannel.map(([channel, count]) => `${channel} ${count}`).join(" · ")} · 合计 ${yuan(unreconciled.amount)}`, action: "去核对", onClick: () => onNavigate("/orders", { state: { recon: "未对账" } }) });
  }
  return <section className={`${cardClass} overflow-hidden`}><CardHeader title="需要关注" subtitle="根据当前会员、排课与对账数据生成" />{alerts.length === 0 ? <div className="px-5 py-10 text-center text-sm text-stone-500">暂无需要关注的事项</div> : <div>{alerts.map((item) => <div key={item.title} className="flex gap-3 border-t border-stone-100 px-5 py-3 first:border-0"><span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${item.kind === "机会" ? "bg-emerald-50 text-emerald-700" : item.kind === "待办" ? "bg-sky-50 text-sky-700" : "bg-rose-50 text-rose-700"}`}>{item.kind === "机会" ? <Sparkles className="size-4" /> : item.kind === "待办" ? <BellRing className="size-4" /> : <AlertTriangle className="size-4" />}</span><div className="min-w-0 flex-1"><div className="flex items-start gap-2"><span className={`mt-px shrink-0 rounded px-1.5 py-0.5 text-[10px] ${item.kind === "机会" ? "bg-emerald-50 text-emerald-700" : item.kind === "待办" ? "bg-sky-50 text-sky-700" : "bg-rose-50 text-rose-700"}`}>{item.kind}</span><span className="text-[13px] font-medium leading-5">{item.title}</span></div><div className="mt-1 text-xs text-stone-500">{item.detail}</div></div><button onClick={item.onClick} className="inline-flex min-h-11 shrink-0 items-center text-xs font-medium text-emerald-700 hover:text-emerald-900">{item.action}</button></div>)}</div>}</section>;
}

function ConversionFunnel() {
  const base = SAMPLE_FUNNEL[0].value;
  return <Card title="新会员转化漏斗" subtitle="近 90 天 · 从注册到形成稳定到访（示例）"><div className="space-y-4">{SAMPLE_FUNNEL.map((item, index) => <div key={item.label} className="grid grid-cols-[110px_1fr_68px] items-center gap-3"><span className="text-xs text-stone-600">{item.label}</span><div className="h-8 rounded-md bg-stone-100"><div className="flex h-full items-center rounded-md bg-emerald-700 px-3 text-xs text-white" style={{ width: `${Math.max(34, (item.value / base) * 100)}%` }}>{item.value} 人</div></div><span className="text-right text-xs tabular-nums text-stone-500">{index ? `${Math.round((item.value / SAMPLE_FUNNEL[index - 1].value) * 100)}%` : "基准"}</span></div>)}</div><Insight>{SAMPLE_FUNNEL[1].value} 位新会员中 3 位来自老会员推荐（{Math.round((3 / SAMPLE_FUNNEL[1].value) * 100)}%）。</Insight></Card>;
}

function VisitDistribution({ activeCount }: { activeCount: number }) {
  const counts = splitByShare(activeCount, SAMPLE_VISIT_SHARES.map((item) => item.share));
  const rows = SAMPLE_VISIT_SHARES.map((item, index) => ({ range: item.range, people: counts[index] }));
  return <Card title="到访频次分布" subtitle={`近 ${AT_RISK_DAYS} 天到访的 ${activeCount} 位会员 · 到访次数（示例分布）`}><div className="h-[250px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={rows} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}><CartesianGrid stroke={GRID} vertical={false} /><XAxis dataKey="range" tick={axisTick} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} width={32} /><Tooltip {...tooltipProps} formatter={(value) => [`${value} 人`, "会员"]} /><Bar dataKey="people" name="会员人数" fill={EMERALD} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div><div className="grid grid-cols-4 text-center text-xs text-stone-500">{rows.map((item) => <span key={item.range}>{activeCount ? Math.round((item.people / activeCount) * 100) : 0}%</span>)}</div></Card>;
}

function CohortMatrix() {
  const now = new Date();
  const months = recentMonthKeys(SAMPLE_COHORTS.length, new Date(now.getFullYear(), now.getMonth() - 1, 1, 12));
  return <Card title="留存矩阵" subtitle="按首次购卡月份 · 后续月份仍有到访（示例）"><div data-scroll-x="a matrix of months" className="overflow-x-auto"><div className="min-w-[620px]"><div className="grid grid-cols-[96px_repeat(6,1fr)] gap-1.5 text-center text-[11px] text-stone-500"><span className="text-left">首购月份</span>{["当月", "第 1 月", "第 2 月", "第 3 月", "第 4 月", "第 5 月"].map((label) => <span key={label}>{label}</span>)}{SAMPLE_COHORTS.flatMap((values, row) => [<span key={`${months[row].key}-m`} className="flex items-center text-left font-medium text-stone-700">{months[row].key}</span>, ...Array.from({ length: 6 }, (_, index) => <div key={`${months[row].key}-${index}`} className={`flex h-10 items-center justify-center rounded-md text-xs font-medium ${values[index] == null ? "bg-stone-50 text-stone-500" : heatClass(values[index])}`}>{values[index] == null ? "" : `${values[index]}%`}</div>)])}</div></div></div></Card>;
}

function RenewalAnalysis({ renewals }: { renewals: PeriodFigures["renewals"] }) {
  return <Card title="续卡分析" subtitle="本期到期或用完的卡包 · 14 天内续购（示例）"><div className="space-y-4">{renewals.map((item) => { const rate = item.due ? Math.round((item.renewed / item.due) * 100) : null; return <div key={item.name}><div className="mb-1.5 flex justify-between text-xs"><span>{item.name}</span><span className="tabular-nums text-stone-500">{rate == null ? "本期无到期" : `${rate}%（${item.renewed}/${item.due}）`}</span></div><div className="h-2 rounded-full bg-stone-100"><div className={`h-full rounded-full ${item.type === "group" ? "bg-emerald-700" : "bg-amber-600"}`} style={{ width: `${rate ?? 0}%` }} /></div></div>; })}</div><div className="mt-6 grid grid-cols-2 gap-3"><MiniStat label="平均续卡间隔" value="3.6 天" /><MiniStat label="升级为更大卡包" value="2 人" /></div></Card>;
}

function RiskList({ members, filter, onFilter, reminded, onRemind, onAll }: { members: RiskMember[]; filter: "全部" | RiskStatus; onFilter: (value: "全部" | RiskStatus) => void; reminded: Record<string, boolean>; onRemind: (member: RiskMember) => void; onAll: () => void }) {
  const visible = members.filter((member) => filter === "全部" || member.status === filter);
  const options: Array<["全部" | RiskStatus, number]> = [
    ["全部", members.length],
    ["卡包有效", members.filter((member) => member.status === "卡包有效").length],
    ["已过期", members.filter((member) => member.status === "已过期").length],
  ];
  // The cells, the same in the table and in the phone cards.
  const cardsOf = (member: (typeof members)[number]) => <><div className="flex flex-wrap gap-1.5">{member.cards.length ? member.cards.map((card) => <span key={card.label} className={`rounded-full px-2 py-1 text-xs ${card.kind === "private" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{card.label}</span>) : <span className="text-xs text-stone-500">暂无有效卡包</span>}</div></>;
  const lastOf = (member: (typeof members)[number]) => <>{member.lastClass}<div className="text-xs text-stone-500">{member.daysSince} 天前</div></>;
  const statusOf = (member: (typeof members)[number]) => <><span className={member.status === "已过期" ? "inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-1 text-xs text-rose-700" : "inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-1 text-xs text-sky-700"}>{member.status === "已过期" ? <AlertTriangle className="size-3" /> : <RefreshCw className="size-3" />}{member.status}</span></>;
  const actionOf = (member: (typeof members)[number]) => <>{reminded[member.id] ? <span className="inline-flex min-h-11 items-center gap-1 text-xs text-emerald-700 sm:min-h-9"><Check className="size-3.5" />已提醒</span> : <button onClick={() => onRemind(member)} className="min-h-11 rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-700 hover:bg-stone-50 sm:min-h-9">提醒</button>}</>;

  return <section className={`${cardClass} overflow-hidden`}><div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4"><div><h3 className="text-base font-semibold">流失风险会员</h3><p className="mt-1 text-[12.5px] text-stone-500">有上课记录但超过 {AT_RISK_DAYS} 天未到访 · 按未到访天数排序</p></div><div className="flex rounded-lg bg-stone-100 p-1" role="group" aria-label="卡包状态筛选">{options.map(([label, count]) => <button key={label} onClick={() => onFilter(label)} aria-pressed={filter === label} className={`min-h-11 rounded-md px-3 text-xs sm:min-h-9 ${filter === label ? "bg-white font-medium text-stone-900 shadow-sm" : "text-stone-600"}`}>{label} {count}</button>)}</div></div><div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[760px] text-sm"><thead className="bg-stone-50 text-left text-[11px] uppercase tracking-wider text-stone-500"><tr><th className="px-5 py-3 font-medium">会员</th><th className="px-4 font-medium">卡包</th><th className="px-4 font-medium">最近到访</th><th className="px-4 font-medium">卡包状态</th><th className="px-5 text-right font-medium">操作</th></tr></thead><tbody>{visible.length === 0 ? <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-stone-500">暂无符合条件的会员</td></tr> : visible.map((member) => <tr key={member.id} className="border-t border-stone-100"><td className="px-5 py-3"><div className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-full bg-stone-100 text-sm text-stone-600">{member.name[0]}</span><div><div className="font-medium">{member.name}</div><div className="text-xs text-stone-500">{member.phone}</div></div></div></td><td className="px-4">{cardsOf(member)}</td><td className="px-4 tabular-nums text-stone-600">{lastOf(member)}</td><td className="px-4">{statusOf(member)}</td><td className="px-5 text-right">{actionOf(member)}</td></tr>)}</tbody></table></div><ul aria-label="流失风险会员" className="divide-y divide-stone-100 md:hidden">{visible.length === 0 ? <li className="px-5 py-10 text-center text-sm text-stone-500">暂无符合条件的会员</li> : visible.map((member) => <li key={member.id} className="px-5 py-3">
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="font-medium">{member.name}</div><div className="text-xs text-stone-500">{member.phone}</div></div><div className="shrink-0">{statusOf(member)}</div></div>
      <div className="mt-2">{cardsOf(member)}</div>
      <div className="mt-2 flex items-center justify-between gap-3"><div className="text-xs tabular-nums text-stone-600">最近到访 {lastOf(member)}</div><div className="shrink-0">{actionOf(member)}</div></div>
    </li>)}</ul><div className="flex items-center justify-between border-t border-stone-100 px-5 py-3 text-xs text-stone-500"><span>显示 {visible.length} / {members.length} 人</span><button onClick={onAll} className="min-h-11 text-xs font-medium text-emerald-700 hover:text-emerald-900">在会员页查看全部 <ArrowRight className="inline size-3" /></button></div></section>;
}

/** Past this many days without a first class, the wait is shown as overdue. */
type FirstClassFilter = "全部" | "未预约" | "已预约";

function AwaitingList({ members, reminded, onRemind, onAll }: { members: AwaitingMember[]; reminded: Record<string, boolean>; onRemind: (member: AwaitingMember) => void; onAll: () => void }) {
  const [filter, setFilter] = useState<FirstClassFilter>("全部");
  const visible = members.filter((member) => filter === "全部" || (filter === "已预约") === Boolean(member.firstClass));
  const options: Array<[FirstClassFilter, number]> = [
    ["全部", members.length],
    ["未预约", members.filter((member) => !member.firstClass).length],
    ["已预约", members.filter((member) => member.firstClass).length],
  ];
  const held = members.reduce((sum, member) => sum + member.price, 0);
  // The cells, the same in the table and in the phone cards.
  const passOf = (member: (typeof members)[number]) => <><span className="rounded-full bg-amber-50 px-2 py-1 text-xs text-amber-700">{member.passName} · 待激活</span><div className="mt-1 text-xs text-stone-500">预收 {yuan(member.price)}</div></>;
  const boughtOf = (member: (typeof members)[number]) => <>{member.purchasedAt}<div className={`text-xs ${member.daysWaiting >= FIRST_CLASS_NUDGE_DAYS ? "font-medium text-amber-700" : "text-stone-500"}`}>{member.daysWaiting ? `已等 ${member.daysWaiting} 天` : "今天购买"}</div></>;
  const firstClassOf = (member: (typeof members)[number]) => <>{member.firstClass
            ? <><span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700"><CalendarDays className="size-3" />已预约</span><div className="mt-1 text-xs tabular-nums text-stone-600">{firstClassWhen(member.firstClass)} · {member.firstClass.className}</div></>
            : <span className="rounded-full bg-stone-100 px-2 py-1 text-xs text-stone-600">未预约</span>}</>;
  const actionOf = (member: (typeof members)[number]) => <>{reminded[member.id]
            ? <span className="inline-flex min-h-11 items-center gap-1 text-xs text-emerald-700 sm:min-h-9"><Check className="size-3.5" />已提醒</span>
            : <button onClick={() => onRemind(member)} className="min-h-11 rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-700 hover:bg-stone-50 sm:min-h-9">{member.firstClass ? "提醒上课" : "邀约首课"}</button>}</>;

  return <section className={`${cardClass} overflow-hidden`}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
      <div><h3 className="text-base font-semibold">已购卡未上课</h3><p className="mt-1 text-[12.5px] text-stone-500">月卡/季卡已付款、还没上第一节课 · 首次签到后起算 · 按已等天数排序</p></div>
      <div className="flex rounded-lg bg-stone-100 p-1" role="group" aria-label="首课预约筛选">{options.map(([label, count]) => <button key={label} onClick={() => setFilter(label)} aria-pressed={filter === label} className={`min-h-11 rounded-md px-3 text-xs sm:min-h-9 ${filter === label ? "bg-white font-medium text-stone-900 shadow-sm" : "text-stone-600"}`}>{label} {count}</button>)}</div>
    </div>
    <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[760px] text-sm">
      <thead className="bg-stone-50 text-left text-[11px] uppercase tracking-wider text-stone-500"><tr><th className="px-5 py-3 font-medium">会员</th><th className="px-4 font-medium">卡包</th><th className="px-4 font-medium">购卡日期</th><th className="px-4 font-medium">首课预约</th><th className="px-5 text-right font-medium">操作</th></tr></thead>
      <tbody>{visible.length === 0
        ? <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-stone-500">{members.length ? "暂无符合条件的会员" : "所有已购卡会员都已开始上课"}</td></tr>
        : visible.map((member) => <tr key={member.id} className="border-t border-stone-100">
          <td className="px-5 py-3"><div className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-full bg-stone-100 text-sm text-stone-600">{member.name[0]}</span><div><div className="font-medium">{member.name}</div><div className="text-xs text-stone-500">{member.phone}</div></div></div></td>
          <td className="px-4">{passOf(member)}</td>
          <td className="px-4 tabular-nums text-stone-600">{boughtOf(member)}</td>
          <td className="px-4">{firstClassOf(member)}</td>
          <td className="px-5 text-right">{actionOf(member)}</td>
        </tr>)}</tbody>
    </table></div>
    <ul aria-label="已购卡未上课" className="divide-y divide-stone-100 md:hidden">{visible.length === 0 ? <li className="px-5 py-10 text-center text-sm text-stone-500">{members.length ? "暂无符合条件的会员" : "所有已购卡会员都已开始上课"}</li> : visible.map((member) => <li key={member.id} className="px-5 py-3">
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="font-medium">{member.name}</div><div className="text-xs text-stone-500">{member.phone}</div></div><div className="shrink-0 text-right">{passOf(member)}</div></div>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3 text-xs"><div className="tabular-nums text-stone-600">购卡 {boughtOf(member)}</div><div>{firstClassOf(member)}</div></div>
      <div className="mt-2 flex justify-end">{actionOf(member)}</div>
    </li>)}</ul>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-5 py-3 text-xs text-stone-500"><span>显示 {visible.length} / {members.length} 人 · 预收 {yuan(held)} 待开课</span><button onClick={onAll} className="min-h-11 text-xs font-medium text-emerald-700 hover:text-emerald-900">在会员页查看全部 <ArrowRight className="inline size-3" /></button></div>
  </section>;
}

type EndLabelProps = { x?: number; y?: number; index?: number; value?: number };
function EndLabel(props: EndLabelProps & { count: number }) { if (props.index !== props.count - 1) return <g />; return <text x={(props.x ?? 0) + 7} y={(props.y ?? 0) + 4} fill="#57534E" fontSize={10}>{((props.value ?? 0) / 10000).toFixed(2)}万</text>; }