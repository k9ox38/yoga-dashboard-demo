import { describe, expect, it } from "vitest";
import { members, packageProducts, reservations, type BenefitEntry, type Member, type Reservation } from "../../components/data";
import { addDays, localDate } from "../dates";
import { demoOrders } from "../demoCommerce";
import { applyBookingStatus, chargeForBooking, grantCard, refundCard, withOrderCards, withPassActivation } from "../memberCards";
import { benefitChanges, classWithTime, orderActivity, profileActivity, profileChange, withBenefitLog, withPassUse, withSeedHistory } from "../memberLedger";
import { classifyActivity } from "../auditLog";

const today = localDate();
const opts = { today, actor: "测试" };
const note = { reason: "测试", actor: "管理员" };
const pkg = (id: string) => packageProducts.find((item) => item.id === id)!;
const seeded = withSeedHistory(withOrderCards(members, demoOrders, packageProducts, today), demoOrders, reservations, packageProducts, today);
const who = (name: string) => seeded.find((item) => item.name === name)!;
const line = (entry: BenefitEntry) => [entry.card, entry.change, entry.balance];
const sessions = (entry: BenefitEntry) => Number(entry.change.match(/^([+-]\d+) 次$/)?.[1] ?? 0);

describe("the logs the demo starts with", () => {
  it("opens each card in use at the balance the member page shows", () => {
    for (const member of seeded) {
      const openings = member.benefitLog.filter((entry) => entry.opening);
      const privateLine = openings.find((entry) => entry.kind === "private");
      if (member.privateRemaining + member.frozen) expect(privateLine?.balance, member.name).toBe(`可用 ${member.privateRemaining} 次${member.frozen ? ` · 冻结 ${member.frozen} 次` : ""}`);
      else expect(privateLine, member.name).toBeUndefined();
      const passLine = openings.find((entry) => entry.kind === "pass");
      const expected = { 有效: `有效期至 ${member.expiry}`, 即将到期: `有效期至 ${member.expiry}`, 已到期: `已到期 ${member.expiry}`, 待激活: "待激活", 暂无月卡: undefined }[member.monthlyStatus];
      expect(passLine?.balance, member.name).toBe(expected);
    }
  });

  it("lists both logs newest first, with the recorded history below the opening lines", () => {
    for (const member of seeded) {
      const times = member.activities.map((entry) => entry.time);
      expect(times, member.name).toEqual([...times].sort().reverse());
      const firstHistory = member.benefitLog.findIndex((entry) => !entry.opening);
      const history = firstHistory < 0 ? [] : member.benefitLog.slice(firstHistory);
      expect(history.every((entry) => !entry.opening && entry.time < today), member.name).toBe(true);
      const ids = [...member.activities, ...member.benefitLog].map((entry) => entry.id);
      expect(new Set(ids).size, member.name).toBe(ids.length);
    }
  });

  it("has every paid order as a purchase, and every refund, on the member who made it", () => {
    for (const order of demoOrders) {
      const member = seeded.find((item) => item.id === order.memberId)!;
      const mine = member.benefitLog.filter((entry) => entry.reason.includes(order.orderNo));
      expect(mine.length, order.orderNo).toBe((order.paidAt ? 1 : 0) + (order.refundedAt ? 1 : 0));
      expect(member.activities.some((entry) => entry.description.includes(order.orderNo)), order.orderNo).toBe(true);
    }
  });

  it("every member has at least their registration, and a member with no card has no 流水", () => {
    for (const member of seeded) expect(member.activities.some((entry) => entry.description === "登记会员资料"), member.name).toBe(true);
    expect(who("陆雪").benefitLog).toEqual([]);
  });
});

describe("权益流水 follows what happens to the cards", () => {
  it("a private booking holds, 签到 uses, and 取消 gives back", () => {
    const start = who("林晓");
    const charge = chargeForBooking(start, packageProducts, "私教")!;
    const booking = { benefit: "扣次 1 次" as const, cardId: charge.cardId };
    const booked = applyBookingStatus(start, booking, null, "已确认", packageProducts);
    expect(benefitChanges(start, booked, packageProducts, note).map(line)).toEqual([["私教 10 次课时包", "冻结 1 次", "可用 7 次 · 冻结 2 次"]]);
    const used = applyBookingStatus(booked, booking, "已确认", "已签到", packageProducts);
    expect(benefitChanges(booked, used, packageProducts, note).map(line)).toEqual([["私教 10 次课时包", "-1 次", "可用 7 次 · 冻结 1 次"]]);
    const back = applyBookingStatus(booked, booking, "已确认", "已取消", packageProducts);
    expect(benefitChanges(booked, back, packageProducts, note).map(line)).toEqual([["私教 10 次课时包", "退回 1 次", "可用 8 次 · 冻结 1 次"]]);
  });

  it("the first 签到 on a 待激活 pass logs the start and the class, and undoing it logs both back", () => {
    const start = who("陈悦");
    const checkedIn = { memberId: start.id, date: today, status: "已签到" as const, benefit: "月卡权益" as const };
    const active = withPassActivation(start, [checkedIn], packageProducts, today);
    const logged = withPassUse(withBenefitLog(start, active, packageProducts, note), packageProducts, false, note);
    const until = `有效期至 ${addDays(today, 29)}`;
    expect(logged.benefitLog.slice(0, 2).map(line)).toEqual([["月卡", "上课 1 节", until], ["月卡", "激活", until]]);
    const undone = withPassActivation(logged, [], packageProducts, today);
    expect(benefitChanges(logged, undone, packageProducts, note).map(line)).toEqual([["月卡", "恢复待激活", "待激活"]]);
  });

  it("buying and refunding log the whole card, with the reason the action gave", () => {
    const start = who("陆雪");
    const bought = withBenefitLog(start, grantCard(start, pkg("p6"), { ...opts, order: { id: "x1", orderNo: "ORD-X1" } }), packageProducts);
    expect(line(bought.benefitLog[0])).toEqual(["私教 10 次课时包", "+10 次", "可用 10 次"]);
    expect(bought.benefitLog[0].reason).toBe("办理：私教 10 次课时包（订单 ORD-X1）");
    const refunded = withBenefitLog(bought, refundCard(bought, bought.cards[0].id, packageProducts, opts), packageProducts);
    expect(line(refunded.benefitLog[0])).toEqual(["私教 10 次课时包", "-10 次", "已失效"]);
    const pass = grantCard(start, pkg("p4"), opts);
    expect(benefitChanges(start, pass, packageProducts, note).map(line)).toEqual([["月卡", "+30 天", `有效期至 ${addDays(today, 29)}`]]);
    expect(benefitChanges(pass, refundCard(pass, pass.cards[0].id, packageProducts, opts), packageProducts, note).map(line)).toEqual([["月卡", "退款失效", "已失效"]]);
  });

  it("freezing and extending a pass are logged, and an action that moves nothing is not", () => {
    const start = who("林晓");
    const card = start.cards.find((item) => item.packageId === "p4")!;
    const change = (changes: Partial<typeof card>): Member => ({ ...start, cards: start.cards.map((item) => item.id === card.id ? { ...item, ...changes } : item) });
    expect(benefitChanges(start, change({ frozen: true }), packageProducts, note).map(line)).toEqual([["月卡", "冻结卡包", `有效期至 ${card.expireAt} · 已冻结`]]);
    expect(benefitChanges(start, change({ expireAt: addDays(card.expireAt!, 7) }), packageProducts, note).map(line)).toEqual([["月卡", "+7 天", `有效期至 ${addDays(card.expireAt!, 7)}`]]);
    expect(withBenefitLog(start, { ...start, notes: "新备注" }, packageProducts)).toMatchObject({ benefitLog: start.benefitLog });
  });

  it("the session changes add up to what the member holds, for every kind of booking step", () => {
    const statuses: Reservation["status"][] = ["已确认", "已签到", "已确认", "未到", "已签到", "已取消"];
    for (const [name, format] of [["林晓", "私教"], ["周宁", "团课"], ["苏晴", "私教"]] as const) {
      const start = who(name);
      const charge = chargeForBooking(start, packageProducts, format)!;
      const booking = { benefit: "扣次 1 次" as const, cardId: charge.cardId };
      const held = (member: Member) => {
        const card = member.cards.find((item) => item.id === charge.cardId)!;
        return format === "私教" ? member.privateRemaining + member.frozen : (card.remainingSessions ?? 0) + (card.heldSessions ?? 0);
      };
      let member = start;
      statuses.forEach((status, index) => {
        member = withBenefitLog(member, applyBookingStatus(member, booking, statuses[index - 1] ?? null, status, packageProducts), packageProducts, note);
        const added = member.benefitLog.slice(0, member.benefitLog.length - start.benefitLog.length);
        expect(added.length, `${name} ${status}`).toBe(index + 1);
        expect(held(start) + added.reduce((sum, entry) => sum + sessions(entry), 0), `${name} ${status}`).toBe(held(member));
      });
      expect(held(member), name).toBe(held(start));
    }
  });
});

describe("操作记录 wording", () => {
  it("keeps each changed profile field's value before and after, as people read them", () => {
    const start = { ...who("林晓"), notes: "", wechat: true };
    expect(profileChange(start, { name: start.name, phone: "139****0000", wechat: false, notes: "改为早课" })).toEqual({
      description: "编辑会员资料：手机号、微信绑定、备注",
      before: { 手机号: start.phone, 微信绑定: "已绑定", 备注: "（空）" },
      after: { 手机号: "139****0000", 微信绑定: "未绑定", 备注: "改为早课" },
    });
    expect(profileChange(start, { name: start.name, phone: start.phone, wechat: true, notes: "" })).toBeUndefined();
  });

  it("names the profile fields that changed, and only those", () => {
    const start = who("林晓");
    expect(profileActivity(start, { name: start.name, phone: "1", wechat: start.wechat, notes: "新" })).toBe("编辑会员资料：手机号、备注");
    expect(profileActivity(start, { name: start.name, phone: start.phone, wechat: start.wechat, notes: start.notes })).toBeUndefined();
  });

  it("says when a booked class is, and describes order steps that give no card", () => {
    expect(classWithTime({ className: "进阶强化", date: "2026-12-21", time: "06:30" })).toBe("进阶强化（12-21 06:30）");
    const order = { packageName: "季卡", orderNo: "ORD-1" };
    expect(orderActivity({ ...order, status: "待支付" })).toBe("创建订单，待支付：季卡（订单 ORD-1）");
    expect(orderActivity({ ...order, status: "已支付" })).toBeUndefined();
  });
});

describe("adjusting a 小班课时包's count", () => {
  it("is a line in 权益流水 with the pack, the change, what is left and why", () => {
    const start = who("周宁");
    const pack = start.cards.find((card) => pkg(card.packageId).scope === "group" && !card.refunded)!;
    const adjusted = { ...start, cards: start.cards.map((card) => card.id === pack.id ? { ...card, remainingSessions: (card.remainingSessions ?? 0) + 1 } : card) };
    const entries = benefitChanges(start, adjusted, packageProducts, { reason: `调整卡包次数 +1：${pkg(pack.packageId).name}，停课补偿`, actor: "管理员" });
    expect(entries.map(line)).toEqual([[pkg(pack.packageId).name, "+1 次", `可用 ${(pack.remainingSessions ?? 0) + 1} 次`]]);
    expect(entries[0].reason).toContain("停课补偿");
    expect(classifyActivity(entries[0].reason)).toEqual(["更新", "卡包"]);
  });
});

describe("a class moved by staff", () => {
  it("is filed in 审计日志 as an update to the booking", () => {
    expect(classifyActivity("课程时间调整：力量塑形（12-26 18:00 → 12-26 20:00）")).toEqual(["更新", "预约"]);
  });
});

describe("two packs of the same product", () => {
  const md = (day: string) => day.slice(5, 10);

  it("names each 私教 pack by its purchase date, with its own 可用 and then the member's 私教合计", () => {
    const start = who("周宁");
    const old = start.cards.find((card) => pkg(card.packageId).scope === "private" && !card.refunded)!;
    const product = pkg(old.packageId);
    const two = grantCard(start, product, opts);
    const fresh = two.cards.find((card) => card.packageId === old.packageId && card.id !== old.id)!;
    expect(benefitChanges(start, two, packageProducts, note).map(line)).toEqual([
      [`${product.name}（${md(today)} 购）`, "+10 次", `可用 10 次 · 私教合计 可用 ${start.privateRemaining + 10} 次 · 冻结 ${start.frozen} 次`],
    ]);
    // Taking one off the older pack names that one, with what it has left.
    const adjusted = { ...two, privateRemaining: two.privateRemaining - 1, cards: two.cards.map((card) => card.id === old.id ? { ...card, remainingSessions: (card.remainingSessions ?? 0) - 1 } : card) };
    expect(benefitChanges(two, adjusted, packageProducts, note).map(line)).toEqual([
      [`${product.name}（${md(old.purchasedAt)} 购）`, "-1 次", `可用 ${(old.remainingSessions ?? 0) - 1} 次 · 私教合计 可用 ${two.privateRemaining - 1} 次 · 冻结 ${start.frozen} 次`],
    ]);
    expect(fresh.remainingSessions).toBe(10);
  });

  it("leaves a member with one 私教 pack as before: the name alone and the total", () => {
    const start = who("林晓");
    const card = start.cards.find((item) => pkg(item.packageId).scope === "private" && !item.refunded)!;
    const adjusted = { ...start, privateRemaining: start.privateRemaining + 1, cards: start.cards.map((item) => item.id === card.id ? { ...item, remainingSessions: (item.remainingSessions ?? 0) + 1 } : item) };
    expect(benefitChanges(start, adjusted, packageProducts, note).map(line)).toEqual([[pkg(card.packageId).name, "+1 次", `可用 ${start.privateRemaining + 1} 次 · 冻结 ${start.frozen} 次`]]);
  });

  it("dates two 小班 packs of the same product too", () => {
    const start = who("周宁");
    const old = start.cards.find((card) => pkg(card.packageId).scope === "group" && !card.refunded)!;
    const two = grantCard(start, pkg(old.packageId), opts);
    expect(benefitChanges(start, two, packageProducts, note).map(line)).toEqual([[`${pkg(old.packageId).name}（${md(today)} 购）`, `+${pkg(old.packageId).sessions} 次`, `可用 ${pkg(old.packageId).sessions} 次`]]);
  });
});
