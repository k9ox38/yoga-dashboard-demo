import { describe, expect, it } from "vitest";
import { chargesNoShow, cutoffWarning, lateCancel, leadText, memberViolations, pastCutoff, pointsEarned, pointsForDeduction, privateChargeText, violationText } from "../studioRules";

const booking = { date: "2026-12-24", time: "18:30", status: "已确认" as const };

describe("取消窗口: a late cancel", () => {
  it("is one inside the window, said as how close to the start it was", () => {
    expect(lateCancel(booking, "2026-12-24 16:30", 4)).toBe("开课前 2 小时");
    expect(lateCancel(booking, "2026-12-24 14:31:20", 4)).toBe("开课前 3 小时 58 分钟");
    expect(lateCancel(booking, "2026-12-24 18:10", 4)).toBe("开课前 20 分钟");
    expect(lateCancel(booking, "2026-12-24 18:40", 4)).toBe("已开课");
  });

  it("isn't one outside the window, with the window at 0, or for a booking no longer 已确认", () => {
    expect(lateCancel(booking, "2026-12-24 14:30", 4)).toBeUndefined();
    expect(lateCancel(booking, "2026-12-23 20:00", 4)).toBeUndefined();
    expect(lateCancel(booking, "2026-12-24 18:10", 0)).toBeUndefined();
    expect(lateCancel({ ...booking, status: "已签到" }, "2026-12-24 18:10", 4)).toBeUndefined();
  });

  it("reads lead times plainly", () => {
    expect([leadText(45), leadText(120), leadText(130.6), leadText(0.2)]).toEqual(["45 分钟", "2 小时", "2 小时 10 分钟", "1 分钟"]);
  });
});

describe("预约截止时间", () => {
  it("is past once inside the cutoff and before the class starts", () => {
    const session = { date: "2026-12-24", start: "18:30" };
    expect(pastCutoff(session, "2026-12-24 18:10", 30)).toBe(true);
    expect(pastCutoff(session, "2026-12-24 18:00", 30)).toBe(false); // exactly 30 minutes before: still open
    expect(pastCutoff(session, "2026-12-24 18:31", 30)).toBe(false); // started: not bookable at all
    expect(pastCutoff(session, "2026-12-24 18:10", 0)).toBe(false);
    expect(cutoffWarning(30)).toMatch(/^已过预约截止时间（开课前 30 分钟），会员已不能自行预约；仍可代为预约/);
  });
});

describe("私教扣课时机", () => {
  it("charges a no-show only under 预约即扣, only for a 私教 booking paid by 扣次", () => {
    const paid = { benefit: "扣次 1 次" as const };
    expect(chargesNoShow("预约即扣", paid, "私教")).toBe(true);
    expect(chargesNoShow("签到后扣", paid, "私教")).toBe(false);
    expect(chargesNoShow("预约即扣", paid, "团课")).toBe(false); // a 小班课 class pack is not a 私教 pack
    expect(chargesNoShow("预约即扣", { benefit: "月卡权益" }, "私教")).toBe(false);
    expect(privateChargeText("签到后扣")).toBe("预约时冻结 1 次，完成上课后扣次；取消或缺席不扣次");
    expect(privateChargeText("预约即扣")).toBe("预约时冻结 1 次；签到或缺席都扣次，取消退回");
  });
});

describe("积分规则", () => {
  it("earns whole points on what was paid, and prices a 积分抵扣 in points", () => {
    expect(pointsEarned(680, 10)).toBe(6800);
    expect(pointsEarned(99.9, 12)).toBe(1198);
    expect(pointsEarned(680, 0)).toBe(0);
    expect(pointsForDeduction(30, 100)).toBe(3000);
    expect(pointsForDeduction(0, 100)).toBe(0);
  });
});

describe("违约 counts", () => {
  it("count a member's 迟取消 and 缺席, and nothing else", () => {
    const bookings = [
      { memberId: "m1", status: "已取消" as const, lateCancel: "开课前 2 小时" },
      { memberId: "m1", status: "已取消" as const }, // an ordinary cancel
      { memberId: "m1", status: "未到" as const },
      { memberId: "m1", status: "未到" as const },
      { memberId: "m1", status: "已签到" as const },
      { memberId: "m2", status: "未到" as const },
      // A 迟取消 that was later 恢复预约 is no longer a cancel.
      { memberId: "m1", status: "已确认" as const, lateCancel: "开课前 1 小时" },
    ];
    expect(memberViolations("m1", bookings)).toEqual({ lateCancels: 1, noShows: 2, total: 3 });
    expect(memberViolations("m3", bookings)).toEqual({ lateCancels: 0, noShows: 0, total: 0 });
    expect(violationText({ lateCancels: 1, noShows: 2 })).toBe("迟取消 1 · 缺席 2");
    expect(violationText({ lateCancels: 0, noShows: 1 })).toBe("缺席 1");
    expect(violationText({ lateCancels: 0, noShows: 0 })).toBe("");
  });
});
