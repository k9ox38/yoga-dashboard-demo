import { describe, expect, it } from "vitest";
import { classSessions, classTemplates, packageProducts } from "../../components/data";
import { buildDemoOrders, buildDemoReconRecords, nextOrderNo, offlineAmounts, otherDiscount, type DemoOrder } from "../demoCommerce";
import { createSampleModel, ledgerStart, type ReportFilter } from "../reportSamples";

const NOW = new Date(2026, 11, 16, 15);
const TODAY = "2026-12-16";
const FROM = ledgerStart(TODAY);
const orders = buildDemoOrders(NOW);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const modelWith = (ledger: DemoOrder[]) => createSampleModel({
  templates: classTemplates, sessions: classSessions, packages: packageProducts, today: TODAY, orders: ledger, ledgerFrom: FROM,
});
const SOLD = ["已支付", "退款中", "已退款"];
const paidDay = (order: DemoOrder) => (order.paidAt ?? order.createdAt).slice(0, 10);

describe("seeded order ledger", () => {
  it("starts on the 1st of the month two months back", () => {
    expect(FROM).toBe("2026-10-01");
    expect(ledgerStart("2027-01-31")).toBe("2026-11-01");
    expect(ledgerStart("2027-03-01")).toBe("2027-01-01");
  });

  it("keeps the hand-written orders and adds routine orders up to yesterday", () => {
    for (const id of ["o01", "o03", "o04", "o05", "o09", "o11"]) expect(orders.some((order) => order.id === id), id).toBe(true);
    const routine = orders.filter((order) => order.id.startsWith("g"));
    expect(routine.length).toBeGreaterThan(15);
    for (const order of routine) {
      expect(order.createdAt.slice(0, 10) < TODAY, order.orderNo).toBe(true);
      if (order.status === "已退款") {
        expect(order.refundedAt && order.refundedAt.slice(0, 10) >= FROM, order.orderNo).toBe(true);
        expect(order.refundedAt! > order.createdAt).toBe(true);
      } else {
        expect(paidDay(order) >= FROM, order.orderNo).toBe(true);
      }
    }
  });

  it("order numbers and ids are unique, newest first", () => {
    expect(new Set(orders.map((order) => order.orderNo)).size).toBe(orders.length);
    expect(new Set(orders.map((order) => order.id)).size).toBe(orders.length);
    const created = orders.map((order) => order.createdAt);
    expect([...created].sort().reverse()).toEqual(created);
    expect(orders.some((order) => order.orderNo === nextOrderNo(orders, "2026-12-15"))).toBe(false);
  });

  it("reconciliation records still point at real orders", () => {
    const byNo = new Set(orders.map((order) => order.orderNo));
    for (const record of buildDemoReconRecords(orders, NOW)) if (record.matchedOrderNo) expect(byNo.has(record.matchedOrderNo)).toBe(true);
  });

  it("sales do not jump where the ledger starts", () => {
    const sample = createSampleModel({ templates: classTemplates, sessions: classSessions, packages: packageProducts, today: TODAY });
    const ledger = modelWith(orders);
    for (const [start, end] of [["2026-10-01", "2026-10-31"], ["2026-11-01", "2026-11-30"]]) {
      const planned = sample.figures({ start, end }).cash;
      const actual = ledger.figures({ start, end }).cash;
      expect(Math.abs(actual - planned) / planned, start).toBeLessThan(0.25);
    }
  });
});

describe("reports read the order ledger", () => {
  const model = modelWith(orders);
  const NOVEMBER = { start: "2026-11-01", end: "2026-11-30" };

  it("a period inside the ledger adds up to its orders", () => {
    const figures = model.figures(NOVEMBER);
    const sold = orders.filter((order) => SOLD.includes(order.status) && paidDay(order) >= NOVEMBER.start && paidDay(order) <= NOVEMBER.end);
    const refunded = orders.filter((order) => order.status === "已退款" && order.refundedAt && order.refundedAt.slice(0, 10) >= NOVEMBER.start && order.refundedAt.slice(0, 10) <= NOVEMBER.end);
    expect(figures.salesSource).toBe("orders");
    expect(figures.orders).toBe(sold.length);
    expect(figures.gross).toBe(sum(sold.map((order) => order.actualAmount)));
    expect(figures.refund).toBe(sum(refunded.map((order) => order.refundAmount ?? order.actualAmount)));
    expect(figures.cash).toBe(figures.gross - figures.refund);
    expect(sum(figures.channels.map((row) => row.amount))).toBe(figures.gross);
    expect(sum(figures.channels.map((row) => row.orders))).toBe(figures.orders);
    expect(sum(figures.sales.map((row) => row.amount))).toBe(figures.gross);
  });

  it("a period that starts before the ledger mixes orders and samples", () => {
    expect(model.figures({ start: "2026-07-01", end: TODAY }).salesSource).toBe("mixed");
    expect(model.figures({ start: "2026-07-01", end: "2026-09-30" }).salesSource).toBe("sample");
  });

  it("小班课 and 私教 orders add up to all orders", () => {
    const pick = (filter: ReportFilter) => model.figures(NOVEMBER, filter);
    const all = pick({ type: "全部", coach: "全部" });
    const group = pick({ type: "小班课", coach: "全部" });
    const personal = pick({ type: "私教", coach: "全部" });
    expect(group.gross + personal.gross).toBe(all.gross);
    expect(group.refund + personal.refund).toBe(all.refund);
    expect(group.orders + personal.orders).toBe(all.orders);
  });

  it("a new order, a payment and a refund show up in the report the same day", () => {
    const day = { start: TODAY, end: TODAY };
    const before = model.figures(day);
    const extra: DemoOrder = {
      ...orders.find((order) => order.status === "已支付")!,
      id: "test-new", orderNo: nextOrderNo(orders, TODAY), status: "已支付", actualAmount: 1200,
      createdAt: `${TODAY} 10:00:00`, paidAt: `${TODAY} 10:00:00`,
    };
    const added = modelWith([extra, ...orders]).figures(day);
    expect(added.cash).toBe(before.cash + 1200);
    expect(added.orders).toBe(before.orders + 1);

    const pending = orders.find((order) => order.status === "待支付")!;
    const paid = modelWith(orders.map((order) => order.id === pending.id ? { ...order, status: "已支付" as const, paidAt: `${TODAY} 11:00:00` } : order)).figures(day);
    expect(paid.gross).toBe(before.gross + pending.actualAmount);

    const refunding = orders.find((order) => order.status === "退款中")!;
    const refunded = modelWith(orders.map((order) => order.id === refunding.id ? { ...order, status: "已退款" as const, refundedAt: `${TODAY} 12:00:00` } : order)).figures(day);
    expect(refunded.refund).toBe(before.refund + (refunding.refundAmount ?? refunding.actualAmount));
    expect(refunded.cash).toBe(before.cash - (refunding.refundAmount ?? refunding.actualAmount));
  });
});

describe("线下录入's 原价, 积分抵扣 and 实付", () => {
  it("takes 原价 from the package and 实付 as 原价 − 积分抵扣, which may be lowered but not raised", () => {
    expect(offlineAmounts(680, 0, 680)).toEqual({ total: 680, due: 680, otherDiscount: 0, errors: {} });
    expect(offlineAmounts(680, 30, 650)).toEqual({ total: 680, due: 650, otherDiscount: 0, errors: {} });
    expect(offlineAmounts(680, 30, 600)).toMatchObject({ due: 650, otherDiscount: 50, errors: {} });
    expect(offlineAmounts(680, 30, 680).errors).toEqual({ paid: "实付金额不能高于 ¥650（原价 − 积分抵扣）" });
    expect(offlineAmounts(680, 680, 0).errors).toEqual({ deduction: "积分抵扣需小于原价 ¥680", paid: "实付金额需大于 0" });
    expect(offlineAmounts(680, 2.5, 677.5).errors.deduction).toBe("请输入不小于 0 的整数金额");
    expect(offlineAmounts(680, -10, 680).errors.deduction).toBe("请输入不小于 0 的整数金额");
  });

  it("finds no 其他优惠 on the sample orders, whose 实付 is always 原价 − 积分抵扣", () => {
    expect(orders.filter((order) => otherDiscount(order) > 0)).toEqual([]);
    expect(otherDiscount({ totalAmount: 680, pointsDeduction: 30, actualAmount: 600 })).toBe(50);
  });
});
