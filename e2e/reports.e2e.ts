import { test, expect, money, type App } from "./app";

/**
 * The reports agree with each other, and move by what an action should move: 现金收入, 消课确认
 * and 预收余额 on 经营总览 and 营收与财务 (预收余额 always changes by 现金 − 消课), 授课 and
 * 出勤 on 课程与排课 and 教练绩效, and 概览.
 */
type Figures = Record<string, number | string>;

async function figures(app: App): Promise<Figures> {
  const { page } = app;
  const tab = async (name: string) => { await page.getByRole("tab", { name }).click(); await page.waitForTimeout(350); return app.mainText(); };
  const f: Figures = {};
  await app.nav("/reports"); await expect(page.getByRole("button", { name: "本月", exact: true })).toHaveAttribute("aria-pressed", "true");
  let t = await tab("经营总览");
  f.cash = money(t.match(/现金收入 实时 (¥[\d,]+)/)?.[1]);
  f.recognised = money(t.match(/消课确认收入 (¥[\d,]+)/)?.[1]);
  f.recognisedToday = money(t.match(/含今日实时 (¥[\d,]+)/)?.[1]);
  f.attended = money(t.match(/出勤人次 ([\d,]+)/)?.[1]);
  f.orders = Number(t.match(/共 (\d+) 单/)?.[1]);
  const prepaid = t.match(/预收余额（未消课）(¥[\d,]+) — 私教剩余 (\d+) 节 · 课时包剩余 (\d+) 节 · 月卡 \/ 季卡 (\d+) 张/);
  [f.prepaid, f.privateLeft, f.packLeft, f.passes] = [money(prepaid?.[1]), Number(prepaid?.[2]), Number(prepaid?.[3]), Number(prepaid?.[4])];
  t = await tab("营收与财务");
  const month = t.match(/订单截至今天 (\d+) (¥[\d,]+) [−-](¥[\d,]+) (¥[\d,]+) (¥[\d,]+) ([+−-]¥[\d,]+)/);
  [f.rvOrders, f.rvCash, f.rvRecognised, f.rvNet] = [Number(month?.[1]), money(month?.[4]), money(month?.[5]), money(month?.[6])];
  const balance = t.match(/尚未消课的金额 (¥[\d,]+) 私教剩余 (\d+) 节 ¥[\d,]+ 月卡 \/ 季卡 (\d+) 张未用天数.*?¥[\d,]+ 小班课时包剩余 (\d+) 节/);
  [f.rvPrepaid, f.rvPrivateLeft, f.rvPasses, f.rvPackLeft] = [money(balance?.[1]), Number(balance?.[2]), Number(balance?.[3]), Number(balance?.[4])];
  f.rvToday = money(t.match(/今日消课确认 (¥[\d,]+)/)?.[1]);
  f.privateLine = t.match(/私教签到 [^¥]*¥[\d,]+/)?.[0] ?? "?";
  t = await tab("课程与排课");
  f.taught = Number(t.match(/授课节数 (\d+)/)?.[1]);
  f.privateTaught = Number(t.match(/私教课时 (\d+) 节/)?.[1]);
  f.tomorrow06 = t.match(/06:30 08:00 进阶强化 小班 拉吉 · A 馆 (\d+)\/\d+/)?.[1] ?? "?";
  f.privateToday = t.match(/15:00 16:00 一对一私教 私教 吴安雅 · 私教室 1 (\S+)/)?.[1] ?? "?";
  t = await tab("教练绩效");
  f.coachTaught = Number(t.match(/授课节数 (\d+)/)?.[1]);
  f.coachAttended = money(t.match(/出勤人次 ([\d,]+)/)?.[1]);
  f.coachPrivate = Number(t.match(/私教课时 (\d+) 节/)?.[1]);
  await app.nav("/dashboard"); t = await app.mainText();
  f.dashRevenue = money(t.match(/本月营收 (¥[\d,]+)/)?.[1]);
  return f;
}

/** The figures every page must agree on. */
function agree(f: Figures) {
  expect(f.cash, "现金收入 经营总览 = 营收 = 概览").toBe(f.rvCash);
  expect(f.dashRevenue, "概览 本月营收").toBe(f.cash);
  expect(f.recognised, "消课确认 经营总览 = 营收").toBe(f.rvRecognised);
  expect(f.recognisedToday, "今日消课 经营总览 = 营收").toBe(f.rvToday);
  expect(f.rvNet, "净增预收 = 现金 − 消课").toBe((f.cash as number) - (f.recognised as number));
  expect([f.prepaid, f.privateLeft, f.packLeft, f.passes], "预收余额 经营总览 = 营收").toEqual([f.rvPrepaid, f.rvPrivateLeft, f.rvPackLeft, f.rvPasses]);
  expect(f.orders, "订单数").toBe(f.rvOrders);
  expect([f.taught, f.privateTaught, f.attended], "课程与排课 / 经营总览 = 教练绩效").toEqual([f.coachTaught, f.coachPrivate, f.coachAttended]);
}
const delta = (after: Figures, before: Figures, key: string) => (after[key] as number) - (before[key] as number);

test("the reports agree, and move by exactly what each action should", async ({ app, page }) => {
  const a = await figures(app);
  agree(a);

  // A 私教 no-show under 预约即扣: ¥320 moves from 预收余额 to 消课; nothing is taught or attended.
  await app.setPrivateCharge("预约即扣");
  await app.findBooking("林晓"); await app.booking("一对一私教").getByRole("button", { name: "缺席" }).click();
  const b = await figures(app);
  agree(b);
  expect(delta(b, a, "recognised")).toBe(320);
  expect(delta(b, a, "prepaid")).toBe(-320);
  expect(delta(b, a, "privateLeft")).toBe(-1);
  expect([delta(b, a, "cash"), delta(b, a, "attended"), delta(b, a, "privateTaught")]).toEqual([0, 0, 0]);
  expect(b.privateLine).toMatch(/缺席扣次 1 节 ¥320/);
  expect(b.privateToday).toBe("未到");

  // A 迟取消 of tomorrow's class moves no money, only the booking count.
  await app.settingsTab("预约规则"); await app.setRule("预约规则", "取消窗口", "24");
  await app.findBooking("冯露"); await app.booking("进阶强化").getByRole("button", { name: "取消" }).click();
  await page.getByRole("button", { name: "确认取消" }).click();
  const c = await figures(app);
  agree(c);
  expect([delta(c, b, "cash"), delta(c, b, "recognised"), delta(c, b, "prepaid")]).toEqual([0, 0, 0]);
  expect(Number(c.tomorrow06)).toBe(Number(b.tomorrow06) - 1);

  // A discounted 线下录入 月卡 (¥30 积分抵扣, ¥50 其他优惠): ¥600 comes in, and the card is worth
  // what was paid, so 预收余额 moves by exactly 现金 − 消课.
  await app.sellOffline("赵清", /^月卡/, { deduction: 30, paid: 600 });
  const d = await figures(app);
  agree(d);
  expect(delta(d, c, "cash")).toBe(600);
  expect(delta(d, c, "orders")).toBe(1);
  expect(delta(d, c, "passes")).toBe(1);
  expect(Math.abs(delta(d, c, "prepaid") - (delta(d, c, "cash") - delta(d, c, "recognised")))).toBeLessThanOrEqual(1);
  expect(Math.abs(delta(d, c, "recognisedToday") - 20)).toBeLessThanOrEqual(1); // 600 ÷ 30 days, earned from today
});

test("数据报表 opens on this month so far, compared with the same days of last month", async ({ app, page }) => {
  await app.nav("/reports");
  const periods = page.getByRole("group", { name: "统计周期" });
  await expect(periods.getByRole("button", { name: "本月", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(periods.getByRole("button", { name: "上月", exact: true })).toHaveAttribute("aria-pressed", "false");
  const now = new Date(); const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const two = (n: number) => String(n).padStart(2, "0");
  const thisDay = `${two(now.getMonth() + 1)}-${two(now.getDate())}`, sameDay = `${two(prev.getMonth() + 1)}-${two(Math.min(now.getDate(), new Date(prev.getFullYear(), prev.getMonth() + 1, 0).getDate()))}`;
  await expect(app.main(), "the date box shows the days counted").toContainText(`${now.getFullYear()}-${thisDay.slice(0, 2)}-01 – ${thisDay}`);
  await expect(app.main()).toContainText(`${now.getFullYear()} 年 ${now.getMonth() + 1} 月（截至 ${thisDay}） · 对比 ${prev.getFullYear()} 年 ${prev.getMonth() + 1} 月同期（${prev.getFullYear()}-${two(prev.getMonth() + 1)}-01 – ${sameDay}）`);
});

test("指标口径 says cards are valued at what was paid", async ({ app, page }) => {
  await app.nav("/reports");
  for (const tab of ["经营总览", "营收与财务"]) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(app.main(), tab).toContainText("按卡的实付金额确认（无订单的卡按售价）");
    await expect(app.main(), tab).toContainText("× 每节实付价，加上有效月卡/季卡今天之后的天数 × 每天实付价");
    await expect(app.main(), tab).not.toContainText("售价 ÷");
  }
});
