import { describe, expect, it } from "vitest";
import { classSessions, classTemplates, members, packageProducts, reservations, type Member, type Reservation } from "../../components/data";
import { demoOrders } from "../demoCommerce";
import { isMonthlyBookable, privateStatus } from "../cardStatus";
import { addDays, daysBetween, localDate } from "../dates";
import { atRiskMembers, prepaidBalance, prepaidByMember, recentlyActiveMembers } from "../reportMetrics";
import { alreadyBooked, applyBookingStatus, bookingEligibility, bookingOutcome, canBookClass, cardForOrder, chargeForBooking, grantCard, groupPackFor, lastClassDate, passActivationText, refundCard, withOrderCards, withPassActivation } from "../memberCards";
import { recognitionOn } from "../recognition";

// Seed members are dated from the real today, so these tests are too.
const today = localDate();
const opts = { today, actor: "测试" };
const pkg = (id: string) => packageProducts.find((item) => item.id === id)!;
const member = (id: string) => members.find((item) => item.id === id)!;
const order = (id: string) => demoOrders.find((item) => item.id === id)!;
const replace = (list: Member[], next: Member) => list.map((item) => item.id === next.id ? next : item);
const balance = (list: Member[]) => prepaidBalance(list, packageProducts, today);

describe("paying an order gives the member its card", () => {
  it("a 季卡 renewal starts when the current pass ends, and 预收余额 rises by its full price", () => {
    const o03 = order("o03");
    expect(o03.status).toBe("待支付");
    const before = member(o03.memberId);
    const after = grantCard(before, pkg(o03.packageId), { ...opts, order: o03 });
    const card = after.cards[0];
    expect(card.orderId).toBe("o03");
    expect(card.expireAt).toBe(addDays(before.expiry!, 90));
    expect(after.expiry).toBe(card.expireAt);
    expect(after.activities[0].description).toContain(o03.orderNo);
    expect(cardForOrder(after, o03)).toBe(card);
    expect(balance(replace(members, after)).passValue - balance(members).passValue).toBe(1800);
  });

  it("a private pack adds its sessions and their value", () => {
    const before = { ...member("M000129"), privateRefunded: true };
    const after = grantCard(before, pkg("p6"), opts);
    expect(after.privateRemaining).toBe(before.privateRemaining + 10);
    expect(after.privateRefunded).toBe(false);
    expect(balance(replace(members, after)).privateValue - balance(replace(members, before)).privateValue).toBe(3200);
  });
});

describe("refunding an order ends its card", () => {
  it("refunding the only 月卡 leaves the member with no pass and nothing prepaid on it", () => {
    const before = member("M000148"); // 陆雪 holds no card
    const bought = grantCard(before, pkg("p4"), { ...opts, order: { id: "x0", orderNo: "ORD-X0" } });
    const card = bought.cards[0];
    expect(card.expireAt).toBe(addDays(today, 29));
    const after = refundCard(bought, card.id, packageProducts, { ...opts, order: { orderNo: "ORD-X0" }, amount: 680 });
    expect(after.cards.find((item) => item.id === card.id)?.refunded).toBe(true);
    expect(after.monthlyStatus).toBe("暂无月卡");
    expect(after.expiry).toBeUndefined();
    expect(isMonthlyBookable(after, today)).toBe(false);
    expect(prepaidByMember(replace(members, after), packageProducts, today).find((row) => row.id === before.id)?.passName).toBeUndefined();
    expect(after.activities[0].description).toContain("ORD-X0");
    expect(refundCard(after, card.id, packageProducts, opts)).toBe(after);
  });

  it("refunding 王蕾's 12-18 renewal hands back to the 月卡 she is on now", () => {
    const o02 = order("o02");
    const before = member(o02.memberId);
    const card = cardForOrder(before, o02)!;
    expect(card.id).toBe(`${before.id}-pass-renewal-1`);
    const current = before.cards.find((item) => item.id === `${before.id}-pass`)!;
    const after = refundCard(before, card.id, packageProducts, { ...opts, order: o02, amount: o02.actualAmount });
    expect(after.expiry).toBe(current.expireAt);
    expect(isMonthlyBookable(after, today)).toBe(true);
    expect(balance(replace(members, after)).passValue).toBeCloseTo(balance(members).passValue - 680);
  });

  it("refunding a renewal hands back to the pass it extended", () => {
    const before = member("M000140");
    const renewed = grantCard(before, pkg("p5"), { ...opts, order: { id: "x1", orderNo: "ORD-X1" } });
    const after = refundCard(renewed, renewed.cards[0].id, packageProducts, opts);
    expect(after.expiry).toBe(before.expiry);
    expect(after.monthlyStatus).toBe(before.monthlyStatus);
    expect(after.monthlyRefunded).toBe(false);
    expect(balance(replace(members, after))).toEqual(balance(members));
  });

  it("refunding a private pack takes off only its unused sessions", () => {
    const before = member("M000128");
    const bought = grantCard(before, pkg("p6"), { ...opts, order: { id: "x2", orderNo: "ORD-X2" } });
    expect(bought.privateRemaining).toBe(before.privateRemaining + 10);
    const one = refundCard(bought, bought.cards[0].id, packageProducts, opts);
    expect(one.privateRemaining).toBe(before.privateRemaining);
    expect(one.privateRefunded).toBe(false);
    const both = refundCard(one, `${before.id}-private`, packageProducts, opts);
    expect(both.privateRemaining).toBe(0);
    expect(both.privateRefunded).toBe(true);
  });

  it("finds an older order's card by package, but never a card another order owns", () => {
    const before = member("M000134");
    const withOther = grantCard(before, pkg("p4"), { ...opts, order: { id: "other", orderNo: "ORD-OTHER" } });
    // 王蕾's 12-18 order bought the renewal of her 月卡, her newest card no order owns.
    expect(cardForOrder(withOther, order("o02"))?.id).toBe(`${before.id}-pass-renewal-1`);
    expect(cardForOrder(withOther, { id: "none", packageId: "p2" })).toBeUndefined();
    expect(cardForOrder(undefined, order("o02"))).toBeUndefined();
  });
});

describe("seed class-pack cards", () => {
  const seeded = withOrderCards(members, demoOrders, packageProducts, today);
  const packOrders = demoOrders.filter((item) =>
    ["p1", "p2", "p3"].includes(item.packageId) && ["已支付", "退款中", "已退款"].includes(item.status));

  it("give every sold group class-pack order exactly one card", () => {
    expect(packOrders.length).toBeGreaterThan(3);
    for (const item of packOrders) {
      const cards = seeded.find((m) => m.id === item.memberId)!.cards.filter((card) => card.orderId === item.id);
      expect(cards, item.orderNo).toHaveLength(1);
      expect(cards[0].refunded).toBe(item.status === "已退款");
      expect(cards[0].remainingSessions).toBeGreaterThan(0);
    }
    const packCards = seeded.flatMap((m) => m.cards).filter((card) => card.orderId && ["p1", "p2", "p3"].includes(card.packageId));
    expect(packCards).toHaveLength(packOrders.length);
  });

  it("date a pass bought but not yet activated by the order that bought it", () => {
    const pending = members.filter((m) => m.monthlyPackageId && !m.monthlyActivatedAt);
    expect(pending.length).toBeGreaterThan(0);
    let linked = 0;
    for (const before of pending) {
      const after = seeded.find((m) => m.id === before.id)!;
      const card = after.cards.find((item) => item.id === `${before.id}-pass`)!;
      const bought = demoOrders.filter((item) => item.memberId === before.id && item.packageId === before.monthlyPackageId && item.status === "已支付");
      if (!bought.length) {
        expect(card.orderId).toBeUndefined();
        continue;
      }
      const latest = bought.map((item) => item.paidAt!).sort().at(-1)!;
      expect(card.orderId).toBe(bought.find((item) => item.paidAt === latest)!.id);
      expect(card.purchasedAt).toBe(latest.slice(0, 10));
      expect(after.monthlyPurchasedAt).toBe(card.purchasedAt);
      expect(card.activatedAt).toBeUndefined();
      linked += 1;
    }
    expect(linked).toBeGreaterThan(0);
    // Only passes that were never activated get an order.
    const passLinks = seeded.flatMap((m) => m.cards).filter((card) => card.orderId && ["p4", "p5"].includes(card.packageId));
    expect(passLinks).toHaveLength(linked);
  });

  it("leave passes and private packs as they were, and add their unused classes to 预收余额", () => {
    const before = balance(members);
    const after = balance(seeded);
    expect({ ...after, total: after.total - after.packValue, packSessions: 0, packValue: 0 }).toEqual(before);
    const unused = seeded.flatMap((m) => m.cards).filter((card) => ["p1", "p2", "p3"].includes(card.packageId) && !card.refunded);
    expect(after.packSessions).toBe(unused.reduce((sum, card) => sum + (card.remainingSessions ?? 0), 0));
    expect(after.packValue).toBeGreaterThan(0);
    const unlinked = (cards: Member["cards"]) => cards.map(({ orderId: _orderId, purchasedAt: _purchasedAt, ...rest }) => rest);
    seeded.forEach((m, index) => expect(unlinked(m.cards.slice(0, members[index].cards.length))).toEqual(unlinked(members[index].cards)));
  });

  it("let o04's refund end the 体验包 it bought, and nothing else", () => {
    const o04 = order("o04");
    const owner = seeded.find((m) => m.id === o04.memberId)!;
    const card = cardForOrder(owner, o04)!;
    expect(card.orderId).toBe("o04");
    const after = refundCard(owner, card.id, packageProducts, { ...opts, order: o04, amount: o04.refundAmount });
    expect(after.cards.find((item) => item.id === card.id)?.refunded).toBe(true);
    expect(after.privateRemaining).toBe(owner.privateRemaining);
    expect(after.monthlyStatus).toBe(owner.monthlyStatus);
    expect(after.expiry).toBe(owner.expiry);
  });
});

describe("小班课 bookings from a class pack", () => {
  const seeded = withOrderCards(members, demoOrders, packageProducts, today);
  const who = (id: string) => seeded.find((m) => m.id === id)!;
  const groupClassToday = { date: today, format: "团课" as const };
  const context = { packages: packageProducts, reservations, today };

  it("a member with no valid pass books a group class from their class pack", () => {
    const zhouNing = who("M000130");
    expect(isMonthlyBookable(zhouNing, today)).toBe(false);
    const pack = groupPackFor(zhouNing, packageProducts, today)!;
    expect(pkg(pack.packageId).name).toBe("10 节课时包");
    const result = bookingEligibility(zhouNing, groupClassToday, context);
    expect(result).toMatchObject({ ok: true, benefit: "扣次 1 次", label: `扣次 1 次 · 10 节课时包（剩余 ${pack.remainingSessions} 次）` });
    expect(result.note).toBeUndefined();
    expect(chargeForBooking(zhouNing, packageProducts, "团课", today)).toEqual({ cardId: pack.id, value: 120 });
  });

  it("a pass pays for one group class a day; a class pack pays for the next", () => {
    // 林晓 has a 月卡 booking today (r1) and tomorrow (r24), none in two days, and a 10 节课时包.
    const linXiao = who("M000128");
    expect(bookingEligibility(linXiao, { date: addDays(today, 2), format: "团课" }, context)).toMatchObject({ ok: true, benefit: "月卡权益" });
    const second = bookingEligibility(linXiao, groupClassToday, context);
    expect(second).toMatchObject({ ok: true, benefit: "扣次 1 次" });
    expect(second.note).toBe("月卡当天已约 1 节小班课（每天最多 1 节），本节从课时包扣次");
    // Cancelling the 月卡 booking frees the day again.
    const cancelled = reservations.map((item) => item.id === "r1" ? { ...item, status: "已取消" as const } : item);
    expect(bookingEligibility(linXiao, groupClassToday, { ...context, reservations: cancelled }).benefit).toBe("月卡权益");
    // 吴桐 was marked 缺席 today on her 月卡 and her only class pack was refunded.
    expect(bookingEligibility(who("M000137"), groupClassToday, context)).toMatchObject({ ok: false, reason: "月卡当天已约 1 节小班课" });
  });

  it("no valid pass and no class pack means no group booking", () => {
    expect(bookingEligibility(who("M000131"), groupClassToday, context)).toMatchObject({ ok: false, benefit: "无", reason: "无有效月卡或课时包" });
    expect(bookingEligibility(who("M000133"), { date: today, format: "私教" }, context)).toMatchObject({ ok: false, reason: "私教次数不足" });
  });

  it("booking holds a class on the pack, 签到 moves its value from 预收余额 into 消课, and cancelling or 缺席 gives it back", () => {
    const zhouNing = who("M000130");
    const pack = groupPackFor(zhouNing, packageProducts, today)!;
    const left = pack.remainingSessions!;
    const booking = { benefit: "扣次 1 次" as const, cardId: pack.id };
    const card = (m: Member) => m.cards.find((item) => item.id === pack.id)!;

    const booked = applyBookingStatus(zhouNing, booking, null, "已确认", packageProducts);
    expect(card(booked)).toMatchObject({ remainingSessions: left - 1, heldSessions: 1 });
    expect(booked).toMatchObject({ privateRemaining: zhouNing.privateRemaining, frozen: zhouNing.frozen });
    expect(balance(replace(seeded, booked))).toEqual(balance(seeded));

    const used = applyBookingStatus(booked, booking, "已确认", "已签到", packageProducts);
    expect(card(used)).toMatchObject({ remainingSessions: left - 1, heldSessions: 0 });
    expect(balance(seeded).packValue - balance(replace(seeded, used)).packValue).toBe(120);
    const checkIn: Reservation = { id: "rx", member: "周宁", memberId: zhouNing.id, sessionId: "s2", className: "舒缓基础", date: today, time: "09:30", status: "已签到", benefit: "扣次 1 次", bookedAt: today, cardId: pack.id, chargeValue: 120 };
    const source = { members: replace(seeded, used), packages: packageProducts, reservations: [...reservations, checkIn], sessions: classSessions, templates: classTemplates };
    expect(recognitionOn(today, source).groupPacks).toEqual({ sessions: 1, amount: 120 });

    for (const status of ["已取消", "未到"] as const) {
      const released = applyBookingStatus(booked, booking, "已确认", status, packageProducts);
      expect(card(released), status).toMatchObject({ remainingSessions: left, heldSessions: 0 });
    }
  });
});

describe("签到 moves a member's 最近上课", () => {
  const qianYa = member("M000145"); // last came 41 days ago
  const booking = (id: string, date: string, status: Reservation["status"], memberId = qianYa.id): Reservation => ({
    id, member: "钱雅", memberId, sessionId: "s2", className: "舒缓基础", date, time: "09:30", status, benefit: "扣次 1 次", bookedAt: `${addDays(today, -1)} 10:00`,
  });
  const last = (bookings: Reservation[]) => lastClassDate(qianYa.lastClass, bookings, qianYa.id, today);

  it("a check-in today makes today her 最近上课, and 撤销签到 puts the old date back", () => {
    expect(qianYa.lastClass).toBe(addDays(today, -41));
    expect(last([booking("a", today, "已签到")])).toBe(today);
    expect(last([booking("a", today, "已确认")])).toBe(qianYa.lastClass);
  });

  it("undoing the later of two check-ins falls back to the earlier one, not to the old date", () => {
    const earlier = booking("a", addDays(today, -3), "已签到");
    expect(last([earlier, booking("b", today, "已签到")])).toBe(today);
    expect(last([earlier, booking("b", today, "已确认")])).toBe(addDays(today, -3));
  });

  it("ignores other members, bookings not checked in, a 补签到 older than her last class and a check-in for a future class", () => {
    expect(last([
      booking("other", today, "已签到", "M000128"),
      booking("absent", today, "未到"),
      booking("cancelled", today, "已取消"),
      booking("old", addDays(today, -50), "已签到"),
      booking("tomorrow", addDays(today, 1), "已签到"),
    ])).toBe(qianYa.lastClass);
  });

  it("a member with no earlier class gets one at their first check-in", () => {
    expect(lastClassDate(undefined, [booking("a", today, "已签到")], qianYa.id, today)).toBe(today);
    expect(lastClassDate(undefined, [], qianYa.id, today)).toBeUndefined();
  });

  it("once checked in she leaves the at-risk list and counts as a visit in the last 30 days", () => {
    const visited = replace(members, { ...qianYa, lastClass: last([booking("a", today, "已签到")]) });
    expect(atRiskMembers(members, packageProducts, today).some((row) => row.id === qianYa.id)).toBe(true);
    expect(atRiskMembers(visited, packageProducts, today).some((row) => row.id === qianYa.id)).toBe(false);
    expect(recentlyActiveMembers(visited, today)).toHaveLength(recentlyActiveMembers(members, today).length + 1);
  });
});

describe("a 待激活 pass starts at the member's first class", () => {
  const seeded = withOrderCards(members, demoOrders, packageProducts, today);
  const chenYue = seeded.find((item) => item.id === "M000129")!; // bought a 月卡, not yet started
  const passCard = (m: Member) => m.cards.find((card) => pkg(card.packageId).type === "pass")!;
  const groupClass = { date: today, format: "团课" as const };
  const booking = (id: string, date: string, status: Reservation["status"], memberId = chenYue.id): Reservation => ({
    id, member: "陈悦", memberId, sessionId: "s2", className: "舒缓基础", date, time: "09:30", status, benefit: "月卡权益", bookedAt: `${addDays(today, -1)} 10:00`,
  });
  const start = (m: Member, bookings: Reservation[]) => withPassActivation(m, bookings, packageProducts, today);

  it("pays for one 小班课 a day while it waits, and says when it will start", () => {
    expect(chenYue.monthlyStatus).toBe("待激活");
    expect(passCard(chenYue)).toMatchObject({ startsOnFirstClass: true, activatedAt: undefined, expireAt: undefined });
    expect(bookingEligibility(chenYue, groupClass, { packages: packageProducts, reservations: [], today }))
      .toMatchObject({ ok: true, benefit: "月卡权益", label: "月卡权益", note: "月卡待激活：签到后从上课当天起算，有效 30 天" });
    expect(bookingEligibility(chenYue, groupClass, { packages: packageProducts, reservations: [booking("a", today, "已确认")], today }))
      .toMatchObject({ ok: false, reason: "月卡当天已约 1 节小班课" });
  });

  it("a frozen or refunded pass that waits can't pay", () => {
    for (const changed of [{ ...chenYue, monthlyFrozen: true }, refundCard(chenYue, passCard(chenYue).id, packageProducts, opts)]) {
      expect(bookingEligibility(changed, groupClass, { packages: packageProducts, reservations: [], today }).benefit).not.toBe("月卡权益");
    }
  });

  it("签到 starts it on the class's day for 30 days, and 撤销签到 puts it back to 待激活", () => {
    const started = start(chenYue, [booking("a", today, "已签到")]);
    expect(passCard(started)).toMatchObject({ activatedAt: today, expireAt: addDays(today, 29) });
    expect(started).toMatchObject({ monthlyActivatedAt: today, expiry: addDays(today, 29), monthlyStatus: "有效" });
    expect(passActivationText(chenYue, started)).toBe(`首次签到，月卡激活：自 ${today} 起，有效期至 ${addDays(today, 29)}`);

    const undone = start(started, [booking("a", today, "已确认")]);
    expect(passCard(undone)).toMatchObject({ activatedAt: undefined, expireAt: undefined });
    expect(undone).toMatchObject({ monthlyActivatedAt: undefined, expiry: undefined, monthlyStatus: "待激活" });
    expect(passActivationText(started, undone)).toBe("撤销首次签到，月卡恢复待激活");
  });

  it("booking it, 缺席, cancelling, a 扣次 class or another member's class doesn't start it", () => {
    for (const status of ["已确认", "未到", "已取消"] as const) expect(start(chenYue, [booking("a", today, status)])).toBe(chenYue);
    expect(start(chenYue, [{ ...booking("a", today, "已签到"), benefit: "扣次 1 次" }])).toBe(chenYue);
    expect(start(chenYue, [booking("a", today, "已签到", "M000128")])).toBe(chenYue);
  });

  it("starts at the first class checked in since it was bought; undoing that one moves the start to the next", () => {
    const bought = { ...chenYue, cards: chenYue.cards.map((card) => card === passCard(chenYue) ? { ...card, purchasedAt: addDays(today, -10) } : card) };
    const beforePurchase = booking("old", addDays(today, -12), "已签到");
    const first = booking("a", addDays(today, -5), "已签到");
    const second = booking("b", addDays(today, -2), "已签到");
    expect(start(bought, [beforePurchase, second, first]).monthlyActivatedAt).toBe(addDays(today, -5));
    const moved = start(bought, [beforePurchase, second, { ...first, status: "已确认" }]);
    expect(moved).toMatchObject({ monthlyActivatedAt: addDays(today, -2), expiry: addDays(today, 27) });
    expect(passActivationText(start(bought, [first, second]), moved)).toBe(`月卡起算日改为 ${addDays(today, -2)} 起，有效期至 ${addDays(today, 27)}`);
  });

  it("leaves a pass that started when it was bought alone", () => {
    const linXiao = seeded.find((item) => item.id === "M000128")!;
    expect(passCard(linXiao).startsOnFirstClass).toBeUndefined();
    expect(start(linXiao, [booking("a", today, "已签到", linXiao.id)])).toBe(linXiao);
  });

  it("a pass left waiting behind a newer pass isn't started by the next class", () => {
    const renewed = grantCard(chenYue, pkg("p4"), opts);
    const waiting = renewed.cards.find((card) => card.startsOnFirstClass)!;
    expect(waiting.activatedAt).toBeUndefined();
    expect(start(renewed, [booking("a", today, "已签到")])).toBe(renewed);
  });

  it("预收余额 keeps its full price until it starts; it earns 1/30 a day from its first day", () => {
    const started = start(chenYue, [booking("a", today, "已签到")]);
    const passValue = (list: Member[], day: string) => prepaidByMember(list, packageProducts, day).find((row) => row.id === chenYue.id)?.passValue;
    expect(passValue([chenYue], today)).toBe(680);
    // Its first day is earned today (消课 含今日), so the balance holds the other 29.
    expect(passValue([started], today)).toBeCloseTo(680 * 29 / 30);
    expect(passValue([started], addDays(today, 29)) ?? 0).toBeCloseTo(0);
    const source = (list: Member[]) => ({ members: list, packages: packageProducts, reservations: [], sessions: classSessions, templates: classTemplates });
    expect(recognitionOn(today, source([started])).passes.amount).toBeCloseTo(680 / 30);
    expect(recognitionOn(addDays(today, 29), source([started])).passes.amount).toBeCloseTo(680 / 30);
    expect(recognitionOn(addDays(today, 30), source([started])).passes.amount).toBe(0);
    expect(recognitionOn(addDays(today, 1), source([chenYue])).passes.amount).toBe(0);
  });
});

describe("私教卡: only members who bought one have one", () => {
  const privateCards = (who: Member) => who.cards.filter((card) => pkg(card.packageId).scope === "private");

  it("a seed member has a private card only with private sessions, free or held", () => {
    for (const who of members) {
      const sessions = who.privateRemaining + who.frozen;
      expect(privateCards(who).length, who.name).toBe(sessions > 0 ? 1 : 0);
      expect(privateStatus(who), who.name).toBe(sessions > 0 ? "有次数" : "暂无私教卡");
    }
    expect(members.filter((who) => privateStatus(who) === "暂无私教卡").map((who) => who.name))
      .toEqual(["陈悦", "许晨", "赵清", "何静", "徐璐", "陆雪", "曹琳"]);
  });

  it("every private-pack order belongs to a member with a private card", () => {
    const bought = demoOrders.filter((item) => pkg(item.packageId).scope === "private");
    expect(bought.length).toBeGreaterThan(0);
    for (const item of bought) expect(privateCards(member(item.memberId)).length, item.orderNo).toBe(1);
  });

  it("buying a first pack gives the member sessions, and refunding it says 已退款", () => {
    const before = member("M000129");
    const bought = grantCard(before, pkg("p6"), opts);
    expect(privateStatus(bought)).toBe("有次数");
    expect(bought.privateRemaining).toBe(10);
    expect(privateStatus(refundCard(bought, bought.cards[0].id, packageProducts, opts))).toBe("已退款");
  });

  it("sessions held for a booking still count, and 已用完 comes only after the last is used", () => {
    const owner = { ...member("M000135"), privateRemaining: 0, frozen: 1 };
    expect(privateStatus(owner)).toBe("有次数");
    expect(privateStatus({ ...owner, frozen: 0 })).toBe("已用完");
  });
});

describe("a member can't be booked into a class twice, or into a full one", () => {
  const session = (id: string) => classSessions.find((item) => item.id === id)!;
  const check = (who: Member, id: string, bookings: Reservation[] = reservations) =>
    canBookClass(who, session(id), { templates: classTemplates, packages: packageProducts, reservations: bookings, today });
  const linXiao = withOrderCards(members, demoOrders, packageProducts, today).find((item) => item.id === "M000128")!;
  // 力量塑形 in two days: a class 林晓 isn't booked into.
  const s7 = session("s7");
  const booking = (who: Member, status: Reservation["status"], benefit: Reservation["benefit"] = "月卡权益"): Reservation =>
    ({ id: `x-${status}`, member: who.name, memberId: who.id, sessionId: s7.id, className: "力量塑形", date: s7.date, time: s7.start, status, benefit, bookedAt: "" });

  it("林晓, with a pass and a class pack, can book a class once but not again from the pack", () => {
    expect(check(linXiao, "s7")).toMatchObject({ ok: true, benefit: "月卡权益" });
    // Without this check the pass's one-a-day limit sent the second booking to the class pack.
    expect(bookingEligibility(linXiao, { date: s7.date, format: "团课" }, { packages: packageProducts, reservations: [booking(linXiao, "已确认")], today }))
      .toMatchObject({ ok: true, benefit: "扣次 1 次" });
    expect(check(linXiao, "s7", [booking(linXiao, "已确认")])).toMatchObject({ ok: false, reason: "已预约此课程", otherClass: true });
  });

  it("a booking checked in or marked 缺席 still holds the seat; a cancelled one doesn't", () => {
    expect(check(linXiao, "s7", [booking(linXiao, "已签到")]).reason).toBe("已预约此课程");
    expect(check(linXiao, "s7", [booking(linXiao, "未到")]).reason).toBe("已预约此课程");
    expect(check(linXiao, "s7", [booking(linXiao, "已取消")]).ok).toBe(true);
    expect(alreadyBooked(linXiao.id, s7.id, [booking(linXiao, "已确认")], "x-已确认")).toBe(false);
  });

  it("the seed's own bookings and full classes are refused with the right reason", () => {
    expect(check(linXiao, "s1")).toMatchObject({ ok: false, reason: "已预约此课程" });
    expect(check(member("M000137"), "s2")).toMatchObject({ ok: false, reason: "已预约此课程" });
    expect(check(member("M000142"), "s11")).toMatchObject({ ok: false, reason: "课程已满", otherClass: true });
    expect(check(member("M000133"), "s7")).toMatchObject({ ok: false, reason: "无有效月卡或课时包" });
    expect(check(member("M000133"), "s7").otherClass).toBeUndefined();
  });
});

describe("every seat on 排课 has a member's name", () => {
  const seeded = withOrderCards(members, demoOrders, packageProducts, today);
  const who = (id: string) => seeded.find((item) => item.id === id)!;
  const seats = reservations.filter((booking) => booking.status !== "已取消");

  it("each class's 已约 is the bookings holding a seat in it, within its capacity", () => {
    for (const session of classSessions) {
      const capacity = classTemplates.find((template) => template.id === session.classId)!.capacity;
      expect(session.booked, session.id).toBe(seats.filter((booking) => booking.sessionId === session.id).length);
      expect(session.booked, session.id).toBeLessThanOrEqual(capacity);
    }
    expect(classSessions.find((session) => session.id === "s1")?.booked).toBe(4);
  });

  it("each booking is one the member could make: their card pays, once per class, a pass once a day", () => {
    for (const booking of seats) {
      const member = who(booking.memberId);
      const session = classSessions.find((item) => item.id === booking.sessionId)!;
      const format = classTemplates.find((template) => template.id === session.classId)!.format;
      expect(booking.member, booking.id).toBe(member.name);
      expect([booking.date, booking.time], booking.id).toEqual([session.date, session.start]);
      const others = reservations.filter((item) => item.id !== booking.id);
      expect(bookingEligibility(member, { date: session.date, format }, { packages: packageProducts, reservations: others, today }), booking.id).toMatchObject({ ok: true, benefit: booking.benefit });
      expect(alreadyBooked(member.id, session.id, others), booking.id).toBe(false);
      if (booking.benefit === "月卡权益") expect(member.expiry && booking.date <= member.expiry, `${booking.id} within the pass`).toBe(true);
    }
  });

  it("leaves the four 待激活 passes waiting for a first class", () => {
    for (const member of seeded.filter((item) => item.monthlyStatus === "待激活")) {
      expect(seats.filter((booking) => booking.memberId === member.id && booking.benefit === "月卡权益"), member.name).toEqual([]);
    }
  });
});

describe("a pass runs validDays days, counting its first (rule A)", () => {
  const seeded = withOrderCards(members, demoOrders, packageProducts, today);
  const passes = (who: Member) => who.cards.filter((card) => pkg(card.packageId).type === "pass" && !card.refunded);

  it("a 月卡 bought today runs 30 days counting today, and earns on each of them", () => {
    const bought = grantCard(member("M000148"), pkg("p4"), opts);
    expect(bought.expiry).toBe(addDays(today, 29));
    const source = { members: [bought], packages: packageProducts, reservations: [], sessions: classSessions, templates: classTemplates };
    const usable = Array.from({ length: 35 }, (_, day) => addDays(today, day)).filter((day) => isMonthlyBookable(bought, day));
    const earning = Array.from({ length: 35 }, (_, day) => addDays(today, day)).filter((day) => recognitionOn(day, source).passes.cards === 1);
    expect(usable).toEqual(earning);
    expect(earning).toHaveLength(30);
    expect(earning[0]).toBe(today);
  });

  it("a renewal adds 30 days after the current pass's last day", () => {
    const start = member("M000128");
    expect(grantCard(start, pkg("p4"), opts).expiry).toBe(addDays(start.expiry!, 30));
  });

  it("every running pass earns today, and no single card runs longer than its term", () => {
    const running = seeded.filter((who) => isMonthlyBookable(who, today));
    const source = { members: seeded, packages: packageProducts, reservations, sessions: classSessions, templates: classTemplates };
    expect(recognitionOn(today, source).passes.cards).toBe(running.length);
    for (const who of seeded) {
      for (const card of passes(who).filter((item) => item.activatedAt && item.expireAt)) {
        const days = daysBetween(today, card.expireAt!) + 1;
        const term = pkg(card.packageId).validDays!;
        // The current term has at most its validDays left; a renewal not yet started has exactly one term ahead of it.
        expect(days <= term || card.id.includes("renewal"), `${who.name} ${card.id}`).toBe(true);
      }
    }
    expect(passes(seeded.find((who) => who.name === "王蕾")!).map((card) => card.expireAt)).toEqual([addDays(today, 10), addDays(today, 40)]);
  });
});

describe("权益处理: what a booking's 权益 came to", () => {
  it("follows the 次 through each status, and a pass through its 签到", () => {
    const pack = (status: "已确认" | "已签到" | "未到" | "已取消", noShowCharged?: boolean) => bookingOutcome({ benefit: "扣次 1 次", status, noShowCharged });
    expect([pack("已确认"), pack("已签到"), pack("未到"), pack("未到", true), pack("已取消")])
      .toEqual(["冻结 1 次", "已扣 1 次", "已退回 1 次", "已扣 1 次（缺席）", "已退回 1 次"]);
    const pass = (status: "已确认" | "已签到" | "未到" | "已取消") => bookingOutcome({ benefit: "月卡权益", status });
    expect([pass("已确认"), pass("已签到"), pass("未到"), pass("已取消")]).toEqual(["月卡权益", "月卡权益 · 已使用", "月卡权益 · 未使用", "月卡权益 · 未使用"]);
    expect(bookingOutcome({ benefit: "无", status: "已取消" })).toBe("无");
  });
});
