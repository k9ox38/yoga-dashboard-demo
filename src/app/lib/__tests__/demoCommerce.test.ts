import { describe, expect, it } from "vitest";
import { members, packageProducts } from "../../components/data";
import {
  buildDemoOrders,
  buildDemoReconRecords,
  buildMonthlyRevenue,
  currentMonthPaidRevenue,
  ordersRefFromDemo,
  paidRevenueTotal,
} from "../demoCommerce";
import { computeMonthlyStatus } from "../cardStatus";
import { addDays, daysBetween, localDate, parseLocalDate, recentMonthKeys } from "../dates";
import { ledgerStart } from "../reportSamples";

describe("demo commerce coherence", () => {
  it("orders reference real members and package codes", () => {
    const orders = buildDemoOrders(new Date(2026, 10, 17));
    const memberIds = new Set(members.map((m) => m.id));
    const codes = new Set(packageProducts.map((p) => p.code));
    for (const order of orders) {
      expect(memberIds.has(order.memberId)).toBe(true);
      expect(codes.has(order.packageCode)).toBe(true);
      expect(order.userName).toBe(members.find((m) => m.id === order.memberId)?.name);
      expect(order.packageName).toBe(packageProducts.find((p) => p.id === order.packageId)?.name);
      expect(order.packageCode.startsWith("PKG-000")).toBe(true);
      expect(order.userName).not.toMatch(/王玲|赵一/);
    }
  });

  it("recon records match demo order numbers when linked", () => {
    const orders = buildDemoOrders(new Date(2026, 10, 17));
    const recon = buildDemoReconRecords(orders, new Date(2026, 10, 17));
    const byNo = Object.fromEntries(orders.map((o) => [o.orderNo, o]));
    for (const row of recon) {
      if (row.matchedOrderNo) {
        expect(byNo[row.matchedOrderNo]).toBeTruthy();
      }
    }
    expect(ordersRefFromDemo(orders).length).toBeGreaterThan(0);
  });

  it("monthly revenue is paid-order sums only; empty months are zero", () => {
    const anchor = new Date(2026, 10, 17);
    const orders = buildDemoOrders(anchor);
    const chart = buildMonthlyRevenue(orders, anchor);
    const months = recentMonthKeys(6, anchor);
    expect(chart).toHaveLength(6);
    expect(chart[chart.length - 1]?.month).toBe("11月");

    const paid = orders.filter((order) => order.status === "已支付");
    const byKey: Record<string, number> = {};
    for (const order of paid) {
      const stamp = (order.paidAt ?? order.createdAt).slice(0, 7);
      byKey[stamp] = (byKey[stamp] ?? 0) + order.actualAmount;
    }

    chart.forEach((bar, index) => {
      const key = months[index]?.key;
      expect(bar.revenue).toBe(byKey[key!] ?? 0);
    });

    const windowSum = chart.reduce((sum, bar) => sum + bar.revenue, 0);
    const paidInWindow = paid
      .filter((order) => {
        const stamp = (order.paidAt ?? order.createdAt).slice(0, 7);
        return months.some((month) => month.key === stamp);
      })
      .reduce((sum, order) => sum + order.actualAmount, 0);
    expect(windowSum).toBe(paidInWindow);
    expect(windowSum).toBeLessThanOrEqual(paidRevenueTotal(orders));

    // Months with no paid orders must stay at zero (no filler).
    const emptyKeys = months.filter((month) => !byKey[month.key]).map((month) => month.key);
    expect(emptyKeys.length).toBeGreaterThan(0);
    emptyKeys.forEach((key) => {
      const index = months.findIndex((month) => month.key === key);
      expect(chart[index]?.revenue).toBe(0);
    });

    expect(currentMonthPaidRevenue(orders, anchor)).toBe(chart[chart.length - 1]?.revenue);
  });
});

describe("member seed status agreement", () => {
  it("list status matches date helper for every seeded member", () => {
    const today = localDate();
    for (const member of members) {
      expect(member.monthlyStatus).toBe(computeMonthlyStatus(member, today));
      const pass = member.cards.find((card) => card.packageId === member.monthlyPackageId);
      if (pass?.expireAt) {
        expect(member.expiry).toBe(pass.expireAt);
      }
    }
  });
});

describe("who bought each pass", () => {
  // Seed members are dated from the real today, so the ledger is built for it too.
  const today = localDate();
  const orders = buildDemoOrders();
  const from = ledgerStart(today);
  /** How many terms of the member's pass start inside the ledger (a not-yet-activated pass is one purchase). */
  const termsInLedger = (member: (typeof members)[number]) => {
    const days = packageProducts.find((p) => p.id === member.monthlyPackageId)?.validDays ?? 0;
    if (!member.monthlyActivatedAt || !member.expiry) return 1;
    let count = 0;
    for (let start = addDays(member.expiry, 1 - days); start >= from && start >= member.monthlyActivatedAt; start = addDays(start, -days)) count += 1;
    return count;
  };

  it("only members holding a pass buy it", () => {
    for (const order of orders.filter((item) => ["p4", "p5"].includes(item.packageId))) {
      expect(members.find((m) => m.id === order.memberId)?.monthlyPackageId, order.orderNo).toBe(order.packageId);
    }
  });

  it("no holder has bought more passes since the ledger began than their card has terms, but one", () => {
    for (const member of members.filter((m) => m.monthlyPackageId)) {
      const bought = orders.filter((item) => item.memberId === member.id && item.packageId === member.monthlyPackageId && item.status === "已支付");
      expect(bought.length, `${member.name} 的${member.monthlyPackageId}`).toBeLessThanOrEqual(termsInLedger(member) + 1);
    }
  });

  it("every not-yet-activated pass has the paid order that bought it", () => {
    for (const member of members.filter((m) => m.monthlyPackageId && !m.monthlyActivatedAt)) {
      const bought = orders.filter((item) => item.memberId === member.id && item.packageId === member.monthlyPackageId && item.status === "已支付");
      expect(bought.length, member.name).toBeGreaterThanOrEqual(1);
    }
  });

  it("a not-yet-activated pass keeps its purchase date from day to day until it is a month old", () => {
    const pending = members.filter((m) => m.monthlyPackageId && !m.monthlyActivatedAt && !m.monthlyRefunded);
    expect(pending.length).toBeGreaterThan(0);
    const boughtOn = (day: string) => {
      const paid = buildDemoOrders(parseLocalDate(day)).filter((item) => item.status === "已支付" && item.paidAt);
      return new Map(pending.map((member) => [member.id, paid
        .filter((item) => item.memberId === member.id && item.packageId === member.monthlyPackageId)
        .map((item) => item.paidAt!.slice(0, 10)).sort().at(-1)]));
    };
    let previous = boughtOn(addDays(today, -31));
    for (let offset = -30; offset <= 60; offset += 1) {
      const day = addDays(today, offset);
      const current = boughtOn(day);
      for (const member of pending) {
        const bought = current.get(member.id);
        expect(bought, `${member.name} on ${day}`).toBeDefined();
        const waited = daysBetween(bought!, day);
        expect(waited >= 1 && waited <= 30, `${member.name} on ${day}: bought ${bought}`).toBe(true);
        const before = previous.get(member.id)!;
        // Same order as yesterday, or yesterday's had just reached 30 days and a newer one took over.
        if (bought !== before) expect([daysBetween(before, day), waited], `${member.name} on ${day}: ${before} → ${bought}`).toEqual([31, 1]);
      }
      previous = current;
    }
  });

  it("a not-yet-activated pass was bought within the last month", () => {
    for (const member of members.filter((m) => m.monthlyPackageId && !m.monthlyActivatedAt)) {
      for (const order of orders.filter((item) => item.memberId === member.id && item.packageId === member.monthlyPackageId && item.status === "已支付")) {
        expect(order.paidAt!.slice(0, 10) >= addDays(today, -30), member.name).toBe(true);
      }
    }
  });
});
