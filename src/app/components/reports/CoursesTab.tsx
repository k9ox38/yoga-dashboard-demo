import { AlertTriangle, CalendarClock, EyeOff, Sparkles } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ClassSession, ClassTemplate, Reservation } from "../data";
import { addDays } from "../../lib/dates";
import { upcomingGroupLoad, upcomingSessions, type UpcomingSession } from "../../lib/reportMetrics";
import {
  SAMPLE_FILL_MONTHS, SAMPLE_FILL_PREVIOUS, SAMPLE_PRIVATE_MONTHS, SAMPLE_PRIVATE_PREVIOUS, SAMPLE_PRIVATE_SESSIONS,
  SAMPLE_SESSIONS_MONTHS, SAMPLE_SESSIONS_PREVIOUS, attendanceRate, cancelRate, groupFill, noShowRate, periodSessions,
  scheduleSuggestions, weekTotals, type CourseRow, type SlotRow, type Suggestion, type WeekTotals,
} from "../../lib/reportSamples";
import { CourseTable, Heatmap } from "./CourseViews";
import {
  Card, CardHeader, Insight, KpiGrid, LinkButton, LiveBadge, Meter, MetricDefinitions, SKY, STONE, GRID, TypeTag,
  axisTick, cardClass, dayLabel, legendProps, pctChange, ptChange, tooltipProps, type Kpi,
} from "./ReportUi";

export type CoursesReport = {
  kpis: Kpi[];
  slots: SlotRow[];
  courses: CourseRow[];
  upcoming: UpcomingSession[];
  suggestions: Suggestion[];
  weeks: Array<{ week: string; cancel: number; noShow: number }>;
  recent: { cancel: number; noShow: number };
  previous: { cancel: number; noShow: number };
  absences: Reservation[];
  csv: Array<Array<string | number>>;
};

export function buildCoursesReport(input: {
  slots: SlotRow[];
  courses: CourseRow[];
  weeks: Array<WeekTotals & { week: string }>;
  sessions: ClassSession[];
  templates: ClassTemplate[];
  reservations: Reservation[];
  today: string;
}): CoursesReport {
  const { slots, courses, weeks, sessions, templates, reservations, today } = input;
  const total = periodSessions(slots);
  const fill = groupFill(slots);
  const recentWeeks = weekTotals(weeks.slice(-4));
  const previousWeeks = weekTotals(weeks.slice(-8, -4));
  const recent = { attendance: attendanceRate(recentWeeks), cancel: cancelRate(recentWeeks), noShow: noShowRate(recentWeeks) };
  const previous = { attendance: attendanceRate(previousWeeks), cancel: cancelRate(previousWeeks), noShow: noShowRate(previousWeeks) };
  const upcoming = upcomingSessions(sessions, templates, today);
  const load = upcomingGroupLoad(upcoming);

  const kpis: Kpi[] = [
    { label: "授课节数", value: String(total.total), previous: `上期 ${SAMPLE_SESSIONS_PREVIOUS}`, change: pctChange(total.total, SAMPLE_SESSIONS_PREVIOUS), values: [...SAMPLE_SESSIONS_MONTHS, SAMPLE_SESSIONS_PREVIOUS, total.total] },
    { label: "小班课满班率", value: `${fill}%`, previous: `上期 ${SAMPLE_FILL_PREVIOUS}%`, change: ptChange(fill, SAMPLE_FILL_PREVIOUS), values: [...SAMPLE_FILL_MONTHS, SAMPLE_FILL_PREVIOUS, fill] },
    { label: "出勤率", value: `${one(recent.attendance)}%`, previous: `前 4 周 ${one(previous.attendance)}%`, change: ptChange(recent.attendance, previous.attendance), values: weeks.map((week) => attendanceRate(week)) },
    { label: "取消率", value: `${one(recent.cancel)}%`, previous: `前 4 周 ${one(previous.cancel)}%`, change: ptChange(recent.cancel, previous.cancel, false), values: weeks.map((week) => cancelRate(week)) },
    { label: "私教课时", value: `${SAMPLE_PRIVATE_SESSIONS} 节`, previous: `上期 ${SAMPLE_PRIVATE_PREVIOUS} 节`, change: pctChange(SAMPLE_PRIVATE_SESSIONS, SAMPLE_PRIVATE_PREVIOUS), values: [...SAMPLE_PRIVATE_MONTHS, SAMPLE_PRIVATE_PREVIOUS, SAMPLE_PRIVATE_SESSIONS] },
    { label: "未来 7 天预约率", value: `${load.rate}%`, previous: `${load.classes} 节小班课 · 已约 ${load.booked}/${load.capacity}`, live: true },
  ];

  const absences = reservations
    .filter((reservation) => reservation.status === "已取消" || reservation.status === "未到")
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));

  const csv: Array<Array<string | number>> = [
    ["课程表现（示例）"],
    ["课程", "类型", "教练 · 时段", "节数", "出勤人次", "满班率", "出勤率"],
    ...courses.map((row) => [row.name, row.type, row.meta, row.sessions, row.attended, row.fill == null ? "—" : `${row.fill}%`, `${row.attendance}%`]),
    [],
    ["未来 7 天排课（实时）"],
    ["日期", "时间", "课程", "教练", "教室", "已约", "容量", "预约率", "是否公开"],
    ...upcoming.map((row) => [row.date, `${row.start}–${row.end}`, row.className, row.instructor, row.room, row.booked, row.format === "私教" ? "1 对 1" : row.capacity, row.rate == null ? "—" : `${row.rate}%`, row.isVisible ? "公开" : "未公开"]),
  ];

  return {
    kpis,
    slots,
    courses,
    upcoming,
    suggestions: scheduleSuggestions(slots, upcoming),
    weeks: weeks.map((week) => ({ week: week.week, cancel: cancelRate(week), noShow: noShowRate(week) })),
    recent: { cancel: recent.cancel, noShow: recent.noShow },
    previous: { cancel: previous.cancel, noShow: previous.noShow },
    absences,
    csv,
  };
}

/** Rates always show one decimal, so 8% reads 8.0% next to 8.5%. */
const one = (value: number) => value.toFixed(1);

export const COURSE_METRICS: Array<[string, string]> = [
  ["授课节数", "区间内小班课开课节数 + 私教消课节数"],
  ["满班率", "小班课出勤人次 ÷ 排课总容量"],
  ["出勤率", "出勤 ÷（出勤 + 缺席），取消不计入"],
  ["取消率", "取消 ÷（出勤 + 缺席 + 取消）"],
  ["缺席率", "缺席 ÷（出勤 + 缺席），即预约后未到"],
  ["未来 7 天预约率", "今天起 7 天内公开小班课的已约人数 ÷ 容量"],
];

export function CoursesTab({ report, today, onNavigate }: { report: CoursesReport; today: string; onNavigate: (path: string) => void }) {
  return (
    <div className="space-y-5">
      <KpiGrid kpis={report.kpis} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[2fr_1fr]">
        <UpcomingSchedule rows={report.upcoming} today={today} onSchedule={() => onNavigate("/schedule")} />
        <Suggestions items={report.suggestions} onSchedule={() => onNavigate("/schedule")} />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Heatmap slots={report.slots} />
        <CancellationTrend report={report} />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[2fr_1fr]">
        <CourseTable rows={report.courses} onAll={() => onNavigate("/classes")} detailed />
        <Absences rows={report.absences} onAll={() => onNavigate("/reservations")} />
      </div>
      <MetricDefinitions metrics={COURSE_METRICS} />
    </div>
  );
}

function UpcomingSchedule({ rows, today, onSchedule }: { rows: UpcomingSession[]; today: string; onSchedule: () => void }) {
  const tomorrow = addDays(today, 1);
  const days = [...new Set(rows.map((row) => row.date))];
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="未来 7 天排课" subtitle="按日期 · 预约人数取自排课" badge={<LiveBadge />} action={{ label: "去排课", onClick: onSchedule }} />
      {rows.length === 0 ? <div className="px-5 py-10 text-center text-sm text-stone-500">未来 7 天暂无排课</div> : days.map((day) => {
        const own = rows.filter((row) => row.date === day);
        const load = upcomingGroupLoad(own);
        return (
          <div key={day} className="border-t border-stone-100 first:border-0">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-stone-50 px-5 py-2 text-xs">
              <span className="font-medium text-stone-700">{dayLabel(day, today, tomorrow)}</span>
              <span className="tabular-nums text-stone-500">{own.length} 节{load.classes ? ` · 小班已约 ${load.booked}/${load.capacity}` : ""}</span>
            </div>
            {own.map((row) => <UpcomingRow key={row.id} row={row} />)}
          </div>
        );
      })}
    </section>
  );
}

function UpcomingRow({ row }: { row: UpcomingSession }) {
  const isPrivate = row.format === "私教";
  const low = !isPrivate && !row.full && (row.rate ?? 100) < 60;
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-t border-stone-100 px-5 py-3 first:border-0 sm:grid-cols-[72px_minmax(0,1fr)_200px]">
      <div className="text-sm tabular-nums text-stone-700">{row.start}<div className="text-xs text-stone-500">{row.end}</div></div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><span className="font-medium text-stone-900">{row.className}</span><TypeTag type={isPrivate ? "私教" : "小班"} />{!row.isVisible && <span className="inline-flex items-center gap-1 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600"><EyeOff className="size-3" aria-hidden />未公开</span>}</div>
        <div className="mt-0.5 truncate text-xs text-stone-500">{row.instructor} · {row.room}</div>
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
      subtitle="最近 8 周 · 每周取消率与缺席率（示例）"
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
