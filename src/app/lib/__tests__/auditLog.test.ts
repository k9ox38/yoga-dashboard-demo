import { describe, expect, it } from "vitest";
import { members, packageProducts, reservations, type Reservation } from "../../components/data";
import { buildSeedLogs } from "../../components/AuditLog";
import { SIGN_IN, auditFromActivity, changedFields, classifyActivity, recentSignIns } from "../auditLog";
import { addDays, localDate } from "../dates";
import { demoOrders, nextOrderNo } from "../demoCommerce";
import { bookingActivity, grantCard, passActivationText, refundCard, withOrderCards } from "../memberCards";
import { classWithTime, orderActivity, profileActivity, withSeedHistory } from "../memberLedger";

const today = localDate();
const admin = { name: "林梅", role: "馆长" };
const seeded = withSeedHistory(withOrderCards(members, demoOrders, packageProducts, today), demoOrders, reservations, packageProducts, today);
const linXiao = seeded.find((member) => member.id === "M000128")!;
const activity = (description: string, actor = "管理员", ref?: string) => ({ id: "a1", time: "2026-12-21 10:00:00", description, actor, ...(ref ? { ref } : {}) });

describe("审计日志 files every 操作记录 line", () => {
  it("every line the sample data starts with has a rule", () => {
    const lines = seeded.flatMap((member) => member.activities.map((item) => item.description));
    expect(lines.length).toBeGreaterThan(50);
    expect(lines.filter((line) => !classifyActivity(line))).toEqual([]);
  });

  it("every line an action can write has a rule", () => {
    const statuses: Reservation["status"][] = ["已确认", "已签到", "已取消", "未到"];
    const booking = classWithTime({ className: "进阶强化", date: "2026-12-22", time: "06:30" });
    const p4 = packageProducts.find((item) => item.id === "p4")!;
    const bought = grantCard(linXiao, p4, { today, actor: "管理员" });
    const lines = [
      ...statuses.flatMap((from) => statuses.filter((to) => to !== from).map((to) => bookingActivity(booking, from, to, 320))),
      passActivationText({ monthlyActivatedAt: undefined, expiry: undefined }, { monthlyActivatedAt: today, expiry: "2027-01-20" })!,
      passActivationText({ monthlyActivatedAt: today, expiry: addDays(today, 30) }, { monthlyActivatedAt: addDays(today, 1), expiry: addDays(today, 31) })!,
      passActivationText({ monthlyActivatedAt: today, expiry: "2027-01-20" }, { monthlyActivatedAt: undefined, expiry: undefined })!,
      ...(["待支付", "支付失败", "已关闭", "退款中"] as const).map((status) => orderActivity({ status, packageName: "月卡", orderNo: "ORD-20261221-0001" })!),
      profileActivity(linXiao, { phone: "1" })!,
      bought.activities[0].description,
      grantCard(members.find((member) => member.monthlyStatus === "暂无月卡")!, p4, { today, actor: "管理员" }).activities[0].description,
      refundCard(bought, bought.cards[0].id, packageProducts, { today, actor: "管理员", amount: 680 }).activities[0].description,
      `代约课程：${booking}`, "卡包延期 7 天：月卡", "冻结卡包：月卡", "解冻卡包：月卡", "调整卡包次数 -1：补录", "登记会员资料",
      "发送回访提醒（30 天以上未到访）", "发送首课提醒（12-22 06:30 进阶强化）", "发送首课邀约（已购月卡 9 天未上课）",
    ];
    expect(lines.filter((line) => !classifyActivity(line))).toEqual([]);
  });

  it("files a line by its most specific start", () => {
    expect(classifyActivity("签到：深度放松（12-21 18:30）")).toEqual(["更新", "预约"]);
    expect(classifyActivity("首次签到，月卡激活：自 2026-12-21 起，有效期至 2027-01-20")).toEqual(["更新", "卡包"]);
    expect(classifyActivity("撤销首次签到，月卡恢复待激活")).toEqual(["更新", "卡包"]);
    expect(classifyActivity("撤销签到：深度放松（12-21 18:30）")).toEqual(["更新", "预约"]);
    expect(classifyActivity("退款：月卡 ¥680（订单 ORD-20261114-0101），卡包已失效")).toEqual(["审核通过", "订单"]);
    expect(classifyActivity("申请退款：5 节体验包（订单 ORD-20261211-0012）")).toEqual(["更新", "订单"]);
    expect(classifyActivity("发送回访提醒（30 天以上未到访）")).toEqual(["发布", "通知"]);
  });
});

describe("a 操作记录 line as a 审计日志 row", () => {
  it("names who did it: the admin, the member themselves, or the system", () => {
    expect(auditFromActivity(linXiao, activity("签到：深度放松（12-21 18:30）"), admin)).toMatchObject({ operator: "林梅", operatorRole: "馆长" });
    expect(auditFromActivity(linXiao, activity("预约课程：晨间流动（12-21 07:00）", "学员自行操作"), admin)).toMatchObject({ operator: "林晓", operatorRole: "学员" });
    expect(auditFromActivity(linXiao, activity("首次签到，月卡激活：…", "系统"), admin)).toMatchObject({ operator: "系统", operatorRole: "自动" });
    expect(auditFromActivity(linXiao, activity("办理：月卡（订单 ORD-20261221-0201）", "管理员 · 微信"), admin)).toMatchObject({ operator: "林梅", via: "微信" });
  });

  it("carries an edit's values before and after into 变更前 / 变更后", () => {
    const edited = { ...activity("编辑会员资料：备注"), before: { 备注: "偏好晚间课程" }, after: { 备注: "改为早课" } };
    expect(auditFromActivity(linXiao, edited, admin)).toMatchObject({ before: { 备注: "偏好晚间课程" }, after: { 备注: "改为早课" } });
    expect(auditFromActivity(linXiao, activity("签到：深度放松（12-21 18:30）"), admin)).not.toHaveProperty("before");
  });

  it("points at the booking, card or order it was done to, else the member", () => {
    expect(auditFromActivity(linXiao, activity("签到：一对一私教（12-21 15:00）", "管理员", "r11"), admin).objectId).toBe("r11");
    expect(auditFromActivity(linXiao, activity("退款：月卡 ¥680（订单 ORD-20261114-0101），卡包已失效"), admin).objectId).toBe("ORD-20261114-0101");
    expect(auditFromActivity(linXiao, activity("编辑会员资料：备注"), admin)).toMatchObject({ objectId: "M000128", objectType: "会员", description: "林晓 · 编辑会员资料：备注" });
  });

  it("the sample data's bookings point at their booking", () => {
    const row = linXiao.activities.find((item) => item.description.startsWith("预约课程：一对一私教"))!;
    expect(auditFromActivity(linXiao, row, admin)).toMatchObject({ objectType: "预约", objectId: "r11", operator: "林晓" });
  });
});

describe("the sample entries leave members to 操作记录", () => {
  it("has no booking, card or member change, and orders and members only as exports", () => {
    for (const log of buildSeedLogs()) {
      expect(["预约", "卡包"], log.description).not.toContain(log.objectType);
      if (log.objectType === "订单" || log.objectType === "会员") expect(log.actionType, log.description).toBe("导出");
    }
  });
});

it("changedFields lists only the fields that changed, under their labels", () => {
  expect(changedFields({ price: 680, name: "月卡" }, { price: 720, name: "月卡" }, { price: "price", name: "name" })).toEqual({ before: { price: 680 }, after: { price: 720 } });
  expect(changedFields({ price: 680 }, { price: 680 }, { price: "price" })).toBeUndefined();
});

describe("最近登录 reads the sign-ins 审计日志 holds", () => {
  const signIn = (id: string, timestamp: string, description = SIGN_IN) =>
    ({ id, actionType: "登录" as const, objectType: "系统配置" as const, objectId: "SYS", description, operator: "林梅", operatorRole: "馆长", timestamp });

  it("lists successful sign-ins only, newest first, at most five", () => {
    const entries = [
      signIn("a", "2026-12-20 08:55:00"), signIn("b", "2026-12-22 09:00:00"), signIn("fail", "2026-12-22 08:59:00", "登录失败：用户名或密码错误（用户名「x」）"),
      signIn("out", "2026-12-22 10:00:00", "管理员退出登录"), signIn("c", "2026-12-15 08:50:00"),
      ...["d", "e", "f"].map((id, index) => signIn(id, `2026-12-0${index + 1} 08:00:00`)),
    ];
    expect(recentSignIns(entries).map((entry) => entry.id)).toEqual(["b", "a", "c", "f", "e"]);
  });

  it("the sample history has the sign-ins 管理员资料 shows", () => {
    expect(recentSignIns(buildSeedLogs()).length).toBeGreaterThan(0);
    expect(recentSignIns(buildSeedLogs()).every((entry) => entry.description === SIGN_IN)).toBe(true);
  });
});

describe("a 线下录入 order in 审计日志", () => {
  it("is numbered like every other order, so its row points at the order, and the next one gets the next number", () => {
    const day = "2026-12-24";
    const first = { id: "o_offline_1", orderNo: nextOrderNo(demoOrders, day) };
    expect(first.orderNo).toMatch(/^ORD-20261224-\d{4}$/);
    const second = nextOrderNo([...demoOrders, { ...demoOrders[0], ...first }], day);
    expect(Number(second.slice(-4))).toBe(Number(first.orderNo.slice(-4)) + 1);
    const pass = packageProducts.find((item) => item.type === "pass")!;
    const granted = grantCard(linXiao, pass, { today: day, actor: "管理员 · 订单", order: first });
    const row = auditFromActivity(granted, granted.activities[0], admin);
    expect(row.description).toContain(`订单 ${first.orderNo}`);
    expect([row.actionType, row.objectType, row.objectId]).toEqual(["创建", "订单", first.orderNo]);
  });
});
