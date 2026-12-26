import { test, expect, day } from "./app";

/** Every kind of action leaves exactly one clear 审计日志 entry (or the extra ones it should). */

test("会员 and 卡包 actions", async ({ app, page }) => {
  const one = async (act: () => Promise<unknown>, pattern: RegExp) => {
    const rows = await app.logged(act);
    expect(rows, String(pattern)).toHaveLength(1);
    expect(rows[0]).toMatch(pattern);
  };
  await one(async () => {
    await app.nav("/members"); await page.getByRole("button", { name: /新增会员/ }).first().click();
    await page.getByPlaceholder("请输入姓名").fill("审计测试"); await page.getByPlaceholder("请输入手机号").fill("13800001234");
    await page.getByRole("button", { name: /确认新增/ }).click();
  }, /^创建 .* 会员 .*审计测试 · 登记会员资料/);
  await one(async () => {
    await app.openMember("周宁"); await page.getByRole("button", { name: "编辑资料" }).first().click();
    await page.getByText("手机号", { exact: true }).last().locator("xpath=..").locator("input").first().fill("13911112222");
    await page.getByRole("button", { name: /保存资料/ }).click();
  }, /^更新 .* 会员 .*周宁 · 编辑会员资料：手机号/);
  const menu = async (member: string, item: RegExp) => {
    await app.nav("/packages"); await page.getByRole("tab", { name: "用户卡包" }).or(page.getByRole("button", { name: "用户卡包" })).first().click();
    await page.getByRole("row", { name: new RegExp(member) }).first().getByRole("button", { name: "更多" }).click();
    await page.getByRole("button", { name: item }).first().click();
  };
  await one(async () => { await menu("周宁", /^冻结/); await page.getByRole("button", { name: /确认/ }).last().click(); }, /^更新 .* 卡包 .*周宁 · 冻结卡包/);
  await one(async () => { await menu("周宁", /^解冻/); }, /^更新 .* 卡包 .*周宁 · 解冻卡包/);
  await one(async () => { await menu("林晓", /^延期/); await page.getByRole("button", { name: /确认操作/ }).click(); }, /^更新 .* 卡包 .*林晓 · 卡包延期 7 天/);
  await one(async () => {
    await menu("周宁", /调整次数 · 私教/); await page.locator('input[type="number"]').last().fill("1"); await page.locator("textarea").last().fill("审计测试");
    await page.getByRole("button", { name: /确认操作/ }).click();
  }, /^更新 .* 卡包 .*周宁 · 调整卡包次数 \+1：私教 10 次课时包，审计测试/);
  // A 线下录入 order is numbered like any other, so its row points at the order.
  await one(() => app.sellOffline("赵清", /^月卡/), /^创建 .* 订单 ORD-\d{8}-\d{4} 赵清 · 办理：月卡/);
});

test("订单 and 对账 actions", async ({ app, page }) => {
  const drawer = () => page.getByRole("dialog").last();
  // 确认支付 gives the card; a payment that doesn't match the amount also leaves a 对账 note.
  let rows = await app.logged(async () => {
    await app.nav("/orders"); await page.getByRole("row", { name: /待支付/ }).first().getByRole("button", { name: "确认支付" }).click();
    await page.getByRole("button", { name: /确认已支付|确认支付/ }).last().click();
  });
  expect(rows).toEqual(expect.arrayContaining([expect.stringMatching(/^创建 .* 订单 .*孙菲 · 续费：季卡/)]));
  rows = await app.logged(async () => {
    await app.nav("/orders"); await page.getByRole("row", { name: /支付失败/ }).first().click();
    await drawer().getByRole("button", { name: "关闭订单" }).click();
    const confirm = page.getByRole("button", { name: /确认关闭|确认/ }); if (await confirm.count()) await confirm.last().click();
  });
  expect(rows).toHaveLength(1); expect(rows[0]).toMatch(/关闭订单：/);
  rows = await app.logged(async () => {
    await app.nav("/orders"); await page.getByRole("row", { name: /已支付/ }).first().click();
    await drawer().getByRole("button", { name: "发起退款" }).click();
    const reason = page.locator("textarea").last(); if (await reason.count()) await reason.fill("审计测试");
    await page.getByRole("button", { name: /发起退款|确认/ }).last().click();
  });
  expect(rows).toHaveLength(1); expect(rows[0]).toMatch(/申请退款：/);
  // 确认退款 ends the card and registers the money going back out in 对账.
  rows = await app.logged(async () => {
    await app.nav("/orders"); await page.getByRole("row", { name: /苏晴.*退款中/ }).first().getByRole("button", { name: "确认退款" }).click();
    await page.getByRole("button", { name: "确认退款" }).last().click();
  });
  expect(rows).toHaveLength(2);
  expect(rows).toEqual(expect.arrayContaining([expect.stringMatching(/^审核通过 .* 订单 .*苏晴 · 退款：/), expect.stringMatching(/^创建 .* 对账 .*登记退款流水/)]));
  rows = await app.logged(async () => { await app.nav("/reconciliation"); await page.getByRole("button", { name: /自动匹配/ }).click(); });
  expect(rows).toHaveLength(1); expect(rows[0]).toMatch(/^更新 .* 对账 .*自动匹配 \d+ 条流水/);
  rows = await app.logged(async () => {
    await app.nav("/reconciliation");
    await app.main().locator("div").filter({ hasText: "已匹配" }).filter({ has: page.getByRole("button", { name: "详情" }) }).last().getByRole("button", { name: "详情" }).click();
    await page.getByRole("button", { name: "取消匹配" }).first().click();
    await page.locator("div.relative.bg-white").filter({ has: page.getByText("取消匹配", { exact: true }) }).last().getByRole("textbox").fill("审计测试");
    await page.getByRole("button", { name: "确认取消匹配" }).click();
  });
  expect(rows).toHaveLength(1); expect(rows[0]).toMatch(/^更新 .* 对账 .*取消匹配：.*原因：审计测试/);
  rows = await app.logged(async () => { await app.nav("/reconciliation"); await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^导出$/ }).click()]); });
  expect(rows).toHaveLength(1); expect(rows[0]).toMatch(/^导出 .* 对账 .*导出对账单/);
  rows = await app.logged(async () => {
    await app.nav("/reconciliation"); await page.getByRole("button", { name: /导入对账单/ }).click();
    await page.locator("textarea").last().fill(`4200009999999901,99.00,CNY,${day(-1)} 10:00:00,SUCCESS`);
    await page.getByRole("button", { name: /导入/ }).last().click();
  });
  expect(rows).toHaveLength(1); expect(rows[0]).toMatch(/^创建 .* 对账 .*导入微信支付对账单 1 条流水/);
});

test("预约 and 签到 actions, from 预约管理 and the class roster", async ({ app, page }) => {
  let rows = await app.logged(async () => {
    await app.nav("/reservations"); await app.main().getByRole("button", { name: "代学员预约" }).first().click();
    const dialog = page.getByRole("dialog", { name: "代学员预约" });
    await dialog.getByRole("combobox").first().click(); await page.getByRole("option", { name: /周宁/ }).first().click();
    await dialog.getByRole("combobox").nth(1).click(); await page.getByRole("option", { name: /力量塑形/ }).first().click();
    await dialog.locator('button[type="submit"]').click();
  });
  expect(rows).toHaveLength(1); expect(rows[0]).toMatch(/^创建 .* 预约 .*周宁 · 代约课程：力量塑形/);
  const rowAction = async (member: string, cls: string, button: string, confirm?: RegExp) => {
    await app.findBooking(member); await app.booking(cls).getByRole("button", { name: button }).first().click();
    if (confirm) await page.getByRole("button", { name: confirm }).last().click();
  };
  rows = await app.logged(() => rowAction("林晓", "晨间流动", "签到"));
  expect(rows).toEqual([expect.stringMatching(/^更新 .* 预约 r1 林晓 · 签到：晨间流动/)]);
  rows = await app.logged(() => rowAction("叶青", "晨间流动", "缺席"));
  expect(rows).toEqual([expect.stringMatching(/^更新 .* 预约 .*叶青 · 标记缺席：晨间流动/)]);
  rows = await app.logged(() => rowAction("冯露", "晨间流动", "取消", /确认取消/));
  expect(rows).toEqual([expect.stringMatching(/^更新 .* 预约 .*冯露 · 取消预约：晨间流动.*迟取消（已开课），记违约/)]);
  // The roster: each status change once. Inside 取消窗口 the menu says 取消（迟取消）.
  const roster = async (member: string, item: string) => {
    await app.openClass("晨间流动");
    const row = page.locator("div").filter({ hasText: new RegExp(member) }).filter({ has: page.getByRole("button", { name: /▾/ }) }).last();
    await row.getByRole("button", { name: /▾/ }).click(); await row.getByRole("button", { name: new RegExp(`^${item}(（|$)`) }).click();
    await page.keyboard.press("Escape");
  };
  for (const [item, word] of [["撤销签到", "撤销签到"], ["取消", "取消预约"], ["恢复预约", "恢复预约"], ["签到", "签到"]] as const) {
    rows = await app.logged(() => roster("林晓", item));
    expect(rows, item).toEqual([expect.stringMatching(new RegExp(`^更新 .* 预约 r1 林晓 · ${word}：晨间流动`))]);
  }
});

test("course, coach, package, notice, report and sign-in actions", async ({ app, page }) => {
  let rows = await app.logged(async () => {
    await app.nav("/classes"); await app.main().getByRole("button", { name: "编辑" }).first().click();
    const capacity = page.locator('input[type="number"]').first(); await capacity.fill(String(Number(await capacity.inputValue()) + 1));
    await page.getByRole("button", { name: "保存修改" }).click();
  });
  expect(rows).toEqual([expect.stringMatching(/^更新 .* 课程 t1 更新课程「晨间流动」/)]);
  rows = await app.logged(async () => {
    await app.nav("/instructors"); await page.getByRole("button", { name: "新增教练" }).first().click();
    await page.getByText("姓名", { exact: true }).first().locator("xpath=..").locator("input").first().fill("审计教练");
    await page.getByText("手机号", { exact: true }).first().locator("xpath=..").locator("input").first().fill("13700001111");
    await page.getByRole("button", { name: "新增", exact: true }).click();
  });
  expect(rows).toEqual([expect.stringMatching(/^创建 .* 教练 .*新增教练「审计教练」/)]);
  rows = await app.logged(async () => { await app.openCoach("苏菲娅"); await page.getByRole("button", { name: "启用教练" }).click(); await page.getByRole("alertdialog").getByRole("button", { name: /确认/ }).click(); });
  expect(rows).toEqual([expect.stringMatching(/^更新 .* 教练 i5 启用教练「苏菲娅」/)]);
  rows = await app.logged(async () => { await app.nav("/packages"); await page.getByRole("button", { name: /下架/ }).first().click(); const c = page.getByRole("button", { name: /确认/ }); if (await c.count()) await c.last().click(); });
  expect(rows).toEqual([expect.stringMatching(/^更新 .* 套餐 .*下架套餐「/)]);
  rows = await app.logged(async () => { await app.nav("/notifications"); await page.getByRole("button", { name: "+" }).click(); });
  expect(rows).toEqual([expect.stringMatching(/^更新 .* 系统配置 CFG-interval 更新首页通知条轮播间隔：4 秒 → 5 秒/)]);
  rows = await app.logged(async () => { await app.nav("/reports"); await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /导出报表/ }).click()]); });
  expect(rows).toEqual([expect.stringMatching(/^导出 .* 报表 .*导出数据报表「/)]);
  rows = await app.logged(async () => {
    await app.nav("/profile"); await app.main().getByRole("button", { name: "退出登录" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "退出登录" }).click(); await page.waitForTimeout(400);
    await app.nav("/login"); await page.getByRole("button", { name: "填入账号" }).click(); await page.locator('button[type="submit"]').click(); await page.waitForTimeout(800);
  });
  expect(rows).toHaveLength(2);
  expect(rows).toEqual(expect.arrayContaining([expect.stringMatching(/^登录 .* 管理员退出登录/), expect.stringMatching(/^登录 .* 管理员登录系统/)]));
});
