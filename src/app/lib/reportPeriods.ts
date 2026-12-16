import { addDays, daysBetween, localDate, parseLocalDate } from "./dates";
import type { PeriodPreset, PeriodRange } from "./reportMetrics";

/* ─── Report windows ─────────────────────────────────
 * A preset (本周, 本月, …) is a calendar period, but reports only count the days that have
 * happened. While a period is still running, every comparison uses the same number of days
 * from the start of its own period: 本月 on the 16th compares 1–16 December with 1–16 November.
 */

export const COMPARE_MODES = ["上一周期", "去年同期"] as const;
export type CompareMode = (typeof COMPARE_MODES)[number];

/** Inclusive span of local calendar days (YYYY-MM-DD). */
export type DayRange = { start: string; end: string };

export type ReportWindow = {
  /** The days of the period that have happened so far. */
  current: DayRange;
  /** The period is still running, so comparisons cover the same number of days. */
  partial: boolean;
  /** Header label, such as 2026 年第 4 季度（截至 12-16）. */
  label: string;
  compare: DayRange & {
    /** Such as 2026 年 11 月同期 or 去年同期. */
    label: string;
    /** Prefix for a KPI's comparison value: 上期 or 去年同期. */
    short: string;
  };
  /** The same window in each of the last few periods, oldest first; the last one is `current`. */
  trend: DayRange[];
};

type Unit = { days?: number; months?: number; trend: number };

const UNITS: Record<PeriodPreset, Unit> = {
  本周: { days: 7, trend: 8 },
  本月: { months: 1, trend: 12 },
  上月: { months: 1, trend: 12 },
  本季度: { months: 3, trend: 6 },
  本年: { months: 12, trend: 4 },
};

/** Shift a first-of-month day by whole months. */
function addMonths(dateKey: string, months: number): string {
  const day = parseLocalDate(dateKey);
  return localDate(new Date(day.getFullYear(), day.getMonth() + months, day.getDate(), 12));
}

/** The whole period `k` periods before `range` (k = 0 is the range itself). */
function periodBefore(range: DayRange, unit: Unit, k: number): DayRange {
  if (unit.days) {
    const start = addDays(range.start, -unit.days * k);
    return { start, end: addDays(start, unit.days - 1) };
  }
  const months = unit.months ?? 1;
  const start = addMonths(range.start, -months * k);
  return { start, end: addDays(addMonths(start, months), -1) };
}

function yearAgoName(preset: PeriodPreset, start: string): string {
  const day = parseLocalDate(start);
  const year = day.getFullYear();
  switch (preset) {
    case "本周": return "去年同期";
    case "本月":
    case "上月": return `${year} 年 ${day.getMonth() + 1} 月`;
    case "本季度": return `${year} 年第 ${Math.floor(day.getMonth() / 3) + 1} 季度`;
    case "本年": return `${year} 年`;
  }
}

export function reportWindow(range: PeriodRange, mode: CompareMode, today: Date | string = new Date()): ReportWindow {
  const todayKey = typeof today === "string" ? today : localDate(today);
  const unit = UNITS[range.preset];
  const end = range.end < todayKey ? range.end : todayKey;
  const partial = end < range.end;
  const length = daysBetween(range.start, end) + 1;
  const windowAt = (k: number): DayRange => {
    const whole = periodBefore(range, unit, k);
    if (!partial) return whole;
    const cut = addDays(whole.start, length - 1);
    return { start: whole.start, end: cut < whole.end ? cut : whole.end };
  };
  const yearBack = unit.days ? 52 : 12 / (unit.months ?? 1);
  const compare = windowAt(mode === "上一周期" ? 1 : yearBack);
  const name = mode === "上一周期" ? range.compareLabel : yearAgoName(range.preset, compare.start);
  const sameDays = partial && !name.endsWith("同期") ? "同期" : "";
  return {
    current: { start: range.start, end },
    partial,
    label: partial && !range.label.includes("截至") ? `${range.label}（截至 ${end.slice(5)}）` : range.label,
    compare: { ...compare, label: `${name}${sameDays}`, short: mode === "上一周期" ? "上期" : "去年同期" },
    trend: Array.from({ length: unit.trend }, (_, index) => windowAt(unit.trend - 1 - index)),
  };
}

export type LabelledRange = DayRange & { key: string; label: string; partial: boolean };

/** The last `count` calendar months up to `anchor`, oldest first; the last month stops at `anchor`. */
export function monthRanges(count: number, anchor: string): LabelledRange[] {
  const first = `${anchor.slice(0, 7)}-01`;
  return Array.from({ length: count }, (_, index) => {
    const start = addMonths(first, index - count + 1);
    const monthEnd = addDays(addMonths(start, 1), -1);
    const end = monthEnd < anchor ? monthEnd : anchor;
    return { key: start.slice(0, 7), label: `${Number(start.slice(5, 7))}月`, start, end, partial: end < monthEnd };
  });
}

/**
 * The last `count` Monday-to-Sunday weeks, oldest first, labelled by their Monday (M/D).
 * While the period is running the last week is the current one, up to `anchor`; once it has
 * ended, the last week is the last whole week on or before `anchor`.
 */
export function weekRanges(count: number, anchor: string, running: boolean): LabelledRange[] {
  const offset = (parseLocalDate(anchor).getDay() + 6) % 7;
  const anchorMonday = addDays(anchor, -offset);
  const lastMonday = running || offset === 6 ? anchorMonday : addDays(anchorMonday, -7);
  return Array.from({ length: count }, (_, index) => {
    const start = addDays(lastMonday, (index - count + 1) * 7);
    const sunday = addDays(start, 6);
    const end = sunday < anchor ? sunday : anchor;
    const day = parseLocalDate(start);
    return { key: start, label: `${day.getMonth() + 1}/${day.getDate()}`, start, end, partial: end < sunday };
  });
}

/** Days from `range.start` to `range.end`, inclusive; 0 when the range is empty. */
export function rangeDays(range: DayRange): number {
  return range.end < range.start ? 0 : daysBetween(range.start, range.end) + 1;
}
