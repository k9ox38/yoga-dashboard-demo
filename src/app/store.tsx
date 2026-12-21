import { useMemo, useState, type ReactNode } from "react";
import { StoreContext } from "./store-context";
export { useStore } from "./store-context";
import {
  classTemplates as seedT,
  classSessions as seedS,
  instructors as seedI,
  members as seedMembers,
  packageProducts as seedPackages,
  reservations as seedReservations,
  type CardKind,
  type ClassSession,
  type ClassTemplate,
  type Instructor,
  type InstructorActivity,
  type Member,
  type MemberActivity,
  type PackageProduct,
  type Reservation,
} from "./components/data";
import { addDays, localDate, localDateTime } from "./lib/dates";
import { computeMonthlyStatus } from "./lib/cardStatus";
import { demoOrders, demoReconRecords, nextOrderNo, type DemoOrder, type DemoReconRecord, type PayChannel } from "./lib/demoCommerce";
import { applyBookingStatus, bookingActivity, bookingEligibility, cardForOrder, chargeForBooking, grantCard, lastClassDate, memberActivity, passActivationText, refundCard, withOrderCards, withPassActivation, type BookingEligibility } from "./lib/memberCards";
import { holdsSeat, seatsLeft } from "./lib/liveClasses";
import { classWithTime, orderActivity, profileActivity, withBenefitLog, withPassUse, withSeedHistory } from "./lib/memberLedger";

/** Each member's 最近上课 before any booking in this session was checked in. */
const seedLastClass = new Map(seedMembers.map((member) => [member.id, member.lastClass]));

export type { BookingEligibility };

type ModalState =
  | { kind: "none" }
  | { kind: "class"; editing: ClassTemplate | null }
  | { kind: "session"; editing: ClassSession | null; preselect?: string; date?: string; start?: string; end?: string; instructor?: string }
  | { kind: "instructor"; editing: Instructor | null };

export type Store = {
  templates: ClassTemplate[];
  sessions: ClassSession[];
  instructors: Instructor[];
  members: Member[];
  reservations: Reservation[];
  packages: PackageProduct[];
  /** The order ledger shared by 订单管理, 对账管理, 概览 and 数据报表. */
  orders: DemoOrder[];
  reconRecords: DemoReconRecord[];
  sessionCounts: Record<string, number>;
  modal: ModalState;
  openCreateClass: () => void;
  openEditClass: (t: ClassTemplate) => void;
  openCreateSession: (preselect?: string, date?: string, start?: string, end?: string, instructor?: string) => void;
  openEditSession: (s: ClassSession) => void;
  openCreateInstructor: () => void;
  openEditInstructor: (i: Instructor) => void;
  closeModal: () => void;
  submitClass: (t: ClassTemplate) => void;
  deleteClass: (id: string) => void;
  submitSession: (s: ClassSession) => void;
  deleteSession: (id: string) => void;
  submitInstructor: (i: Instructor) => void;
  deleteInstructor: (id: string) => void;
  toggleInstructorStatus: (id: string) => void;
  addMember: (member: Member) => void;
  updateMember: (id: string, changes: Partial<Member>) => void;
  addMemberActivity: (id: string, activity: Omit<MemberActivity, "id" | "time">) => void;
  addPackage: (product: Omit<PackageProduct, "id" | "code" | "createdAt">) => void;
  updatePackage: (id: string, changes: Partial<PackageProduct>) => void;
  togglePackageStatus: (id: string) => void;
  purchasePackage: (memberId: string, packageId: string, payment: string) => void;
  extendCard: (memberId: string, cardId: string, days: number) => void;
  toggleCardFreeze: (memberId: string, cardId: string) => void;
  adjustCardSessions: (memberId: string, cardId: string, delta: number, reason: string) => void;
  addReservation: (reservation: Reservation) => void;
  updateReservationStatus: (id: string, status: Reservation["status"]) => void;
  canBook: (member: Member, session: ClassSession) => BookingEligibility;
  /** Adds an order; a paid one also gives the member its card. */
  addOrder: (order: DemoOrder) => void;
  updateOrder: (id: string, changes: Partial<DemoOrder>) => void;
  /** 确认支付: marks a 待支付 order paid and gives the member its card. */
  payOrder: (id: string) => void;
  /** 确认退款: completes a 退款中 refund and ends the card the order bought. */
  refundOrder: (id: string) => void;
  updateReconRecords: (update: (records: DemoReconRecord[]) => DemoReconRecord[]) => void;
  resetReconRecords: () => void;
};

/** Payment options on 办理购卡, as order channels. */
const PAYMENT_CHANNELS: Record<string, PayChannel> = { 微信: "微信支付", 线下现金: "现金" };

const createActivity = (activity: Omit<MemberActivity, "id" | "time">): MemberActivity => memberActivity(activity.description, activity.actor);
const ORDER_ACTOR = "管理员 · 订单管理";
const createInstructorActivity = (description: string): InstructorActivity => ({
  id: crypto.randomUUID(),
  time: new Date().toLocaleString("zh-CN", { hour12: false }),
  description,
  actor: "管理员",
});
export function StoreProvider({ children }: { children: ReactNode }) {
  const [templates, setTemplates] = useState<ClassTemplate[]>(seedT);
  const [sessions, setSessions] = useState<ClassSession[]>(seedS);
  const [instructors, setInstructors] = useState<Instructor[]>(seedI);
  const [members, setMembers] = useState<Member[]>(() => withSeedHistory(withOrderCards(seedMembers, demoOrders, seedPackages, localDate()), demoOrders, seedReservations, seedPackages));
  const [packages, setPackages] = useState<PackageProduct[]>(seedPackages);
  const [reservations, setReservations] = useState<Reservation[]>(seedReservations);
  const [orders, setOrders] = useState<DemoOrder[]>(demoOrders);
  const [reconRecords, setReconRecords] = useState<DemoReconRecord[]>(demoReconRecords);
  const [modal, setModal] = useState<ModalState>({ kind: "none" });

  const sessionCounts = useMemo(() => {
    const m: Record<string, number> = {};
    sessions.forEach((s) => { m[s.classId] = (m[s.classId] ?? 0) + 1; });
    return m;
  }, [sessions]);
  const formatOf = (session?: ClassSession) => templates.find((item) => item.id === session?.classId)?.format ?? "团课";
  /** Whether a member can book a class: it must have a seat left, and they a card that pays for it. */
  const canBook = (member: Member, session: ClassSession): BookingEligibility =>
    seatsLeft(session, templates) <= 0
      ? { ok: false, reason: "课程已满", benefit: "无", label: "", full: true }
      : bookingEligibility(member, { date: session.date, format: formatOf(session) }, { packages, reservations });
  /** A class with no seat left takes no further booking, from any page. */
  const isFull = (sessionId: string) => {
    const session = sessions.find((item) => item.id === sessionId);
    return Boolean(session && seatsLeft(session, templates) <= 0);
  };

  /** A class's 已约 count includes its named bookings, so booking or cancelling one moves it. */
  const changeBooked = (sessionId: string, delta: number) =>
    setSessions((prev) => prev.map((session) => session.id === sessionId ? { ...session, booked: Math.max(0, session.booked + delta) } : session));

  /** Gives the member the card a paid order bought (once per order). */
  const grantOrderCard = (order: DemoOrder) => {
    const product = packages.find((item) => item.id === order.packageId) ?? packages.find((item) => item.code === order.packageCode);
    if (!product) return;
    setMembers((prev) => prev.map((member) => member.id === order.memberId && !member.cards.some((card) => card.orderId === order.id)
      ? withBenefitLog(member, grantCard(member, product, { today: localDate(), actor: ORDER_ACTOR, order }), packages)
      : member));
  };

  /** Logs an order step that gives the member no card, such as 创建订单 or 关闭订单. */
  const logOrder = (order: DemoOrder) => {
    const description = orderActivity(order);
    if (description) setMembers((prev) => prev.map((member) => member.id === order.memberId ? { ...member, activities: [createActivity({ description, actor: ORDER_ACTOR }), ...member.activities] } : member));
  };

  const value: Store = {
    templates,
    sessions,
    instructors,
    members,
    packages,
    reservations,
    orders,
    reconRecords,
    addOrder: (order) => {
      setOrders((prev) => [order, ...prev]);
      if (order.status === "已支付") grantOrderCard(order);
      else logOrder(order);
    },
    updateOrder: (id, changes) => {
      setOrders((prev) => prev.map((order) => order.id === id ? { ...order, ...changes } : order));
      const order = orders.find((item) => item.id === id);
      if (order && changes.status && changes.status !== order.status) logOrder({ ...order, ...changes });
    },
    payOrder: (id) => {
      const order = orders.find((item) => item.id === id);
      if (!order || order.status !== "待支付") return;
      const paid: DemoOrder = { ...order, status: "已支付", paidAt: localDateTime(), transactionNo: `OFFLINE-${Date.now()}`, pointsEarned: Math.floor(order.actualAmount * 10) };
      setOrders((prev) => prev.map((item) => item.id === id ? paid : item));
      grantOrderCard(paid);
    },
    refundOrder: (id) => {
      const order = orders.find((item) => item.id === id);
      if (!order || order.status !== "退款中") return;
      setOrders((prev) => prev.map((item) => item.id === id ? { ...item, status: "已退款", refundedAt: localDateTime() } : item));
      setMembers((prev) => prev.map((member) => {
        if (member.id !== order.memberId) return member;
        const card = cardForOrder(member, order);
        return card ? withBenefitLog(member, refundCard(member, card.id, packages, { today: localDate(), actor: ORDER_ACTOR, order, amount: order.refundAmount ?? order.actualAmount }), packages) : member;
      }));
    },
    updateReconRecords: (update) => setReconRecords(update),
    resetReconRecords: () => setReconRecords(demoReconRecords),
    canBook,
    sessionCounts,
    modal,
    openCreateClass: () => setModal({ kind: "class", editing: null }),
    openEditClass: (t) => setModal({ kind: "class", editing: t }),
    openCreateSession: (preselect, date, start, end, instructor) => {
      if (templates.length === 0) {
        setModal({ kind: "class", editing: null });
        return;
      }
      setModal({ kind: "session", editing: null, preselect, date, start, end, instructor });
    },
    openEditSession: (s) => setModal({ kind: "session", editing: s }),
    closeModal: () => setModal({ kind: "none" }),
    submitClass: (t) =>
      setTemplates((prev) => prev.some((x) => x.id === t.id) ? prev.map((x) => x.id === t.id ? t : x) : [...prev, t]),
    deleteClass: (id) => {
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      setSessions((prev) => prev.filter((s) => s.classId !== id));
    },
    submitSession: (s) => {
      const isEditing = sessions.some((session) => session.id === s.id);
      setSessions((prev) => isEditing ? prev.map((session) => session.id === s.id ? s : session) : [...prev, s]);
      const className = templates.find((template) => template.id === s.classId)?.name ?? "课程";
      setInstructors((prev) => prev.map((instructor) => instructor.name === s.instructor ? {
        ...instructor,
        activities: [createInstructorActivity(`${isEditing ? "更新" : "新增"}排课：${className}`), ...instructor.activities],
      } : instructor));
    },
    deleteSession: (id) => setSessions((prev) => prev.filter((s) => s.id !== id)),
    openCreateInstructor: () => setModal({ kind: "instructor", editing: null }),
    openEditInstructor: (i) => setModal({ kind: "instructor", editing: i }),
    submitInstructor: (i) =>
      setInstructors((prev) => prev.some((x) => x.id === i.id)
        ? prev.map((x) => x.id === i.id ? { ...i, activities: [createInstructorActivity("编辑教练资料"), ...x.activities] } : x)
        : [...prev, { ...i, activities: [createInstructorActivity("新增教练档案"), ...i.activities] }]),
    deleteInstructor: (id) => setInstructors((prev) => prev.filter((x) => x.id !== id)),
    toggleInstructorStatus: (id) =>
      setInstructors((prev) => prev.map((instructor) => instructor.id === id ? {
        ...instructor,
        status: instructor.status === "启用" ? "禁用" : "启用",
        activities: [createInstructorActivity(instructor.status === "启用" ? "停用教练" : "启用教练"), ...instructor.activities],
      } : instructor)),
    addMember: (member) => setMembers((prev) => [{ ...member, activities: [createActivity({ description: "登记会员资料", actor: "管理员" }), ...member.activities] }, ...prev]),
    updateMember: (id, changes) =>
      setMembers((prev) => prev.map((member) => {
        if (member.id !== id) return member;
        const description = profileActivity(member, changes);
        const next = { ...member, ...changes };
        return description ? { ...next, activities: [createActivity({ description, actor: "管理员" }), ...next.activities] } : next;
      })),
    addMemberActivity: (id, activity) =>
      setMembers((prev) => prev.map((member) => member.id === id ? { ...member, activities: [createActivity(activity), ...member.activities] } : member)),
    addPackage: (product) => {
      const nextNumber = Math.max(0, ...packages.map((item) => Number(item.code.match(/\d+$/)?.[0] ?? 0))) + 1;
      setPackages((prev) => [...prev, {
        ...product,
        id: `p${nextNumber}`,
        code: `PKG-${String(nextNumber).padStart(4, "0")}`,
        createdAt: localDate(),
      }]);
    },
    updatePackage: (id, changes) =>
      setPackages((prev) => prev.map((product) => product.id === id ? { ...product, ...changes, id: product.id, code: product.code } : product)),
    togglePackageStatus: (id) =>
      setPackages((prev) => prev.map((product) => product.id === id ? { ...product, status: product.status === "上架中" ? "已下架" : "上架中" } : product)),
    purchasePackage: (memberId, packageId, payment) => {
      const product = packages.find((item) => item.id === packageId);
      const buyer = members.find((member) => member.id === memberId);
      if (!product || product.status !== "上架中" || !buyer) return;
      const today = localDate();
      // A purchase is an order: it shows in 订单管理 and in the revenue reports, and owns the card.
      const paidAt = localDateTime();
      const order: DemoOrder = {
        id: `o_${crypto.randomUUID().slice(0, 8)}`,
        orderNo: nextOrderNo(orders, today),
        memberId,
        userName: buyer.name,
        userPhone: buyer.phone,
        packageId: product.id,
        packageName: product.name,
        packageCode: product.code,
        payChannel: PAYMENT_CHANNELS[payment] ?? "其他",
        totalAmount: product.price,
        pointsDeduction: 0,
        actualAmount: product.price,
        pointsEarned: Math.floor(product.price * 10),
        status: "已支付",
        transactionNo: `MEMBER-${Date.now()}`,
        createdAt: paidAt,
        paidAt,
        remark: `会员页办理购卡 · ${payment}`,
      };
      setOrders((prev) => [order, ...prev]);
      setMembers((prev) => prev.map((member) => member.id === memberId ? withBenefitLog(member, grantCard(member, product, { today, actor: `管理员 · ${payment}`, order }), packages) : member));
    },
    extendCard: (memberId, cardId, days) =>
      setMembers((prev) => prev.map((member) => {
        if (member.id !== memberId) return member;
        const card = member.cards.find((item) => item.id === cardId);
        if (!card) return member;
        const base = card.expireAt && card.expireAt > localDate() ? card.expireAt : localDate();
        const expireAt = addDays(base, days);
        const product = packages.find((item) => item.id === card.packageId);
        const next = {
          ...member,
          cards: member.cards.map((item) => item.id === cardId ? { ...item, expireAt, activities: [{ id: crypto.randomUUID(), cardKind: product?.type === "pass" ? "monthly" : "private" as CardKind, time: new Date().toLocaleString("zh-CN", { hour12: false }), description: `延期 ${days} 天，至 ${expireAt}`, actor: "管理员" }, ...item.activities] } : item),
          expiry: product?.type === "pass" && member.monthlyPackageId === product.id ? expireAt : member.expiry,
          activities: [createActivity({ description: `卡包延期 ${days} 天：${product?.name ?? "套餐"}`, actor: "管理员" }), ...member.activities],
        };
        return withBenefitLog(member, { ...next, monthlyStatus: computeMonthlyStatus(next) }, packages);
      })),
    toggleCardFreeze: (memberId, cardId) =>
      setMembers((prev) => prev.map((member) => {
        if (member.id !== memberId) return member;
        const card = member.cards.find((item) => item.id === cardId);
        if (!card) return member;
        const product = packages.find((item) => item.id === card.packageId);
        const frozen = !card.frozen;
        return withBenefitLog(member, {
          ...member,
          cards: member.cards.map((item) => item.id === cardId ? { ...item, frozen, activities: [{ id: crypto.randomUUID(), cardKind: product?.type === "pass" ? "monthly" : "private" as CardKind, time: new Date().toLocaleString("zh-CN", { hour12: false }), description: frozen ? "冻结卡包" : "解冻卡包", actor: "管理员" }, ...item.activities] } : item),
          monthlyFrozen: product?.type === "pass" && member.monthlyPackageId === product.id ? frozen : member.monthlyFrozen,
          privateFrozen: product?.scope === "private" && member.privatePackageId === product.id ? frozen : member.privateFrozen,
          activities: [createActivity({ description: `${frozen ? "冻结" : "解冻"}卡包：${product?.name ?? "套餐"}`, actor: "管理员" }), ...member.activities],
        }, packages);
      })),
    adjustCardSessions: (memberId, cardId, delta, reason) =>
      setMembers((prev) => prev.map((member) => {
        if (member.id !== memberId) return member;
        const card = member.cards.find((item) => item.id === cardId);
        if (!card) return member;
        const product = packages.find((item) => item.id === card.packageId);
        const before = card.remainingSessions ?? 0;
        const remainingSessions = Math.max(0, before + delta);
        const actualDelta = remainingSessions - before;
        return withBenefitLog(member, {
          ...member,
          cards: member.cards.map((item) => item.id === cardId ? { ...item, remainingSessions, activities: [{ id: crypto.randomUUID(), cardKind: "private", time: new Date().toLocaleString("zh-CN", { hour12: false }), description: `调整次数 ${actualDelta >= 0 ? "+" : ""}${actualDelta}：${reason}`, actor: "管理员" }, ...item.activities] } : item),
          privateRemaining: product?.scope === "private" && member.privatePackageId === product.id ? Math.max(0, member.privateRemaining + actualDelta) : member.privateRemaining,
          activities: [createActivity({ description: `调整卡包次数 ${actualDelta >= 0 ? "+" : ""}${actualDelta}：${reason}`, actor: "管理员" }), ...member.activities],
        }, packages);
      })),
    addReservation: (reservation) => {
      // A 扣次 booking holds a session until 签到: from the private pack for a 私教 session, from a
      // 小班课 class pack for a group class.
      const member = members.find((item) => item.id === reservation.memberId);
      const format = formatOf(sessions.find((item) => item.id === reservation.sessionId));
      if (holdsSeat(reservation.status) && isFull(reservation.sessionId)) return;
      const charge = reservation.benefit === "扣次 1 次" && member ? chargeForBooking(member, packages, format) : undefined;
      const booking = charge ? { ...reservation, cardId: charge.cardId, chargeValue: charge.value } : reservation;
      setReservations((prev) => [booking, ...prev]);
      if (holdsSeat(booking.status)) changeBooked(booking.sessionId, 1);
      setMembers((prev) => prev.map((item) => item.id === booking.memberId ? withBenefitLog(item, {
        ...applyBookingStatus(item, booking, null, booking.status, packages),
        activities: [createActivity({ description: `代约课程：${classWithTime(booking)}`, actor: "管理员" }), ...item.activities],
      }, packages) : item));
    },
    updateReservationStatus: (id, status) => {
      const target = reservations.find((reservation) => reservation.id === id);
      if (!target || target.status === status) return;
      // 恢复预约 takes a seat again, so it needs one free.
      if (!holdsSeat(target.status) && holdsSeat(status) && isFull(target.sessionId)) return;
      const next = reservations.map((reservation) => reservation.id === id ? { ...reservation, status } : reservation);
      setMembers((current) => current.map((member) => {
        if (member.id !== target.memberId) return member;
        // 签到 moves 最近上课 forward and starts a 待激活 pass; 撤销签到 or 取消 puts both back.
        const moved = withPassActivation({
          ...applyBookingStatus(member, target, target.status, status, packages),
          lastClass: lastClassDate(seedLastClass.get(member.id), next, member.id),
        }, next, packages);
        const pass = passActivationText(member, moved);
        const step = { description: bookingActivity(classWithTime(target), target.status, status, target.chargeValue), actor: "管理员" };
        const note = { reason: step.description, actor: step.actor };
        const logged = withBenefitLog(member, {
          ...moved,
          activities: [...(pass ? [createActivity({ description: pass, actor: "系统" })] : []), createActivity(step), ...member.activities],
        }, packages, note);
        const usesPass = target.benefit === "月卡权益" && (status === "已签到") !== (target.status === "已签到");
        return usesPass ? withPassUse(logged, packages, status !== "已签到", note) : logged;
      }));
      setReservations((prev) => prev.map((reservation) => reservation.id === id ? { ...reservation, status } : reservation));
      const seat = Number(holdsSeat(status)) - Number(holdsSeat(target.status));
      if (seat) changeBooked(target.sessionId, seat);
    },
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
