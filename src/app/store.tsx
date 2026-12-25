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
import { addDays, localDate, localDateTime, localMinute } from "./lib/dates";
import { computeMonthlyStatus } from "./lib/cardStatus";
import { demoOrders, demoReconRecords, nextOrderNo, type DemoOrder, type DemoReconRecord, type PayChannel } from "./lib/demoCommerce";
import { alreadyBooked, applyBookingStatus, bookingActivity, canBookClass, cardForOrder, currentPassCard, chargeForBooking, grantCard, lastClassDate, memberActivity, passActivationText, refundCard, withOrderCards, withPassActivation, type BookingEligibility } from "./lib/memberCards";
import { bookingsAfterMove, classCancellation, classMoved, coachUpcomingClasses, holdsSeat, seatsLeft } from "./lib/liveClasses";

export type ClassCancelResult = { ok: true; cancelled: Reservation[] } | { ok: false; blocked: Reservation[] };
import { classWithTime, orderActivity, profileChange, withBenefitLog, withPassUse, withSeedHistory, packLabel } from "./lib/memberLedger";
import { SIGN_IN, changedFields, type AuditAction, type AuditEntry, type AuditObject } from "./lib/auditLog";
import { DEMO_ACCOUNT, readSession } from "./lib/auth";
import { chargesNoShow, lateCancel, pastCutoff, pointsEarned } from "./lib/studioRules";
import { BOOKING_FIELDS, BRAND_FIELDS, DEFAULT_ADMIN, DEFAULT_SETTINGS, PACKAGE_FIELDS, POINTS_FIELDS, PREF_FIELDS, PROFILE_FIELDS, describeChanges, maskPhone, photoChanges, type AdminProfile, type Change, type SettingsSection, type StudioSettings } from "./lib/settings";
import { buildSeedNotices, type Notif } from "./components/Notifications";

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
  /** Deletes a course with its classes, cancelling their bookings; refused when a class has already taken place (`blocked`). */
  deleteClass: (id: string) => ClassCancelResult;
  /** Saves a class; moving one moves its bookings, and is refused (`ok: false`) once it has taken place. */
  submitSession: (s: ClassSession) => { ok: boolean };
  /** 取消该排课: cancels the class and its bookings still 已确认; refused when anyone was already signed in or marked 未到 (`blocked`). */
  deleteSession: (id: string) => ClassCancelResult;
  /** Saves a coach; switching one to 禁用 is refused (`ok: false`) while they have classes that haven't started. */
  submitInstructor: (i: Instructor) => { ok: boolean };
  /** Refused (`ok: false`) while the coach has classes that haven't started. */
  deleteInstructor: (id: string) => { ok: boolean };
  /** 停用 is refused (`ok: false`) while the coach has classes that haven't started; 启用 always works. */
  toggleInstructorStatus: (id: string) => { ok: boolean };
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
  /** 审计日志 rows for changes to courses, 排课, coaches and packages made since the page was opened, newest first. Member actions are read from each member's 操作记录. */
  auditLog: AuditEntry[];
  /** When this visit began: 审计日志 marks what was done since as 本次. */
  sessionStartedAt: string;
  /** Logs something done outside the store in 审计日志: signing in or out, an export. */
  recordAudit: (entry: Pick<AuditEntry, "actionType" | "objectType" | "objectId" | "description"> & Partial<Pick<AuditEntry, "before" | "after" | "operator" | "operatorRole">>) => void;
  /** 通知公告's notices, kept here so they outlast a visit to the page. */
  notices: Notif[];
  /** Adds a notice, or saves an edited one. */
  saveNotice: (notice: Notif) => void;
  publishNotice: (id: string) => void;
  archiveNotice: (id: string) => void;
  /** Seconds between notices on the home banner. */
  bannerInterval: number;
  setBannerInterval: (seconds: number) => void;
  /** 设置: 馆所信息, photos, rules and 高级配置. */
  settings: StudioSettings;
  /** Saves one part of 设置 and logs what changed; false when nothing did. */
  saveSettings: <K extends SettingsSection>(section: K, next: StudioSettings[K]) => boolean;
  /** Adds a 高级配置 row, or saves an edited one's value (`editing` is its key). */
  saveConfig: (entry: { key: string; value: string }, editing?: string) => void;
  deleteConfig: (key: string) => void;
  /** The signed-in admin's 个人资料 and 偏好设置. */
  adminProfile: AdminProfile;
  /** Saves 个人资料 and 偏好设置 and logs what changed; false when nothing did. */
  saveAdminProfile: (next: AdminProfile) => boolean;
};

/** Payment options on 办理购卡, as order channels. */
const PAYMENT_CHANNELS: Record<string, PayChannel> = { 微信: "微信支付", 线下现金: "现金" };

const createActivity = (activity: Omit<MemberActivity, "id" | "time">): MemberActivity => memberActivity(activity.description, activity.actor, activity.ref);
const ORDER_ACTOR = "管理员 · 订单管理";
const createInstructorActivity = (description: string): InstructorActivity => ({
  id: crypto.randomUUID(),
  time: localMinute(),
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
  // A sign-in kept from before a reload (the session outlives the page) is still this admin's sign-in.
  const [auditLog, setAuditLog] = useState<AuditEntry[]>(() => {
    const session = readSession();
    return session ? [{ id: "LIVE-session", actionType: "登录", objectType: "系统配置", objectId: "SYS", description: SIGN_IN, operator: session.name, operatorRole: session.role, timestamp: session.signedInAt }] : [];
  });
  const [sessionStartedAt] = useState(() => localDateTime());

  const [notices, setNotices] = useState<Notif[]>(() => buildSeedNotices());
  const [bannerInterval, setBannerIntervalState] = useState(4);
  const [settings, setSettings] = useState<StudioSettings>(DEFAULT_SETTINGS);
  const [adminProfile, setAdminProfile] = useState<AdminProfile>(DEFAULT_ADMIN);

  /** Logs a change that isn't about one member in 审计日志, as done by the signed-in admin unless another operator is named. */
  const audit = (actionType: AuditAction, objectType: AuditObject, objectId: string, description: string, change?: Pick<AuditEntry, "before" | "after">, by?: Pick<AuditEntry, "operator" | "operatorRole">) => {
    const admin = readSession() ?? DEMO_ACCOUNT;
    setAuditLog((prev) => [{ id: `LIVE-${crypto.randomUUID().slice(0, 8)}`, actionType, objectType, objectId, description, operator: by?.operator ?? admin.name, operatorRole: by?.operatorRole ?? admin.role, timestamp: localDateTime(), ...change }, ...prev]);
  };
  const changeNotice = (id: string, changes: Partial<Notif>) => setNotices((prev) => prev.map((item) => item.id === id ? { ...item, ...changes } : item));
  const sessionLabel = (s: ClassSession) => `${templates.find((template) => template.id === s.classId)?.name ?? "课程"} · ${s.date.slice(5)} ${s.start}`;

  const sessionCounts = useMemo(() => {
    const m: Record<string, number> = {};
    sessions.forEach((s) => { m[s.classId] = (m[s.classId] ?? 0) + 1; });
    return m;
  }, [sessions]);
  const formatOf = (session?: ClassSession) => templates.find((item) => item.id === session?.classId)?.format ?? "团课";
  const canBook = (member: Member, session: ClassSession): BookingEligibility => canBookClass(member, session, { templates, packages, reservations });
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

  // One booking's status change on its member: the held 1 次, 最近上课, a 待激活 pass, 操作记录 and
  // 权益流水. `next` is all bookings after the change; `why` is added to the 操作记录 line.
  // `charged`: a 未到 that keeps its 次 used (设置's 预约即扣 for 私教).
  const memberAfterBooking = (member: Member, target: Reservation, status: Reservation["status"], next: Reservation[], why = "", charged = false) => {
    // 签到 moves 最近上课 forward and starts a 待激活 pass; 撤销签到 or 取消 puts both back.
    const moved = withPassActivation({
      ...applyBookingStatus(member, target, target.status, status, packages, charged),
      lastClass: lastClassDate(seedLastClass.get(member.id), next, member.id),
    }, next, packages);
    const pass = passActivationText(member, moved);
    // A 补签到 after a charged no-show takes nothing more: the 次 was used when it was marked 未到.
    const settled = target.noShowCharged && status === "已签到";
    const step = { description: `${bookingActivity(classWithTime(target), target.status, status, settled ? undefined : target.chargeValue)}${settled ? "，次数已在缺席时扣除" : why}`, actor: "管理员", ref: target.id };
    const note = { reason: step.description, actor: step.actor };
    const logged = withBenefitLog(member, {
      ...moved,
      activities: [...(pass ? [createActivity({ description: pass, actor: "系统", ref: currentPassCard(moved.cards, packages)?.id })] : []), createActivity(step), ...member.activities],
    }, packages, note);
    const usesPass = target.benefit === "月卡权益" && (status === "已签到") !== (target.status === "已签到");
    return usesPass ? withPassUse(logged, packages, status !== "已签到", note) : logged;
  };
  // Cancelling classes cancels the bookings still 已确认 in them, each as a manual 取消 would; a
  // class someone was already signed in to (or marked 未到 at) has taken place and isn't cancelled.
  const cancelClassBookings = (sessionIds: string[]) => {
    const { cancel, blocked } = classCancellation(sessionIds, reservations);
    if (blocked.length) return { ok: false as const, blocked };
    const ids = new Set(cancel.map((item) => item.id));
    const next = reservations.map((item) => ids.has(item.id) ? { ...item, status: "已取消" as const } : item);
    setMembers((current) => current.map((member) => cancel
      .filter((booking) => booking.memberId === member.id)
      .reduce((acc, booking) => memberAfterBooking(acc, booking, "已取消", next, "，排课已取消"), member)));
    setReservations((prev) => prev.map((item) => ids.has(item.id) ? { ...item, status: "已取消" } : item));
    return { ok: true as const, cancelled: cancel };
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
    auditLog,
    sessionStartedAt,
    recordAudit: ({ actionType, objectType, objectId, description, before, after, operator, operatorRole }) =>
      audit(actionType, objectType, objectId, description, { ...(before ? { before } : {}), ...(after ? { after } : {}) }, operator ? { operator, operatorRole: operatorRole ?? "" } : undefined),
    notices,
    saveNotice: (notice) => {
      const before = notices.find((item) => item.id === notice.id);
      setNotices((prev) => before ? prev.map((item) => item.id === notice.id ? notice : item) : [notice, ...prev]);
      if (!before) {
        audit("创建", "通知", notice.id, `新增通知「${notice.title}」`, { after: { title: notice.title, status: notice.status, priority: notice.priority, displayPosition: notice.displayPosition } });
        return;
      }
      const change = changedFields(before, notice, { title: "title", content: "content", status: "status", priority: "priority", displayPosition: "displayPosition", displayStart: "displayStart", displayEnd: "displayEnd", linkType: "linkType", linkUrl: "linkUrl" });
      if (change) audit("更新", "通知", notice.id, `编辑通知「${notice.title}」`, change);
    },
    publishNotice: (id) => {
      const notice = notices.find((item) => item.id === id);
      if (!notice) return;
      const stamp = localMinute();
      changeNotice(id, { status: "已发布", publishedAt: stamp, updatedAt: stamp });
      audit("发布", "通知", id, `发布通知「${notice.title}」`, { before: { status: notice.status }, after: { status: "已发布" } });
    },
    archiveNotice: (id) => {
      const notice = notices.find((item) => item.id === id);
      if (!notice) return;
      changeNotice(id, { status: "已归档", updatedAt: localMinute() });
      audit("归档", "通知", id, `归档通知「${notice.title}」`, { before: { status: notice.status }, after: { status: "已归档" } });
    },
    bannerInterval,
    setBannerInterval: (seconds) => {
      const next = Math.min(30, Math.max(1, seconds));
      if (next === bannerInterval) return;
      setBannerIntervalState(next);
      audit("更新", "系统配置", "CFG-interval", `更新首页通知条轮播间隔：${bannerInterval} 秒 → ${next} 秒`, { before: { key: "carousel_interval_ms", value: String(bannerInterval * 1000) }, after: { key: "carousel_interval_ms", value: String(next * 1000) } });
    },
    settings,
    saveSettings: (section, next) => {
      const before = settings[section];
      const labels: Record<SettingsSection, string> = { brand: "馆所基础资料", photos: "馆所照片", banners: "首页轮播图", booking: "预约规则", package: "套餐规则", points: "积分规则" };
      const change: Change | undefined =
        section === "brand" ? describeChanges(before as StudioSettings["brand"], next as StudioSettings["brand"], BRAND_FIELDS)
        : section === "booking" ? describeChanges(before as StudioSettings["booking"], next as StudioSettings["booking"], BOOKING_FIELDS)
        : section === "package" ? describeChanges(before as StudioSettings["package"], next as StudioSettings["package"], PACKAGE_FIELDS)
        : section === "points" ? describeChanges(before as StudioSettings["points"], next as StudioSettings["points"], POINTS_FIELDS)
        : photoChanges(before as StudioSettings["photos"], next as StudioSettings["photos"]);
      if (!change) return false;
      setSettings((prev) => ({ ...prev, [section]: next }));
      audit("更新", "系统配置", `CFG-${section}`, `更新${labels[section]}：${change.text}`, { before: change.before, after: change.after });
      return true;
    },
    saveConfig: ({ key, value }, editing) => {
      const today = localDate();
      const old = settings.configs.find((entry) => entry.key === (editing ?? key));
      if (editing && old) {
        if (old.value === value.trim()) return;
        setSettings((prev) => ({ ...prev, configs: prev.configs.map((entry) => entry.key === editing ? { ...entry, value: value.trim(), updatedAt: today } : entry) }));
        audit("更新", "系统配置", editing, `修改配置 ${editing}：${old.value} → ${value.trim()}`, { before: { [editing]: old.value }, after: { [editing]: value.trim() } });
        return;
      }
      setSettings((prev) => ({ ...prev, configs: [...prev.configs, { key: key.trim(), value: value.trim(), updatedAt: today }] }));
      audit("创建", "系统配置", key.trim(), `新增配置 ${key.trim()} = ${value.trim()}`, { after: { [key.trim()]: value.trim() } });
    },
    deleteConfig: (key) => {
      const old = settings.configs.find((entry) => entry.key === key);
      if (!old) return;
      setSettings((prev) => ({ ...prev, configs: prev.configs.filter((entry) => entry.key !== key) }));
      audit("删除", "系统配置", key, `删除配置 ${key}（原值 ${old.value}）`, { before: { [key]: old.value } });
    },
    adminProfile,
    saveAdminProfile: (next) => {
      const saved = { ...next, nickname: next.nickname.trim(), email: next.email.trim(), phone: maskPhone(next.phone.trim()), bio: next.bio.trim() };
      const info = describeChanges(adminProfile, saved, PROFILE_FIELDS);
      const prefs = describeChanges(adminProfile.prefs, saved.prefs, PREF_FIELDS);
      if (!info && !prefs) return false;
      setAdminProfile(saved);
      const text = [info ? `个人资料：${info.text}` : "", prefs ? `偏好设置：${prefs.text}` : ""].filter(Boolean).join("；");
      audit("更新", "系统配置", adminProfile.staffNo, `更新${text}`, { before: { ...info?.before, ...prefs?.before }, after: { ...info?.after, ...prefs?.after } });
      return true;
    },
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
      const paid: DemoOrder = { ...order, status: "已支付", paidAt: localDateTime(), transactionNo: `OFFLINE-${Date.now()}`, pointsEarned: pointsEarned(order.actualAmount, settings.points.purchaseRate) };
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
    submitClass: (t) => {
      const before = templates.find((x) => x.id === t.id);
      setTemplates((prev) => prev.some((x) => x.id === t.id) ? prev.map((x) => x.id === t.id ? t : x) : [...prev, t]);
      const change = before && changedFields(before, t, { name: "name", format: "format", capacity: "capacity", difficulty: "difficulty", description: "description" });
      if (!before) audit("创建", "课程", t.id, `创建课程「${t.name}」`, { after: { name: t.name, format: t.format, capacity: t.capacity, difficulty: t.difficulty } });
      else if (change) audit("更新", "课程", t.id, `更新课程「${t.name}」`, change);
    },
    deleteClass: (id) => {
      const template = templates.find((t) => t.id === id);
      const scheduled = sessions.filter((s) => s.classId === id).length;
      const result = cancelClassBookings(sessions.filter((s) => s.classId === id).map((s) => s.id));
      if (!result.ok) return result;
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      setSessions((prev) => prev.filter((s) => s.classId !== id));
      if (template) audit("删除", "课程", id, `删除课程「${template.name}」${scheduled ? `及其 ${scheduled} 节排课` : ""}${result.cancelled.length ? `，${result.cancelled.length} 位学员的预约已一并取消` : ""}`, { before: { name: template.name, format: template.format, capacity: template.capacity } });
      return result;
    },
    submitSession: (s) => {
      const isEditing = sessions.some((session) => session.id === s.id);
      const previous = sessions.find((session) => session.id === s.id);
      const className = templates.find((template) => template.id === s.classId)?.name ?? "课程";
      // Moving a class moves its bookings with it; a class that has taken place keeps its time.
      const moved = previous && classMoved(previous, s);
      if (moved && classCancellation([s.id], reservations).blocked.length) return { ok: false as const };
      const booked = moved ? reservations.filter((item) => item.sessionId === s.id && item.status === "已确认") : [];
      const fields = { instructor: "instructor", room: "room", date: "date", start: "start", end: "end", isVisible: "isVisible", difficulty: "difficulty" } as const;
      const change = previous && changedFields(previous, s, fields);
      if (!previous) audit("创建", "排课", s.id, `创建排课「${sessionLabel(s)}」`, { after: { classId: s.classId, instructor: s.instructor, date: s.date, start: s.start, end: s.end, room: s.room } });
      else if (change) audit("更新", "排课", s.id, `更新排课「${sessionLabel(s)}」${booked.length ? `，${booked.length} 位学员的预约已同步调整` : ""}`, change);
      setSessions((prev) => isEditing ? prev.map((session) => session.id === s.id ? s : session) : [...prev, s]);
      if (moved && previous) {
        setReservations((prev) => bookingsAfterMove(prev, s, className));
        const from = `${previous.date.slice(5)} ${previous.start}`;
        const to = `${s.date.slice(5)} ${s.start}`;
        const what = previous.classId === s.classId ? className : `${templates.find((template) => template.id === previous.classId)?.name ?? "课程"} → ${className}`;
        setMembers((current) => current.map((member) => {
          const own = booked.filter((booking) => booking.memberId === member.id);
          return own.length ? { ...member, activities: [...own.map((booking) => createActivity({ description: `课程时间调整：${what}（${from} → ${to}）`, actor: "管理员", ref: booking.id })), ...member.activities] } : member;
        }));
      }
      setInstructors((prev) => prev.map((instructor) => instructor.name === s.instructor ? {
        ...instructor,
        activities: [createInstructorActivity(`${isEditing ? "更新" : "新增"}排课：${className}`), ...instructor.activities],
      } : instructor));
      return { ok: true as const };
    },
    deleteSession: (id) => {
      const session = sessions.find((s) => s.id === id);
      const result = cancelClassBookings([id]);
      if (!result.ok) return result;
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (session) audit("删除", "排课", id, `删除排课「${sessionLabel(session)}」${result.cancelled.length ? `，${result.cancelled.length} 位学员的预约已一并取消` : ""}`, { before: { classId: session.classId, instructor: session.instructor, date: session.date, start: session.start, room: session.room, booked: session.booked } });
      return result;
    },
    openCreateInstructor: () => setModal({ kind: "instructor", editing: null }),
    openEditInstructor: (i) => setModal({ kind: "instructor", editing: i }),
    submitInstructor: (i) => {
      const before = instructors.find((x) => x.id === i.id);
      // 停用 waits until the coach's upcoming classes are reassigned or cancelled.
      if (before?.status === "启用" && i.status === "禁用" && coachUpcomingClasses(before.name, sessions, localDateTime()).length) return { ok: false as const };
      // Classes name their coach, so two coaches can't share a name, and a rename carries their classes with it.
      if (instructors.some((x) => x.id !== i.id && x.name === i.name)) return { ok: false as const };
      const renamed = before && before.name !== i.name ? sessions.filter((session) => session.instructor === before.name).length : 0;
      if (renamed && before) setSessions((prev) => prev.map((session) => session.instructor === before.name ? { ...session, instructor: i.name } : session));
      setInstructors((prev) => prev.some((x) => x.id === i.id)
        ? prev.map((x) => x.id === i.id ? { ...i, activities: [createInstructorActivity("编辑教练资料"), ...x.activities] } : x)
        : [...prev, { ...i, activities: [createInstructorActivity("新增教练档案"), ...i.activities] }]);
      if (!before) audit("创建", "教练", i.id, `新增教练「${i.name}」`, { after: { name: i.name, phone: i.phone, status: i.status } });
      else audit("更新", "教练", i.id, `编辑教练资料「${i.name}」${renamed ? `，其 ${renamed} 节排课已改为新姓名` : ""}`, changedFields(before, i, { name: "name", phone: "phone", bio: "bio", status: "status" }));
      return { ok: true as const };
    },
    deleteInstructor: (id) => {
      const instructor = instructors.find((x) => x.id === id);
      if (instructor && coachUpcomingClasses(instructor.name, sessions, localDateTime()).length) return { ok: false as const };
      setInstructors((prev) => prev.filter((x) => x.id !== id));
      if (instructor) audit("删除", "教练", id, `删除教练「${instructor.name}」`, { before: { name: instructor.name, phone: instructor.phone, status: instructor.status } });
      return { ok: true as const };
    },
    toggleInstructorStatus: (id) => {
      const instructor = instructors.find((x) => x.id === id);
      if (instructor?.status === "启用" && coachUpcomingClasses(instructor.name, sessions, localDateTime()).length) return { ok: false as const };
      setInstructors((prev) => prev.map((item) => item.id === id ? {
        ...item,
        status: item.status === "启用" ? "禁用" : "启用",
        activities: [createInstructorActivity(item.status === "启用" ? "停用教练" : "启用教练"), ...item.activities],
      } : item));
      if (instructor) {
        const next = instructor.status === "启用" ? "禁用" : "启用";
        audit("更新", "教练", id, `${next === "禁用" ? "停用" : "启用"}教练「${instructor.name}」`, { before: { status: instructor.status }, after: { status: next } });
      }
      return { ok: true as const };
    },
    addMember: (member) => setMembers((prev) => [{ ...member, activities: [{ ...createActivity({ description: "登记会员资料", actor: "管理员" }), after: { 姓名: member.name, 手机号: member.phone } }, ...member.activities] }, ...prev]),
    updateMember: (id, changes) =>
      setMembers((prev) => prev.map((member) => {
        if (member.id !== id) return member;
        // The 操作记录 line names the fields; 审计日志 also shows what they were and became.
        const change = profileChange(member, changes);
        const next = { ...member, ...changes };
        return change ? { ...next, activities: [{ ...createActivity({ description: change.description, actor: "管理员" }), before: change.before, after: change.after }, ...next.activities] } : next;
      })),
    addMemberActivity: (id, activity) =>
      setMembers((prev) => prev.map((member) => member.id === id ? { ...member, activities: [createActivity(activity), ...member.activities] } : member)),
    addPackage: (product) => {
      const nextNumber = Math.max(0, ...packages.map((item) => Number(item.code.match(/\d+$/)?.[0] ?? 0))) + 1;
      const code = `PKG-${String(nextNumber).padStart(4, "0")}`;
      setPackages((prev) => [...prev, {
        ...product,
        id: `p${nextNumber}`,
        code,
        createdAt: localDate(),
      }]);
      audit("创建", "套餐", code, `新增套餐「${product.name}」`, { after: { name: product.name, price: product.price, status: product.status } });
    },
    updatePackage: (id, changes) => {
      const product = packages.find((item) => item.id === id);
      setPackages((prev) => prev.map((item) => item.id === id ? { ...item, ...changes, id: item.id, code: item.code } : item));
      const change = product && changedFields(product, changes, { name: "name", price: "price", sessions: "sessions", validDays: "validDays", dailyLimit: "dailyLimit", status: "status" });
      if (product && change) audit("更新", "套餐", product.code, `更新套餐「${changes.name ?? product.name}」`, change);
    },
    togglePackageStatus: (id) => {
      const product = packages.find((item) => item.id === id);
      setPackages((prev) => prev.map((item) => item.id === id ? { ...item, status: item.status === "上架中" ? "已下架" : "上架中" } : item));
      if (product) {
        const next = product.status === "上架中" ? "已下架" : "上架中";
        audit("更新", "套餐", product.code, `${next === "已下架" ? "下架" : "上架"}套餐「${product.name}」`, { before: { status: product.status }, after: { status: next } });
      }
    },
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
        pointsEarned: pointsEarned(product.price, settings.points.purchaseRate),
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
          cards: member.cards.map((item) => item.id === cardId ? { ...item, expireAt, activities: [{ id: crypto.randomUUID(), cardKind: product?.type === "pass" ? "monthly" : "private" as CardKind, time: localDateTime(), description: `延期 ${days} 天，至 ${expireAt}`, actor: "管理员" }, ...item.activities] } : item),
          expiry: product?.type === "pass" && member.monthlyPackageId === product.id ? expireAt : member.expiry,
          activities: [createActivity({ description: `卡包延期 ${days} 天：${product?.name ?? "套餐"}`, actor: "管理员", ref: cardId }), ...member.activities],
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
          cards: member.cards.map((item) => item.id === cardId ? { ...item, frozen, activities: [{ id: crypto.randomUUID(), cardKind: product?.type === "pass" ? "monthly" : "private" as CardKind, time: localDateTime(), description: frozen ? "冻结卡包" : "解冻卡包", actor: "管理员" }, ...item.activities] } : item),
          monthlyFrozen: product?.type === "pass" && member.monthlyPackageId === product.id ? frozen : member.monthlyFrozen,
          privateFrozen: product?.scope === "private" && member.privatePackageId === product.id ? frozen : member.privateFrozen,
          activities: [createActivity({ description: `${frozen ? "冻结" : "解冻"}卡包：${product?.name ?? "套餐"}`, actor: "管理员", ref: cardId }), ...member.activities],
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
          cards: member.cards.map((item) => item.id === cardId ? { ...item, remainingSessions, activities: [{ id: crypto.randomUUID(), cardKind: (product?.scope === "private" ? "private" : "group") as CardKind, time: localDateTime(), description: `调整次数 ${actualDelta >= 0 ? "+" : ""}${actualDelta}：${reason}`, actor: "管理员" }, ...item.activities] } : item),
          privateRemaining: product?.scope === "private" && member.privatePackageId === product.id ? Math.max(0, member.privateRemaining + actualDelta) : member.privateRemaining,
          // Names the pack: a member can hold more than one.
          activities: [createActivity({ description: `调整卡包次数 ${actualDelta >= 0 ? "+" : ""}${actualDelta}：${product ? packLabel(card, product, member) : "卡包"}，${reason}`, actor: "管理员", ref: cardId }), ...member.activities],
        }, packages);
      })),
    addReservation: (reservation) => {
      // A 扣次 booking holds a session until 签到: from the private pack for a 私教 session, from a
      // 小班课 class pack for a group class.
      const member = members.find((item) => item.id === reservation.memberId);
      const format = formatOf(sessions.find((item) => item.id === reservation.sessionId));
      if (holdsSeat(reservation.status) && (isFull(reservation.sessionId) || alreadyBooked(reservation.memberId, reservation.sessionId, reservations))) return;
      const charge = reservation.benefit === "扣次 1 次" && member ? chargeForBooking(member, packages, format, localDate(), orders) : undefined;
      const booking = charge ? { ...reservation, cardId: charge.cardId, chargeValue: charge.value } : reservation;
      setReservations((prev) => [booking, ...prev]);
      if (holdsSeat(booking.status)) changeBooked(booking.sessionId, 1);
      // 预约截止时间 stops members, not staff: a booking made past it says so.
      const session = sessions.find((item) => item.id === booking.sessionId);
      const late = session && pastCutoff(session, localDateTime(), settings.booking.bookingCutoffMinutes) ? `，已过预约截止时间（开课前 ${settings.booking.bookingCutoffMinutes} 分钟）代约` : "";
      setMembers((prev) => prev.map((item) => item.id === booking.memberId ? withBenefitLog(item, {
        ...applyBookingStatus(item, booking, null, booking.status, packages),
        activities: [createActivity({ description: `代约课程：${classWithTime(booking)}${late}`, actor: "管理员", ref: booking.id }), ...item.activities],
      }, packages) : item));
    },
    updateReservationStatus: (id, status) => {
      const target = reservations.find((reservation) => reservation.id === id);
      if (!target || target.status === status) return;
      // 恢复预约 takes a seat again, so it needs one free, and the member not booked in the class again since.
      if (!holdsSeat(target.status) && holdsSeat(status) && (isFull(target.sessionId) || alreadyBooked(target.memberId, target.sessionId, reservations, target.id))) return;
      // 设置's rules: a cancel inside 取消窗口 is a 迟取消 (违约, the 次 still goes back); under
      // 预约即扣 a 私教 no-show keeps its 次 used. Each is kept on the booking until its status changes again.
      const late = status === "已取消" ? lateCancel(target, localDateTime(), settings.booking.cancelWindowHours) : undefined;
      const charged = status === "未到" && chargesNoShow(settings.package.privateDeduct, target, formatOf(sessions.find((item) => item.id === target.sessionId)));
      const changed = (reservation: Reservation): Reservation => {
        const { lateCancel: _late, noShowCharged: _charged, ...rest } = reservation;
        return { ...rest, status, ...(late ? { lateCancel: late } : {}), ...(charged ? { noShowCharged: true } : {}) };
      };
      const value = target.chargeValue ?? 0;
      const why = late ? `，迟取消（${late}），记违约`
        : charged ? `，预约即扣，扣 1 次${value ? `，确认消课 ¥${Math.round(value).toLocaleString()}` : ""}` : "";
      const next = reservations.map((reservation) => reservation.id === id ? changed(reservation) : reservation);
      setMembers((current) => current.map((member) => member.id === target.memberId ? memberAfterBooking(member, target, status, next, why, charged) : member));
      setReservations((prev) => prev.map((reservation) => reservation.id === id ? changed(reservation) : reservation));
      const seat = Number(holdsSeat(status)) - Number(holdsSeat(target.status));
      if (seat) changeBooked(target.sessionId, seat);
    },
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
