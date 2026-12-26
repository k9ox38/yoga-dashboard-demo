import { test as base, expect, type Locator, type Page } from "@playwright/test";

/**
 * 16:00 today, local time, when every test starts. The sample data is dated from "today", so at 16:00:
 * the 07:00 / 09:30 classes and 林晓's 15:00 私教 have started (签到 and 缺席 are open), the 18:30
 * 深度放松 hasn't (2½ hours away), and tomorrow's 06:30 进阶强化 is 14½ hours away.
 */
export const AT = (() => { const at = new Date(); at.setHours(16, 0, 0, 0); return at; })();
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** "YYYY-MM-DD" of today, or `offset` days from it. */
export const day = (offset = 0) => { const d = new Date(AT); d.setDate(d.getDate() + offset); return ymd(d); };
/** "MM-DD" as the app writes dates in short. */
export const md = (offset = 0) => day(offset).slice(5);

export const flat = (text: string) => text.replace(/\s+/g, " ").trim();
/** "¥1,234" / "+¥5" / "−¥5" → number. */
export const money = (text: string | undefined) => Number(String(text ?? "NaN").replace(/[¥,+\s]/g, "").replace("−", "-"));

export class App {
  constructor(readonly page: Page) {}
  /** Moves within the app by its hash route, so the in-memory store keeps what was done. */
  async nav(route: string) { await this.page.evaluate((r) => { location.hash = r; }, route); await this.page.waitForTimeout(350); }
  async signIn() {
    await this.page.goto("#/login");
    await this.page.getByRole("button", { name: "填入账号" }).click();
    await this.page.locator('button[type="submit"]').click();
    // Signing in takes a moment; the login page has a <main> too, so wait to leave it.
    await this.page.waitForURL((url) => !url.hash.startsWith("#/login"), { timeout: 10_000 });
    await expect(this.page.getByRole("link", { name: "概览" }).first()).toBeAttached();
  }
  main() { return this.page.getByRole("main"); }
  async mainText() { return flat(await this.main().innerText()); }
  get phone() { return (this.page.viewportSize()?.width ?? 1440) < 768; }

  /** Every 审计日志 entry of this visit (仅本次操作), newest first, as "操作 操作人 角色 对象 ID 时间 说明". */
  async auditRows() {
    await this.nav("/audit-log"); await this.page.getByRole("button", { name: /仅本次操作/ }).click(); await this.page.waitForTimeout(150);
    const rows: string[] = [];
    for (;;) {
      rows.push(...(await this.page.locator("main .grid.items-center").allInnerTexts()).map(flat).filter((row) => row.includes("本次")).map((row) => row.replace(/^\d{4} 本次 /, "")));
      const next = this.page.getByRole("button", { name: "下一页" });
      if (!(await next.count()) || !(await next.isEnabled())) break;
      await next.click(); await this.page.waitForTimeout(120);
    }
    return rows;
  }
  /**
   * Runs `act` and returns the 审计日志 entries it added, oldest first, without their timestamp
   * ("操作 操作人 角色 对象 ID 说明"). Found by comparing the list before and after.
   */
  async logged(act: () => Promise<unknown>) {
    const before = await this.auditRows();
    await act();
    const after = await this.auditRows();
    const left = [...before];
    const added = after.filter((row) => { const i = left.indexOf(row); if (i < 0) return true; left.splice(i, 1); return false; });
    return added.reverse().map((row) => row.replace(/ \d{4}-\d\d-\d\d \d\d:\d\d/, ""));
  }

  /** 预约管理 filtered to one member. Goes via 概览 so the page drops any class focus. */
  async findBooking(member: string) {
    await this.nav("/dashboard"); await this.nav("/reservations");
    await this.page.getByPlaceholder(/学员姓名/).fill(member); await this.page.getByRole("button", { name: "查询" }).click(); await this.page.waitForTimeout(250);
  }
  /** A booking of the member's in that class: the table row, or the card on a phone. */
  booking(className: string | RegExp): Locator {
    return this.phone
      ? this.page.getByRole("list", { name: "预约列表" }).getByRole("listitem").filter({ hasText: className }).first()
      : this.page.getByRole("row", { name: className }).first();
  }
  async settingsTab(name: string) { await this.nav("/settings"); await this.main().getByRole("button", { name, exact: true }).click(); await this.page.waitForTimeout(200); }
  /** A titled card on 设置. */
  settingsCard(title: string) { return this.main().locator("div.bg-white.rounded-xl").filter({ has: this.page.getByText(title, { exact: true }) }).first(); }
  async setRule(card: string, label: string, value: string) { const c = this.settingsCard(card); await c.getByLabel(label).fill(value); await c.getByRole("button", { name: "保存" }).click(); await this.page.waitForTimeout(200); }
  async setPrivateCharge(rule: "预约即扣" | "签到后扣") {
    await this.settingsTab("套餐规则"); const c = this.settingsCard("套餐规则");
    await c.getByRole("combobox").click(); await this.page.getByRole("option", { name: rule }).click();
    if (await c.getByRole("button", { name: "保存" }).isEnabled()) await c.getByRole("button", { name: "保存" }).click();
  }
  /** Picks an option in the SelectMenu that follows a field label. */
  async pick(scope: Locator, label: string, option: string | RegExp, exact = false) {
    await scope.getByText(label, { exact: true }).locator("xpath=..").getByRole("combobox").last().click(); await this.page.waitForTimeout(120);
    await this.page.getByRole("option", { name: option, exact }).first().click(); await this.page.waitForTimeout(80);
  }
  /** 订单管理 → 线下录入, filled in and saved. */
  async sellOffline(member: string, pkg: RegExp, { deduction, paid }: { deduction?: number; paid?: number } = {}) {
    await this.nav("/orders"); await this.page.getByRole("button", { name: /线下录入/ }).click(); await this.page.waitForTimeout(250);
    const form = this.offlineForm();
    await this.pick(form, "用户", member, true); await this.pick(form, "套餐产品", pkg);
    if (deduction != null) await this.offlineField("积分抵扣").fill(String(deduction));
    if (paid != null) await this.offlineField("实付金额").fill(String(paid));
    await form.getByRole("button").last().click(); await this.page.waitForTimeout(300);
  }
  offlineForm() { return this.page.locator("div.relative.bg-white").filter({ has: this.page.getByText("套餐产品") }).last(); }
  offlineField(label: string) { return this.offlineForm().locator("label").filter({ has: this.page.getByText(`${label}（¥）`, { exact: true }) }).locator("input"); }
  /** 会员管理 → a member's page. */
  async openMember(name: string) {
    await this.nav("/dashboard"); await this.nav("/members");
    await this.page.getByPlaceholder(/姓名|手机/).first().fill(name); await this.page.getByRole("button", { name: "查询" }).click(); await this.page.waitForTimeout(200);
    const view = this.phone ? this.page.getByRole("list", { name: "会员列表" }).getByRole("listitem").filter({ hasText: name }).first().getByRole("button", { name: "查看" })
      : this.page.getByRole("row", { name: new RegExp(name) }).first().getByText("查看");
    await view.click(); await this.page.waitForTimeout(400);
  }
  async openCoach(name: string) { await this.nav("/instructors"); await this.main().getByText(name, { exact: true }).first().click(); await this.page.waitForTimeout(400); }
  /** 排课: opens a class from today's list (its editor and roster). */
  async openClass(name: string) { await this.nav("/dashboard"); await this.nav("/schedule"); await this.main().getByText(name).first().click(); await this.page.waitForTimeout(400); }
}

/** `app` is signed in at 16:00 today; console errors fail the test. */
export const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    // The clock starts at 16:00 today and then runs, so entries made a moment apart are told apart.
    await page.clock.install({ time: AT });
    const app = new App(page);
    await app.signIn();
    await use(app);
    expect(errors, "console errors").toEqual([]);
  },
});
export { expect };
