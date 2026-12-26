import { test, expect, md } from "./app";

test("a coach with upcoming classes can't be 停用 or deleted until they are reassigned", async ({ app, page }) => {
  const dialog = () => page.getByRole("alertdialog");
  // 16:00: 谭美's 18:30 tonight and 产前产后 in two days haven't started.
  await app.openCoach("谭美"); await page.getByRole("button", { name: "停用教练" }).click();
  await expect(dialog()).toContainText(/谭美还有 2 节未开始的排课，停用前请先改派给其他教练或取消/);
  await expect(dialog()).toContainText(`${md()} 18:30 · 深度放松`);
  await expect(dialog().getByRole("button", { name: "确认停用" })).toHaveCount(0);
  for (let i = 0; i < 3 && await dialog().getByRole("button", { name: /改派/ }).count(); i++) {
    await dialog().getByRole("button", { name: /改派/ }).first().click();
    await app.pick(page.locator("body"), "教练", /^陈丽/);
    await page.getByRole("button", { name: "保存修改" }).click(); await page.waitForTimeout(300);
    await app.openCoach("谭美"); await page.getByRole("button", { name: "停用教练" }).click();
  }
  await expect(dialog()).toContainText("已无待上课场次");
  await dialog().getByRole("button", { name: "确认停用" }).click();
  await app.nav("/instructors"); await expect(app.main()).toContainText(/谭美\s*禁用/);
  // In 编辑资料, 禁用 and 删除教练 are refused with the reason.
  await app.openCoach("吴安雅"); await page.getByRole("button", { name: /编辑/ }).first().click();
  await app.pick(page.locator("body"), "状态", "禁用", true);
  await expect(page.locator("body")).toContainText(/还有 \d+ 节未开始的排课，请先在排课中改派或取消，再停用/);
  await page.getByRole("button", { name: /^保存/ }).last().click();
  await expect(page.getByText("编辑教练")).toBeVisible();
  await page.getByRole("button", { name: /删除教练/ }).click();
  await expect(page.locator("body")).toContainText(/还有 \d+ 节未开始的排课，请先改派或取消，再删除/);
});

test("renaming a coach keeps their classes and report history, and names stay unique", async ({ app, page }) => {
  const coachRow = async (name: string) => { await app.nav("/reports"); await page.getByRole("tab", { name: "教练绩效" }).click(); return (await app.mainText()).match(new RegExp(`${name} [^\\d]*?(\\d+) 小班 (\\d+) · 私教 (\\d+) ([\\d,]+)`))?.slice(1).join("/"); };
  // Wait for the editor to show the current name before typing, or its first render can reset it.
  const rename = async (from: string, to: string) => {
    await app.openCoach(from); await page.getByRole("button", { name: /编辑/ }).first().click();
    const name = page.getByText("姓名", { exact: true }).first().locator("xpath=..").locator("input").first();
    await expect(name).toHaveValue(from); await name.fill(to); await expect(name).toHaveValue(to);
    await page.getByRole("button", { name: /^保存/ }).last().click();
  };
  const before = await coachRow("吴安雅");
  const rows = await app.logged(async () => {
    await rename("吴安雅", "吴老师");
  });
  expect(rows).toEqual([expect.stringMatching(/编辑教练资料「吴老师」，其 \d+ 节排课已改为新姓名/)]);
  expect(await coachRow("吴老师")).toBe(before);
  expect(await coachRow("吴安雅")).toBeUndefined();
  await app.findBooking("林晓"); await expect(app.booking("晨间流动")).toContainText("吴老师");
  await rename("陈丽", "吴老师");
  await expect(page.locator("body")).toContainText("已有同名教练，请用其他姓名区分");
});

test("the coach page: 下一节课 and 近期排课 are classes not yet started; started ones are 历史课程", async ({ app, page }) => {
  // 16:00: 吴安雅's 07:00 and 15:00 classes today have started; next is 力量塑形 in two days.
  await app.openCoach("吴安雅");
  await expect(app.main()).toContainText(new RegExp(`下一节课\\s*力量塑形\\s*小班课\\s*\\d{4}-${md(2)}\\s*18:00`));
  const tail = async () => { const t = await app.mainText(); return t.slice(t.lastIndexOf("操作记录")); };
  expect(await tail()).not.toContain(`${md()} 07:00`);
  expect(await tail()).not.toContain(`${md()} 15:00`);
  await page.getByRole("button", { name: "历史课程" }).click();
  const history = await tail();
  expect(history).toMatch(/一对一私教 私教课 \S+ 15:00–16:00 .* 已结束/);
  expect(history).toMatch(/晨间流动 小班课 \S+ 07:00–08:00 .* 已结束/);
});
