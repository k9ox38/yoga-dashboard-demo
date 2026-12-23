import type { ClassSession, ClassTemplate, Member, PackageProduct, Reservation } from "../components/data";
import type { DemoOrder, DemoReconRecord } from "./demoCommerce";
import { endedWithWaiting, seatsLeft } from "./liveClasses";
import { awaitingFirstClass, expiringPassMembers, lowFillClasses, lowFillRule, pendingRecon, upcomingSessions } from "./reportMetrics";

/*
 * The top bar's 消息提醒: what needs someone to act, worked out from the demo's live data each time
 * it is shown, with the page to act on. It uses the same rules as 数据报表's 需要关注, so the two agree.
 */

export type BellAlert = {
  /**
   * Who and what the alert is about: it changes when the alert's subject changes (another member's
   * pass starts expiring, say), so a read alert shows as unread again when there is something new.
   */
  id: string;
  title: string;
  detail: string;
  /** The page to act on, and what to open there. */
  to: string;
  state?: Record<string, string>;
};

export type BellSource = {
  members: Member[];
  sessions: ClassSession[];
  templates: ClassTemplate[];
  packages: PackageProduct[];
  reservations: Reservation[];
  orders: DemoOrder[];
  reconRecords: DemoReconRecord[];
};

const money = (value: number) => `¥${value.toLocaleString()}`;
const when = (date: string, time: string) => `${date.slice(5)} ${time}`;

/** Most urgent first: money waiting on staff, then classes that ended unsigned, then this week's classes, then members to follow up. `now` is "YYYY-MM-DD HH:MM". */
export function bellAlerts(source: BellSource, now: string): BellAlert[] {
  const today = now.slice(0, 10);
  const alerts: BellAlert[] = [];

  for (const order of source.orders.filter((item) => item.status === "待支付")) {
    alerts.push({ id: `pay:${order.id}`, title: `订单待支付：${order.userName} · ${order.packageName}`, detail: `${money(order.actualAmount)} · 下单于 ${order.createdAt.slice(5, 16)}`, to: "/orders", state: { orderId: order.id } });
  }
  for (const order of source.orders.filter((item) => item.status === "退款中")) {
    alerts.push({ id: `refund:${order.id}`, title: `退款待处理：${order.userName} · ${order.packageName}`, detail: `申请退款 ${money(order.refundAmount ?? order.actualAmount)}`, to: "/orders", state: { orderId: order.id } });
  }

  // Classes over with members still 待签到: 出勤 and 消课 count only real 签到, so staff should sign them in (or mark 缺席).
  for (const { session, className, waiting } of endedWithWaiting(now, source)) {
    alerts.push({ id: `checkin:${session.id}-${waiting}`, title: `「${className}」已下课 · ${waiting} 人待签到`, detail: `${when(session.date, session.start)}–${session.end} · ${session.instructor} · 签到后计入出勤`, to: "/reservations", state: { sessionId: session.id } });
  }

  const upcoming = upcomingSessions(source.sessions, source.templates, today);
  const notStarted = (row: { date: string; start: string }) => `${row.date} ${row.start}` > now;
  for (const session of source.sessions) {
    const template = source.templates.find((item) => item.id === session.classId);
    if (template?.format !== "团课" || !session.isVisible || !notStarted(session) || seatsLeft(session, source.templates) > 0) continue;
    alerts.push({ id: `full:${session.id}`, title: `「${template.name}」已满员`, detail: `${when(session.date, session.start)} · ${session.instructor} · ${session.booked}/${template.capacity}`, to: "/schedule" });
  }
  const low = lowFillClasses(upcoming, now);
  for (const row of upcoming.filter((item) => low.ids.has(item.id))) {
    alerts.push({ id: `low:${row.id}`, title: `「${row.className}」预约偏低`, detail: `${when(row.date, row.start)} · ${row.booked}/${row.capacity}，预约率${lowFillRule(low)}`, to: "/schedule" });
  }

  const expiring = expiringPassMembers(source.members, today);
  if (expiring.length) {
    alerts.push({ id: `expiring:${expiring.map((member) => member.id).join(",")}`, title: `${expiring.length} 张月卡 14 天内到期`, detail: `最早 ${expiring[0].name}（${expiring[0].expiry}）`, to: "/members", state: { filter: "月卡即将到期" } });
  }
  const awaiting = awaitingFirstClass(source.members, source.packages, source.reservations, today);
  if (awaiting.length) {
    const unbooked = awaiting.filter((member) => !member.firstClass).length;
    alerts.push({ id: `awaiting:${awaiting.map((member) => member.id).join(",")}`, title: `${awaiting.length} 位会员已购卡未上课`, detail: `${unbooked ? `${unbooked} 位未预约首课` : "均已预约首课"} · 最久已等 ${awaiting[0].daysWaiting} 天`, to: "/members", state: { filter: "月卡待激活" } });
  }

  const recon = pendingRecon(source.reconRecords);
  if (recon.count) {
    alerts.push({ id: `recon:${source.reconRecords.filter((record) => record.matchStatus !== "已匹配").map((record) => `${record.id}-${record.matchStatus}`).join(",")}`, title: `${recon.count} 笔渠道流水待对账`, detail: `未匹配 ${recon.unmatched} · 金额不符 ${recon.mismatched} · 合计 ${money(recon.amount)}`, to: "/reconciliation" });
  }
  return alerts;
}
