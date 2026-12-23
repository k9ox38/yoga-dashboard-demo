import { AlertTriangle, CalendarClock, EyeOff, Sparkles } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Reservation } from "../data";
import { addDays, localDateTime } from "../../lib/dates";
import { lowFillClasses, lowFillRule, upcomingGroupLoad, type UpcomingSession } from "../../lib/reportMetrics";
import type { ClassStatus } from "../../lib/liveClasses";
import {
  cancelRate, noShowRate, scheduleSuggestions, weekTotals, type CourseRow, type CourseType, type PeriodFigures, type SlotRow, type Suggestion,
  type WeekTotals,
} from "../../lib/reportSamples";
import { CourseTable, Heatmap } from "./CourseViews";
import {
  Card, CardHeader, Insight, KpiGrid, LinkButton, LiveBadge, Meter, MetricDefinitions, SKY, STONE, GRID, TypeTag,
  axisTick, cardClass, dayLabel, legendProps, liveSessionsNote, seriesKpi, tooltipProps, type Kpi, type PeriodSeries,
} from "./ReportUi";

export type WeekRow = WeekTotals & { week: string; partial: boolean };

export type CoursesReport = {
  kpis: Kpi[];
  slots: SlotRow[];
  courses: CourseRow[];
  upcoming: UpcomingSession[];
  suggestions: Suggestion[];
  weeks: Array<{ week: string; cancel: number; noShow: number }>;
  /** Label of the last week when it is still running. */
  runningWeek: string | null;
  recent: { cancel: number; noShow: number };
  previous: { cancel: number; noShow: number };
  absences: Reservation[];
  /** Today's classes as the reports count them, by session id. */
  todayStatus: Record<string, ClassStatus>;
  /** Whether the period's classes include today's live ones. */
  classesSource: PeriodFigures["classesSource"];
  type: CourseType;
  csv: Array<Array<string | number>>;
};

export function buildCoursesReport(input: {
  series: PeriodSeries;
  courses: CourseRow[];
  weeks: WeekRow[];
  /** Classes in the next 7 days, within the filter. */
  upcoming: UpcomingSession[];
  /** Reservations within the filter. */
  reservations: Reservation[];
  /** Today's classes as the reports count them, by session id. */
  todayStatus: Record<string, ClassStatus>;
  type: CourseType;
  /** "YYYY-MM-DD HH:MM": classes that have started get no 排课建议. */
  now: string;
}): CoursesReport {
  const { series, courses, weeks, upcoming, reservations, todayStatus, type, now } = input;
  const recentWeeks = weekTotals(weeks.slice(-4));
  const previousWeeks = weekTotals(weeks.slice(-8, -4));
  const load = upcomingGroupLoad(upcoming);
  const rate = (value: number) => `${one(value)}%`;

  const kpis: Kpi[] = [
    seriesKpi(series, "授课节数", (f) => f.sessions, { note: liveSessionsNote, live: (f) => f.classesSource === "live" }),
    seriesKpi(series, "小班课满班率", (f) => f.fill, { format: (value) => `${value}%`, change: "pt", empty: "私教为 1 对 1，不计满班率" }),
    seriesKpi(series, "出勤率", (f) => f.attendanceRate, { format: rate, change: "pt" }),
    seriesKpi(series, "取消率", (f) => f.cancelRate, { format: rate, change: "pt", higherIsGood: false }),
    seriesKpi(series, "私教课时", (f) => (type === "小班课" ? null : f.privateSessions), { format: (value) => `${value} 节`, empty: "当前筛选为小班课" }),
    load.classes
      ? { label: "未来 7 天预约率", value: `${load.rate}%`, previous: `${load.classes} 节小班课 · 已约 ${load.booked}/${load.capacity}`, live: true }
      : { label: "未来 7 天预约率", value: "—", previous: "未来 7 天没有公开的小班课", live: true },
  ];

  const absences = reservations
    .filter((reservation) => reservation.status === "已取消" || reservation.status === "未到")
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));

  const csv: Array<Array<string | number>> = [
    ["课程表现（示例，今天取自排课与预约管理）"],
    ["课程", "类型", "教练 · 时段", "节数", "出勤人次", "满班率", "出勤率"],
    ...courses.map((row) => [row.name, row.type, row.meta, row.sessions, row.attended, row.fill == null ? "—" : `${row.fill}%`, row.attendance == null ? "—" : `${one(row.attendance)}%`]),
    [],
    ["未来 7 天排课（实时）"],
    ["日期", "时间", "课程", "教练", "教室", "已约", "容量", "预约率", "是否公开"],
    ...upcoming.map((row) => [row.date, `${row.start}–${row.end}`, row.className, row.instructor, row.room, row.booked, row.format === "私教" ? "1 对 1" : row.capacity, row.rate == null ? "—" : `${row.rate}%`, row.isVisible ? "公开" : "未公开"]),
  ];

  const last = weeks[weeks.length - 1];
  return {
    kpis,
    slots: series.now.slots,
    courses,
    upcoming,
    suggestions: scheduleSuggestions(series.now.slots, upcoming, now),
    weeks: weeks.map((week) => ({ week: week.week, cancel: cancelRate(week), noShow: noShowRate(week) })),
    runningWeek: last?.partial ? last.week : null,
    recent: { cancel: cancelRate(recentWeeks), noShow: noShowRate(recentWeeks) },
    previous: { cancel: cancelRate(previousWeeks), noShow: noShowRate(previousWeeks) },
    absences,
    todayStatus,
    classesSource: series.now.classesSource,
    type,
    csv,
  };
}

/** Rates always show one decimal, so 8% reads 8.0% next to 8.5%. */
const one = (value: number) => value.toFixed(1);

export const COURSE_METRICS: Array<[string, string]> = [
  ["授课节数", "区间内小班课开课节数 + 私教消课节数；今天的小班课开课后计入，私教签到后计入"],
  ["满班率", "小班课出勤人次 ÷ 排课总容量"],
  ["出勤率", "出勤 ÷（出勤 + 缺席），取消不计入；今天的课程按预约管理的签到计出勤，待签到的暂不计入"],
  ["取消率", "取消 ÷（出勤 + 缺席 + 取消）"],
  ["缺席率", "缺席 ÷（出勤 + 缺席），即预约后未到"],
  ["未来 7 天预约率", "今天起 7 天内公开小班课的已约人数 ÷ 容量"],
  ["偏低", "尚未开课的公开小班课，预约率低于未来 7 天预约率的 3/4（且低于 60%）"],
];

export function CoursesTab({ report, today, onNavigate }: { report: CoursesReport; today: string; onNavigate: (path: string, options?: { state?: unknown }) => void }) {
  return (
    <div className="space-y-5">
      <KpiGrid kpis={report.kpis} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[2fr_1fr]">
        <UpcomingSchedule rows={report.upcoming} todayStatus={report.todayStatus} today={today} onSchedule={() => onNavigate("/schedule")} onOpenBookings={(sessionId) => onNavigate("/reservations", { state: { sessionId } })} />
        <Suggestions items={report.suggestions} onSchedule={() => onNavigate("/schedule")} />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Heatmap slots={report.slots} source={report.classesSource} emptyText={report.type === "私教" ? "私教为 1 对 1 预约，不计入时段热力图" : undefined} />
        <CancellationTrend report={report} />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[2fr_1fr]">
        <CourseTable rows={report.courses} source={report.classesSource} onAll={() => onNavigate("/classes")} detailed />
        <Absences rows={report.absences} onAll={() => onNavigate("/reservations")} />
      </div>
      <MetricDefinitions metrics={COURSE_METRICS} />
    </div>
  );
}

function UpcomingSchedule({ rows, todayStatus, today, onSchedule, onOpenBookings }: { rows: UpcomingSession[]; todayStatus: Record<string, ClassStatus>; today: string; onSchedule: () => void; onOpenBookings: (sessionId: string) => void }) {
  const tomorrow = addDays(today, 1);
  const days = [...new Set(rows.map((row) => row.date))];
  // 偏低 is measured against the week, so it points at the classes that stand out.
  const low = lowFillClasses(rows, localDateTime());
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="未来 7 天排课" subtitle="按日期 · 预约人数取自排课 · 今天的课程按签到计入出勤" badge={<LiveBadge />} action={{ label: "去排课", onClick: onSchedule }} />
      {rows.length === 0 ? <div className="px-5 py-10 text-center text-sm text-stone-500">未来 7 天暂无排课</div> : days.map((day) => {
        const own = rows.filter((row) => row.date === day);
        const load = upcomingGroupLoad(own);
        return (
          <div key={day} className="border-t border-stone-100 first:border-0">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-stone-50 px-5 py-2 text-xs">
              <span className="font-medium text-stone-700">{dayLabel(day, today, tomorrow)}</span>
              <span className="tabular-nums text-stone-500">{own.length} 节{load.classes ? ` · 小班已约 ${load.booked}/${load.capacity}` : ""}</span>
            </div>
            {own.map((row) => <UpcomingRow key={row.id} row={row} status={todayStatus[row.id]} low={low.ids.has(row.id)} onOpenBookings={() => onOpenBookings(row.id)} />)}
          </div>
        );
      })}
      {rows.some((row) => row.format === "团课") && <div className="border-t border-stone-100 px-5 py-3 text-xs text-stone-500">偏低：尚未开课、预约率{lowFillRule(low)}</div>}
    </section>
  );
}

/** Under a class today: how the reports count it so far. */
function statusText(status: ClassStatus): { text: string; counted: boolean } {
  if (status.kind === "private") {
    if (status.status === "已签到") return { text: "已签到 · 计 1 节", counted: true };
    if (status.status === "已确认") return { text: "待签到", counted: false };
    if (status.status === "未到") return { text: "未到 · 计缺席", counted: true };
    if (status.status === "已取消") return { text: "已取消", counted: true };
    return { text: "暂无预约", counted: false };
  }
  if (!status.started) return { text: "待开课 · 签到后计入出勤", counted: false };
  const extra = [status.waiting ? `待签到 ${status.waiting}` : "", status.absent ? `未到 ${status.absent}` : "", status.cancelled ? `取消 ${status.cancelled}` : ""].filter(Boolean).join(" · ");
  return { text: `已开课 · 出勤 ${status.attended}${extra ? ` · ${extra}` : ""}`, counted: true };
}

function UpcomingRow({ row, status, low, onOpenBookings }: { row: UpcomingSession; status?: ClassStatus; low: boolean; onOpenBookings: () => void }) {
  const isPrivate = row.format === "私教";
  const today = status ? statusText(status) : null;
  // Once a class has started, its line opens it in 预约管理 (签到, 全部签到, 其余标记缺席), as on 概览 and 排课.
  const linkable = !!status?.started && (status.kind === "group" || (status.status != null && status.status !== "已取消"));
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-t border-stone-100 px-5 py-3 first:border-0 sm:grid-cols-[72px_minmax(0,1fr)_200px]">
      <div className="text-sm tabular-nums text-stone-700">{row.start}<div className="text-xs text-stone-500">{row.end}</div></div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><span className="font-medium text-stone-900">{row.className}</span><TypeTag type={isPrivate ? "私教" : "小班"} />{!row.isVisible && <span className="inline-flex items-center gap-1 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600"><EyeOff className="size-3" aria-hidden />未公开</span>}</div>
        <div className="mt-0.5 truncate text-xs text-stone-500">{row.instructor} · {row.room}</div>
        {today && (linkable
          ? <button type="button" onClick={onOpenBookings} aria-label={`在预约管理中查看「${row.className}」的签到`} className={`mt-0.5 block text-left text-xs underline-offset-2 hover:underline ${(status?.kind === "group" && status.waiting) || (status?.kind === "private" && status.status === "已确认") ? "font-medium text-amber-700" : today.counted ? "text-emerald-700" : "text-stone-500"}`}>{today.text} ›</button>
          : <div className={`mt-0.5 text-xs ${today.counted ? "text-emerald-700" : "text-stone-500"}`}>{today.text}</div>)}
      </div>
      <div className="col-start-2 flex items-center gap-2 sm:col-start-3">
        {isPrivate
          ? <span className="text-xs text-stone-600">1 对 1 · {row.booked > 0 ? "已预约" : "待预约"}</span>
          : <>
              <Meter value={row.rate ?? 0} tone={row.full ? "emerald" : low ? "rose" : "emerald"} />
              <span className="w-12 text-right text-xs tabular-nums text-stone-700">{row.booked}/{row.capacity}</span>
              {row.full ? <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">已满</span> : low ? <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-700">偏低</span> : <span className="w-[30px]" />}
            </>}
      </div>
    </div>
  );
}

function Suggestions({ items, onSchedule }: { items: Suggestion[]; onSchedule: () => void }) {
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="排课建议" subtitle="根据未来 7 天预约与各时段满班率生成" />
      {items.length === 0 ? <div className="px-5 py-10 text-center text-sm text-stone-500">暂无排课建议</div> : items.map((item) => (
        <div key={item.title} className="flex gap-3 border-t border-stone-100 px-5 py-3 first:border-0">
          <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${item.kind === "机会" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{item.kind === "机会" ? <Sparkles className="size-4" aria-hidden /> : <AlertTriangle className="size-4" aria-hidden />}</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2"><span className={`mt-px shrink-0 rounded px-1.5 py-0.5 text-[10px] ${item.kind === "机会" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{item.kind}</span><span className="text-[13px] font-medium leading-5">{item.title}</span></div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-500"><span>{item.detail}</span>{item.live ? <LiveBadge /> : <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">示例</span>}</div>
          </div>
          <button onClick={onSchedule} className="inline-flex min-h-11 shrink-0 items-center text-xs font-medium text-emerald-700 hover:text-emerald-900"><CalendarClock className="mr-1 size-3.5" aria-hidden />调整</button>
        </div>
      ))}
    </section>
  );
}

function CancellationTrend({ report }: { report: CoursesReport }) {
  const cancelDiff = Math.round((report.recent.cancel - report.previous.cancel) * 10) / 10;
  const max = Math.max(12, ...report.weeks.map((week) => Math.ceil(week.cancel)));
  return (
    <Card
      title="取消与缺席"
      subtitle={`最近 8 周 · 每周取消率与缺席率（示例）${report.runningWeek ? ` · ${report.runningWeek} 当周截至今天，今天取自预约管理` : ""}`}
      action={<div className="flex shrink-0 gap-4 text-xs text-stone-600"><span>近 4 周取消率 <b className="tabular-nums text-stone-900">{one(report.recent.cancel)}%</b></span><span>缺席率 <b className="tabular-nums text-stone-900">{one(report.recent.noShow)}%</b></span></div>}
    >
      <div className="h-[270px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={report.weeks} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="week" tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis domain={[0, max]} tickFormatter={(value) => `${value}%`} tick={axisTick} axisLine={false} tickLine={false} width={40} />
            <Tooltip {...tooltipProps} formatter={(value, name) => [`${value}%`, name]} />
            <Legend verticalAlign="top" align="left" height={32} iconType="line" {...legendProps} />
            <Line type="monotone" dataKey="cancel" name="取消率" stroke={STONE} strokeWidth={2} dot={{ r: 2.5 }} activeDot={{ r: 4 }} />
            <Line type="monotone" dataKey="noShow" name="缺席率" stroke={SKY} strokeWidth={2} dot={{ r: 2.5 }} activeDot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <Insight>近 4 周取消率 {one(report.recent.cancel)}%，较前 4 周{cancelDiff <= 0 ? "下降" : "上升"} {Math.abs(cancelDiff)}pt；缺席率 {one(report.recent.noShow)}%（前 4 周 {one(report.previous.noShow)}%）。</Insight>
    </Card>
  );
}

function Absences({ rows, onAll }: { rows: Reservation[]; onAll: () => void }) {
  const visible = rows.slice(0, 6);
  return (
    <section className={`${cardClass} flex flex-col overflow-hidden`}>
      <CardHeader title="取消与未到" subtitle="预约管理中状态为已取消、未到的预约" badge={<LiveBadge />} />
      <div className="flex-1">
        {visible.length === 0 ? <div className="px-5 py-10 text-center text-sm text-stone-500">暂无取消或未到的预约</div> : visible.map((row) => (
          <div key={row.id} className="flex items-center gap-3 border-t border-stone-100 px-5 py-3 first:border-0">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-stone-100 text-sm text-stone-600">{row.member[0]}</span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-stone-900">{row.member}</div>
              <div className="truncate text-xs tabular-nums text-stone-500">{row.className} · {row.date.slice(5)} {row.time}</div>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-1 text-xs ${row.status === "未到" ? "bg-rose-50 text-rose-700" : "bg-stone-100 text-stone-600"}`}>{row.status}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-stone-100 px-5 py-2 text-xs text-stone-500">
        <span>显示 {visible.length} / {rows.length} 条</span>
        <LinkButton onClick={onAll}>在预约管理查看</LinkButton>
      </div>
    </section>
  );
}
