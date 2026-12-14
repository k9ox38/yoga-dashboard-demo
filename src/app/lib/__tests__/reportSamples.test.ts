import { describe, expect, it } from "vitest";
import { classSessions, classTemplates, instructors, members, packageProducts } from "../../components/data";
import { addDays, localDate, recentMonthKeys } from "../dates";
import { demoOrders } from "../demoCommerce";
import { orderTodos, prepaidBalance, prepaidByMember, upcomingGroupLoad, upcomingSessions } from "../reportMetrics";
import {
  PERIOD_DAYS, SAMPLE_CASH_HISTORY, SAMPLE_PRIVATE_SESSIONS, SAMPLE_WEEKS, attendanceRate, cancelRate, channelSplit,
  coachRows, courseRows, financeMonths, groupFill, noShowRate, periodAttended, periodSessions, salesRows,
  scheduleSuggestions, slotRows, weekTotals,
} from "../reportSamples";

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

describe("slot model: every tab adds up to the same period totals", () => {
  const slots = slotRows(classTemplates, classSessions);
  const courses = courseRows(classTemplates, classSessions);
  const coaches = coachRows(instructors, classTemplates, classSessions);

  it("slots take their coach from the class at the same time on the schedule", () => {
    const morning = slots.find((slot) => slot.classId === "t1" && slot.time === "07:00");
    expect(morning?.coach).toBe(classSessions.find((session) => session.classId === "t1" && session.start === "07:00")?.instructor);
    // 深度放松 runs twice with different coaches.
    const relax = slots.filter((slot) => slot.classId === "t3").map((slot) => slot.coach);
    expect(new Set(relax).size).toBe(2);
  });

  it("the course table adds up to the period's sessions and attendances", () => {
    expect(sum(courses.map((row) => row.sessions))).toBe(periodSessions(slots).total);
    expect(sum(courses.map((row) => row.attended))).toBe(periodAttended(slots));
  });

  it("the coach table adds up to the same totals", () => {
    expect(sum(coaches.map((row) => row.sessions))).toBe(periodSessions(slots).total);
    expect(sum(coaches.map((row) => row.attended))).toBe(periodAttended(slots));
    expect(sum(coaches.map((row) => row.privateSessions))).toBe(SAMPLE_PRIVATE_SESSIONS);
  });

  it("coach rows are real coaches; the disabled coach with no classes is left out", () => {
    for (const row of coaches) expect(instructors.some((item) => item.name === row.name && item.id === row.id), row.name).toBe(true);
    const disabled = instructors.filter((item) => item.status === "禁用").map((item) => item.name);
    expect(coaches.some((row) => disabled.includes(row.name))).toBe(false);
  });

  it("group fill is the average of every scheduled slot and stays a percentage", () => {
    const fill = groupFill(slots);
    expect(fill).toBeGreaterThan(0);
    expect(fill).toBeLessThanOrEqual(100);
    for (const row of coaches) if (row.fill != null) expect(row.fill).toBeLessThanOrEqual(100);
  });

  it("the weekly attendance chart runs at the same rate as the period total", () => {
    const recent = weekTotals(SAMPLE_WEEKS.slice(-4));
    const perPeriod = (recent.attended / 4) * (PERIOD_DAYS / 7);
    expect(Math.abs(perPeriod - periodAttended(slots)) / periodAttended(slots)).toBeLessThan(0.05);
  });

  it("weekly rates are percentages with one decimal", () => {
    const totals = { attended: 93, absent: 7, cancelled: 10 };
    expect(attendanceRate(totals)).toBe(93);
    expect(noShowRate(totals)).toBe(7);
    expect(cancelRate(totals)).toBe(9.1);
    expect(attendanceRate({ attended: 0, absent: 0, cancelled: 0 })).toBe(0);
  });
});

describe("live schedule data", () => {
  const today = localDate();
  const upcoming = upcomingSessions(classSessions, classTemplates, today);

  it("upcoming classes cover today and the next 6 days, in time order", () => {
    expect(upcoming.length).toBeGreaterThan(0);
    for (const row of upcoming) {
      expect(row.date >= today && row.date <= addDays(today, 6)).toBe(true);
    }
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

  it("suggestions name real classes and flag full classes coming up", () => {
    const slots = slotRows(classTemplates, classSessions);
    const items = scheduleSuggestions(slots, upcoming);
    const names = classTemplates.map((template) => template.name);
    for (const item of items) expect(names.some((name) => item.title.includes(`「${name}」`)), item.title).toBe(true);
    for (const full of upcoming.filter((row) => row.full && row.format === "团课" && row.isVisible)) {
      expect(items.some((item) => item.live && item.title.includes(full.className) && item.title.includes("已约满"))).toBe(true);
    }
    expect(items.some((item) => !item.live && item.kind === "预警")).toBe(true);
  });
});

describe("finance", () => {
  const sales = salesRows(packageProducts);
  const gross = sum(sales.map((row) => row.amount));
  const orders = sum(sales.map((row) => row.orders));

  it("payment channels add up to the period's sales and orders", () => {
    const channels = channelSplit(gross, orders);
    expect(sum(channels.map((row) => row.amount))).toBe(gross);
    expect(sum(channels.map((row) => row.orders))).toBe(orders);
  });

  it("monthly rows end with the selected period and keep sales = cash + refunds", () => {
    const months = financeMonths(recentMonthKeys(12, new Date(2026, 10, 15, 12)), { cash: 16800, orders, refund: 680 });
    expect(months).toHaveLength(12);
    expect(months[11]).toMatchObject({ key: "2026-11", cash: 16800, refund: 680, gross: 17480 });
    expect(months[10].cash).toBe(SAMPLE_CASH_HISTORY[10]);
    for (const month of months) {
      expect(month.gross).toBe(month.cash + month.refund);
      expect(month.netPrepaid).toBe(month.cash - month.recognised);
    }
  });

  it("each member's prepaid share adds up to the prepaid balance", () => {
    const today = localDate();
    const rows = prepaidByMember(members, packageProducts, today);
    const balance = prepaidBalance(members, packageProducts, today);
    expect(Math.round(sum(rows.map((row) => row.privateValue)))).toBe(balance.privateValue);
    expect(Math.round(sum(rows.map((row) => row.passValue)))).toBe(balance.passValue);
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
