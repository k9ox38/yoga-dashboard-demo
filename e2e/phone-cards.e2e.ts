import { test, expect } from "./app";

/** Below 768px the tables are cards with their buttons; from 768px up they stay tables. */
const LISTS: Array<[route: string, list: string, prep?: string]> = [
  ["/reservations", "预约列表"], ["/members", "会员列表"], ["/packages", "用户卡包列表", "用户卡包"],
  ["/reconciliation", "对账流水"], ["/audit-log", "审计日志"],
  ["/packages", "套餐列表"], ["/orders", "订单列表"], ["/notifications", "通知列表"], ["/settings", "高级配置", "高级配置"],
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

test.describe("390px: the rest", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("orders, notices, packages, 高级配置 and the coach page are cards whose buttons work", async ({ app, page }) => {
    // 订单: 确认支付 from the card, and 详情 opens the order.
    await app.nav("/orders");
    const orders = page.getByRole("list", { name: "订单列表" });
    const unpaid = orders.getByRole("listitem").filter({ hasText: "待支付" }).first();
    await expect(unpaid).toContainText(/¥[\d,]+\s*待付/);
    const who = (await unpaid.innerText()).split(/\s/)[0];
    await unpaid.getByRole("button", { name: "确认支付" }).click(); await page.getByRole("button", { name: /确认已支付|确认支付/ }).last().click();
    await expect(orders.getByRole("listitem").filter({ hasText: who }).first()).toContainText("已支付");
    await orders.getByRole("listitem").first().getByRole("button", { name: /详情/ }).click();
    await expect(page.getByRole("dialog").last()).toContainText("订单详情");
    await page.keyboard.press("Escape");
    // 通知: a draft is published from its card.
    await app.nav("/notifications");
    const notices = page.getByRole("list", { name: "通知列表" });
    const draft = notices.getByRole("listitem").filter({ hasText: "草稿" }).first();
    const title = (await draft.innerText()).split("\n")[0];
    await draft.getByRole("button", { name: /发布/ }).click(); await page.getByRole("button", { name: /确认发布/ }).click();
    await expect(notices.getByRole("listitem").filter({ hasText: title }).first()).toContainText("已发布");
    // 套餐: 编辑 opens the package editor.
    await app.nav("/packages");
    await page.getByRole("list", { name: "套餐列表" }).getByRole("listitem").first().getByRole("button", { name: "编辑" }).click();
    await expect(page).toHaveURL(/#\/packages\/[^/]+\/edit/);
    // 高级配置: 修改 and 删除 are in view on each card.
    await app.settingsTab("高级配置");
    const configs = page.getByRole("list", { name: "高级配置" });
    await configs.getByRole("button", { name: "修改 session.reminder_lead_minutes" }).click();
    await configs.getByLabel("session.reminder_lead_minutes 的值").fill("45"); await configs.getByRole("button", { name: "保存" }).click();
    await expect(configs.getByRole("listitem").filter({ hasText: "session.reminder_lead_minutes" })).toContainText("45");
    await configs.getByRole("button", { name: "删除 member.deactivate_after_days" }).click(); await configs.getByRole("button", { name: "删除", exact: true }).click();
    await expect(configs).not.toContainText("member.deactivate_after_days");
    // 教练详情: the class lists are cards; 查看名单 opens the class.
    await app.openCoach("吴安雅");
    await expect(page.getByRole("list", { name: "近期排课" })).toBeVisible();
    await page.getByRole("button", { name: "历史课程" }).click();
    const past = page.getByRole("list", { name: "历史课程" });
    await expect(past).toContainText("已结束");
    await past.getByRole("button", { name: "查看名单" }).first().click();
    await expect(page.getByText("编辑排课")).toBeVisible();
  });
});

const REPORT_LISTS: Array<[tab: string, lists: string[]]> = [
  ["营收与财务", ["月度收入明细", "产品销售"]], ["会员与留存", ["流失风险会员", "已购卡未上课"]], ["教练绩效", ["教练绩效"]], ["经营总览", ["课程表现"]],
];

test.describe("390px: reports", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the report tables are cards: figures in view, 邀约首课 and the coach link work", async ({ app, page }) => {
    await app.nav("/reports");
    for (const [tab, lists] of REPORT_LISTS) {
      await page.getByRole("tab", { name: tab }).click();
      for (const list of lists) await expect(page.getByRole("list", { name: list }), `${tab} · ${list}`).toBeVisible();
    }
    await page.getByRole("tab", { name: "营收与财务" }).click();
    const months = page.getByRole("list", { name: "月度收入明细" });
    await expect(months.getByRole("listitem").first()).toContainText(/现金收入.*订单.*销售额.*退款.*消课确认.*净增预收/s);
    await expect(months.getByRole("listitem").last()).toContainText("近 6 个月合计");
    await expect(page.getByRole("list", { name: "产品销售" }).getByRole("listitem").last()).toContainText(/合计 · \d+ 单/);
    await page.getByRole("tab", { name: "会员与留存" }).click();
    const waiting = page.getByRole("list", { name: "已购卡未上课" }).getByRole("listitem").first();
    await waiting.getByRole("button", { name: /邀约首课|提醒上课/ }).click();
    await expect(waiting).toContainText("已提醒");
    await page.getByRole("tab", { name: "教练绩效" }).click();
    // The coach's name is a button: Tab reaches it and Enter opens the coach; a tap anywhere on the card still does too.
    const coaches = page.getByRole("list", { name: "教练绩效" });
    await coaches.getByRole("button", { name: "吴安雅", exact: true }).focus(); await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#\/instructors\/[^/]+/);
    await page.goBack(); await page.getByRole("tab", { name: "教练绩效" }).click();
    await coaches.getByRole("listitem").filter({ hasText: "吴安雅" }).getByText("出勤率").click();
    await expect(page).toHaveURL(/#\/instructors\/[^/]+/);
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
    await app.openCoach("吴安雅"); await expect(page.getByRole("list", { name: "近期排课" })).toBeHidden();
    await app.nav("/reports");
    for (const [tab, lists] of REPORT_LISTS) {
      await page.getByRole("tab", { name: tab }).click();
      for (const list of lists) await expect(page.getByRole("list", { name: list }), `${tab} · ${list}`).toBeHidden();
    }
  });
});
