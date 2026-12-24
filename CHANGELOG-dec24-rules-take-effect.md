# Yoga Admin Demo — 设置's rules now take effect (2026-12-24)

The previous round made 设置 save, but nothing else read the rules. Each rule now does what you agreed.

## What each rule does now

**预约规则 → 取消窗口** (default 4 小时): cancelling a booking that close to the class start, or after it started, is a **迟取消**. The 次 still goes back.
- **Before:** the cancel confirmation in 预约详情 warns: "距开课不足 12 小时（开课前 8 小时 30 分钟），取消将记为迟取消（违约）。确认取消？"
- **During:** in the class roster, the menu item reads "取消（迟取消）".
- **After:** the notice says "迟取消（开课前 8 小时 30 分钟），已记违约".
- **On the booking:** a **迟取消** tag in 预约管理 and the roster, and a 迟取消 line in 预约详情.
- **In the logs:** the member's 操作记录 and 审计日志 read "取消预约：进阶强化（12-25 06:30），迟取消（开课前 8 小时 30 分钟），记违约".
- Setting it to 0 turns this off. A class cancelled by the studio (排课 → 取消排课) is never a member's 迟取消.

**预约规则 → 预约截止时间** (default 30 分钟): past it, members can't book. Staff can still book, but are warned first.
- **In the class pickers** (代学员预约, 代约课程), the class is marked "· 已过预约截止".
- **When it's picked,** and in the roster's 代学员预约, staff see: "已过预约截止时间（开课前 30 分钟），会员已不能自行预约；仍可代为预约，操作记录会注明。"
- **The booking line** says so: "代约课程：舒缓基础（12-24 23:00），已过预约截止时间（开课前 240 分钟）代约".

**套餐规则 → 私教扣课时机**: the default is now **签到后扣**, which is how the app already worked.
- **签到后扣:** a no-show gives the 次 back.
- **预约即扣:** a 私教 no-show uses up the held 次 and counts as 消课 revenue.
  - The notice reads "已标记缺席，按「预约即扣」扣 1 次，确认消课收入 ¥320". The booking gets an **已扣次** tag, and the roster's menu says "标记缺席（扣次）".
  - The 营收与财务 line reads "私教签到 0 节 · 缺席扣次 1 节 ¥320". 预收余额 goes down by the same ¥320.
  - A later 补签到 takes nothing more ("次数已在缺席时扣除"). A later 取消 gives the 次 back.
- **Either way,** cancelling gives the 次 back, and 小班课 class packs are unaffected.
- **Timing:** the rule applies when a no-show is marked, so changing it doesn't touch no-shows already marked.
- **Where the rule is shown:** the member page's 私教 card, the 私教 pack editor and the 营收 explanations now state the rule in force.

**套餐规则 → Pass / 月卡每日预约上限**: each pass's own limit in 套餐管理 is the rule, as booking already used. 设置 no longer has its own number. It lists "月卡：每天最多 1 节 · 季卡：每天最多 1 节" with **去套餐管理**.

**积分规则:**
- **购卡积分比例:** new orders (线下录入, 办理购卡, 确认支付) earn points at the saved rate. Order details now show **获得积分**. Existing orders keep their points.
- **积分抵扣比例:** 线下录入 shows how many points a 积分抵扣 takes, for example "需 3,000 积分（每 100 分抵 ¥1）". The order keeps that number: "积分抵扣 -¥30（3,000 积分）".
- **推荐积分:** greyed out, with "推荐功能暂未开放，此项暂不生效".

The rules are in `lib/studioRules.ts`. A booking now remembers a 迟取消 (`lateCancel`) and a charged no-show (`noShowCharged`), so later changes settle correctly.

## Checks

- Typecheck is clean apart from the known old warnings. Build succeeds.
- 278 tests pass, 7 of them new:
  - **迟取消:** inside, at the edge of and outside the window, with the window at 0, and after the start.
  - **Cutoff:** before it, exactly at it, past it, and once the class has started.
  - **Which no-shows are charged:** only 私教, under 预约即扣, paid by 扣次.
  - **Points arithmetic.**
  - **A charged no-show end to end:** uses the session like a 签到, is earned like one, takes exactly ¥320 off 预收余额, and settles once on 补签到 or 取消.
- In the browser at 1440 px and 390 px:
  - **Cutoff:** a class at 23:00 tonight showed no warning at the 30-minute cutoff. With 240 minutes it was marked 已过预约截止 with the warning, and booking it anyway was logged.
  - **迟取消:** with a 12-hour window, cancelling 叶青's 06:30 class warned, then recorded the 迟取消 with its tag and log line. 王蕾's class 2 days away cancelled normally. With the window at 0 there was no warning.
  - **预约即扣:** marking 林晓's 私教 no-show kept 可用 8 and dropped 冻结 1 → 0, tagged it 已扣次, and showed 缺席扣次 1 节 ¥320 in 营收. The member page stated the rule. 补签到 took nothing more.
  - **Points:** 购卡积分比例 12 made a ¥680 月卡 show "将获得 8,160 积分", and the order kept 8,160 分 and "3,000 积分" for a ¥30 抵扣.
  - **套餐规则** listed each pass's limit, and 推荐积分 was greyed out.
  - No console errors.

Noticed while here, not changed: 线下录入 sets 原价 to the 实付金额 typed in, so an order with a 积分抵扣 shows 原价 ¥680 · 积分抵扣 −¥30 · 实付 ¥680.
