import { test, expect } from "./app";

test("违约 counts: tagged in 会员管理, 有违约记录 sorts by count, the member page lists them", async ({ app, page }) => {
  await app.settingsTab("预约规则"); await app.setRule("预约规则", "取消窗口", "24");
  await app.findBooking("林晓"); await app.booking("进阶强化").getByRole("button", { name: "取消" }).click(); await page.getByRole("button", { name: "确认取消" }).click();
  await app.findBooking("林晓"); await app.booking("一对一私教").getByRole("button", { name: "缺席" }).click();
  await app.nav("/dashboard"); await app.nav("/members"); await page.getByRole("button", { name: "有违约记录", exact: true }).click();
  const names = (await page.getByRole("row").allInnerTexts()).map((row) => row.match(/^\s*\S\s+(\S+)\s+违约 (\d+)/)?.slice(1).join(" ")).filter(Boolean);
  expect(names).toEqual(["林晓 2", "吴桐 1"]);
  await expect(page.getByRole("row", { name: /林晓/ }).first().getByText(/违约 2/)).toHaveAttribute("title", "迟取消 1 · 缺席 1");
  await app.openMember("林晓");
  await page.getByRole("button", { name: /^违约 2 次：迟取消 1 · 缺席 1/ }).click();
  const rows = (await app.main().locator("tbody tr").allInnerTexts()).filter((row) => /月.*日/.test(row));
  expect(rows).toHaveLength(2);
  expect(rows.join(" | ")).toMatch(/进阶强化.*迟取消/);
  await app.openMember("周宁"); await expect(app.main()).toContainText("无违约记录");
});

test("权益处理 says what happened to the 次 or the pass", async ({ app, page }) => {
  const outcome = async (member: string, cls: string) => { await app.findBooking(member); return app.booking(cls).innerText(); };
  expect(await outcome("林晓", "一对一私教")).toMatch(/冻结 1 次/);
  await app.booking("一对一私教").getByRole("button", { name: "缺席" }).click();
  expect(await outcome("林晓", "一对一私教")).toMatch(/已退回 1 次/); // 签到后扣: a no-show gives the 次 back
  await app.booking("一对一私教").getByRole("button", { name: "补签到" }).click();
  expect(await outcome("林晓", "一对一私教")).toMatch(/已扣 1 次/);
  expect(await outcome("吴桐", "舒缓基础")).toMatch(/月卡权益 · 未使用/);
  await app.booking("舒缓基础").getByRole("button", { name: "补签到" }).click();
  expect(await outcome("吴桐", "舒缓基础")).toMatch(/月卡权益 · 已使用/);
  await app.findBooking("冯露"); await app.booking("进阶强化").getByRole("button", { name: "取消" }).click(); await page.getByRole("button", { name: "确认取消" }).click();
  expect(await outcome("冯露", "进阶强化")).toMatch(/月卡权益 · 未使用/);
});
