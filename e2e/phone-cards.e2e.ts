import { test, expect } from "./app";

/** Below 768px the tables are cards with their buttons; from 768px up they stay tables. */
const LISTS: Array<[route: string, list: string, prep?: string]> = [
  ["/reservations", "预约列表"], ["/members", "会员列表"], ["/packages", "用户卡包列表", "用户卡包"],
  ["/reconciliation", "对账流水"], ["/audit-log", "审计日志"],
];

test.describe("390px", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the daily tables are cards whose buttons work", async ({ app, page }) => {
    for (const [route, list, prep] of LISTS) {
      await app.nav("/dashboard"); await app.nav(route);
      if (prep) await page.getByRole("tab", { name: prep }).or(page.getByRole("button", { name: prep })).first().click();
      await expect(page.getByRole("list", { name: list }), list).toBeVisible();
      await expect(app.main().locator("table").first()).toBeHidden();
    }
    // 预约管理: 签到 from a card.
    await app.findBooking("林晓");
    const card = app.booking("晨间流动");
    await card.getByRole("button", { name: "签到" }).click();
    await expect(app.booking("晨间流动")).toContainText("已完成");
    await expect(app.booking("晨间流动")).toContainText("月卡权益 · 已使用");
    // 会员管理: 查看 opens the member.
    await app.openMember("吴桐"); await expect(app.main()).toContainText(/会员详情.*吴桐/);
    for (const [tab, list] of [["预约记录", "预约记录"], ["购卡记录", "购卡记录"], ["权益流水", "权益流水"], ["操作记录", "操作记录"]]) {
      await app.main().getByText(tab, { exact: true }).first().click();
      await expect(page.getByRole("list", { name: list }), tab).toBeVisible();
    }
    // 用户卡包: 更多 opens inside the screen and 冻结 works.
    await app.nav("/packages"); await page.getByRole("tab", { name: "用户卡包" }).or(page.getByRole("button", { name: "用户卡包" })).first().click();
    const packs = page.getByRole("list", { name: "用户卡包列表" }).getByRole("listitem").filter({ hasText: "周宁" }).first();
    await packs.getByRole("button", { name: "更多" }).click();
    const box = await packs.locator("div.absolute").boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
    await packs.getByRole("button", { name: /^冻结/ }).click(); await page.getByRole("button", { name: /确认/ }).last().click();
    await expect(app.main()).toContainText(/周宁 的.*已冻结/);
  });

  test("the record tables are cards: 对账 详情, 审计 detail, 课程表现", async ({ app, page }) => {
    await app.nav("/reconciliation");
    await page.getByRole("list", { name: "对账流水" }).getByRole("listitem").first().getByRole("button", { name: /详情/ }).click();
    await expect(page.getByText("对账记录详情").or(page.locator("div.relative.bg-white").last()).first()).toBeVisible();
    await app.nav("/audit-log");
    await page.getByRole("list", { name: "审计日志" }).getByRole("button").first().click();
    await expect(page.locator("body")).toContainText(/LOG-\d{4}/);
    await app.nav("/reports");
    await expect(page.getByRole("list", { name: "课程表现" })).toBeVisible();
  });
});

test.describe("1440px", () => {
  test("every one of those is a table", async ({ app, page }) => {
    for (const [route, list, prep] of LISTS) {
      await app.nav("/dashboard"); await app.nav(route);
      if (prep) await page.getByRole("tab", { name: prep }).or(page.getByRole("button", { name: prep })).first().click();
      await expect(page.getByRole("list", { name: list }), list).toBeHidden();
    }
    await app.nav("/reports"); await expect(page.getByRole("list", { name: "课程表现" })).toBeHidden();
  });
});
