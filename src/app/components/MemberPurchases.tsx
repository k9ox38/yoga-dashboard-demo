import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { ChevronLeft, ChevronRight, CreditCard } from "lucide-react";
import { useStore } from "../store-context";
import { Button } from "./ui/button";
import type { Member, PackageProduct } from "./data";
import type { DemoOrder, OrderStatus } from "../lib/demoCommerce";
import { cardBalanceText, cardForOrder } from "../lib/memberCards";
import { ledgerStart } from "../lib/reportSamples";
import { localDate } from "../lib/dates";
import { ORDER_STATUS_BADGE } from "./orderStatus";

const PAGE_SIZE = 5;
/** Orders that took the member's money, whether or not it was refunded later. */
const PAID: OrderStatus[] = ["已支付", "退款中", "已退款"];
const money = (value: number) => `¥${value.toLocaleString()}`;

/** What the order did to the member's cards, in words. */
function cardEffect(order: DemoOrder, member: Member, packages: PackageProduct[]): { text: string; muted: boolean } {
  if (order.status === "待支付") return { text: "支付后开通", muted: true };
  if (order.status === "支付失败" || order.status === "已关闭") return { text: "未开通", muted: true };
  if (order.status === "已退款") return { text: `卡包已失效 · 退款 ${money(order.refundAmount ?? order.actualAmount)}`, muted: true };
  const card = cardForOrder(member, order);
  if (!card || card.refunded) return { text: "—", muted: true };
  const balance = cardBalanceText(card, packages.find((item) => item.id === card.packageId));
  return order.status === "退款中" ? { text: `${balance} · 确认退款后失效`, muted: false } : { text: balance, muted: false };
}

/**
 * The member's 购卡记录: their orders from 订单管理, newest first, with what each did to their cards.
 * It reads the same store as 订单管理, so a purchase, payment or refund there shows here at once.
 */
export function MemberPurchases({ member, onCard }: { member: Member; onCard: () => void }) {
  const { orders, packages } = useStore();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const mine = useMemo(
    () => orders.filter((order) => order.memberId === member.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [orders, member.id],
  );
  const paid = mine.filter((order) => PAID.includes(order.status)).reduce((sum, order) => sum + order.actualAmount, 0);
  const refunded = mine.filter((order) => order.status === "已退款").reduce((sum, order) => sum + (order.refundAmount ?? order.actualAmount), 0);
  const unpaid = mine.filter((order) => order.status === "待支付").length;
  const pages = Math.max(1, Math.ceil(mine.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = mine.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const since = ledgerStart(localDate());
  const openOrder = (order: DemoOrder) => navigate("/orders", { state: { orderId: order.id } });

  if (!mine.length) {
    return (
      <div className="flex flex-col items-center px-5 py-14 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-booking-soft text-emerald-700"><CreditCard className="size-6" /></div>
        <div className="mt-4 text-sm font-medium text-slate-800">暂无购卡记录</div>
        <div className="mt-1 text-xs text-slate-500">订单记录自 {since} 起，更早办理的卡项不在此列。</div>
        <Button variant="outline" className="mt-5 h-10 rounded-lg border-slate-300 px-5" onClick={onCard}>办理购卡</Button>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 text-sm">
        <span className="text-slate-500">共 <span className="font-semibold text-slate-900 tabular-nums">{mine.length}</span> 笔订单</span>
        <span className="text-slate-500">累计实付 <span className="font-semibold text-slate-900 tabular-nums">{money(paid)}</span></span>
        {refunded > 0 && <span className="text-slate-500">已退款 <span className="font-semibold text-slate-900 tabular-nums">{money(refunded)}</span></span>}
        {unpaid > 0 && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-700">{unpaid} 笔待支付</span>}
      </div>
      {/* A table from 768px up; on a phone each order is a card. */}
      <div className="hidden overflow-x-auto px-5 md:block">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-slate-50 text-slate-600"><tr>{["下单时间", "卡项", "实付", "订单状态", "对应卡包", "操作"].map((item) => <th key={item} className="whitespace-nowrap px-4 py-3 font-medium">{item}</th>)}</tr></thead>
          <tbody>{visible.map((order) => {
            const effect = cardEffect(order, member, packages);
            return (
              <tr key={order.id} className="border-b border-slate-100 align-top">
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600">{order.createdAt.slice(0, 16)}</td>
                <td className="whitespace-nowrap px-4 py-3"><div className="text-slate-900">{order.packageName}</div><div className="mt-0.5 font-mono text-xs text-slate-400">{order.orderNo}</div></td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums"><div className="text-slate-900">{money(order.actualAmount)}</div><div className="mt-0.5 text-xs text-slate-500">{order.payChannel}</div>{order.pointsDeduction > 0 && <div className="mt-0.5 text-xs text-slate-400">积分抵扣 {money(order.pointsDeduction)}</div>}</td>
                <td className="px-4 py-3"><span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs ${ORDER_STATUS_BADGE[order.status]}`}>{order.status}</span></td>
                <td className={`px-4 py-3 ${effect.muted ? "text-slate-400" : "text-slate-700"}`}>{effect.text}</td>
                <td className="whitespace-nowrap px-4 py-3"><Button variant="link" className="h-auto p-0 text-emerald-700" onClick={() => openOrder(order)}>{order.status === "待支付" ? "去支付" : "查看订单"}</Button></td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <ul aria-label="购卡记录" className="divide-y divide-slate-100 px-5 md:hidden">
        {visible.map((order) => {
          const effect = cardEffect(order, member, packages);
          return (
            <li key={order.id} className="py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><div className="text-slate-900">{order.packageName}</div><div className="mt-0.5 font-mono text-xs text-slate-400">{order.orderNo}</div></div>
                <span className={`inline-flex shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs ${ORDER_STATUS_BADGE[order.status]}`}>{order.status}</span>
              </div>
              <div className="mt-1 text-xs text-slate-500"><span className="tabular-nums">{order.createdAt.slice(0, 16)}</span> · <span className="font-medium tabular-nums text-slate-900">{money(order.actualAmount)}</span> · {order.payChannel}{order.pointsDeduction > 0 ? ` · 积分抵扣 ${money(order.pointsDeduction)}` : ""}</div>
              <div className={`mt-1 text-sm ${effect.muted ? "text-slate-400" : "text-slate-700"}`}>{effect.text}</div>
              <Button variant="outline" className="mt-2 h-8 px-3 text-xs" onClick={() => openOrder(order)}>{order.status === "待支付" ? "去支付" : "查看订单"}</Button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm text-slate-500">
        <span>订单记录自 {since} 起 · 与订单管理同步</span>
        {pages > 1 && <div className="flex gap-2">
          <Button size="icon" variant="outline" className="size-8" aria-label="上一页" disabled={current === 1} onClick={() => setPage(current - 1)}><ChevronLeft /></Button>
          {Array.from({ length: pages }, (_, index) => index + 1).map((number) => <Button key={number} size="icon" variant={number === current ? "default" : "outline"} className={`size-8 ${number === current ? "bg-emerald-600 text-white" : ""}`} onClick={() => setPage(number)}>{number}</Button>)}
          <Button size="icon" variant="outline" className="size-8" aria-label="下一页" disabled={current === pages} onClick={() => setPage(current + 1)}><ChevronRight /></Button>
        </div>}
      </div>
    </>
  );
}
