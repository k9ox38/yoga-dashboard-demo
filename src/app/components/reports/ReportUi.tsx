import type { ReactNode } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Lightbulb } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip } from "recharts";
import { parseLocalDate } from "../../lib/dates";
import type { PeriodFigures } from "../../lib/reportSamples";

/* Shared building blocks for the 数据报表 tabs. */

export const EMERALD = "#047857";
export const AMBER = "#D97706";
export const SKY = "#0284C7";
export const STONE = "#78716C";
export const NEUTRAL = "#D6D3D1";
export const GRID = "#E7E5E4";

export const cardClass = "rounded-xl border border-stone-200 bg-white shadow-[0_1px_3px_rgba(28,25,23,0.035)]";
export const buttonClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 hover:bg-stone-50";
export const tableHeadClass = "bg-stone-50 text-left text-[11px] uppercase tracking-wider text-stone-500";
export const tooltipProps = {
  contentStyle: { border: `1px solid ${GRID}`, borderRadius: 8, boxShadow: "0 6px 20px rgba(28,25,23,.08)", fontSize: 12 },
  labelStyle: { color: "#1C1917", fontWeight: 600 },
  cursor: { stroke: "#A8A29E", strokeDasharray: "3 3" },
};
export const axisTick = { fill: STONE, fontSize: 11 };
/** Legend labels in ink, not series colour; the swatch carries identity. */
export const legendProps = {
  iconSize: 10,
  wrapperStyle: { fontSize: 12 },
  formatter: (value: string) => <span style={{ color: "#57534e" }}>{value}</span>,
};

export const yuan = (value: number) => `¥${Math.round(value).toLocaleString()}`;
export const pct = (value: number, digits = 0) => `${value.toFixed(digits)}%`;

/** `flat` when the change rounds to nothing, so the badge reads 持平 rather than a 0 change. */
export type Change = { text: string; up: boolean; good: boolean; flat?: boolean };
export type Kpi = { label: string; value: string; previous: string; change?: Change; values?: Array<number | null>; live?: boolean };

/** A period's figures, the figures it is compared with, and the same window in recent periods (oldest first). */
export type PeriodSeries = { now: PeriodFigures; prev: PeriodFigures; trend: PeriodFigures[]; short: string };

export function pctChange(current: number, previous: number, higherIsGood = true): Change {
  const diff = previous === 0 ? 0 : ((current - previous) / previous) * 100;
  return { text: `${Math.abs(diff).toFixed(1)}%`, up: diff >= 0, good: (diff >= 0) === higherIsGood, flat: Math.abs(diff) < 0.05 };
}

/** Change in percentage points; one decimal at most, so 93.5 vs 93.4 reads 0.1pt. */
export function ptChange(current: number, previous: number, higherIsGood = true): Change {
  const diff = Math.round((current - previous) * 10) / 10;
  return { text: `${Math.abs(diff)}pt`, up: diff >= 0, good: (diff >= 0) === higherIsGood, flat: diff === 0 };
}

/** Change in yuan, for figures that can be negative (such as 净增预收). */
export function yuanChange(current: number, previous: number, higherIsGood = true): Change {
  const diff = Math.round(current - previous);
  return { text: yuan(Math.abs(diff)), up: diff >= 0, good: (diff >= 0) === higherIsGood, flat: diff === 0 };
}

type SeriesKpiOptions = {
  format?: (value: number) => string;
  /** pct: relative change; pt: percentage points; yuan: difference in yuan. */
  change?: "pct" | "pt" | "yuan";
  higherIsGood?: boolean;
  /** Shown under the value when the figure does not apply to the current filter. */
  empty?: string;
  /** Extra detail after the comparison, such as 退款率. */
  note?: (figures: PeriodFigures) => string;
  /** Marks the card 实时 when the period's figure comes from live data (such as 订单管理). */
  live?: (figures: PeriodFigures) => boolean;
};

/** A KPI card for a sample figure: the period's value, the comparison and a trend line. */
export function seriesKpi(series: PeriodSeries, label: string, pick: (figures: PeriodFigures) => number | null, options: SeriesKpiOptions = {}): Kpi {
  const { format = (value) => value.toLocaleString(), change = "pct", higherIsGood = true, empty = "当前筛选下无此指标", note, live } = options;
  const now = pick(series.now);
  if (now == null) return { label, value: "—", previous: empty };
  const prev = pick(series.prev);
  const noteText = note?.(series.now);
  const extra = noteText ? ` · ${noteText}` : "";
  const diff = prev == null ? undefined
    : change === "pt" ? ptChange(now, prev, higherIsGood)
    : change === "yuan" ? yuanChange(now, prev, higherIsGood)
    : prev === 0 ? undefined : pctChange(now, prev, higherIsGood);
  return {
    label,
    value: format(now),
    previous: `${series.short} ${prev == null ? "—" : format(prev)}${extra}`,
    change: diff,
    values: series.trend.map(pick),
    live: live?.(series.now),
  };
}

/** Under 消课确认收入 when the period includes today: how much of it is live (cards and 签到). */
export const liveRecognisedNote = (figures: PeriodFigures) =>
  figures.recognisedLive == null || figures.recognisedSource === "live" ? "" : `含今日实时 ${yuan(figures.recognisedLive)}`;

/** "（示例）" after a class card's subtitle, or, when the period includes today, that today's classes are live. */
export const sampleTag = (source?: PeriodFigures["classesSource"]) => (source && source !== "sample" ? "（示例，今天取自排课与预约管理）" : "（示例）");

/** Under 授课节数 when the period includes today: classes counted from 排课 and 预约管理 so far today. */
export const liveSessionsNote = (figures: PeriodFigures) =>
  figures.classesLive == null || figures.classesSource === "live" ? "" : `含今日实时 ${figures.classesLive.sessions} 节`;

/** Under 出勤人次 when the period includes today: attendances counted from 排课 and 预约管理 so far today. */
export const liveAttendedNote = (figures: PeriodFigures) =>
  figures.classesLive == null || figures.classesSource === "live" ? "" : `含今日实时 ${figures.classesLive.attended} 人次`;

/** Y axis for amounts in yuan: 0 up to a round number above `max`, with at most five steps. */
export function yuanAxis(max: number) {
  const step = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000].find((value) => max / value <= 5) ?? 500000;
  const top = Math.max(step, Math.ceil(max / step) * step);
  return {
    domain: [0, top] as [number, number],
    ticks: Array.from({ length: top / step + 1 }, (_, index) => index * step),
    tickFormatter: (value: number) => (value === 0 ? "0" : step >= 5000 ? `${value / 10000}万` : `${value / 1000}千`),
  };
}

export function KpiGrid({ kpis }: { kpis: Kpi[] }) {
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">{kpis.map((kpi) => <KpiCard key={kpi.label} {...kpi} />)}</div>;
}

export function KpiCard({ label, value, previous, change, values, live }: Kpi) {
  const data = values?.map((v, index) => ({ index, v }));
  return (
    <div className={`${cardClass} min-w-0 p-4`}>
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-stone-600"><span>{label}</span>{live && <LiveBadge />}</div>
      <div className="mt-2 flex flex-wrap items-center gap-2"><div className="text-[26px] font-semibold leading-none tabular-nums tracking-tight">{value}</div>{change && <Trend change={change} />}</div>
      <div className="mt-2 text-xs tabular-nums text-stone-500">{previous}</div>
      {data && (
        <div className="mt-3 h-9">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <Tooltip contentStyle={{ border: `1px solid ${GRID}`, borderRadius: 6, fontSize: 11 }} labelFormatter={() => ""} formatter={(tooltipValue) => [tooltipValue, label]} />
              <Line type="monotone" dataKey="v" stroke={EMERALD} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function Card({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className={`${cardClass} p-5`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div><h3 className="text-base font-semibold">{title}</h3>{subtitle && <p className="mt-1 text-[12.5px] text-stone-500">{subtitle}</p>}</div>
        {action}
      </div>
      <div>{children}</div>
    </section>
  );
}

/** Header for a card whose body is a flush table or list. */
export function CardHeader({ title, subtitle, action, badge }: { title: string; subtitle?: string; action?: { label: string; onClick: () => void }; badge?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-stone-100 px-5 py-4">
      <div>
        <div className="flex items-center gap-2"><h3 className="text-base font-semibold">{title}</h3>{badge}</div>
        {subtitle && <p className="mt-1 text-[12.5px] text-stone-500">{subtitle}</p>}
      </div>
      {action && <LinkButton onClick={action.onClick}>{action.label}</LinkButton>}
    </div>
  );
}

export function LinkButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <button onClick={onClick} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-900 sm:min-h-9">{children} <ArrowRight className="size-3" aria-hidden /></button>;
}

export function Trend({ change }: { change: Change }) {
  if (change.flat) return <span className="inline-flex items-center rounded-full bg-stone-100 px-2 py-1 text-[11px] font-medium text-stone-600">持平</span>;
  const Arrow = change.up ? ArrowUpRight : ArrowDownRight;
  return <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[11px] font-medium ${change.good ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}><Arrow className="size-3" aria-hidden /><span className="sr-only">{change.up ? "增加" : "减少"}</span>{change.text}</span>;
}

export function Insight({ children }: { children: ReactNode }) {
  return <div className="mt-4 flex gap-2 rounded-lg bg-emerald-50 p-3 text-xs leading-5 text-emerald-800"><Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden />{children}</div>;
}

export function TypeTag({ type }: { type: string }) {
  return <span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs ${type === "私教" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{type}</span>;
}

export function MiniStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-stone-100 p-3"><div className="text-[11px] text-stone-500">{label}</div><div className="mt-1 text-lg font-semibold tabular-nums">{value}</div></div>;
}

export function LiveBadge() {
  return <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-normal text-emerald-700">实时</span>;
}

/** Thin progress bar; `tone` picks the fill colour. */
export function Meter({ value, tone = "emerald" }: { value: number; tone?: "emerald" | "amber" | "rose" | "sky" }) {
  const fill = { emerald: "bg-emerald-700", amber: "bg-amber-600", rose: "bg-rose-600", sky: "bg-sky-600" }[tone];
  return <div className="h-1.5 flex-1 rounded-full bg-stone-100"><div className={`h-full rounded-full ${fill}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}

export function MetricDefinitions({ metrics }: { metrics: Array<[string, string]> }) {
  return (
    <section className={`${cardClass} p-5`}>
      <h3 className="text-base font-semibold">指标口径</h3>
      <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
        {metrics.map(([name, detail]) => <div key={name} className="text-xs leading-5"><b className="text-stone-700">{name}</b><span className="text-stone-500"> = {detail}</span></div>)}
      </div>
    </section>
  );
}

export function heatClass(value: number | null) {
  if (value == null) return "border border-dashed border-stone-300 bg-white text-stone-500";
  if (value < 40) return "bg-[#ECFDF5] text-emerald-950";
  if (value < 60) return "bg-[#A7F3D0] text-emerald-950";
  if (value < 75) return "bg-[#6EE7B7] text-emerald-950";
  if (value < 90) return "bg-[#047857] text-white";
  return "bg-[#064E3B] text-white";
}

const weekdayOf = (date: string) => ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][parseLocalDate(date).getDay()];

/** 12-14 周一 style label for a YYYY-MM-DD day, with 今天 / 明天 for the first two. */
export function dayLabel(date: string, today: string, tomorrow: string) {
  const prefix = date === today ? "今天 · " : date === tomorrow ? "明天 · " : "";
  return `${prefix}${date.slice(5)} ${weekdayOf(date)}`;
}

/** 今天 / 明天 / 周三: enough to place a class within the next 7 days. */
export function shortDayLabel(date: string, today: string, tomorrow: string) {
  return date === today ? "今天" : date === tomorrow ? "明天" : weekdayOf(date);
}
