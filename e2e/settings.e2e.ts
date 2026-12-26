import { test, expect } from "./app";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("设置 saves each card, checks what is typed, and logs each change", async ({ app, page }) => {
  const saveRow = (card: string) => app.settingsCard(card).locator("div.border-t").last();
  await app.nav("/settings");
  const brand = app.settingsCard("基础资料");
  await expect(brand.getByRole("button", { name: "保存" })).toBeDisabled();
  await brand.locator("input").nth(0).fill("安福路瑜伽"); await brand.locator("input").nth(2).fill(" ");
  await expect(saveRow("基础资料")).toContainText("有未保存的修改");
  await brand.getByRole("button", { name: "保存" }).click();
  await expect(brand).toContainText("请填写馆所地址");
  let rows = await app.logged(async () => { await app.nav("/settings"); const c = app.settingsCard("基础资料"); await c.locator("input").nth(0).fill("安福路瑜伽"); await c.locator("input").nth(2).fill("上海市徐汇区安福路 288 号"); await c.getByRole("button", { name: "保存" }).click(); await expect(app.settingsCard("基础资料")).toContainText("已保存，已记入审计日志"); });
  expect(rows).toEqual([expect.stringMatching(/CFG-brand 更新馆所基础资料：馆所名称 瑜伽管理演示 → 安福路瑜伽，馆所地址已修改/)]);
  await expect(page.getByRole("complementary").first()).toContainText("安福路瑜伽");

  rows = await app.logged(async () => {
    await app.nav("/settings"); const photos = app.settingsCard("照片资料");
    await photos.getByRole("button", { name: "删除第 2 张" }).click(); await photos.getByRole("button", { name: "第 2 张左移" }).click();
    await photos.locator('input[type="file"]').setInputFiles({ name: "studio.png", mimeType: "image/png", buffer: PNG });
    await expect(photos.locator("img")).toHaveCount(1);
    await photos.getByRole("button", { name: "保存" }).click();
  });
  expect(rows).toEqual([expect.stringMatching(/CFG-photos 更新馆所照片：上传 1 张、删除 1 张、调整排序，现共 3 张/)]);

  await app.settingsTab("预约规则"); await app.setRule("预约规则", "取消窗口", "100");
  await expect(app.settingsCard("预约规则")).toContainText("请输入 0–72 之间的整数");
  rows = await app.logged(async () => { await app.settingsTab("预约规则"); const c = app.settingsCard("预约规则"); await c.getByLabel("取消窗口").fill("6"); await c.getByLabel("预约截止时间").fill("15"); await c.getByRole("button", { name: "保存" }).click(); });
  expect(rows).toEqual([expect.stringMatching(/CFG-booking 更新预约规则：取消窗口 4 → 6 小时，预约截止时间 30 → 15 分钟/)]);
  rows = await app.logged(() => app.setPrivateCharge("预约即扣"));
  expect(rows).toEqual([expect.stringMatching(/CFG-package 更新套餐规则：私教课包扣课时机 签到后扣 → 预约即扣/)]);
  rows = await app.logged(async () => { await app.settingsTab("积分规则"); await app.setRule("积分规则", "购卡积分比例", "12"); });
  expect(rows).toEqual([expect.stringMatching(/CFG-points 更新积分规则：购卡积分比例 10 → 12 分 \/ ¥1/)]);
  // 通知条 interval is the same setting as 通知管理's 切换间隔.
  await app.settingsTab("首页内容"); await expect(app.settingsCard("通知条配置")).toContainText("与通知管理中的「切换间隔」是同一设置");
  rows = await app.logged(async () => { await app.settingsTab("首页内容"); await app.setRule("通知条配置", "通知条滚动间隔", "6"); });
  expect(rows).toEqual([expect.stringMatching(/CFG-interval 更新首页通知条轮播间隔：4 秒 → 6 秒/)]);
  await app.settingsTab("首页内容"); await app.settingsCard("通知条配置").getByRole("button", { name: /前往通知管理/ }).click();
  await expect(page).toHaveURL(/#\/notifications/); await expect(app.main()).toContainText(/切换间隔\D*6/);

  // 高级配置: refuses a duplicate key or an empty value; logs each add, edit and delete.
  await app.settingsTab("高级配置");
  await app.main().getByRole("button", { name: /新增配置/ }).click();
  await app.main().getByLabel("配置项 Key").fill("booking.max_future_days"); await app.main().getByLabel("值", { exact: true }).fill("7");
  await app.main().getByRole("button", { name: "保存" }).click(); await expect(app.main().getByRole("alert")).toHaveText("已有同名配置项");
  await app.main().getByLabel("配置项 Key").fill("feature.audit_test"); await app.main().getByLabel("值", { exact: true }).fill("");
  await app.main().getByLabel("值", { exact: true }).press("Enter"); await expect(app.main().getByRole("alert")).toHaveText("请填写值");
  rows = await app.logged(async () => {
    await app.settingsTab("高级配置");
    await app.main().getByRole("button", { name: /新增配置/ }).click(); await app.main().getByLabel("配置项 Key").fill("feature.audit_test"); await app.main().getByLabel("值", { exact: true }).fill("on"); await app.main().getByRole("button", { name: "保存" }).click();
    await app.main().getByRole("button", { name: "修改 session.reminder_lead_minutes" }).click(); await app.main().getByLabel("session.reminder_lead_minutes 的值").fill("45"); await app.main().getByRole("button", { name: "保存" }).click();
    await app.main().getByRole("button", { name: "删除 member.deactivate_after_days" }).click(); await app.main().locator("div.bg-rose-50").getByRole("button", { name: "删除" }).click();
  });
  expect(rows).toEqual([
    expect.stringMatching(/^创建 .* feature\.audit_test 新增配置 feature\.audit_test = on/),
    expect.stringMatching(/^更新 .* 修改配置 session\.reminder_lead_minutes：30 → 45/),
    expect.stringMatching(/^删除 .* 删除配置 member\.deactivate_after_days（原值 90）/),
  ]);

  // Everything is still there after leaving.
  await app.nav("/dashboard"); await expect(page.locator("header").first()).toContainText("欢迎回到安福路瑜伽");
  await app.nav("/settings"); await expect(app.settingsCard("基础资料").locator("input").first()).toHaveValue("安福路瑜伽");
  await app.settingsTab("预约规则"); await expect(app.settingsCard("预约规则").getByLabel("取消窗口")).toHaveValue("6");
  await app.settingsTab("高级配置"); await expect(app.main()).toContainText("feature.audit_test");
});

test("个人资料 saves 基本信息 and 偏好设置 together, checks them, and logs one entry", async ({ app, page }) => {
  await app.nav("/profile");
  const save = page.getByRole("button", { name: "保存修改" });
  await expect(save).toBeDisabled();
  const field = (label: string) => app.main().locator("label").filter({ hasText: label }).locator("input, textarea").first();
  await expect(field("姓名")).toBeDisabled();
  await field("昵称").fill("Lin"); await field("邮箱").fill("admin@"); await field("手机号").fill("13900001234");
  await save.click(); await expect(app.main()).toContainText("请填写有效的邮箱");
  const rows = await app.logged(async () => {
    await app.nav("/profile");
    await field("昵称").fill("Lin"); await field("邮箱").fill("lin@example.com"); await field("手机号").fill("13900001234");
    await app.main().getByRole("button", { name: "偏好设置" }).click(); await page.getByRole("switch", { name: "日报推送" }).check({ force: true });
    await save.click(); await expect(app.main()).toContainText("已保存，已记入审计日志");
  });
  expect(rows).toEqual([expect.stringMatching(/YS-A001 更新个人资料：昵称 Linda → Lin，邮箱 admin@example\.com → lin@example\.com，手机号 138\*{4}0099 → 139\*{4}1234；偏好设置：日报推送 关 → 开/)]);
  await app.nav("/profile"); await expect(field("手机号")).toHaveValue("139****1234");
  await expect(app.main()).toContainText("林梅Lin");
});
