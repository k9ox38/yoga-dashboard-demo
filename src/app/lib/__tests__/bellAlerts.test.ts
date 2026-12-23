import { describe, expect, it } from "vitest";
import { classSessions, classTemplates, members, packageProducts, reservations } from "../../components/data";
import { bellAlerts, type BellSource } from "../bellAlerts";
import { localDate } from "../dates";
import { demoOrders, demoReconRecords } from "../demoCommerce";
import { withOrderCards } from "../memberCards";
import { awaitingFirstClass, expiringPassMembers, lowFillClasses, lowFillRule, pendingRecon, upcomingSessions } from "../reportMetrics";

const today = localDate();
const source: BellSource = {
  members: withOrderCards(members, demoOrders, packageProducts, today), sessions: classSessions, templates: classTemplates,
  packages: packageProducts, reservations, orders: demoOrders, reconRecords: demoReconRecords,
};
const morning = `${today} 06:00`;
const kinds = (list: ReturnType<typeof bellAlerts>) => list.map((alert) => alert.id.split(":")[0]);

describe("the top bar's 消息提醒", () => {
  it("lists what the demo's data needs acted on, most urgent first", () => {
    const alerts = bellAlerts(source, morning);
    expect(kinds(alerts)).toEqual(["pay", "refund", "low", "expiring", "awaiting", "recon"]);
    expect(alerts[0]).toMatchObject({ title: "订单待支付：孙菲 · 季卡", to: "/orders", state: { orderId: "o03" } });
    expect(alerts[1]).toMatchObject({ title: "退款待处理：苏晴 · 5 节体验包", to: "/orders", state: { orderId: "o04" } });
    expect(alerts[2]).toMatchObject({ title: "「产前产后」预约偏低", to: "/schedule" });
    // Worded as 课程与排课 words it: the next 7 days' average, 3/4 of it, at most 60%.
    const low = lowFillClasses(upcomingSessions(classSessions, classTemplates, today), morning);
    expect(alerts[2].detail).toContain(`，预约率${lowFillRule(low)}`);
    expect(alerts[2].detail).toMatch(/低于 \d+%（未来 7 天平均 \d+% 的 3\/4，最高 60%）$/);
  });

  it("reminds staff to sign members in once a class is over, and points 预约管理 at that class", () => {
    const noon = `${today} 12:00`;
    const checkin = bellAlerts(source, noon).filter((alert) => alert.id.startsWith("checkin"));
    expect(checkin).toEqual([
      expect.objectContaining({ title: "「晨间流动」已下课 · 4 人待签到", to: "/reservations", state: { sessionId: "s1" } }),
      expect.objectContaining({ title: "「舒缓基础」已下课 · 2 人待签到", to: "/reservations", state: { sessionId: "s2" } }),
    ]);
    expect(checkin[0].detail).toMatch(/07:00–08:00 · 吴安雅 · 签到后计入出勤$/);
    expect(kinds(bellAlerts(source, noon)).slice(0, 4)).toEqual(["pay", "refund", "checkin", "checkin"]);
    expect(kinds(bellAlerts(source, morning))).not.toContain("checkin");
  });

  it("counts the same members and records as 数据报表's 需要关注", () => {
    const alerts = bellAlerts(source, morning);
    const expiring = expiringPassMembers(source.members, today);
    expect(alerts.find((alert) => alert.id.startsWith("expiring"))).toMatchObject({ title: `${expiring.length} 张月卡 14 天内到期`, to: "/members", state: { filter: "月卡即将到期" } });
    const awaiting = awaitingFirstClass(source.members, packageProducts, reservations, today);
    expect(alerts.find((alert) => alert.id.startsWith("awaiting"))).toMatchObject({ title: `${awaiting.length} 位会员已购卡未上课`, state: { filter: "月卡待激活" } });
    expect(alerts.find((alert) => alert.id.startsWith("recon"))?.title).toBe(`${pendingRecon(demoReconRecords).count} 笔渠道流水待对账`);
  });

  it("shows a full group class until it starts, and never a full private one", () => {
    const sessions = classSessions.map((session) => (session.id === "s4" ? { ...session, booked: 16 } : session));
    const alerts = bellAlerts({ ...source, sessions }, morning);
    expect(alerts.filter((alert) => alert.id.startsWith("full")).map((alert) => alert.id)).toEqual(["full:s4"]);
    const started = classSessions.map((session) => (session.id === "s1" ? { ...session, booked: 20 } : session));
    expect(bellAlerts({ ...source, sessions: started }, `${today} 07:30`).some((alert) => alert.id === "full:s1")).toBe(false);
  });

  it("drops an alert once it is dealt with, and gives a changed one a new id", () => {
    const paid = demoOrders.map((order) => (order.id === "o03" ? { ...order, status: "已支付" as const } : order));
    expect(bellAlerts({ ...source, orders: paid }, morning).some((alert) => alert.id === "pay:o03")).toBe(false);
    const before = bellAlerts(source, morning).find((alert) => alert.id.startsWith("recon"))!.id;
    const matched = demoReconRecords.map((record, index) => (index === demoReconRecords.findIndex((item) => item.matchStatus !== "已匹配") ? { ...record, matchStatus: "已匹配" as const } : record));
    const after = bellAlerts({ ...source, reconRecords: matched }, morning).find((alert) => alert.id.startsWith("recon"))?.id;
    expect(after).not.toBe(before);
  });
});
