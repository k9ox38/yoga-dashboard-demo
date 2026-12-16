import { describe, expect, it } from "vitest";
import { periodRange } from "../reportMetrics";
import { rangeDays, reportWindow } from "../reportPeriods";

// Wednesday 16 December 2026.
const NOW = new Date(2026, 11, 16, 15);
const win = (preset: Parameters<typeof periodRange>[0], mode: "上一周期" | "去年同期" = "上一周期") => reportWindow(periodRange(preset, NOW), mode, NOW);

describe("report windows", () => {
  it("a running period stops today and compares the same days of the previous period", () => {
    expect(win("本周")).toMatchObject({
      current: { start: "2026-12-14", end: "2026-12-16" },
      partial: true,
      label: "本周 12-14 – 12-20（截至 12-16）",
      compare: { start: "2026-12-07", end: "2026-12-09", label: "上周同期", short: "上期" },
    });
    expect(win("本月")).toMatchObject({
      current: { start: "2026-12-01", end: "2026-12-16" },
      label: "2026 年 12 月（截至 12-16）",
      compare: { start: "2026-11-01", end: "2026-11-16", label: "2026 年 11 月同期" },
    });
    expect(win("本季度").compare).toMatchObject({ start: "2026-07-01", end: "2026-09-15", label: "2026 年第 3 季度同期" });
    expect(win("本年").compare).toMatchObject({ start: "2025-01-01", end: "2025-12-16", label: "2025 年同期" });
  });

  it("a finished period compares whole periods, however long", () => {
    expect(win("上月")).toMatchObject({
      current: { start: "2026-11-01", end: "2026-11-30" },
      partial: false,
      label: "2026 年 11 月",
      compare: { start: "2026-10-01", end: "2026-10-31", label: "2026 年 10 月" },
    });
  });

  it("去年同期 goes back a year, keeping weekdays lined up for weeks", () => {
    expect(win("本周", "去年同期").compare).toMatchObject({ start: "2025-12-15", end: "2025-12-17", label: "去年同期", short: "去年同期" });
    expect(win("本月", "去年同期").compare).toMatchObject({ start: "2025-12-01", end: "2025-12-16", label: "2025 年 12 月同期" });
    expect(win("上月", "去年同期").compare).toMatchObject({ start: "2025-11-01", end: "2025-11-30", label: "2025 年 11 月" });
    expect(win("本季度", "去年同期").compare).toMatchObject({ start: "2025-10-01", end: "2025-12-16" });
  });

  it("trends hold the same window in each recent period, oldest first", () => {
    const month = win("本月");
    expect(month.trend).toHaveLength(12);
    expect(month.trend[0]).toEqual({ start: "2026-01-01", end: "2026-01-16" });
    // Every month has at least 16 days, so each window ends on the 16th.
    expect(month.trend.every((range) => range.end.endsWith("-16"))).toBe(true);
    const last = win("上月");
    expect(last.trend[0]).toEqual({ start: "2025-12-01", end: "2025-12-31" });
    expect(win("本周").trend.map(rangeDays)).toEqual(Array(8).fill(3));
    expect(win("本年").trend).toHaveLength(4);
  });

  it("a long month cut short caps at the end of a shorter one", () => {
    const thirtyFirst = reportWindow(periodRange("本月", new Date(2027, 2, 31, 12)), "上一周期", new Date(2027, 2, 31, 12));
    expect(thirtyFirst.compare).toMatchObject({ start: "2027-02-01", end: "2027-02-28" });
  });
});
