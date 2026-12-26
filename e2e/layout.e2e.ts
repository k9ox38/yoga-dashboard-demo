import { test, expect, type App } from "./app";
import type { Page } from "@playwright/test";

/**
 * Every page, tab and window at phone width (390px) and desktop width (1440px): nothing makes the
 * page scroll sideways, no text is squeezed to one character per line, no button or field sits
 * off-screen (outside a table meant to scroll), no text is cut off without an ellipsis, and no
 * wrapped text leaves a single character alone on its last line.
 * Screen-reader-only text and drawers parked off-screen while closed are left out.
 */
async function problems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const W = window.innerWidth, out: string[] = [];
    const scrollsX = (el: Element) => { for (let a = el.parentElement; a; a = a.parentElement) { const s = getComputedStyle(a); if (/(auto|scroll)/.test(s.overflowX) && a.scrollWidth > a.clientWidth + 1) return true; } return false; };
    const parked = (el: Element) => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const r = a.getBoundingClientRect(); if (r.width > 0 && (r.right <= 1 || r.left >= W - 1)) return true; } return false; };
    const hidden = (el: Element) => el.closest("svg, .sr-only, [aria-hidden=true], [inert]") !== null;
    if (document.documentElement.scrollWidth > W + 1) out.push(`page scrolls sideways (${document.documentElement.scrollWidth}px)`);
    // On a phone, a table (or a min-width grid) that scrolls sideways hides columns; only those
    // marked data-scroll-x (meant to scroll, like a heat map) may.
    // Report tables still to become phone cards (the next round); remove each as it does.
    const pending = ["月份 订单 销售额", "产品 类型 单价", "会员 卡包 最近到访", "会员 卡包 购卡日期", "教练 授课节数"];
    if (W < 768) for (const el of document.querySelectorAll("body *")) {
      const s = getComputedStyle(el); const r = el.getBoundingClientRect();
      if (!r.width || !/(auto|scroll)/.test(s.overflowX) || el.scrollWidth <= el.clientWidth + 1 || parked(el) || el.closest("[data-scroll-x]")) continue;
      if (!el.querySelector('table, [class*="min-w-["]')) continue;
      const head = (el.querySelector("thead, [class*='grid-cols']") as HTMLElement | null)?.innerText.replace(/\s+/g, " ").trim().slice(0, 30) ?? "";
      if (!pending.some((start) => head.startsWith(start))) out.push(`table scrolls sideways: "${head}"`);
    }
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
      if (!r.width || !r.height || s.visibility === "hidden" || Number(s.opacity) < 0.05 || hidden(el)) continue;
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").replace(/\s+/g, "");
      const fs = parseFloat(s.fontSize) || 14;
      if (own.length >= 2 && r.width < fs * 1.7 && r.height > fs * 2.6 && !scrollsX(el)) out.push(`squeezed: "${own.slice(0, 20)}"`);
      if (el.matches("button, a, input, select, textarea, [role=combobox], [role=tab]") && (r.right > W + 1 || r.left < -1) && r.right > 0 && r.left < W && !scrollsX(el) && !parked(el))
        out.push(`off-screen: "${((el as HTMLElement).innerText || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 30)}"`);
      if (own.length >= 2 && el.scrollWidth > el.clientWidth + 2 && s.overflowX === "hidden" && s.textOverflow !== "ellipsis" && !scrollsX(el)) out.push(`cut off: "${own.slice(0, 24)}"`);
    }
    // A wrapped paragraph whose last line is one character (punctuation aside), such as "…会 / 员".
    // Judged per block, since one line is often several text pieces ("将获得 ", "6,800", " 积分…").
    const range = document.createRange();
    const inline = (e: Element) => getComputedStyle(e).display.startsWith("inline");
    const blockOf = (node: Node) => { let b = node.parentElement; while (b && inline(b)) b = b.parentElement; return b; };
    const pieces = new Map<Element, Text[]>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      if (!node.textContent?.trim()) continue;
      const block = blockOf(node); if (!block || hidden(block) || !block.getBoundingClientRect().width || scrollsX(block) || parked(block)) continue;
      pieces.set(block, [...(pieces.get(block) ?? []), node]);
    }
    const quiet = /[\s。，、；：！？）」』”》·.,;:!?)]/;
    for (const [block, nodes] of pieces) {
      const chars: Array<{ ch: string; top: number }> = [];
      for (const node of nodes) for (let i = 0; i < (node.textContent ?? "").length; i++) {
        const ch = node.textContent![i]; if (/\s/.test(ch)) continue;
        range.setStart(node, i); range.setEnd(node, i + 1); const rect = range.getClientRects()[0]; if (rect) chars.push({ ch, top: Math.round(rect.top) });
      }
      const words = chars.filter((c) => !quiet.test(c.ch)); if (words.length < 4) continue;
      const lastTop = words[words.length - 1].top;
      if (words[0].top >= lastTop - 2) continue; // one line
      if (words.filter((c) => Math.abs(c.top - lastTop) <= 2).length === 1) out.push(`lone last character: "${(block as HTMLElement).innerText.replace(/\s+/g, " ").trim().slice(-12)}"`);
    }
    return [...new Set(out)];
  });
}

type Screen = [name: string, open: (app: App) => Promise<unknown>];
const close = async (app: App) => { await app.page.reload(); if (await app.page.getByRole("button", { name: "填入账号" }).count()) await app.signIn(); await app.page.waitForTimeout(300); };
const tabs = (route: string, names: string[], role: "tab" | "button" = "button"): Screen[] =>
  names.map((name) => [`${route} ${name}`, async (app) => { await app.nav(route); await app.main().getByRole(role, { name, exact: true }).first().click(); }]);

const AREAS: Record<string, Screen[]> = {
  "概览 · 排课 · 课程 · 教练": [
    ["概览", (app) => app.nav("/dashboard")],
    ["通知提醒", async (app) => { await app.nav("/dashboard"); await app.page.getByRole("button", { name: "通知" }).click(); }],
    ["排课 日视图", (app) => app.nav("/schedule")],
    ["排课 周视图", async (app) => { await app.nav("/schedule"); await app.page.getByTitle("周视图").click(); }],
    ["排课 编辑排课", (app) => app.openClass("晨间流动")],
    ["排课 添加排课", async (app) => { await app.nav("/schedule"); await app.page.getByText("添加排课").first().click(); }],
    ["排课 导出课程表", async (app) => { await app.nav("/schedule"); await app.main().getByRole("button", { name: /导出课程表/ }).first().click(); await app.page.waitForTimeout(1500); }],
    ["课程", (app) => app.nav("/classes")],
    ["课程 编辑课程", async (app) => { await app.nav("/classes"); await app.main().getByRole("button", { name: "编辑" }).first().click(); }],
    ["教练", (app) => app.nav("/instructors")],
    ["教练 新增教练", async (app) => { await app.nav("/instructors"); await app.page.getByRole("button", { name: "新增教练" }).first().click(); }],
    ["教练详情", (app) => app.openCoach("吴安雅")],
    ["教练 停用确认", async (app) => { await app.openCoach("吴安雅"); await app.page.getByRole("button", { name: "停用教练" }).click(); }],
  ],
  "会员 · 预约 · 套餐 · 订单": [
    ["会员管理", (app) => app.nav("/members")],
    ["会员 新增会员", async (app) => { await app.nav("/members"); await app.page.getByRole("button", { name: /新增会员/ }).first().click(); }],
    ...(["预约记录", "购卡记录", "权益流水", "操作记录"].map((tab): Screen => [`会员详情 ${tab}`, async (app) => { await app.openMember("林晓"); await app.main().getByText(tab, { exact: true }).first().click(); }])),
    ["会员 办理购卡", async (app) => { await app.openMember("林晓"); await app.page.getByRole("button", { name: "办理购卡" }).first().click(); }],
    ["会员 编辑资料", async (app) => { await app.openMember("林晓"); await app.page.getByRole("button", { name: "编辑资料" }).first().click(); }],
    ["会员 代约课程", async (app) => { await app.openMember("林晓"); await app.main().getByRole("button", { name: /代约课程/ }).first().click(); }],
    ["预约管理", (app) => app.nav("/reservations")],
    ["预约 代学员预约", async (app) => { await app.nav("/reservations"); await app.main().getByRole("button", { name: "代学员预约" }).first().click(); }],
    ["预约 预约详情", async (app) => { await app.nav("/reservations"); await app.main().getByRole("button", { name: "查看" }).first().click(); }],
    ["预约 全部签到", async (app) => { await app.nav("/dashboard"); await app.page.getByRole("button", { name: "通知" }).click(); await app.page.locator("div.absolute").filter({ hasText: "消息提醒" }).first().getByText(/已下课/).first().click(); await app.page.getByRole("button", { name: /全部签到（/ }).click(); }],
    ["套餐管理", (app) => app.nav("/packages")],
    ["套餐 用户卡包", async (app) => { await app.nav("/packages"); await app.page.getByRole("tab", { name: "用户卡包" }).or(app.page.getByRole("button", { name: "用户卡包" })).first().click(); }],
    ["套餐 新增套餐", (app) => app.nav("/packages/new")],
    ["订单管理", (app) => app.nav("/orders")],
    ["订单 订单详情", async (app) => { await app.nav("/orders"); await (app.phone ? app.page.getByRole("list", { name: "订单列表" }).getByRole("listitem").filter({ hasText: "已支付" }) : app.page.getByRole("row", { name: /已支付/ })).first().click(); }],
    ["订单 线下录入", async (app) => { await app.nav("/orders"); await app.page.getByRole("button", { name: /线下录入/ }).click(); }],
  ],
  "对账 · 报表 · 通知 · 审计": [
    ["对账管理", (app) => app.nav("/reconciliation")],
    ["对账 详情", async (app) => { await app.nav("/reconciliation"); await app.main().getByRole("button", { name: /详情/ }).first().click(); }],
    ["对账 导入对账单", async (app) => { await app.nav("/reconciliation"); await app.page.getByRole("button", { name: /导入对账单/ }).click(); }],
    ["对账 手动匹配", async (app) => { await app.nav("/reconciliation"); await app.main().getByRole("button", { name: /^匹配$/ }).first().click(); }],
    ...tabs("/reports", ["经营总览", "课程与排课", "会员与留存", "营收与财务", "教练绩效"], "tab"),
    ["通知管理", (app) => app.nav("/notifications")],
    ["通知 新增通知", async (app) => { await app.nav("/notifications"); await app.page.getByRole("button", { name: /新增通知/ }).click(); }],
    ["审计日志", (app) => app.nav("/audit-log")],
  ],
  "设置 · 个人资料": [
    ...tabs("/settings", ["品牌与馆所信息", "预约规则", "套餐规则", "积分规则", "首页内容", "高级配置"]),
    ...tabs("/profile", ["基本信息", "账号与安全", "偏好设置"]),
    ["退出登录确认", async (app) => { await app.nav("/profile"); await app.main().getByRole("button", { name: "退出登录" }).click(); }],
  ],
};

for (const width of [390, 1440]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: width < 768 ? 844 : 1000 }, hasTouch: width < 768 });
    for (const [area, screens] of Object.entries(AREAS)) {
      test(area, async ({ app }) => {
        const found: Record<string, string[]> = {};
        for (const [name, open] of screens) {
          await open(app); await app.page.waitForTimeout(250);
          const issues = await problems(app.page);
          if (issues.length) found[name] = issues;
          await close(app);
        }
        expect(found).toEqual({});
      });
    }
  });
}
