import { describe, expect, it } from "vitest";
import { buildDemoOrders, buildDemoReconRecords, demoOrders, demoReconRecords, type DemoOrder, type DemoReconRecord } from "../demoCommerce";
import { RECON_CHANNEL, autoMatch, claimedOrders, confirmRefundLine, isRefund, orderReconOverall, refundRecon, wechatRefundNo, insertByTime, matchTo, matchWarnings, orderReconStatus, payConfirmNote, possibleDuplicates, reconLink, recordPayment, statementCsvRows, unmatchRecord, unreconciledOrders, reconChanges } from "../reconciliation";

const order = (orderNo: string, payChannel: DemoOrder["payChannel"], actualAmount: number, paidAt: string, status: DemoOrder["status"] = "已支付") =>
  ({ ...demoOrders[0], id: orderNo, orderNo, payChannel, actualAmount, paidAt, createdAt: paidAt, status }) as DemoOrder;
const payment = (id: string, channel: DemoReconRecord["channel"], amount: number, tradeTime: string, matched?: { orderNo: string; status?: DemoReconRecord["matchStatus"] }) =>
  ({ id, channel, channelTradeNo: `T-${id}`, amount, currency: "CNY", tradeTime, matchStatus: matched?.status ?? (matched ? "已匹配" : "未匹配"), matchedOrderNo: matched?.orderNo, rawData: "" }) as DemoReconRecord;

describe("对账管理's sample records", () => {
  it("never match two payments, or two refunds, to one order", () => {
    for (const refund of [false, true]) {
      const orderNos = demoReconRecords.filter((record) => isRefund(record) === refund && record.matchStatus !== "未匹配").map((record) => record.matchedOrderNo);
      expect(new Set(orderNos).size).toBe(orderNos.length);
    }
  });

  it("match each payment to an order on the same channel and paid day, and each refund on its refund day", () => {
    for (const record of demoReconRecords.filter((item) => item.matchedOrderNo)) {
      const matched = demoOrders.find((item) => item.orderNo === record.matchedOrderNo)!;
      expect(RECON_CHANNEL[matched.payChannel], record.channelTradeNo).toBe(record.channel);
      const day = isRefund(record) ? matched.refundedAt! : matched.paidAt ?? matched.createdAt;
      expect(day.slice(0, 10), record.channelTradeNo).toBe(record.tradeTime.slice(0, 10));
    }
  });

  it("count 7 unmatched and 2 with the wrong amount, the rest matched; 孙菲's short bank transfer is one", () => {
    const count = (status: DemoReconRecord["matchStatus"]) => demoReconRecords.filter((record) => record.matchStatus === status).length;
    expect([count("未匹配"), count("金额不符")]).toEqual([7, 2]);
    expect(count("已匹配")).toBe(6 + demoReconRecords.filter((record) => record.id.startsWith("w-") || isRefund(record)).length);
    const short = demoReconRecords.find((record) => record.channelTradeNo === "BANK-DEMO-MISMATCH")!;
    expect(demoOrders.find((item) => item.orderNo === short.matchedOrderNo)).toMatchObject({ userName: "孙菲", packageName: "季卡", status: "待支付", actualAmount: 1800 });
  });
});

describe("the sample statement", () => {
  const routine = demoOrders.filter((item) => item.id.startsWith("g"));

  it("has each routine WeChat order's payment, already matched, with its trade number, amount and time", () => {
    const wechat = routine.filter((item) => item.payChannel === "微信支付");
    expect(wechat.length).toBeGreaterThan(10);
    for (const item of wechat) {
      expect(demoReconRecords.filter((record) => !isRefund(record) && record.matchedOrderNo === item.orderNo), item.orderNo).toEqual([
        expect.objectContaining({ channel: "微信支付", channelTradeNo: item.transactionNo, amount: item.actualAmount, tradeTime: item.paidAt, matchStatus: "已匹配" }),
      ]);
    }
  });

  it("leaves routine bank and cash orders unrecorded, as 未对账 gaps", () => {
    for (const item of routine.filter((order) => order.payChannel !== "微信支付")) {
      expect(orderReconStatus(item, demoReconRecords).status, item.orderNo).toBe("未对账");
    }
  });

  it("lists the newest payment first, with no trade number twice", () => {
    const times = demoReconRecords.map((record) => record.tradeTime);
    expect(times).toEqual([...times].sort().reverse());
    expect(new Set(demoReconRecords.map((record) => record.channelTradeNo)).size).toBe(demoReconRecords.length);
  });
});

describe("自动匹配 on the sample data", () => {
  it("pairs exactly one payment, the newest, with 林晓's order on any day, and never gives an order two payments", () => {
    for (let offset = -30; offset <= 60; offset += 3) {
      const today = new Date(2026, 11, 23 + offset, 12);
      const orders = buildDemoOrders(today);
      const { records, matched } = autoMatch(buildDemoReconRecords(orders, today), orders);
      expect(matched, today.toDateString()).toBe(1);
      const newest = records.find((record) => record.channelTradeNo === "4200002234567890")!;
      expect(orders.find((item) => item.orderNo === newest.matchedOrderNo), today.toDateString()).toMatchObject({ userName: "林晓", packageName: "10 节课时包" });
      for (const refund of [false, true]) {
        const orderNos = records.filter((record) => isRefund(record) === refund && record.matchStatus !== "未匹配").map((record) => record.matchedOrderNo);
        expect(new Set(orderNos).size, today.toDateString()).toBe(orderNos.length);
      }
    }
  });
});

describe("自动匹配", () => {
  const orders = [
    order("WX-1219", "微信支付", 680, "2026-12-19 10:35:00"),
    order("WX-1219-LATE", "微信支付", 680, "2026-12-19 18:00:00"),
    order("WX-1215", "微信支付", 680, "2026-12-15 10:00:00"),
    order("BANK-UNPAID", "银行卡", 1800, "2026-12-19 09:00:00", "待支付"),
    order("WX-1800", "微信支付", 1800, "2026-12-19 09:00:00"),
    order("CASH-TAKEN", "现金", 2200, "2026-12-21 14:00:00"),
  ];

  it("pairs a payment only with a paid order of the same amount, channel and day, the nearest in time", () => {
    const records = [
      payment("a", "微信支付", 680, "2026-12-19 11:34:00"),
      payment("b", "微信支付", 680, "2026-12-19 17:30:00"),
      payment("c", "微信支付", 680, "2026-12-19 20:00:00"),
      payment("d", "银行", 1800, "2026-12-19 09:05:00"),
      payment("e", "现金", 2200, "2026-12-21 14:00:00"),
      payment("taken", "现金", 2200, "2026-12-21 13:59:00", { orderNo: "CASH-TAKEN" }),
    ];
    const result = autoMatch(records, orders);
    expect(result.matched).toBe(2);
    expect(Object.fromEntries(result.records.map((record) => [record.id, record.matchedOrderNo ?? null]))).toEqual({
      a: "WX-1219", b: "WX-1219-LATE", c: null, d: null, e: null, taken: "CASH-TAKEN",
    });
  });

  it("leaves 已匹配 and 金额不符 payments alone", () => {
    const records = [payment("short", "银行", 1750, "2026-12-19 09:05:00", { orderNo: "BANK-UNPAID", status: "金额不符" })];
    expect(autoMatch(records, orders)).toEqual({ records, matched: 0 });
  });
});

describe("手动匹配", () => {
  it("knows which orders another payment already stands for", () => {
    const records = [payment("x", "现金", 680, "2026-12-01 10:00:00", { orderNo: "O-1" }), payment("y", "其他", 680, "2026-12-02 10:00:00")];
    expect([...claimedOrders(records)]).toEqual([["O-1", "T-x"]]);
    expect(claimedOrders(records, "x").size).toBe(0);
  });

  it("warns about a different channel, day or an unpaid order, and not when all agree", () => {
    const record = payment("w", "微信支付", 1750, "2026-12-16 20:10:00");
    expect(matchWarnings(record, order("B", "银行卡", 1800, "2026-12-16 16:05:00", "待支付"))).toEqual(["渠道不同：流水为微信支付，订单为银行卡", "订单状态为「待支付」，尚未确认收款"]);
    expect(matchWarnings(record, order("W", "微信支付", 1750, "2026-12-15 10:00:00"))).toEqual(["日期不同：流水 2026-12-16，订单 2026-12-15"]);
    expect(matchWarnings(record, order("OK", "微信支付", 1750, "2026-12-16 20:00:00"))).toEqual([]);
  });
});

describe("an order's 对账 status in 订单管理", () => {
  const find = (no: string) => demoOrders.find((item) => item.orderNo.endsWith(no) || item.id === no)!;

  it("names the payment that matches it, and the difference when it is off", () => {
    expect(orderReconStatus(find("o02"), demoReconRecords)).toMatchObject({ status: "已对账", record: { channelTradeNo: "4200002234567891" }, difference: 0 });
    expect(orderReconStatus(find("o01"), demoReconRecords)).toEqual({ status: "未对账" });
    expect(orderReconStatus(find("o03"), demoReconRecords)).toMatchObject({ status: "金额不符", record: { channelTradeNo: "BANK-DEMO-MISMATCH", amount: 1750 }, difference: -50 });
  });

  it("says 未对账 for an order whose money was taken with no payment against it, and 无需对账 otherwise", () => {
    const paid = demoOrders.find((item) => item.status === "已支付" && !demoReconRecords.some((record) => record.matchedOrderNo === item.orderNo))!;
    expect(orderReconStatus(paid, demoReconRecords).status).toBe("未对账");
    const failed = demoOrders.find((item) => item.status === "支付失败")!;
    expect(orderReconStatus(failed, demoReconRecords).status).toBe("无需对账");
    // A payment left 未匹配 doesn't count for any order.
    expect(orderReconStatus(find("o08"), demoReconRecords.map((record) => ({ ...record, matchStatus: "未匹配" as const })))).toEqual({ status: "未对账" });
  });
});

describe("取消匹配", () => {
  const orders = [order("WX-1", "微信支付", 680, "2026-12-19 10:35:00"), order("WX-2", "微信支付", 680, "2026-12-19 11:40:00")];

  it("puts the payment back to 未匹配 and frees its order", () => {
    const matched = payment("m", "微信支付", 680, "2026-12-19 10:36:00", { orderNo: "WX-1" });
    const undone = unmatchRecord({ ...matched, matchedAmount: 680 });
    expect(undone).toMatchObject({ matchStatus: "未匹配", matchedOrderNo: undefined, matchedAmount: undefined, rejectedOrderNos: ["WX-1"] });
    expect(claimedOrders([undone]).size).toBe(0);
    expect(orderReconStatus(orders[0], [undone])).toEqual({ status: "未对账" });
    expect(unmatchRecord(undone)).toBe(undone); // nothing to undo
  });

  it("works for 金额不符 too", () => {
    const short = payment("s", "银行", 1750, "2026-12-16 16:10:00", { orderNo: "B-1", status: "金额不符" });
    expect(unmatchRecord(short)).toMatchObject({ matchStatus: "未匹配", rejectedOrderNos: ["B-1"] });
  });

  it("keeps 自动匹配 from putting the same pair back, but lets it pick another order", () => {
    const undone = unmatchRecord(payment("m", "微信支付", 680, "2026-12-19 10:36:00", { orderNo: "WX-1" }));
    expect(autoMatch([undone], orders).records[0].matchedOrderNo).toBe("WX-2");
    expect(autoMatch([undone], orders.slice(0, 1))).toMatchObject({ matched: 0 });
  });

  it("warns when matching the same pair again by hand", () => {
    const undone = unmatchRecord(payment("m", "微信支付", 680, "2026-12-19 10:36:00", { orderNo: "WX-1" }));
    expect(matchWarnings(undone, orders[0])).toEqual(["这笔流水曾与该订单取消匹配"]);
    expect(matchWarnings(undone, orders[1])).toEqual([]);
  });
});

describe("登记收款", () => {
  const bank = order("B-1", "银行卡", 3200, "2026-11-18 10:00:00");
  const cash = order("C-1", "现金", 630, "2026-11-04 15:00:00");
  const now = "2026-12-23 12:00:00";

  it("records the payment matched to its order, 已匹配 when the amount agrees and 金额不符 when not", () => {
    const result = recordPayment(bank, { channelTradeNo: " BANK-123 ", amount: 3200, tradeTime: "2026-11-18 10:20" }, [], now);
    expect(result).toEqual({ record: expect.objectContaining({ channel: "银行", channelTradeNo: "BANK-123", amount: 3200, tradeTime: "2026-11-18 10:20:00", matchStatus: "已匹配", matchedOrderNo: "B-1", matchedAmount: 3200 }) });
    const short = recordPayment(cash, { channelTradeNo: "CASH-1", amount: 600, tradeTime: "2026-11-04 15:00" }, [], now);
    expect("record" in short && short.record).toMatchObject({ channel: "现金", matchStatus: "金额不符" });
    expect(orderReconStatus(bank, ["record" in result ? result.record : ([] as never)])).toMatchObject({ status: "已对账" });
  });

  it("refuses a missing or repeated trade number, no amount, a time to come, and an order that has its payment", () => {
    const taken = payment("x", "银行", 3200, "2026-11-18 10:00:00", { orderNo: "B-1" });
    expect(recordPayment(bank, { channelTradeNo: "", amount: 0, tradeTime: "" }, [], now)).toEqual({ errors: { channelTradeNo: "请填写流水号或收据号", amount: "请填写到账金额", tradeTime: "请填写到账时间" } });
    expect(recordPayment(cash, { channelTradeNo: "T-x", amount: 630, tradeTime: "2026-12-24 09:00" }, [taken], now)).toEqual({ errors: { channelTradeNo: "该流水号已在对账管理中，请勿重复登记", tradeTime: "到账时间不能晚于现在" } });
    expect(recordPayment(bank, { channelTradeNo: "NEW", amount: 3200, tradeTime: "2026-11-18 10:00" }, [taken], now)).toEqual({ errors: { channelTradeNo: "该订单已有对应流水" } });
  });

  it("points at unmatched payments of the same channel and amount, unless un-matched from this order before", () => {
    const records = [
      payment("same", "银行", 3200, "2026-11-19 09:00:00"),
      payment("other-amount", "银行", 3100, "2026-11-19 09:00:00"),
      payment("other-channel", "微信支付", 3200, "2026-11-19 09:00:00"),
      payment("matched", "银行", 3200, "2026-11-19 09:00:00", { orderNo: "B-9" }),
      { ...payment("rejected", "银行", 3200, "2026-11-19 09:00:00"), rejectedOrderNos: ["B-1"] },
    ];
    expect(possibleDuplicates(bank, records).map((record) => record.id)).toEqual(["same"]);
    expect(matchTo(records[0], bank)).toMatchObject({ matchStatus: "已匹配", matchedOrderNo: "B-1", matchedAmount: 3200 });
    expect(matchTo(records[1], bank)).toMatchObject({ matchStatus: "金额不符" });
  });

  it("files the new payment by time in a newest-first list", () => {
    const list = [payment("a", "银行", 1, "2026-12-20 10:00:00"), payment("b", "银行", 1, "2026-11-01 10:00:00")];
    expect(insertByTime(list, payment("n", "银行", 1, "2026-11-18 10:00:00")).map((record) => record.id)).toEqual(["a", "n", "b"]);
    expect(insertByTime(list, payment("o", "银行", 1, "2026-10-01 10:00:00")).map((record) => record.id)).toEqual(["a", "b", "o"]);
  });
});

describe("去对账管理 from an order", () => {
  it("opens the payment that stands for the order, 已匹配 or 金额不符", () => {
    const records = [payment("p1", "微信支付", 680, "2026-12-19 10:36:00", { orderNo: "WX-1" }), payment("p2", "银行", 1750, "2026-12-16 16:10:00", { orderNo: "B-1", status: "金额不符" })];
    expect(reconLink(order("WX-1", "微信支付", 680, "2026-12-19 10:35:00"), records)).toEqual({ orderNo: "WX-1", recordId: "p1" });
    expect(reconLink(order("B-1", "银行卡", 1800, "2026-12-16 16:05:00", "待支付"), records)).toEqual({ orderNo: "B-1", recordId: "p2" });
  });

  it("otherwise shows the order's channel on its paid day, ignoring payments left 未匹配", () => {
    const records = [payment("p3", "现金", 630, "2026-11-04 12:00:00")];
    expect(reconLink(order("C-1", "现金", 630, "2026-11-04 11:46:00"), records)).toEqual({ orderNo: "C-1", channel: "现金", day: "2026-11-04" });
    expect(reconLink(order("B-2", "银行卡", 3200, "2026-11-18 09:18:00"), [])).toEqual({ orderNo: "B-2", channel: "银行", day: "2026-11-18" });
  });

  it("finds 林晓's sample payment on her order's channel and day", () => {
    const link = reconLink(demoOrders.find((item) => item.id === "o01")!, demoReconRecords);
    expect(demoReconRecords.filter((record) => record.channel === link.channel && record.tradeTime.startsWith(link.day!)).map((record) => record.channelTradeNo)).toContain("4200002234567890");
  });
});

describe("数据报表's 未对账 orders", () => {
  it("counts the same orders as 订单管理's 未对账 filter, with their total and channels", () => {
    const open = demoOrders.filter((item) => orderReconStatus(item, demoReconRecords).status === "未对账");
    const result = unreconciledOrders(demoOrders, demoReconRecords);
    expect(result.count).toBe(open.length);
    expect(result.amount).toBe(open.reduce((sum, item) => sum + item.actualAmount, 0));
    expect(result.byChannel.reduce((sum, [, count]) => sum + count, 0)).toBe(open.length);
    expect(result.byChannel.every(([, count]) => count > 0)).toBe(true);
  });

  it("drops an order once a payment is matched to it, 金额不符 included", () => {
    const orders = [order("B-1", "银行卡", 3200, "2026-11-18 09:18:00"), order("C-1", "现金", 3150, "2026-11-15 17:52:00"), order("U-1", "银行卡", 1800, "2026-12-16 16:05:00", "待支付")];
    expect(unreconciledOrders(orders, [])).toEqual({ count: 2, amount: 6350, byChannel: [["银行卡", 1], ["现金", 1]] });
    const short = payment("s", "现金", 3100, "2026-11-15 18:00:00", { orderNo: "C-1", status: "金额不符" });
    expect(unreconciledOrders(orders, [short])).toEqual({ count: 1, amount: 3200, byChannel: [["银行卡", 1]] });
  });
});

describe("确认支付's 对账 note", () => {
  it("warns about 孙菲's ¥50 short bank transfer before her order is marked paid", () => {
    const sun = demoOrders.find((item) => item.id === "o03")!;
    const note = payConfirmNote(sun, demoReconRecords);
    expect(note.tone).toBe("warn");
    expect(note.lines[0]).toMatch(/^对账管理中匹配的流水 BANK-DEMO-MISMATCH（银行 ¥1,750 · \d\d-\d\d 16:10）比订单少 ¥50$/);
    expect(note.lines[1]).toBe("确认后订单记为已支付 ¥1,800，该流水仍为「金额不符」，需人工核查");
  });

  it("says when a matched payment agrees, and when there is none yet", () => {
    const unpaid = order("B-1", "银行卡", 1800, "2026-12-16 16:05:00", "待支付");
    const exact = payment("e", "银行", 1800, "2026-12-16 16:10:00", { orderNo: "B-1" });
    expect(payConfirmNote(unpaid, [exact])).toEqual({ tone: "ok", lines: ["已有匹配流水 T-e（银行 ¥1,800 · 12-16 16:10），金额一致"] });
    expect(payConfirmNote(unpaid, [])).toEqual({ tone: "none", lines: ["对账管理中暂无该订单的流水，确认后订单显示为「未对账」，可在订单详情中「登记收款」"] });
    expect(payConfirmNote(order("W-1", "微信支付", 680, "2026-12-16 16:05:00", "待支付"), [])).toEqual({ tone: "none", lines: ["对账管理中暂无该订单的流水，确认后订单显示为「未对账」"] });
    const over = payment("o", "银行", 1900, "2026-12-16 16:10:00", { orderNo: "B-1", status: "金额不符" });
    expect(payConfirmNote(unpaid, [over]).lines[0]).toContain("比订单多 ¥100");
  });
});

describe("refunds in 对账", () => {
  const refunded = (no: string, channel: DemoOrder["payChannel"], paid: number, refund: number, refundedAt: string) =>
    ({ ...order(no, channel, paid, "2026-11-14 10:00:00", "已退款"), refundAmount: refund, refundedAt, transactionNo: "4200001111111111" }) as DemoOrder;
  const refundOut = (id: string, channel: DemoReconRecord["channel"], amount: number, tradeTime: string, matched?: { orderNo: string; status?: DemoReconRecord["matchStatus"] }) =>
    ({ ...payment(id, channel, amount, tradeTime, matched), kind: "退款" }) as DemoReconRecord;

  it("puts every finished sample refund on the statement, matched, on its refund day", () => {
    for (const item of demoOrders.filter((order) => order.status === "已退款")) {
      expect(refundRecon(item, demoReconRecords), item.orderNo).toMatchObject({ status: "已对账", record: { kind: "退款", amount: item.refundAmount, tradeTime: item.refundedAt } });
    }
    expect(demoReconRecords.filter(isRefund).length).toBe(demoOrders.filter((order) => order.status === "已退款").length);
  });

  it("keeps the two directions apart: a refund line is not the order's payment", () => {
    const item = refunded("R-1", "微信支付", 680, 680, "2026-11-17 16:41:00");
    const records = [refundOut("out", "微信支付", 680, "2026-11-17 16:41:00", { orderNo: "R-1" })];
    expect(orderReconStatus(item, records)).toEqual({ status: "未对账" });
    expect(refundRecon(item, records)).toMatchObject({ status: "已对账", difference: 0 });
    expect(claimedOrders(records).size).toBe(0);
    expect(claimedOrders(records, undefined, "退款").get("R-1")).toBe("T-out");
  });

  it("counts a refunded order as 已对账 only when both its payment and its refund are matched", () => {
    const item = refunded("R-1", "微信支付", 680, 680, "2026-11-17 16:41:00");
    const paymentIn = payment("in", "微信支付", 680, "2026-11-14 10:00:00", { orderNo: "R-1" });
    const out = refundOut("out", "微信支付", 680, "2026-11-17 16:41:00", { orderNo: "R-1" });
    expect(orderReconOverall(item, [paymentIn, out])).toBe("已对账");
    expect(orderReconOverall(item, [paymentIn])).toBe("未对账");
    expect(orderReconOverall(item, [out])).toBe("未对账");
    expect(orderReconOverall(item, [paymentIn, { ...out, amount: 600, matchStatus: "金额不符" }])).toBe("金额不符");
    expect(unreconciledOrders([item], [paymentIn])).toMatchObject({ count: 1 });
    const refunding: DemoOrder = { ...item, status: "退款中", refundedAt: undefined };
    expect(orderReconOverall(refunding, [paymentIn])).toBe("已对账");
  });

  it("auto-matches a refund to the refunded order with the same refund amount, channel and refund day", () => {
    const orders = [refunded("R-1", "微信支付", 680, 680, "2026-11-17 16:41:00"), { ...order("P-1", "微信支付", 680, "2026-11-17 16:00:00") }];
    const { records } = autoMatch([refundOut("out", "微信支付", 680, "2026-11-17 16:42:00")], orders);
    expect(records[0]).toMatchObject({ matchStatus: "已匹配", matchedOrderNo: "R-1", matchedAmount: 680 });
    expect(matchWarnings(refundOut("x", "微信支付", 680, "2026-11-18 09:00:00"), orders[0])).toEqual(["日期不同：流水 2026-11-18，退款 2026-11-17"]);
    expect(matchWarnings(refundOut("x", "微信支付", 680, "2026-11-17 16:00:00"), orders[1])).toEqual(["订单状态为「已支付」，尚未完成退款"]);
  });

  it("确认退款 numbers WeChat refunds itself and needs a number for cash or bank, once per order", () => {
    const wx = { ...order("W-1", "微信支付", 680, "2026-12-01 10:00:00", "退款中"), transactionNo: "4200002223953612", refundAmount: 680 } as DemoOrder;
    expect(wechatRefundNo(wx)).toBe("5000002223953612");
    expect(confirmRefundLine(wx, "", [], "2026-12-23 12:00:00")).toEqual({ record: expect.objectContaining({ kind: "退款", channel: "微信支付", channelTradeNo: "5000002223953612", amount: 680, tradeTime: "2026-12-23 12:00:00", matchStatus: "已匹配", matchedOrderNo: "W-1" }) });
    const cash = { ...order("C-1", "现金", 680, "2026-12-14 11:30:00", "退款中"), refundAmount: 680 } as DemoOrder;
    expect(confirmRefundLine(cash, " ", [], "2026-12-23 12:00:00")).toEqual({ error: "请填写退款凭证号" });
    expect(confirmRefundLine(cash, "CASH-R-1", [payment("t", "现金", 1, "2026-12-01 10:00:00")], "2026-12-23 12:00:00")).toMatchObject({ record: { channel: "现金", channelTradeNo: "CASH-R-1" } });
    expect(confirmRefundLine(cash, "T-t", [payment("t", "现金", 1, "2026-12-01 10:00:00")], "2026-12-23 12:00:00")).toEqual({ error: "该凭证号已在对账管理中，请勿重复登记" });
    expect(confirmRefundLine(cash, "CASH-R-2", [refundOut("o", "现金", 680, "2026-12-20 10:00:00", { orderNo: "C-1" })], "2026-12-23 12:00:00")).toEqual({ error: "该订单已有退款流水" });
  });
});

describe("导出对账单", () => {
  it("heads the file with the filter and totals, and lists each line with its order and difference", () => {
    const orders = [
      { ...order("O-1", "微信支付", 680, "2026-12-09 10:15:00", "已退款"), userName: "吴桐", packageName: "5 节体验包", refundAmount: 680, refundedAt: "2026-12-09 16:42:00" } as DemoOrder,
    ];
    const records: DemoReconRecord[] = [
      { ...payment("in", "微信支付", 660, "2026-12-09 10:15:55", { orderNo: "O-1", status: "金额不符" }), matchedAmount: 680 },
      { ...payment("out", "微信支付", 680, "2026-12-09 16:42:18", { orderNo: "O-1" }), kind: "退款", matchedAmount: 680 },
      payment("loose", "现金", 2200, "2026-12-22 14:00:00"),
    ];
    const rows = statementCsvRows(records, orders, { channel: "微信支付", from: "2026-12-01" }, "2026-12-23 18:00:00");
    expect(rows.slice(0, 3)).toEqual([
      ["对账单", "导出时间 2026-12-23 18:00:00"],
      ["筛选", "渠道 微信支付", "状态 全部", "类型 收款与退款", "2026-12-01 至 最近"],
      ["合计", "收款 2 笔 ¥2860.00", "退款 1 笔 ¥680.00", "净额 ¥2180.00", "待处理 2 笔"],
    ]);
    expect(rows[4][0]).toBe("类型");
    expect(rows.slice(5)).toEqual([
      ["收款", "微信支付", "T-in", "660.00", "CNY", "2026-12-09 10:15:55", "金额不符", "O-1", "吴桐", "5 节体验包", "680.00", "-20.00"],
      ["退款", "微信支付", "T-out", "-680.00", "CNY", "2026-12-09 16:42:18", "已匹配", "O-1", "吴桐", "5 节体验包", "-680.00", "0.00"],
      ["收款", "现金", "T-loose", "2200.00", "CNY", "2026-12-22 14:00:00", "未匹配", "", "", "", "", ""],
    ]);
  });
});

describe("恢复演示数据", () => {
  it("counts what 对账 changed since the sample statement: added lines, and lines whose match changed", () => {
    const initial = [payment("a", "微信支付", 680, "2026-12-01 10:00:00", { orderNo: "O-1" }), payment("b", "银行", 3200, "2026-12-02 10:00:00"), payment("c", "现金", 500, "2026-12-03 10:00:00")];
    expect(reconChanges(initial, initial)).toEqual({ added: 0, rematched: 0, removed: 0, total: 0 });
    const now = [
      { ...initial[0], matchStatus: "未匹配" as const, matchedOrderNo: undefined, rejectedOrderNos: ["O-1"] }, // 取消匹配
      { ...initial[1], matchStatus: "已匹配" as const, matchedOrderNo: "O-2" }, // 匹配
      initial[2],
      payment("d", "现金", 680, "2026-12-24 10:00:00", { orderNo: "O-3" }), // 登记收款
    ];
    expect(reconChanges(now, initial)).toEqual({ added: 1, rematched: 2, removed: 0, total: 3 });
    // A pair that was un-matched and then matched again by hand still differs from the sample (自动匹配 now skips it).
    expect(reconChanges([{ ...initial[0], rejectedOrderNos: ["O-9"] }, initial[1], initial[2]], initial).rematched).toBe(1);
    expect(reconChanges(demoReconRecords, demoReconRecords).total).toBe(0);
  });
});
