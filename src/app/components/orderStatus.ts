import type { OrderStatus } from "../lib/demoCommerce";

/** Badge colours for an order's status, shared by 订单管理 and the member page's 购卡记录. */
export const ORDER_STATUS_BADGE: Record<OrderStatus, string> = {
  "待支付":   "bg-amber-50 text-amber-700 border border-amber-200",
  "已支付":   "bg-emerald-50 text-emerald-700 border border-emerald-200",
  "退款中":   "bg-sky-50 text-sky-700 border border-sky-200",
  "已退款":   "bg-stone-100 text-stone-500 border border-stone-200",
  "支付失败": "bg-rose-50 text-rose-600 border border-rose-200",
  "已关闭":   "bg-stone-100 text-stone-400 border border-stone-200",
};
