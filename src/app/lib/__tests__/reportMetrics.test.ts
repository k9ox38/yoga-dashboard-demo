import { describe, expect, it } from "vitest";
import { classSessions, classTemplates, members, packageProducts, reservations, type Reservation } from "../../components/data";
import { buildSeedNotices, displayState } from "../../components/Notifications";
import { isMonthlyBookable } from "../cardStatus";
import { addDays, localDate } from "../dates";
import { demoOrders, demoReconRecords } from "../demoCommerce";
import { refundCard, withOrderCards, withPassActivation } from "../memberCards";
import {
  AT_RISK_DAYS,
  atRiskMembers,
  awaitingFirstClass,
  firstClassWhen,
  dataUpdatedStamp,
  holdsGroupCard,
  holdsPrivateCard,
  membersWithValidCards,
  lowestUpcomingFill,
  pendingRecon,
  periodRange,
  passCardsNote,
  prepaidBalance,
  recentWeekLabels,
  recentlyActiveMembers,
  lowFillClasses, lowFillRule, upcomingSessions,
} from "../reportMetrics";

describe("report periods", () => {
  const wed = new Date(2026, 10, 18, 15, 0, 0, 0);

  it("上月 is the previous calendar month, compared with the month before", () => {
    expect(periodRange("上月", wed)).toMatchObject({ start: "2026-10-01", end: "2026-10-31", label: "2026 年 10 月", compareLabel: "2026 年 9 月" });
    expect(periodRange("上月", new Date(2027, 0, 5, 12))).toMatchObject({ start: "2026-12-01", end: "2026-12-31", compareLabel: "2026 年 11 月" });
  });

  it("本周 starts on Monday and 本季度 covers the calendar quarter", () => {
    expect(periodRange("本周", wed)).toMatchObject({ start: "2026-11-16", end: "2026-11-22" });
    expect(periodRange("本季度", wed)).toMatchObject({ start: "2026-10-01", end: "2026-12-31", compareLabel: "2026 年第 3 季度" });
    expect(periodRange("本年", wed)).toMatchObject({ start: "2026-01-01", end: "2026-12-31", compareLabel: "2025 年" });
  });

  it("week labels end on the anchor's Monday and the data stamp rolls back before 08:00", () => {
    expect(recentWeekLabels(3, wed)).toEqual(["11/2", "11/9", "11/16"]);
    expect(dataUpdatedStamp(new Date(2026, 10, 18, 7, 59))).toBe("11-17 08:00");
    expect(dataUpdatedStamp(new Date(2026, 10, 18, 8, 0))).toBe("11-18 08:00");
  });
});

describe("member-derived report data agrees with the member seed", () => {
  const today = localDate();
  const risk = atRiskMembers(members, packageProducts, today);

  it("risk rows are real members with the same last-class date and card state", () => {
    expect(risk.length).toBeGreaterThan(0);
    for (const row of risk) {
      const member = members.find((item) => item.id === row.id);
      expect(member, row.name).toBeTruthy();
      expect(row.name).toBe(member!.name);
      expect(row.lastClass).toBe(member!.lastClass);
      expect(row.lastClass < addDays(today, -AT_RISK_DAYS)).toBe(true);
      const usable = isMonthlyBookable(member!, today) || member!.privateRemaining > 0;
      expect(row.status).toBe(usable ? "卡包有效" : "已过期");
    }
  });

  it("is stable over time because seeds are relative to today", () => {
    expect(risk.map((row) => row.name).sort()).toEqual(["何静", "沈宁", "许晨", "邓欣", "郑妍", "钱雅"].sort());
    expect(risk.map((row) => row.name)).not.toContain("苏晴");
    expect(recentlyActiveMembers(members, today).length + risk.length).toBeLessThanOrEqual(members.length);
  });

  it("prepaid balance counts every unused private session, booked ones included", () => {
    const balance = prepaidBalance(members, packageProducts, today);
    expect(balance.privateSessions).toBe(members.reduce((sum, member) => sum + member.privateRemaining + member.frozen, 0));
    expect(balance.total).toBe(balance.privateValue + balance.passValue + balance.packValue);
    expect(balance.total).toBeGreaterThan(0);
  });

  it("schedule and reconciliation alerts read the shared demo data", () => {
    const fill = lowestUpcomingFill(classSessions, classTemplates, today);
    expect(classTemplates.some((template) => template.name === fill?.className)).toBe(true);
    const recon = pendingRecon(demoReconRecords);
    expect(recon.count).toBe(demoReconRecords.filter((record) => record.matchStatus !== "已匹配").length);
  });
});

describe("notification seeds", () => {
  const anchor = new Date(2026, 10, 18, 7, 30, 0, 0); // before 08:00 local
  const today = localDate(anchor);
  const notices = buildSeedNotices(anchor);

  it("published notices are inside their display window; drafts are upcoming; archived ones ended", () => {
    for (const notice of notices) {
      if (notice.status === "已发布") expect(displayState(notice, today), notice.id).toBe("展示中");
      if (notice.status === "草稿") expect(notice.displayStart! > today, notice.id).toBe(true);
      if (notice.status === "已归档") expect(notice.displayEnd! < today, notice.id).toBe(true);
    }
  });

  it("timestamps are local minute stamps, not UTC ISO strings", () => {
    for (const notice of notices) {
      expect(notice.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
      if (notice.publishedAt) expect(notice.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    }
    expect(notices.find((notice) => notice.id === "n1")?.publishedAt).toBe("2026-11-16 10:00");
  });

  it("displayState handles each side of the window", () => {
    const window = { displayStart: "2026-11-20", displayEnd: "2026-11-30" };
    expect(displayState(window, "2026-11-19")).toBe("未开始");
    expect(displayState(window, "2026-11-20")).toBe("展示中");
    expect(displayState(window, "2026-11-30")).toBe("展示中");
    expect(displayState(window, "2026-12-01")).toBe("已结束");
  });
});

describe("小班课 class packs count as valid cards", () => {
  const today = localDate();
  const seeded = withOrderCards(members, demoOrders, packageProducts, today);
  const who = (id: string) => seeded.find((m) => m.id === id)!;

  it("赵清 holds only a 20 节课时包, and counts as holding a valid card", () => {
    const zhaoQing = who("M000133");
    expect(zhaoQing.monthlyStatus).toBe("暂无月卡");
    expect(zhaoQing.privateRemaining).toBe(0);
    expect(holdsGroupCard(zhaoQing, packageProducts, today)).toBe(true);
    expect(membersWithValidCards(seeded, packageProducts, today)).toContain(zhaoQing);
    // Seed members without the order-bought packs: 赵清 holds nothing.
    expect(membersWithValidCards(members, packageProducts, today).map((m) => m.id)).not.toContain("M000133");
  });

  it("a refunded pack is not a valid card", () => {
    const zhaoQing = who("M000133");
    const pack = zhaoQing.cards.find((card) => card.packageId === "p3")!;
    const refunded = refundCard(zhaoQing, pack.id, packageProducts, { today, actor: "测试" });
    expect(holdsGroupCard(refunded, packageProducts, today)).toBe(false);
    expect(holdsPrivateCard(refunded)).toBe(false);
  });

  it("every valid member holds a pass, a class pack or private sessions", () => {
    const valid = membersWithValidCards(seeded, packageProducts, today);
    expect(valid.length).toBe(membersWithValidCards(members, packageProducts, today).length + 1);
    for (const member of valid) expect(holdsGroupCard(member, packageProducts, today) || holdsPrivateCard(member), member.name).toBe(true);
  });

  it("an at-risk member's classes left on a pack show on their row", () => {
    const qianYa = atRiskMembers(seeded, packageProducts, today).find((row) => row.name === "钱雅")!;
    const left = who("M000145").cards.filter((card) => card.packageId === "p2").reduce((sum, card) => sum + (card.remainingSessions ?? 0), 0);
    expect(left).toBeGreaterThan(0);
    expect(qianYa.cards).toContainEqual({ label: `课时包剩 ${left} 节`, kind: "group" });
    expect(qianYa.status).toBe("卡包有效");
  });
});

describe("已购卡未上课: passes bought but waiting for the first class", () => {
  const today = localDate();
  const seeded = withOrderCards(members, demoOrders, packageProducts, today);
  const list = (people = seeded, bookings: Reservation[] = reservations) => awaitingFirstClass(people, packageProducts, bookings, today);

  it("labels a booked first class by month, day and time", () => {
    expect(firstClassWhen({ date: "2026-12-21", time: "06:30", className: "进阶强化" })).toBe("12月21日 06:30");
    expect(firstClassWhen({ date: "2027-01-05", time: "18:00", className: "力量塑形" })).toBe("01月05日 18:00");
  });
  const booking = (memberId: string, status: Reservation["status"], date = addDays(today, 1)): Reservation => ({
    id: `b-${memberId}`, member: "", memberId, sessionId: "s4", className: "进阶强化", date, time: "06:30", status, benefit: "月卡权益", bookedAt: `${today} 09:00`,
  });

  it("lists every member whose pass waits, dated by the order that bought it, longest wait first", () => {
    const rows = list();
    expect(rows.map((row) => row.id).sort()).toEqual(seeded.filter((m) => m.monthlyStatus === "待激活").map((m) => m.id).sort());
    for (const row of rows) {
      const order = demoOrders.find((item) => item.memberId === row.id && ["p4", "p5"].includes(item.packageId) && item.status === "已支付")!;
      expect(row.purchasedAt, row.name).toBe(order.paidAt!.slice(0, 10));
      expect(row.daysWaiting).toBeGreaterThanOrEqual(1);
      expect(row.daysWaiting).toBeLessThanOrEqual(30);
      expect(row).toMatchObject({ passName: "月卡", price: 680 });
      expect(row.firstClass).toBeUndefined();
    }
    expect(rows.map((row) => row.daysWaiting)).toEqual([...rows.map((row) => row.daysWaiting)].sort((a, b) => b - a));
  });

  it("shows a booked first class, and drops the member once 签到 starts the pass", () => {
    const first = list()[0];
    const booked = list(seeded, [...reservations, booking(first.id, "已确认")]).find((row) => row.id === first.id);
    expect(booked?.firstClass).toEqual({ date: addDays(today, 1), time: "06:30", className: "进阶强化" });
    for (const status of ["已取消", "未到"] as const) {
      expect(list(seeded, [...reservations, booking(first.id, status)]).find((row) => row.id === first.id)?.firstClass).toBeUndefined();
    }
    const attended = [...reservations, booking(first.id, "已签到", today)];
    const started = seeded.map((m) => m.id === first.id ? withPassActivation(m, attended, packageProducts, today) : m);
    expect(list(started, attended).some((row) => row.id === first.id)).toBe(false);
  });

  it("leaves out a frozen or refunded pass", () => {
    const first = list()[0];
    const member = seeded.find((m) => m.id === first.id)!;
    const frozen = seeded.map((m) => m.id === first.id ? { ...m, monthlyFrozen: true } : m);
    const refunded = seeded.map((m) => m.id === first.id ? refundCard(m, `${m.id}-pass`, packageProducts, { today, actor: "测试" }) : m);
    expect(member.monthlyStatus).toBe("待激活");
    expect(list(frozen).some((row) => row.id === first.id)).toBe(false);
    expect(list(refunded).some((row) => row.id === first.id)).toBe(false);
  });
});

describe("偏低: upcoming classes well below the week's booking rate", () => {
  const today = localDate();
  const rows = upcomingSessions(classSessions, classTemplates, today);
  const at = (time: string, day = today) => `${day} ${time}`;
  const named = (ids: Set<string>) => [...ids].map((id) => `${rows.find((row) => row.id === id)?.className} ${id}`);
  const withBooked = (booked: Record<string, number>) => rows.map((row) => (row.id in booked ? { ...row, booked: booked[row.id], full: booked[row.id] >= row.capacity } : row));

  it("flags only 产前产后 (2/12) in the sample week, before or after today's classes", () => {
    expect(named(lowFillClasses(rows, at("06:00")).ids)).toEqual(["产前产后 s6"]);
    expect(named(lowFillClasses(rows, at("23:00")).ids)).toEqual(["产前产后 s6"]);
    const { average, threshold } = lowFillClasses(rows, at("06:00"));
    expect(Math.round(average)).toBe(24);
    expect(threshold).toBeCloseTo(average * 0.75);
  });

  it("with the earlier, fuller counts it flags what the old 60% rule did", () => {
    const fuller = withBooked({ s1: 18, s2: 12, s3: 18, s4: 9, s6: 6, s7: 20, s8: 14 });
    expect(named(lowFillClasses(fuller, at("06:00")).ids).sort()).toEqual(["产前产后 s6", "进阶强化 s4"].sort());
  });

  it("a class that catches up loses the mark, and nothing is flagged when none stands out", () => {
    expect(lowFillClasses(withBooked({ s6: 4 }), at("06:00")).ids.size).toBe(0);
  });

  it("never flags a class at 60% or more, a started, full, hidden or private class", () => {
    const busy = withBooked({ s1: 20, s2: 15, s3: 18, s4: 16, s6: 8, s7: 22, s8: 18 });
    expect(lowFillClasses(busy, at("06:00")).ids.has("s6")).toBe(false); // 67%, under 3/4 of ~97% but not under 60%
    // In words: the threshold, the average it comes from, and the cap.
    expect(lowFillRule({ average: 24.1, threshold: 18.1 })).toBe("低于 18%（未来 7 天平均 24% 的 3/4，最高 60%）");
    expect(lowFillRule(lowFillClasses(busy, at("06:00")))).toMatch(/^低于 60%（未来 7 天平均 \d+% 的 3\/4，最高 60%）$/);
    const quiet = withBooked({ s1: 0 });
    expect(lowFillClasses(quiet, at("06:00")).ids.has("s1")).toBe(true);
    expect(lowFillClasses(quiet, at("07:00")).ids.has("s1")).toBe(false); // started
    const hidden = rows.map((row) => (row.id === "s6" ? { ...row, isVisible: false } : row));
    expect(lowFillClasses(hidden, at("06:00")).ids.has("s6")).toBe(false);
    expect([...lowFillClasses(rows, at("06:00")).ids].every((id) => rows.find((row) => row.id === id)?.format === "团课")).toBe(true);
  });
});

describe("the 月卡 / 季卡 count in 预收余额", () => {
  it("splits into passes in effect today, cards waiting to start (待激活) and terms bought ahead (续期)", () => {
    const today = localDate();
    const seeded = withOrderCards(members, demoOrders, packageProducts, today);
    const balance = prepaidBalance(seeded, packageProducts, today);
    const isPass = (id: string) => packageProducts.find((item) => item.id === id)?.type === "pass";
    const passCards = seeded.flatMap((member) => member.cards.filter((card) => isPass(card.packageId) && !card.refunded));
    expect(balance.pendingPasses).toBe(passCards.filter((card) => !card.activatedAt).length);
    // Every 续期 card starts after today; the rest are in effect now, one per member, as 会员管理's 有效月卡 counts them.
    const inEffect = seeded.filter((member) => member.cards.some((card) => {
      const pass = packageProducts.find((item) => item.id === card.packageId);
      return pass?.type === "pass" && pass.validDays && !card.refunded && !card.frozen && card.activatedAt && card.expireAt
        && card.expireAt >= today && addDays(card.expireAt, -(pass.validDays - 1)) <= today;
    })).length;
    expect(balance.activePasses - balance.pendingPasses - balance.renewalPasses).toBe(inEffect);
    expect(inEffect).toBe(seeded.filter((member) => member.monthlyStatus === "有效" || member.monthlyStatus === "即将到期").length);
  });

  it("says what the count includes, and nothing when it is only passes in effect", () => {
    expect(passCardsNote({ pendingPasses: 4, renewalPasses: 1 })).toBe("（含待激活 4 · 续期 1）");
    expect(passCardsNote({ pendingPasses: 4, renewalPasses: 0 })).toBe("（含待激活 4）");
    expect(passCardsNote({ pendingPasses: 0, renewalPasses: 0 })).toBe("");
  });
});
