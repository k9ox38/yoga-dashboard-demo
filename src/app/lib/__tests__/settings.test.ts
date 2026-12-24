import { describe, expect, it } from "vitest";
import {
  BOOKING_FIELDS, BRAND_FIELDS, DEFAULT_ADMIN, DEFAULT_SETTINGS, PREF_FIELDS, PROFILE_FIELDS,
  brandErrors, configError, describeChanges, maskPhone, photoChanges, profileErrors, wholeNumberError,
} from "../settings";

describe("设置: how a save reads in 审计日志", () => {
  it("names each changed field with its old and new value, and only names long texts", () => {
    const booking = DEFAULT_SETTINGS.booking;
    expect(describeChanges(booking, { ...booking }, BOOKING_FIELDS)).toBeUndefined();
    expect(describeChanges(booking, { cancelWindowHours: 6, bookingCutoffMinutes: 15 }, BOOKING_FIELDS)).toEqual({
      text: "取消窗口 4 → 6 小时，预约截止时间 30 → 15 分钟",
      before: { 取消窗口: 4, 预约截止时间: 30 }, after: { 取消窗口: 6, 预约截止时间: 15 },
    });
    const brand = DEFAULT_SETTINGS.brand;
    expect(describeChanges(brand, { ...brand, name: "安福路瑜伽", intro: "新的简介" }, BRAND_FIELDS)?.text).toBe("馆所名称 瑜伽管理演示 → 安福路瑜伽，品牌简介已修改");
    expect(describeChanges(DEFAULT_ADMIN.prefs, { ...DEFAULT_ADMIN.prefs, dailyReport: true }, PREF_FIELDS)?.text).toBe("日报推送 关 → 开");
    expect(describeChanges(DEFAULT_ADMIN, { ...DEFAULT_ADMIN, role: "店员" }, PROFILE_FIELDS)).toBeUndefined(); // 角色 can't be edited here
  });

  it("sums up a photo wall: uploads, deletions and a new order", () => {
    const [a, b, c] = DEFAULT_SETTINGS.photos;
    const d = { id: "photos-new", tone: a.tone, src: "blob:x" };
    expect(photoChanges([a, b, c], [a, b, c])).toBeUndefined();
    expect(photoChanges([a, b, c], [c, a, b])?.text).toBe("调整排序，现共 3 张");
    expect(photoChanges([a, b, c], [a, c, d])?.text).toBe("上传 1 张、删除 1 张，现共 3 张");
    expect(photoChanges([a, b, c], [b, a, d])?.text).toBe("上传 1 张、删除 1 张、调整排序，现共 3 张");
  });
});

describe("设置 and 个人资料: what a save checks", () => {
  it("takes whole numbers in range only", () => {
    expect(wholeNumberError("4", 0, 72)).toBeUndefined();
    expect(wholeNumberError(" 0 ", 0, 72)).toBeUndefined();
    expect(wholeNumberError("", 0, 72)).toBe("请输入整数");
    expect(wholeNumberError("2.5", 0, 72)).toBe("请输入整数");
    expect(wholeNumberError("-1", 0, 72)).toBe("请输入整数");
    expect(wholeNumberError("100", 0, 72)).toBe("请输入 0–72 之间的整数");
  });

  it("needs a studio name, phone and address", () => {
    expect(brandErrors(DEFAULT_SETTINGS.brand)).toEqual({});
    expect(brandErrors({ name: " ", phone: "abc", address: "", intro: "" })).toEqual({ name: "请填写馆所名称", phone: "请填写有效的联系电话", address: "请填写馆所地址" });
  });

  it("checks the admin's email and phone, and keeps a new phone masked", () => {
    expect(profileErrors(DEFAULT_ADMIN)).toEqual({});
    expect(profileErrors({ ...DEFAULT_ADMIN, email: "admin@", phone: "1380013" })).toEqual({ email: "请填写有效的邮箱", phone: "请填写 11 位手机号" });
    expect(profileErrors({ ...DEFAULT_ADMIN, phone: "13900001234" })).toEqual({});
    expect(maskPhone("13900001234")).toBe("139****1234");
    expect(maskPhone("138****0099")).toBe("138****0099");
  });

  it("refuses a 高级配置 row without a proper, new key or without a value", () => {
    const configs = DEFAULT_SETTINGS.configs;
    expect(configError(configs, { key: "feature.audit_log", value: "on" })).toBeUndefined();
    expect(configError(configs, { key: "", value: "1" })).toBe("请填写配置项 Key");
    expect(configError(configs, { key: "Feature X", value: "1" })).toMatch(/^Key 由小写字母/);
    expect(configError(configs, { key: "booking.max_future_days", value: "7" })).toBe("已有同名配置项");
    expect(configError(configs, { key: "booking.max_future_days", value: "7" }, "booking.max_future_days")).toBeUndefined();
    expect(configError(configs, { key: "booking.max_future_days", value: " " }, "booking.max_future_days")).toBe("请填写值");
  });
});
