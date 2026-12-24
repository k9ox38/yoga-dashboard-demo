import { describe, expect, it } from "vitest";
import { classSessions, classTemplates, members, packageProducts, reservations, type Member, type Reservation } from "../../components/data";
import { addDays, localDate } from "../dates";
import { applyBookingStatus, chargeForBooking, grantCard, refundCard } from "../memberCards";
import { prepaidBalance, prepaidByMember } from "../reportMetrics";
import { recognitionOn } from "../recognition";
import { ALL_COACHES, createSampleModel } from "../reportSamples";

// Seed members and bookings are dated from the real today, so these tests are too.
const today = localDate();
const tomorrow = addDays(today, 1);
const pkg = (id: string) => packageProducts.find((item) => item.id === id)!;
const member = (id: string) => members.find((item) => item.id === id)!;
const replace = (list: Member[], next: Member) => list.map((item) => item.id === next.id ? next : item);
const withStatus = (id: string, status: Reservation["status"]) => reservations.map((item) => item.id === id ? { ...item, status } : item);
const source = (list: Member[] = members, bookings: Reservation[] = reservations) =>
  ({ members: list, packages: packageProducts, reservations: bookings, sessions: classSessions, templates: classTemplates });
const passValue = (list: Member[], day: string) => prepaidByMember(list, packageProducts, day).reduce((sum, row) => sum + row.passValue, 0);
const privateValue = (list: Member[]) => prepaidBalance(list, packageProducts, today).privateValue;

const linXiao = member("M000128");
const r11 = reservations.find((item) => item.id === "r11")!;

describe("passes are earned by the day", () => {
  it("today's pass revenue is exactly what the pass part of 预收余额 loses by tomorrow", () => {
    const earned = recognitionOn(today, source()).passes;
    expect(earned.cards).toBeGreaterThan(5);
    expect(passValue(members, today) - passValue(members, tomorrow)).toBeCloseTo(earned.amount, 6);
  });

  it("a renewal bought today starts earning when the running pass ends", () => {
    const sunFei = member("M000140");
    const renewed = replace(members, grantCard(sunFei, pkg("p5"), { today, actor: "测试" }));
    expect(recognitionOn(today, source(renewed)).passes.amount).toBeCloseTo(recognitionOn(today, source()).passes.amount, 6);
    const start = addDays(sunFei.expiry!, 1);
    expect(recognitionOn(start, source(renewed)).passes.cards - recognitionOn(start, source()).passes.cards).toBe(1);
  });

  it("a refunded pass stops earning", () => {
    const refunded = replace(members, refundCard(linXiao, "M000128-pass", packageProducts, { today, actor: "测试" }));
    expect(recognitionOn(today, source()).passes.amount - recognitionOn(today, source(refunded)).passes.amount).toBeCloseTo(680 / 30, 6);
  });
});

describe("private sessions are earned at 签到", () => {
  it("the seeded booking today holds one of 林晓's sessions, worth ¥320", () => {
    expect(r11.status).toBe("已确认");
    expect(chargeForBooking(linXiao, packageProducts)).toEqual({ cardId: "M000128-private", value: 320 });
    expect(linXiao.frozen).toBe(1);
    expect(recognitionOn(today, source()).privateClasses).toEqual({ sessions: 0, amount: 0, waiting: 1, noShows: 0 });
  });

  it("签到 moves exactly one session's value from 预收余额 into today's 消课", () => {
    const checkedIn = applyBookingStatus(linXiao, r11, "已确认", "已签到", packageProducts);
    const after = replace(members, checkedIn);
    expect(checkedIn.frozen).toBe(0);
    expect(checkedIn.privateRemaining).toBe(linXiao.privateRemaining);
    expect(privateValue(members) - privateValue(after)).toBe(320);
    expect(recognitionOn(today, source(after, withStatus("r11", "已签到"))).privateClasses).toEqual({ sessions: 1, amount: 320, waiting: 0, noShows: 0 });
  });

  it("booking holds a session without earning it, and cancelling or 未到 gives it back", () => {
    const booking = { benefit: "扣次 1 次" as const, cardId: "M000128-private" };
    const booked = applyBookingStatus(linXiao, booking, null, "已确认", packageProducts);
    expect(booked.privateRemaining).toBe(linXiao.privateRemaining - 1);
    expect(booked.frozen).toBe(linXiao.frozen + 1);
    expect(booked.cards.find((card) => card.id === booking.cardId)?.remainingSessions).toBe(linXiao.privateRemaining - 1);
    expect(privateValue(replace(members, booked))).toBe(privateValue(members));
    for (const status of ["已取消", "未到"] as const) {
      const released = applyBookingStatus(booked, booking, "已确认", status, packageProducts);
      expect(released.privateRemaining, status).toBe(linXiao.privateRemaining);
      expect(released.frozen, status).toBe(linXiao.frozen);
      expect(released.cards, status).toEqual(linXiao.cards);
    }
  });

  it("undoing a 签到 holds the session again; a 月卡 booking never touches sessions", () => {
    const used = applyBookingStatus(linXiao, r11, "已确认", "已签到", packageProducts);
    expect(applyBookingStatus(used, r11, "已签到", "已确认", packageProducts)).toMatchObject({ frozen: linXiao.frozen, privateRemaining: linXiao.privateRemaining });
    const monthly = reservations.find((item) => item.id === "r1")!;
    expect(applyBookingStatus(linXiao, monthly, "已确认", "已签到", packageProducts)).toBe(linXiao);
  });
});

describe("the report model", () => {
  const month = { start: `${today.slice(0, 8)}01`, end: today };
  const build = (list: Member[], bookings: Reservation[]) => createSampleModel({
    templates: classTemplates, sessions: classSessions, packages: packageProducts, today,
    liveFrom: today, recognition: (day) => recognitionOn(day, source(list, bookings)),
  });
  const before = build(members, reservations);

  it("takes today's 消课 from cards and 签到, and leaves earlier days on the sample", () => {
    const figures = before.figures(month);
    expect(figures.recognisedLive).toBe(Math.round(recognitionOn(today, source()).total));
    expect(figures.recognisedSource).toBe(month.start === today ? "live" : "mixed");
    if (month.start < today) {
      const earlier = { start: month.start, end: addDays(today, -1) };
      const sample = createSampleModel({ templates: classTemplates, sessions: classSessions, packages: packageProducts, today }).figures(earlier);
      expect(before.figures(earlier)).toMatchObject({ recognised: sample.recognised, recognisedSource: "sample", recognisedLive: null });
    }
    expect(before.figures({ start: today, end: today }).recognisedSource).toBe("live");
  });

  it("a private 签到 raises this month's 消课 by exactly ¥320, and only for 私教", () => {
    const after = build(replace(members, applyBookingStatus(linXiao, r11, "已确认", "已签到", packageProducts)), withStatus("r11", "已签到"));
    expect(after.figures(month).recognised - before.figures(month).recognised).toBe(320);
    const group = { type: "小班课" as const, coach: ALL_COACHES };
    expect(after.figures(month, group).recognised).toBe(before.figures(month, group).recognised);
  });
});

describe("预约即扣: a charged 私教 no-show", () => {
  it("uses the held session like a 签到, is earned like one, and settles once on 补签到 or 取消", () => {
    const charged = applyBookingStatus(linXiao, r11, "已确认", "未到", packageProducts, true);
    const signedIn = applyBookingStatus(linXiao, r11, "已确认", "已签到", packageProducts);
    expect(charged).toMatchObject({ privateRemaining: signedIn.privateRemaining, frozen: signedIn.frozen });
    // 签到后扣 (the default): a no-show gives the session back.
    expect(applyBookingStatus(linXiao, r11, "已确认", "未到", packageProducts).privateRemaining).toBe(linXiao.privateRemaining + 1);
    const markedCharged = { ...r11, status: "未到" as const, noShowCharged: true };
    expect(applyBookingStatus(charged, markedCharged, "未到", "已签到", packageProducts)).toBe(charged); // 补签到: already used
    expect(applyBookingStatus(charged, markedCharged, "未到", "已取消", packageProducts).privateRemaining).toBe(linXiao.privateRemaining + 1);

    const bookings = reservations.map((item) => item.id === "r11" ? markedCharged : item);
    const before = recognitionOn(today, source()).privateClasses;
    const after = recognitionOn(today, source(replace(members, charged), bookings)).privateClasses;
    expect(after.sessions - before.sessions).toBe(1);
    expect(after.noShows).toBe(1);
    expect(after.amount - before.amount).toBe(320);
    expect(privateValue(members) - privateValue(replace(members, charged))).toBe(320); // what 预收余额 loses
    // Not charged: neither earned nor taken off the balance.
    const free = recognitionOn(today, source(replace(members, applyBookingStatus(linXiao, r11, "已确认", "未到", packageProducts)), withStatus("r11", "未到"))).privateClasses;
    expect([free.sessions, free.noShows, free.amount]).toEqual([before.sessions, 0, before.amount]);
  });
});
