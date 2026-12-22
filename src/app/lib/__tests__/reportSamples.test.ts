import { describe, expect, it } from "vitest";
import { classSessions, classTemplates, instructors, members, packageProducts, reservations } from "../../components/data";
import { addDays, localDate } from "../dates";
import { demoOrders } from "../demoCommerce";
import {
  PERIOD_PRESETS, orderTodos, periodRange, prepaidBalance, prepaidByMember, upcomingGroupLoad, upcomingSessions, lowFillClasses,
} from "../reportMetrics";
import { monthRanges, reportWindow, weekRanges, type DayRange } from "../reportPeriods";
import {
  ALL_COACHES, COURSE_TYPES, attendanceRate, cancelRate, channelSplit, coachRows, courseRows, createSampleModel,
  financeMonth, noShowRate, reservationsInFilter, scheduleSuggestions, sessionsInFilter, type PeriodFigures,
  type ReportFilter,
} from "../reportSamples";

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const TODAY = "2026-12-16";
const NOW = new Date(2026, 11, 16, 15);
const model = createSampleModel({ templates: classTemplates, sessions: classSessions, packages: packageProducts, today: TODAY });
const NOVEMBER: DayRange = { start: "2026-11-01", end: "2026-11-30" };
const coachNames = [...new Set(classSessions.map((session) => session.instructor))];
const filters: ReportFilter[] = [
  ...COURSE_TYPES.map((type) => ({ type, coach: ALL_COACHES })),
  ...coachNames.map((coach) => ({ type: "全部" as const, coach })),
  { type: "私教", coach: "吴安雅" },
];

/** Figures that are counts, so they must add up across days, filters and tables. */
const counts = (figures: PeriodFigures) => ({
  sessions: figures.sessions, attended: figures.attended, absent: figures.absent, cancelled: figures.cancelled,
  orders: figures.orders, gross: figures.gross, refund: figures.refund,
});

describe("sample model: the same figures everywhere", () => {
  it("gives the same figures for the same days every time", () => {
    const again = createSampleModel({ templates: classTemplates, sessions: classSessions, packages: packageProducts, today: TODAY });
    expect(again.figures(NOVEMBER)).toEqual(model.figures(NOVEMBER));
  });

  it("a quarter is the sum of its months, and a month the sum of its weeks' days", () => {
    const quarter = model.figures({ start: "2026-07-01", end: "2026-09-30" });
    const months = [["07-01", "07-31"], ["08-01", "08-31"], ["09-01", "09-30"]].map(([start, end]) => model.figures({ start: `2026-${start}`, end: `2026-${end}` }));
    for (const key of Object.keys(counts(quarter)) as Array<keyof ReturnType<typeof counts>>) {
      expect(sum(months.map((month) => counts(month)[key])), key).toBe(counts(quarter)[key]);
    }
    const halves = [model.figures({ start: "2026-11-01", end: "2026-11-15" }), model.figures({ start: "2026-11-16", end: "2026-11-30" })];
    expect(sum(halves.map((half) => half.attended))).toBe(model.figures(NOVEMBER).attended);
    expect(Math.abs(sum(halves.map((half) => half.recognised)) - model.figures(NOVEMBER).recognised)).toBeLessThanOrEqual(1);
  });

  it("小班课 and 私教 add up to 全部, and so do the coaches", () => {
    const all = model.figures(NOVEMBER);
    const group = model.figures(NOVEMBER, { type: "小班课", coach: ALL_COACHES });
    const personal = model.figures(NOVEMBER, { type: "私教", coach: ALL_COACHES });
    expect(group.sessions + personal.sessions).toBe(all.sessions);
    expect(group.attended + personal.attended).toBe(all.attended);
    expect(group.gross + personal.gross).toBe(all.gross);
    expect(group.recognised + personal.recognised).toBeCloseTo(all.recognised, -1);
    expect(personal.fill).toBeNull();
    expect(personal.refund).toBe(0);
    const byCoach = coachNames.map((coach) => model.figures(NOVEMBER, { type: "全部", coach }));
    expect(sum(byCoach.map((figures) => figures.sessions))).toBe(all.sessions);
    expect(sum(byCoach.map((figures) => figures.attended))).toBe(all.attended);
    // Sales are not split by coach.
    for (const figures of byCoach) expect(figures.gross).toBe(all.gross);
  });

  it("the course and coach tables add up to the KPIs for every filter", () => {
    for (const filter of filters) {
      const figures = model.figures(NOVEMBER, filter);
      const courses = courseRows(figures, classTemplates);
      const coaches = coachRows(figures, instructors);
      const label = `${filter.type} / ${filter.coach}`;
      expect(sum(courses.map((row) => row.sessions)), label).toBe(figures.sessions);
      expect(sum(courses.map((row) => row.attended)), label).toBe(figures.attended);
      expect(sum(coaches.map((row) => row.sessions)), label).toBe(figures.sessions);
      expect(sum(coaches.map((row) => row.attended)), label).toBe(figures.attended);
      expect(sum(coaches.map((row) => row.privateSessions)), label).toBe(figures.privateSessions);
      expect(sum(figures.sales.map((row) => row.amount)), label).toBe(figures.gross);
      expect(figures.cash, label).toBe(figures.gross - figures.refund);
    }
  });

  it("slots take their coach from the class at the same time on the schedule", () => {
    const { slots } = model.figures(NOVEMBER);
    const morning = slots.find((slot) => slot.classId === "t1" && slot.time === "07:00");
    expect(morning?.coach).toBe(classSessions.find((session) => session.classId === "t1" && session.start === "07:00")?.instructor);
    // 深度放松 runs twice with different coaches.
    expect(new Set(slots.filter((slot) => slot.classId === "t3").map((slot) => slot.coach)).size).toBe(2);
  });

  it("coach rows are real coaches; the disabled coach with no classes is left out", () => {
    const coaches = coachRows(model.figures(NOVEMBER), instructors);
    for (const row of coaches) expect(instructors.some((item) => item.name === row.name && item.id === row.id), row.name).toBe(true);
    const disabled = instructors.filter((item) => item.status === "禁用").map((item) => item.name);
    expect(coaches.some((row) => disabled.includes(row.name))).toBe(false);
  });

  it("fills and rates stay percentages, and a class never holds more than its capacity", () => {
    const year = model.figures({ start: "2026-01-01", end: TODAY });
    for (const slot of year.slots) {
      expect(slot.attended).toBeLessThanOrEqual(slot.sessions * slot.capacity);
      for (const cell of slot.cells) if (cell != null) expect(cell).toBeLessThanOrEqual(100);
    }
    for (const value of [year.fill, year.attendanceRate, year.cancelRate, year.noShowRate, year.renewRate]) {
      expect(value).not.toBeNull();
      expect(value as number).toBeGreaterThan(0);
      expect(value as number).toBeLessThanOrEqual(100);
    }
  });

  it("slots that have not run yet this week have no fill, and are not suggested", () => {
    // Monday 14 – Wednesday 16 December: Thursday-to-Sunday classes have not happened.
    const week = model.figures({ start: "2026-12-14", end: TODAY });
    const sixThirty = week.slots.find((slot) => slot.time === "06:30");
    expect(sixThirty?.cells[0]).not.toBeNull();
    expect(sixThirty?.cells[4]).toBeNull();
    expect(sixThirty?.days[4]).toBe(true);
    const upcoming = upcomingSessions(classSessions, classTemplates, TODAY);
    for (const item of scheduleSuggestions(week.slots, upcoming, `${TODAY} 06:00`).filter((entry) => !entry.live)) {
      expect(week.slots.some((slot) => slot.fill != null && item.title.includes(`${slot.time}「${slot.className}」`))).toBe(true);
    }
  });

  it("the studio grows: this year so far is ahead of the same days last year", () => {
    const now = model.figures({ start: "2026-01-01", end: TODAY });
    const before = model.figures({ start: "2025-01-01", end: "2025-12-16" });
    expect(now.attended).toBeGreaterThan(before.attended);
    expect(now.cash).toBeGreaterThan(before.cash);
  });

  it("weekly rates are percentages with one decimal", () => {
    const totals = { attended: 93, absent: 7, cancelled: 10 };
    expect(attendanceRate(totals)).toBe(93);
    expect(noShowRate(totals)).toBe(7);
    expect(cancelRate(totals)).toBe(9.1);
    expect(attendanceRate({ attended: 0, absent: 0, cancelled: 0 })).toBe(0);
  });
});

describe("every period preset", () => {
  for (const preset of PERIOD_PRESETS) {
    it(`${preset}: the trend ends with the period and the comparison covers as many days`, () => {
      const win = reportWindow(periodRange(preset, NOW), "上一周期", TODAY);
      expect(win.trend[win.trend.length - 1]).toEqual(win.current);
      expect(win.trend[win.trend.length - 2]).toEqual({ start: win.compare.start, end: win.compare.end });
      expect(win.current.end <= TODAY).toBe(true);
      const now = model.figures(win.current);
      const prev = model.figures(win.compare);
      expect(now.sessions).toBeGreaterThan(0);
      expect(prev.sessions).toBeGreaterThan(0);
      // Same number of days, a little growth: within a third of each other.
      expect(Math.abs(now.attended - prev.attended) / prev.attended).toBeLessThan(0.34);
    });
  }
});

describe("chart ranges", () => {
  it("months run oldest first and the current month stops today", () => {
    const months = monthRanges(12, TODAY);
    expect(months).toHaveLength(12);
    expect(months[0]).toMatchObject({ key: "2026-01", start: "2026-01-01", end: "2026-01-31", partial: false });
    expect(months[11]).toMatchObject({ key: "2026-12", label: "12月", start: "2026-12-01", end: TODAY, partial: true });
    const row = financeMonth(months[10], model.figures(months[10]));
    expect(row.gross).toBe(row.cash + row.refund);
    expect(row.netPrepaid).toBe(row.cash - row.recognised);
  });

  it("weeks end with this week while the period runs, else with the last whole week", () => {
    const running = weekRanges(8, TODAY, true);
    expect(running[7]).toMatchObject({ label: "12/14", start: "2026-12-14", end: TODAY, partial: true });
    expect(running[0].start).toBe("2026-10-26");
    // November ended on a Monday: the last whole week is 23–29 November.
    const ended = weekRanges(8, "2026-11-30", false);
    expect(ended[7]).toMatchObject({ start: "2026-11-23", end: "2026-11-29", partial: false });
  });
});

describe("live data within the filter", () => {
  const today = localDate();
  const upcoming = upcomingSessions(classSessions, classTemplates, today);

  it("upcoming classes cover today and the next 6 days, in time order", () => {
    expect(upcoming.length).toBeGreaterThan(0);
    for (const row of upcoming) expect(row.date >= today && row.date <= addDays(today, 6)).toBe(true);
    const keys = upcoming.map((row) => `${row.date} ${row.start}`);
    expect([...keys].sort()).toEqual(keys);
  });

  it("private classes have no booking rate; group load counts only visible group classes", () => {
    for (const row of upcoming.filter((item) => item.format === "私教")) expect(row.rate).toBeNull();
    const load = upcomingGroupLoad(upcoming);
    const group = upcoming.filter((row) => row.format === "团课" && row.isVisible);
    expect(load.classes).toBe(group.length);
    expect(load.booked).toBe(sum(group.map((row) => row.booked)));
  });

  it("the course-type and coach filters split the schedule and reservations without overlap", () => {
    const group = sessionsInFilter(classSessions, classTemplates, { type: "小班课", coach: ALL_COACHES });
    const personal = sessionsInFilter(classSessions, classTemplates, { type: "私教", coach: ALL_COACHES });
    expect(group.length + personal.length).toBe(classSessions.length);
    const byCoach = coachNames.map((coach) => sessionsInFilter(classSessions, classTemplates, { type: "全部", coach }).length);
    expect(sum(byCoach)).toBe(classSessions.length);
    const groupBookings = reservationsInFilter(reservations, classSessions, classTemplates, { type: "小班课", coach: ALL_COACHES });
    const privateBookings = reservationsInFilter(reservations, classSessions, classTemplates, { type: "私教", coach: ALL_COACHES });
    expect(groupBookings.length + privateBookings.length).toBe(reservations.length);
  });

  it("suggestions name real classes and flag full classes coming up", () => {
    const { slots } = model.figures(NOVEMBER);
    const items = scheduleSuggestions(slots, upcoming, `${today} 06:00`);
    const names = classTemplates.map((template) => template.name);
    for (const item of items) expect(names.some((name) => item.title.includes(`「${name}」`)), item.title).toBe(true);
    for (const full of upcoming.filter((row) => row.full && row.format === "团课" && row.isVisible)) {
      expect(items.some((item) => item.live && item.title.includes(full.className) && item.title.includes("已约满"))).toBe(true);
    }
    expect(items.some((item) => !item.live && item.kind === "预警")).toBe(true);
  });

  it("flags thin classes coming up by the 偏低 rule, and nothing that has started", () => {
    const { slots } = model.figures(NOVEMBER);
    const thin = (now: string) => scheduleSuggestions(slots, upcoming, now).filter((item) => item.live && item.kind === "预警").map((item) => item.title);
    expect(thin(`${today} 06:00`)).toEqual([...lowFillClasses(upcoming, `${today} 06:00`).ids].map((id) => {
      const row = upcoming.find((item) => item.id === id)!;
      return `${row.date.slice(5)} ${row.start}「${row.className}」仅约 ${row.booked}/${row.capacity}`;
    }));
    const full = upcoming.map((row) => (row.id === "s1" ? { ...row, booked: row.capacity, full: true } : row));
    const fullTitles = (now: string) => scheduleSuggestions(slots, full, now).filter((item) => item.title.includes("已约满")).length;
    expect([fullTitles(`${today} 06:00`), fullTitles(`${today} 07:30`)]).toEqual([1, 0]);
  });
});

describe("finance", () => {
  it("payment channels add up to the period's sales and orders", () => {
    const { gross, orders } = model.figures(NOVEMBER);
    const channels = channelSplit(gross, orders);
    expect(sum(channels.map((row) => row.amount))).toBe(gross);
    expect(sum(channels.map((row) => row.orders))).toBe(orders);
  });

  it("each member's prepaid share adds up to the prepaid balance", () => {
    const today = localDate();
    const rows = prepaidByMember(members, packageProducts, today);
    const balance = prepaidBalance(members, packageProducts, today);
    expect(Math.round(sum(rows.map((row) => row.privateValue)))).toBe(balance.privateValue);
    expect(Math.round(sum(rows.map((row) => row.passValue)))).toBe(balance.passValue);
    expect(Math.round(sum(rows.map((row) => row.packValue)))).toBe(balance.packValue);
    expect(sum(rows.map((row) => row.packSessions))).toBe(balance.packSessions);
    expect(sum(rows.map((row) => row.privateSessions))).toBe(balance.privateSessions);
    expect(rows.filter((row) => row.passName).length).toBe(balance.activePasses);
    expect(rows.map((row) => row.total)).toEqual([...rows.map((row) => row.total)].sort((a, b) => b - a));
  });

  it("order to-dos match the demo orders", () => {
    const todos = orderTodos(demoOrders);
    expect(todos.pending.count).toBe(demoOrders.filter((order) => order.status === "待支付").length);
    expect(todos.refunding.count).toBe(demoOrders.filter((order) => order.status === "退款中").length);
    expect(todos.failed.count).toBe(demoOrders.filter((order) => order.status === "支付失败").length);
  });
});
