import { ChevronRight } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ClassSession, Instructor } from "../data";
import { addDays } from "../../lib/dates";
import { coachMetrics, coachTeamTotals } from "../../lib/coachMetrics";
import { upcomingGroupLoad, type UpcomingSession } from "../../lib/reportMetrics";
import { ALL_COACHES, COLD_SLOT_FILL, coachRows, type CoachRow, type PeriodFigures, type ReportFilter } from "../../lib/reportSamples";
import {
  AMBER, CardHeader, EMERALD, GRID, Insight, KpiGrid, LiveBadge, Meter, MetricDefinitions,
  axisTick, cardClass, legendProps, liveAttendedNote, liveSessionsNote, sampleTag, seriesKpi, shortDayLabel, tableHeadClass, tooltipProps, type Kpi, type PeriodSeries,
} from "./ReportUi";

export type CoachLive = { weekClasses: number; upcoming: UpcomingSession[]; booked: number; capacity: number };
export type CoachReportRow = CoachRow & { live: CoachLive };

export type CoachesReport = {
  kpis: Kpi[];
  rows: CoachReportRow[];
  totals: { sessions: number; attended: number };
  /** Working coaches (within the filter) with no classes in the period. */
  idle: string[];
  /** Disabled coaches with no classes in the period, left out of the table. */
  disabled: string[];
  /** Working coaches and their classes in the next 7 days (live). */
  schedule: Array<{ name: string; id: string; rows: UpcomingSession[] }>;
  filter: ReportFilter;
  /** Whether the period's classes include today's live ones. */
  classesSource: PeriodFigures["classesSource"];
  csv: Array<Array<string | number>>;
};

export function buildCoachesReport(input: {
  series: PeriodSeries;
  instructors: Instructor[];
  /** Scheduled classes within the filter. */
  sessions: ClassSession[];
  /** Classes in the next 7 days, within the filter. */
  upcoming: UpcomingSession[];
  filter: ReportFilter;
  today: string;
}): CoachesReport {
  const { series, instructors, sessions, upcoming, filter, today } = input;
  const picked = (name: string) => filter.coach === ALL_COACHES || filter.coach === name;
  const working = instructors.filter((item) => item.status === "启用");
  const shown = working.filter((item) => picked(item.name));
  const liveFor = (name: string): CoachLive => {
    const own = upcoming.filter((row) => row.instructor === name);
    const load = upcomingGroupLoad(own);
    return { weekClasses: coachMetrics(name, sessions, today).weekClasses, upcoming: own, booked: load.booked, capacity: load.capacity };
  };
  const rows = coachRows(series.now, instructors).map((row) => ({ ...row, live: liveFor(row.name) }));
  const inTable = new Set(rows.map((row) => row.name));
  const team = coachTeamTotals(new Set(shown.map((item) => item.name)), sessions, today);
  const nextWeek = upcomingGroupLoad(upcoming.filter((row) => shown.some((item) => item.name === row.instructor)));
  const single = filter.coach !== ALL_COACHES;

  const kpis: Kpi[] = [
    single
      ? { label: "教练", value: filter.coach, previous: instructors.find((item) => item.name === filter.coach)?.specialty.join(" · ") || "—", live: true }
      : { label: "在职教练", value: `${working.length} 位`, previous: `共 ${instructors.length} 位 · ${instructors.length - working.length} 位已停用`, live: true },
    seriesKpi(series, "授课节数", (f) => f.sessions, { note: liveSessionsNote, live: (f) => f.classesSource === "live" }),
    seriesKpi(series, "出勤人次", (f) => f.attended, { note: liveAttendedNote, live: (f) => f.classesSource === "live" }),
    seriesKpi(series, "小班课满班率", (f) => f.fill, { format: (value) => `${value}%`, change: "pt", empty: filter.type === "私教" ? "私教为 1 对 1，不计满班率" : "本期没有小班课" }),
    seriesKpi(series, "私教课时", (f) => (filter.type === "小班课" ? null : f.privateSessions), { format: (value) => `${value} 节`, empty: "当前筛选为小班课" }),
    { label: "本周排课", value: `${team.weekClasses} 节`, previous: nextWeek.capacity ? `未来 7 天小班已约 ${nextWeek.booked}/${nextWeek.capacity}` : "未来 7 天没有小班课", live: true },
  ];

  const csv: Array<Array<string | number>> = [
    ["教练绩效（示例；今天的课程取自排课与预约管理，本周排课与未来 7 天为实时）"],
    ["教练", "状态", "授课节数", "小班课节数", "私教节数", "出勤人次", "小班满班率", "出勤率", "本周排课", "未来 7 天课程"],
    ...rows.map((row) => [row.name, row.status, row.sessions, row.groupSessions, row.privateSessions, row.attended, row.fill == null ? "—" : `${row.fill}%`, row.attendanceRate == null ? "—" : `${row.attendanceRate.toFixed(1)}%`, row.live.weekClasses, row.live.upcoming.length]),
  ];

  return {
    kpis,
    rows,
    totals: { sessions: rows.reduce((sum, row) => sum + row.sessions, 0), attended: rows.reduce((sum, row) => sum + row.attended, 0) },
    idle: shown.filter((item) => !inTable.has(item.name)).map((item) => item.name),
    disabled: single ? [] : instructors.filter((item) => item.status === "禁用" && !inTable.has(item.name)).map((item) => item.name),
    schedule: shown.map((item) => ({ name: item.name, id: item.id, rows: upcoming.filter((row) => row.instructor === item.name) })),
    filter,
    classesSource: series.now.classesSource,
    csv,
  };
}

export const COACH_METRICS: Array<[string, string]> = [
  ["授课节数", "教练在区间内的小班课节数 + 私教消课节数；今天的小班课开课后计入，私教签到后计入"],
  ["出勤人次", "教练所授课程的出勤人次合计，同一会员多次上课按多次计"],
  ["小班满班率", "教练小班课各时段的平均满班率"],
  ["出勤率", "出勤 ÷（出勤 + 缺席），按出勤人次加权"],
  ["本周排课", "本周一至周日排课表上的课程节数（实时）"],
  ["未来 7 天", "今天起 7 天内的排课与已约人数（实时）"],
];

export function CoachesTab({ report, today, onNavigate }: { report: CoachesReport; today: string; onNavigate: (path: string) => void }) {
  return (
    <div className="space-y-5">
      <KpiGrid kpis={report.kpis} />
      <CoachTable report={report} onNavigate={onNavigate} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <SessionMix rows={report.rows} source={report.classesSource} />
        <CoachSchedule report={report} today={today} onSchedule={() => onNavigate("/schedule")} />
      </div>
      <MetricDefinitions metrics={COACH_METRICS} />
    </div>
  );
}

function coachInsight(report: CoachesReport): string | undefined {
  const [top] = report.rows;
  if (!top || !report.totals.attended) return undefined;
  const parts = report.rows.length > 1
    ? [`${top.name} 出勤人次最多（${top.attended.toLocaleString()}），占全部 ${Math.round((top.attended / report.totals.attended) * 100)}%`]
    : [`${top.name} 本期授课 ${top.sessions} 节，出勤 ${top.attended.toLocaleString()} 人次`];
  // The coach whose weakest slot runs emptiest, if that slot is below the cold-slot line.
  const coldest = report.rows
    .filter((row) => (row.weakestSlot?.fill ?? 100) < COLD_SLOT_FILL)
    .sort((a, b) => (a.weakestSlot?.fill ?? 0) - (b.weakestSlot?.fill ?? 0))[0];
  const weak = coldest?.weakestSlot;
  if (coldest && weak) {
    const who = report.rows.length > 1 ? `${coldest.name} 的` : "";
    parts.push(`${who}小班满班率 ${coldest.fill}%，主要被 ${weak.time}「${weak.className}」（${weak.fill}%）拉低`);
  }
  return `${parts.join("；")}。`;
}

function CoachTable({ report, onNavigate }: { report: CoachesReport; onNavigate: (path: string) => void }) {
  const open = (row: CoachReportRow) => { if (row.id) onNavigate(`/instructors/${row.id}`); };
  const insight = coachInsight(report);
  const kind = report.filter.type === "全部" ? "" : report.filter.type;
  const notes = [
    report.idle.length ? `${report.idle.join("、")} 本期无${kind}授课` : "",
    report.disabled.length ? `已停用的 ${report.disabled.join("、")} 本期无授课，未列出` : "",
  ].filter(Boolean);
  // 小班满班率 and 未来 7 天, the same in the table and in the phone cards.
  const fillOf = (row: (typeof report.rows)[number]) => <>{row.fill == null ? <span className="text-xs text-stone-500">仅私教</span> : <div className="flex items-center gap-2"><Meter value={row.fill} tone={row.fill < COLD_SLOT_FILL ? "rose" : "emerald"} /><span className="w-9 tabular-nums text-stone-700">{row.fill}%</span></div>}</>;
  const upcomingOf = (row: (typeof report.rows)[number]) => <>{row.live.upcoming.length ? <>{row.live.upcoming.length} 节{row.live.capacity ? <span className="text-xs text-stone-500"> · 小班已约 {row.live.booked}/{row.live.capacity}</span> : null}</> : <span className="text-xs text-stone-500">暂无排课</span>}</>;
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="教练绩效" subtitle={`本期授课与出勤${sampleTag(report.classesSource)} · 本周与未来 7 天取自排课`} action={{ label: "教练管理", onClick: () => onNavigate("/instructors") }} />
      {/* A table from 768px up; on a phone each coach is a card. */}
      <div className="relative hidden overflow-x-auto md:block">
        <table className="w-full min-w-[960px] text-sm">
          <thead className={tableHeadClass}>
            <tr>
              <th className="px-5 py-3 font-medium">教练</th>
              <th className="px-4 text-right font-medium">授课节数</th>
              <th className="px-4 text-right font-medium">出勤人次</th>
              <th className="w-44 px-4 font-medium">小班满班率</th>
              <th className="px-4 text-right font-medium">出勤率</th>
              <th className="px-4 text-right font-medium"><span className="inline-flex items-center gap-1">本周排课 <LiveBadge /></span></th>
              <th className="px-4 font-medium"><span className="inline-flex items-center gap-1">未来 7 天 <LiveBadge /></span></th>
              <th className="w-10 px-3"><span className="sr-only">详情</span></th>
            </tr>
          </thead>
          <tbody>
            {report.rows.length === 0 && <tr><td colSpan={8} className="px-5 py-10 text-center text-sm text-stone-500">本期当前筛选下暂无授课记录</td></tr>}
            {report.rows.map((row) => (
              <tr key={row.name} onClick={() => open(row)} className={`border-t border-stone-100 ${row.id ? "cursor-pointer hover:bg-stone-50" : ""}`}>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-sm font-medium text-emerald-800">{row.name[0]}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {row.id ? <button onClick={(event) => { event.stopPropagation(); open(row); }} className="font-medium text-stone-900 hover:text-emerald-700">{row.name}</button> : <span className="font-medium">{row.name}</span>}
                        {row.status === "禁用" && <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">已停用</span>}
                      </div>
                      <div className="mt-0.5 max-w-[220px] truncate text-xs text-stone-500">{row.courses.join("、")}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 text-right tabular-nums"><div className="text-stone-900">{row.sessions}</div><div className="text-xs text-stone-500">小班 {row.groupSessions} · 私教 {row.privateSessions}</div></td>
                <td className="px-4 text-right tabular-nums text-stone-700">{row.attended.toLocaleString()}</td>
                <td className="px-4">{fillOf(row)}</td>
                <td className="px-4 text-right tabular-nums text-stone-700">{row.attendanceRate == null ? "—" : `${row.attendanceRate.toFixed(1)}%`}</td>
                <td className="px-4 text-right tabular-nums text-stone-700">{row.live.weekClasses} 节</td>
                <td className="px-4 tabular-nums text-stone-700">{upcomingOf(row)}</td>
                <td className="px-3 text-stone-400">{row.id && <ChevronRight className="size-4" aria-hidden />}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-stone-200 bg-stone-50 font-medium tabular-nums text-stone-700">
              <td className="px-5 py-2.5">合计</td>
              <td className="px-4 text-right">{report.totals.sessions}</td>
              <td className="px-4 text-right">{report.totals.attended.toLocaleString()}</td>
              <td colSpan={5} />
            </tr>
          </tfoot>
        </table>
      </div>
      <ul aria-label="教练绩效" className="divide-y divide-stone-100 md:hidden">
        {report.rows.length === 0 && <li className="px-5 py-10 text-center text-sm text-stone-500">本期当前筛选下暂无授课记录</li>}
        {report.rows.map((row) => (
          <li key={row.name} onClick={() => open(row)} className={`px-5 py-3 ${row.id ? "cursor-pointer active:bg-stone-50" : ""}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><div className="flex items-center gap-2">{/* As in the table, the name is a button: the card opens on a tap anywhere, the button is what a keyboard or a screen reader reaches. */}{row.id ? <button onClick={(event) => { event.stopPropagation(); open(row); }} className="font-medium text-stone-900 hover:text-emerald-700">{row.name}</button> : <span className="font-medium text-stone-900">{row.name}</span>}{row.status === "禁用" && <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600">已停用</span>}</div><div className="mt-0.5 truncate text-xs text-stone-500">{row.courses.join("、")}</div></div>
              <div className="shrink-0 text-right tabular-nums"><div className="text-stone-900">{row.sessions} 节</div><div className="whitespace-nowrap text-xs text-stone-500">小班 {row.groupSessions} · 私教 {row.privateSessions}</div></div>
            </div>
            <div className="mt-2">{fillOf(row)}</div>
            <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-xs tabular-nums text-stone-600">
              <div className="flex justify-between gap-2"><dt>出勤人次</dt><dd className="text-stone-800">{row.attended.toLocaleString()}</dd></div>
              <div className="flex justify-between gap-2"><dt>出勤率</dt><dd className="text-stone-800">{row.attendanceRate == null ? "—" : `${row.attendanceRate.toFixed(1)}%`}</dd></div>
              <div className="flex justify-between gap-2"><dt>本周排课</dt><dd className="text-stone-800">{row.live.weekClasses} 节</dd></div>
              <div className="col-span-2 flex justify-between gap-2"><dt>未来 7 天</dt><dd className="text-stone-800">{upcomingOf(row)}</dd></div>
            </dl>
          </li>
        ))}
        {report.rows.length > 0 && <li className="flex justify-between bg-stone-50 px-5 py-3 font-medium tabular-nums text-stone-700"><span>合计</span><span>{report.totals.sessions} 节 · 出勤 {report.totals.attended.toLocaleString()} 人次</span></li>}
      </ul>
      {(insight || notes.length > 0) && (
        <div className="border-t border-stone-100 px-5 pb-4">
          {insight && <Insight>{insight}</Insight>}
          {notes.length > 0 && <p className="mt-3 text-xs text-stone-500">{notes.join("；")}。</p>}
        </div>
      )}
    </section>
  );
}

function SessionMix({ rows, source }: { rows: CoachReportRow[]; source: PeriodFigures["classesSource"] }) {
  const data = rows.map((row) => ({ name: row.name, group: row.groupSessions, private: row.privateSessions }));
  return (
    <section className={`${cardClass} p-5`}>
      <div className="mb-4"><h3 className="text-base font-semibold">授课量构成</h3><p className="mt-1 text-[12.5px] text-stone-500">本期各教练小班课与私教节数{sampleTag(source)}</p></div>
      <div style={{ height: Math.max(200, data.length * 52 + 56) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap={14}>
            <CartesianGrid stroke={GRID} horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" tick={{ ...axisTick, fill: "#44403C", fontSize: 12 }} axisLine={false} tickLine={false} width={56} />
            <Tooltip {...tooltipProps} cursor={{ fill: "#F5F5F4" }} formatter={(value, name) => [`${value} 节`, name]} />
            <Legend verticalAlign="top" align="left" height={32} {...legendProps} />
            <Bar dataKey="group" name="小班课" stackId="a" fill={EMERALD} stroke="#fff" strokeWidth={1} />
            <Bar dataKey="private" name="私教" stackId="a" fill={AMBER} stroke="#fff" strokeWidth={1} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function CoachSchedule({ report, today, onSchedule }: { report: CoachesReport; today: string; onSchedule: () => void }) {
  const tomorrow = addDays(today, 1);
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="未来 7 天排课负荷" subtitle="在职教练 · 取自排课" badge={<LiveBadge />} action={{ label: "去排课", onClick: onSchedule }} />
      {report.schedule.map((coach) => {
        const load = upcomingGroupLoad(coach.rows);
        return (
          <div key={coach.id} className="border-t border-stone-100 px-5 py-3 first:border-0">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-stone-900">{coach.name}</span>
              <span className="text-xs tabular-nums text-stone-500">{coach.rows.length ? `${coach.rows.length} 节${load.capacity ? ` · 小班已约 ${load.booked}/${load.capacity}` : ""}` : "暂无排课"}</span>
            </div>
            {coach.rows.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {coach.rows.map((row) => (
                  <span key={row.id} className={`rounded-md px-2 py-1 text-[11px] tabular-nums ${row.format === "私教" ? "bg-amber-50 text-amber-800" : "bg-stone-100 text-stone-700"}`}>
                    {shortDayLabel(row.date, today, tomorrow)} {row.start} {row.className}{row.format === "私教" ? "" : ` ${row.booked}/${row.capacity}`}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
