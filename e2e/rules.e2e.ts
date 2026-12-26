import { test, expect, flat } from "./app";

/** The rules saved in 设置 take effect: 预约截止时间, 取消窗口, 私教扣课时机, 积分规则, the daily limit. */

test("预约截止时间 warns staff, who can still book, and the booking says so", async ({ app, page }) => {
  // 16:00: tonight's 18:30 深度放松 is 2½ hours away.
  const pickTonight = async () => {
    await app.nav("/dashboard"); await app.nav("/reservations"); await app.main().getByRole("button", { name: "代学员预约" }).first().click();
    const dialog = page.getByRole("dialog", { name: "代学员预约" });
    await dialog.getByRole("combobox").first().click(); await page.getByRole("option", { name: /周宁/ }).first().click();
    await dialog.getByRole("combobox").nth(1).click(); const option = page.getByRole("option", { name: /深度放松 · \S+ 18:30/ }).first();
    const label = flat(await option.innerText()); await option.click();
    return { dialog, label };
  };
  let { dialog, label } = await pickTonight();
  expect(label).not.toContain("已过预约截止");
  await expect(dialog.getByRole("note")).toHaveCount(0);
  await page.keyboard.press("Escape");

  await app.settingsTab("预约规则"); await app.setRule("预约规则", "预约截止时间", "240");
  const rows = await app.logged(async () => {
    ({ dialog, label } = await pickTonight());
    expect(label).toContain("· 已过预约截止");
    await expect(dialog.getByRole("note")).toHaveText(/已过预约截止时间（开课前 240 分钟），会员已不能自行预约；仍可代为预约/);
    await dialog.locator('button[type="submit"]').click();
  });
  expect(rows).toEqual([expect.stringMatching(/周宁 · 代约课程：深度放松（\S+ 18:30），已过预约截止时间（开课前 240 分钟）代约/)]);
});

test("取消窗口: a late cancel is recorded as 迟取消 and still gives the 次 back", async ({ app, page }) => {
  await app.settingsTab("预约规则"); await app.setRule("预约规则", "取消窗口", "24");
  const confirmText = () => page.locator("div.bg-amber-50").filter({ hasText: "确认" }).last();
  // Tomorrow's 06:30 is about 14½ hours away: inside 24 hours.
  const rows = await app.logged(async () => {
    await app.findBooking("叶青"); await app.booking("进阶强化").getByRole("button", { name: "取消" }).click();
    await expect(confirmText()).toContainText(/距开课不足 24 小时（开课前 1[34] 小时 \d+ 分钟），取消将记为迟取消（违约）/);
    await page.getByRole("button", { name: "确认取消" }).click();
  });
  expect(rows).toEqual([expect.stringMatching(/叶青 · 取消预约：进阶强化（\S+ 06:30），迟取消（开课前 1[34] 小时 \d+ 分钟），记违约/)]);
  await app.findBooking("叶青"); await expect(app.booking("进阶强化")).toContainText("迟取消");
  // A class two days away is an ordinary cancel.
  await app.findBooking("王蕾"); await app.booking("力量塑形").getByRole("button", { name: "取消" }).click();
  await expect(confirmText()).toContainText("确认取消该预约？操作将保留记录。");
  // With the window at 0 nothing is late.
  await app.settingsTab("预约规则"); await app.setRule("预约规则", "取消窗口", "0");
  await app.findBooking("孙菲"); await app.booking("进阶强化").getByRole("button", { name: "取消" }).click();
  await expect(confirmText()).toContainText("确认取消该预约？操作将保留记录。");
});

test("预约即扣: a 私教 no-show uses the 次 and counts as 消课; 补签到 takes nothing more", async ({ app, page }) => {
  const privateOf = async () => { await app.nav("/dashboard"); await app.nav("/members"); await page.getByPlaceholder(/姓名|手机/).first().fill("林晓"); await page.getByRole("button", { name: "查询" }).click(); await page.waitForTimeout(200);
    const m = flat(await page.getByRole("row", { name: /林晓/ }).first().innerText()).match(/可用 (\d+) 次 冻结 (\d+) 次/); return [Number(m?.[1]), Number(m?.[2])]; };
  const before = await privateOf();
  await app.setPrivateCharge("预约即扣");
  const rows = await app.logged(async () => {
    await app.findBooking("林晓"); await app.booking("一对一私教").getByRole("button", { name: "缺席" }).click();
    await expect(app.main()).toContainText("已标记缺席，按「预约即扣」扣 1 次，确认消课收入 ¥320");
  });
  expect(rows).toEqual([expect.stringMatching(/林晓 · 标记缺席：一对一私教（\S+ 15:00），预约即扣，扣 1 次，确认消课 ¥320/)]);
  await app.findBooking("林晓"); await expect(app.booking("一对一私教")).toContainText("已扣次");
  await expect(app.booking("一对一私教")).toContainText("已扣 1 次（缺席）");
  expect(await privateOf()).toEqual([before[0], before[1] - 1]); // the held 1 次 is used, not given back
  await app.nav("/reports"); await page.getByRole("tab", { name: "营收与财务" }).click();
  await expect(app.main()).toContainText(/私教签到 0 节 · 缺席扣次 1 节/);
  await app.openMember("林晓"); await expect(app.main()).toContainText("预约时冻结 1 次；签到或缺席都扣次，取消退回");
  const again = await app.logged(async () => { await app.findBooking("林晓"); await app.booking("一对一私教").getByRole("button", { name: "补签到" }).click(); });
  expect(again).toEqual([expect.stringMatching(/林晓 · 补签到：一对一私教（\S+ 15:00），次数已在缺席时扣除/)]);
  expect(await privateOf()).toEqual([before[0], before[1] - 1]);
});

test("积分规则 sets new orders' points; 推荐积分 is off; the daily limit is each pass's own", async ({ app, page }) => {
  await app.settingsTab("积分规则");
  await expect(app.settingsCard("积分规则").getByLabel("推荐积分")).toBeDisabled();
  await app.setRule("积分规则", "购卡积分比例", "12");
  await app.nav("/orders"); await page.getByRole("button", { name: /线下录入/ }).click();
  const form = app.offlineForm();
  await app.pick(form, "用户", "赵清", true); await app.pick(form, "套餐产品", /^月卡/);
  await expect(form).toContainText("将获得 8,160 积分（每 ¥1 积 12 分）");
  await app.offlineField("积分抵扣").fill("30");
  await expect(form).toContainText("需 3,000 积分（每 100 分抵 ¥1）");
  await expect(form).toContainText("将获得 7,800 积分"); // 实付 is now 680 − 30
  await form.getByRole("button").last().click();
  await page.getByRole("row", { name: /赵清.*月卡/ }).first().click();
  await expect(page.getByRole("dialog").last()).toContainText(/积分抵扣\s*-¥30（3,000 积分）\s*实付金额\s*¥650\s*获得积分\s*7,800 分/);
  await app.settingsTab("套餐规则");
  await expect(app.settingsCard("套餐规则")).toContainText(/月卡：每天最多 1 节.*季卡：每天最多 1 节/);
  await expect(app.settingsCard("套餐规则").getByRole("combobox")).toContainText("签到后扣");
});
