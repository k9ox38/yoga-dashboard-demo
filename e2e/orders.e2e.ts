import { test, expect, day, flat } from "./app";

test("线下录入: 原价 is the package price, 实付 = 原价 − 积分抵扣 (lower is 其他优惠, higher is refused)", async ({ app, page }) => {
  await app.nav("/orders"); await page.getByRole("button", { name: /线下录入/ }).click();
  const form = app.offlineForm(); const paid = app.offlineField("实付金额"); const breakdown = form.getByLabel("金额明细");
  await app.pick(form, "用户", "赵清", true); await app.pick(form, "套餐产品", /^月卡/);
  await expect(paid).toHaveValue("680"); await expect(breakdown).toHaveText(/原价 ¥680 = 实付 ¥680/);
  await app.offlineField("积分抵扣").fill("30");
  await expect(paid).toHaveValue("650"); await expect(breakdown).toHaveText(/原价 ¥680 − 积分抵扣 ¥30 = 实付 ¥650/);
  await paid.fill("700"); await form.getByRole("button").last().click();
  await expect(form).toContainText("实付金额不能高于 ¥650（原价 − 积分抵扣）");
  await app.offlineField("积分抵扣").fill("680"); await form.getByRole("button").last().click();
  await expect(form).toContainText("积分抵扣需小于原价 ¥680");
  await app.offlineField("积分抵扣").fill("30"); await app.pick(form, "套餐产品", /^季卡/);
  await expect(paid).toHaveValue("1770");
  await app.pick(form, "套餐产品", /^月卡/); await paid.fill("600");
  await expect(breakdown).toHaveText(/原价 ¥680 − 积分抵扣 ¥30 − 其他优惠 ¥50 = 实付 ¥600/);
  await form.getByRole("button").last().click();
  await page.getByRole("row", { name: /赵清.*月卡/ }).first().click();
  await expect(page.getByRole("dialog").last()).toContainText(/原价\s*¥680\s*积分抵扣\s*-¥30（3,000 积分）\s*其他优惠\s*-¥50\s*实付金额\s*¥600/);
  // A sample order's 实付 was always 原价 − 积分抵扣: no 其他优惠.
  await page.keyboard.press("Escape"); await app.nav("/dashboard"); await app.nav("/orders");
  await page.getByRole("row", { name: /王蕾/ }).first().click();
  await expect(page.getByRole("dialog").last()).not.toContainText("其他优惠");
});

test("线下录入 and 办理购卡 orders share one numbering, and 审计日志 points at the order", async ({ app, page }) => {
  const today = day().replace(/-/g, "");
  const rows = await app.logged(async () => {
    await app.sellOffline("赵清", /^月卡/);
    await app.openMember("叶青"); await page.getByRole("button", { name: "办理购卡" }).first().click();
    await page.getByRole("dialog").last().getByRole("button", { name: /确认|办理/ }).last().click(); await page.waitForTimeout(300);
    await app.sellOffline("周宁", /^私教 10 次课时包/);
  });
  expect(rows).toEqual([
    expect.stringMatching(new RegExp(`订单 ORD-${today}-0201 赵清 · 办理：月卡（订单 ORD-${today}-0201）`)),
    expect.stringMatching(new RegExp(`订单 ORD-${today}-0202 叶青 · 办理：.*（订单 ORD-${today}-0202）`)),
    expect.stringMatching(new RegExp(`订单 ORD-${today}-0203 周宁 · 办理：私教 10 次课时包（订单 ORD-${today}-0203）`)),
  ]);
  await app.nav("/orders"); await page.getByPlaceholder("搜索订单号 / 用户").fill(`ORD-${today}-0203`);
  await expect(page.getByRole("row").filter({ hasText: "ORD-" })).toHaveCount(1);
});

test("对账 恢复演示数据: off while nothing changed, asks first, undoes exactly the changes, and is logged", async ({ app, page }) => {
  const reset = () => page.getByRole("button", { name: /恢复演示数据/ });
  const counts = async () => { const t = await app.mainText(); return t.match(/总记录数 (\d+).*已匹配 (\d+).*未匹配 (\d+)/)?.slice(1).join("/"); };
  await app.nav("/reconciliation");
  await expect(reset()).toBeDisabled();
  const start = await counts();
  await page.getByRole("button", { name: /自动匹配/ }).click();
  await app.main().locator("div").filter({ hasText: "已匹配" }).filter({ has: page.getByRole("button", { name: "详情" }) }).last().getByRole("button", { name: "详情" }).click();
  await page.getByRole("button", { name: "取消匹配" }).first().click();
  await page.locator("div.relative.bg-white").filter({ has: page.getByText("取消匹配", { exact: true }) }).last().getByRole("textbox").fill("核对");
  await page.getByRole("button", { name: "确认取消匹配" }).click();
  await page.getByRole("button", { name: /导入对账单/ }).click();
  await page.locator("textarea").last().fill(`4200009999999901,99.00,CNY,${day(-1)} 10:00:00,SUCCESS`); await page.getByRole("button", { name: /导入/ }).last().click();
  await expect(reset()).toBeEnabled();
  await reset().click();
  const dialog = page.locator("div.relative.bg-white").filter({ has: page.getByText("恢复演示数据", { exact: true }) }).last();
  await expect(dialog).toContainText("移除新增流水 1 笔"); await expect(dialog).toContainText("2 笔流水的匹配恢复原状");
  await dialog.getByRole("button", { name: "返回" }).click();
  const rows = await app.logged(async () => { await app.nav("/reconciliation"); await reset().click(); await page.getByRole("button", { name: "确认恢复" }).click(); await expect(reset()).toBeDisabled(); });
  expect(rows).toEqual([expect.stringMatching(/对账 演示数据 恢复对账演示数据：移除新增流水 1 笔，2 笔流水的匹配恢复原状/)]);
  await app.nav("/reconciliation"); expect(await counts()).toBe(start);
  expect(flat(await app.mainText())).toContain("恢复演示数据");
});
