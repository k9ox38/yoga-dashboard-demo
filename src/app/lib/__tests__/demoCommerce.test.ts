import { describe, expect, it } from "vitest";
import { classSessions, classTemplates, members, packageProducts } from "../../components/data";
import {
  buildDemoOrders,
  buildDemoReconRecords,
  cashReceived,
  ordersRefFromDemo,
} from "../demoCommerce";
import { computeMonthlyStatus } from "../cardStatus";
import { addDays, daysBetween, localDate, parseLocalDate } from "../dates";
import { createSampleModel, ledgerStart } from "../reportSamples";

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

  it("现金收入 counts sold orders on the day paid, less refunds on the day refunded; 退款中 still counts", () => {
    const anchor = new Date(2026, 10, 17);
    const orders = buildDemoOrders(anchor);
    const amount = (list: typeof orders, pick: (order: (typeof orders)[number]) => number) => list.reduce((sum, order) => sum + pick(order), 0);
    const sold = orders.filter((order) => ["已支付", "退款中", "已退款"].includes(order.status));
    const refunded = orders.filter((order) => order.status === "已退款");
    expect(cashReceived(orders)).toBe(amount(sold, (order) => order.actualAmount) - amount(refunded, (order) => order.refundAmount ?? order.actualAmount));
    // A 退款中 order's money is still the studio's; an unpaid or closed one never was.
    const refunding = orders.find((order) => order.status === "退款中")!;
    expect(cashReceived(orders.map((order) => order.id === refunding.id ? { ...order, status: "已关闭" as const } : order))).toBe(cashReceived(orders) - refunding.actualAmount);
    // Paid in one month and refunded in the next: +amount then −amount.
    const paid = { ...refunding, status: "已退款" as const, paidAt: "2026-10-30 10:00:00", refundedAt: "2026-11-02 10:00:00", refundAmount: refunding.actualAmount };
    expect([cashReceived([paid], "2026-10-01", "2026-10-31"), cashReceived([paid], "2026-11-01", "2026-11-30")]).toEqual([paid.actualAmount, -paid.actualAmount]);
  });

  it("gives the same month as 数据报表's 现金收入", () => {
    const today = "2026-11-17";
    const orders = buildDemoOrders(parseLocalDate(today));
    const model = createSampleModel({ templates: classTemplates, sessions: classSessions, packages: packageProducts, today, orders, ledgerFrom: ledgerStart(today) });
    for (const range of [{ start: "2026-11-01", end: today }, { start: "2026-10-01", end: "2026-10-31" }]) {
      expect(cashReceived(orders, range.start, range.end), range.start).toBe(model.figures(range).cash);
    }
  });
});

describe("member seed status agreement", () => {
  it("list status matches date helper for every seeded member", () => {
    const today = localDate();
    for (const member of members) {
      expect(member.monthlyStatus).toBe(computeMonthlyStatus(member, today));
      // The member's pass runs to the last day of their newest term (a renewal, when they hold one).
      const ends = member.cards.filter((card) => card.packageId === member.monthlyPackageId && card.expireAt).map((card) => card.expireAt!).sort();
      if (ends.length) expect(member.expiry, member.name).toBe(ends[ends.length - 1]);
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
