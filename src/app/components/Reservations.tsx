import { Fragment, useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { CalendarDays, Users, UserRound, Clock3, Plus, Search, ChevronLeft, ChevronRight, Info, CheckCircle2, X } from "lucide-react";
import type { Reservation } from "./data";
import { useStore } from "../store-context";
import { MemberCardDrawer } from "./MemberCardDrawer";
import { DateRangePicker } from "./DatePicker";
import { SelectMenu } from "./SelectMenu";
import { localDateTime, localMinute } from "../lib/dates";
import { byClassTime, canCheckIn, canMarkAbsent, seatsLeft, sessionsToBook, waitingBookings } from "../lib/liveClasses";
import { chargesNoShow, cutoffWarning, lateCancel, pastCutoff } from "../lib/studioRules";
import { alreadyBooked, bookingOutcome, bookingPackName, withPassActivation } from "../lib/memberCards";

const statusLabels: Record<Reservation["status"], string> = { 已确认: "已预约", 已签到: "已完成", 已取消: "已取消", 未到: "缺席" };
const statusStyles: Record<Reservation["status"], string> = {
  已确认: "bg-booking-soft text-emerald-700",
  已签到: "bg-emerald-100 text-emerald-800",
  已取消: "bg-slate-100 text-slate-600",
  未到: "bg-amber-100 text-amber-800",
};
const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const initialFilters = { start: "", end: "", type: "全部", teacher: "全部", status: "全部", keyword: "" };
const inputClass = "h-11 min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15";
const primaryClass = "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-6 text-sm font-medium text-white transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-40";

export function Reservations() {
  const { sessions, templates, instructors, members, packages, reservations, addReservation, updateReservationStatus, canBook, settings } = useStore();
  // 设置's rules: 取消窗口 (迟取消), 预约截止时间 (a warning when booking), 私教扣课时机 (whether a no-show is charged).
  const windowHours = settings.booking.cancelWindowHours;
  const cutoff = settings.booking.bookingCutoffMinutes;
  const rule = settings.package.privateDeduct;
  const formatOfBooking = (booking: Pick<Reservation, "sessionId">) => templates.find((item) => item.id === sessions.find((session) => session.id === booking.sessionId)?.classId)?.format;
  const [draft, setDraft] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [tab, setTab] = useState("全部预约");
  const [page, setPage] = useState(1);
  const [drawer, setDrawer] = useState<"create" | Reservation | null>(null);
  const [memberId, setMemberId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [notice, setNotice] = useState("");
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [audit, setAudit] = useState<Record<string, string>>({});
  const [cardMemberId, setCardMemberId] = useState<string | null>(null);
  // Opened from the bell's 已下课 reminder: only that class's bookings, until 查看全部预约.
  const [focusSession, setFocusSession] = useState<string | null>(null);
  // Which whole-class action is waiting for confirmation: 全部签到, or marking the rest 缺席.
  const [confirmAll, setConfirmAll] = useState<null | "签到" | "缺席">(null);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const target = (location.state as { sessionId?: string } | null)?.sessionId;
    if (!target) return;
    setFocusSession(target); setFilters(initialFilters); setDraft(initialFilters); setTab("全部预约"); setPage(1);
    navigate(".", { replace: true, state: null });
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps
  /** A booking just made or cancelled, marked in the list: a new one sits with its class rather than on top. */
  const [markedId, setMarkedId] = useState<string | null>(null);
  const enrich = (record: Reservation) => {
    const session = sessions.find((item) => item.id === record.sessionId);
    const template = templates.find((item) => item.id === session?.classId);
    const member = members.find((item) => item.id === record.memberId);
    const benefit = record.status === "已取消" ? "无" : record.benefit;
    // 权益处理 says what happened to the 次 or the pass, not just how the booking was paid.
    const outcome = bookingOutcome(record);
    const pack = bookingPackName(record, member, packages);
    return { ...record, member: member?.name ?? record.member, session, memberInfo: member, teacher: session?.instructor ?? "—", type: template?.format === "私教" ? "私教课" : "小班课", benefit, outcome, pack };
  };
  const rows = [...reservations].sort(byClassTime(localDate(new Date()))).map(enrich);
  const today = localDate(new Date());
  const now = localDateTime();
  // 代学员预约 is for classes still to come; someone who turned up late is added on the class's 排课 roster.
  const bookable = sessionsToBook(sessions, now);
  const todayRows = rows.filter((item) => item.date === today && item.status !== "已取消");
  const stats = [
    { label: "今日预约", value: todayRows.length, icon: CalendarDays },
    { label: "小班课", value: todayRows.filter((item) => item.type === "小班课").length, icon: Users },
    { label: "私教课", value: todayRows.filter((item) => item.type === "私教课").length, icon: UserRound },
    { label: "待签到", value: todayRows.filter((item) => item.status === "已确认").length, icon: Clock3 },
  ];
  const filtered = rows.filter((item) =>
    (!focusSession || item.sessionId === focusSession) &&
    (tab === "全部预约" || item.type === tab) &&
    (!filters.start || item.date >= filters.start) && (!filters.end || item.date <= filters.end) &&
    (filters.type === "全部" || item.type === filters.type) &&
    (filters.teacher === "全部" || item.teacher === filters.teacher) &&
    (filters.status === "全部" || item.status === filters.status) &&
    (!filters.keyword.trim() || `${item.member} ${item.memberInfo?.phone ?? ""}`.includes(filters.keyword.trim()))
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 5));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * 5, currentPage * 5);
  // A booking's buttons, the same in the table and in the phone cards.
  const actionsOf = (record: (typeof visible)[number]): Array<{ label: string; onClick: () => void; tone?: "primary" | "amber" }> => [
    { label: "查看", onClick: () => { setNotice(""); setDrawer(record); } },
    ...(record.status === "已确认" ? [
      ...(canCheckIn(record, now) ? [{ label: "签到", tone: "primary" as const, onClick: () => updateStatus(record.id, "已签到") }] : []),
      ...(canMarkAbsent(record, now) ? [{ label: "缺席", tone: "amber" as const, onClick: () => updateStatus(record.id, "未到") }] : []),
      { label: "取消", onClick: () => { setCancelId(record.id); setDrawer(record); } },
    ] : []),
    ...(record.status === "未到" ? [{ label: "补签到", tone: "primary" as const, onClick: () => updateStatus(record.id, "已签到") }] : []),
  ];
  const statusTags = (record: (typeof visible)[number]) => <>{record.lateCancel && <span className="ml-1.5 whitespace-nowrap rounded-full bg-rose-50 px-2 py-0.5 text-[11px] text-rose-600">迟取消</span>}{record.noShowCharged && <span className="ml-1.5 whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-700">已扣次</span>}</>;
  const updateStatus = (id: string, status: Reservation["status"]) => {
    const booking = reservations.find((item) => item.id === id);
    const late = booking?.status === "未到";
    // Whether this 签到 starts the member's 待激活 pass, and until when it then runs.
    const member = members.find((item) => item.id === booking?.memberId);
    const before = member?.monthlyActivatedAt;
    const after = member && withPassActivation(member, reservations.map((item) => item.id === id ? { ...item, status } : item), packages);
    const passStarts = !before && after?.monthlyActivatedAt ? `，月卡已激活，有效期至 ${after.expiry}` : "";
    const lateBy = status === "已取消" && booking ? lateCancel(booking, localDateTime(), windowHours) : undefined;
    const noShowCharged = status === "未到" && booking ? chargesNoShow(rule, booking, formatOfBooking(booking)) : false;
    updateReservationStatus(id, status);
    const action = status === "已取消" ? "管理员取消预约" : status === "未到" ? "管理员标记缺席" : late ? "管理员补签到" : "管理员签到";
    setAudit((previous) => ({ ...previous, [id]: `${action} · ${localMinute()}` }));
    setCancelId(null);
    // A cancelled booking has nothing left to do in 预约详情, so close it and mark the row instead.
    // After 签到 or 缺席 it stays open: 补签到 or 撤销 may follow.
    if (status === "已取消") {
      setDrawer(null);
      setMarkedId(id);
    }
    const charged = booking?.benefit === "扣次 1 次";
    const what = booking ? `${members.find((item) => item.id === booking.memberId)?.name ?? booking.member} · ${booking.className}（${booking.date.slice(5)} ${booking.time}）` : "";
    setNotice(status === "已取消"
      ? `已取消预约：${what}${lateBy ? `，迟取消（${lateBy}），已记违约` : ""}${charged ? "，冻结的 1 次已退回会员" : ""}，已在列表中标出；操作记录已保留。`
      : status === "未到"
        ? noShowCharged
          ? `已标记缺席，按「预约即扣」扣 1 次，确认消课收入 ¥${Math.round(booking?.chargeValue ?? 0).toLocaleString()}；出勤统计同步更新。标错了可点「补签到」。`
          : `已标记缺席${charged ? "，冻结的 1 次已退回会员，不扣次" : "，月卡权益不受影响"}；出勤统计同步更新。标错了可点「补签到」。`
        : `${late ? "补签到" : "签到"}成功${booking?.noShowCharged ? "，次数已在缺席时扣除" : charged ? `，已扣 1 次，确认消课收入 ¥${Math.round(booking?.chargeValue ?? 0).toLocaleString()}` : passStarts || "，预约状态已更新"}。`);
  };
  // 全部签到: everyone in the class still 待签到, one 签到 each, as if signed in one by one.
  const signInAll = (sessionId: string) => {
    const stamp = localDateTime();
    const waiting = waitingBookings(sessionId, reservations).filter((booking) => canCheckIn(booking, stamp));
    let charged = 0;
    let value = 0;
    const activated: string[] = [];
    for (const booking of waiting) {
      const member = members.find((item) => item.id === booking.memberId);
      const after = member && withPassActivation(member, reservations.map((item) => item.id === booking.id ? { ...item, status: "已签到" as const } : item), packages);
      if (member && !member.monthlyActivatedAt && after?.monthlyActivatedAt) activated.push(`${member.name}（至 ${after.expiry}）`);
      if (booking.benefit === "扣次 1 次") { charged += 1; value += booking.chargeValue ?? 0; }
      updateReservationStatus(booking.id, "已签到");
      setAudit((previous) => ({ ...previous, [booking.id]: `管理员签到 · ${localMinute()}` }));
    }
    setConfirmAll(null);
    setNotice(`已为 ${waiting.length} 位学员签到${charged ? `，其中 ${charged} 位扣 1 次，确认消课收入 ¥${Math.round(value).toLocaleString()}` : ""}${activated.length ? `；月卡已激活：${activated.join("、")}` : ""}；出勤统计同步更新。`);
  };
  // 其余标记缺席: everyone in the class still 待签到 once it has started, one 缺席 each (no 扣次; a held 1 次 goes back).
  const markRestAbsent = (sessionId: string) => {
    const stamp = localDateTime();
    const rest = waitingBookings(sessionId, reservations).filter((booking) => canMarkAbsent(booking, stamp));
    const kept = rest.filter((booking) => chargesNoShow(rule, booking, formatOfBooking(booking))).length;
    const returned = rest.filter((booking) => booking.benefit === "扣次 1 次").length - kept;
    for (const booking of rest) {
      updateReservationStatus(booking.id, "未到");
      setAudit((previous) => ({ ...previous, [booking.id]: `管理员标记缺席 · ${localMinute()}` }));
    }
    setConfirmAll(null);
    const parts = [returned ? `${returned} 位冻结的 1 次已退回，不扣次` : "", kept ? `${kept} 位按「预约即扣」扣 1 次` : ""].filter(Boolean);
    setNotice(`已将 ${rest.length} 位学员标记缺席${parts.length ? `，其中 ${parts.join("，")}` : "，月卡权益不受影响"}；出勤统计同步更新。标错了可点「补签到」。`);
  };
  const createBooking = (event: FormEvent) => {
    event.preventDefault();
    const member = members.find((item) => item.id === memberId);
    const session = sessions.find((item) => item.id === sessionId);
    if (!member || !session) return;
    // The class may have started since the drawer was opened.
    if (!sessionsToBook([session], localDateTime()).length) {
      setSessionId("");
      setNotice("这节课已经开始，请选择其他课程。");
      return;
    }
    const eligibility = canBook(member, session);
    if (!eligibility.ok) {
      setNotice(`${eligibility.reason}，${eligibility.otherClass ? "请选择其他课程" : "请先办卡"}`);
      return;
    }
    const template = templates.find((item) => item.id === session.classId);
    const booking: Reservation = { id: crypto.randomUUID(), member: member.name, memberId, sessionId, className: template?.name ?? "课程", date: session.date, time: session.start, status: "已确认", benefit: eligibility.benefit, bookedAt: localMinute() };
    addReservation(booking);
    setDrawer(null);
    setDraft(initialFilters);
    setFilters(initialFilters);
    setTab("全部预约");
    // Open the list on the page the booking sits on, with its class, and mark it.
    const position = [...reservations, booking].sort(byClassTime(localDate(new Date()))).findIndex((item) => item.id === booking.id);
    setPage(Math.floor(position / 5) + 1);
    setMarkedId(booking.id);
    setNotice(`代学员预约成功：${member.name} · ${booking.className}（${booking.date.slice(5)} ${booking.time}），已在列表中标出；会员详情与排课名单已同步。`);
  };
  const selected = typeof drawer === "object" && drawer ? enrich(reservations.find((item) => item.id === drawer.id) ?? drawer) : null;
  const bookingMember = members.find((member) => member.id === memberId);
  const bookingSession = sessions.find((session) => session.id === sessionId);
  const bookingEligibility = bookingMember && bookingSession ? canBook(bookingMember, bookingSession) : null;

  return (
    <div className="min-h-full space-y-5 bg-booking-canvas p-4 sm:p-5 font-['Noto_Sans_SC',sans-serif] text-slate-700 lg:p-7 xl:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-1">
        <div><h1 className="text-2xl font-semibold text-slate-950 sm:text-3xl">预约管理</h1><p className="mt-2 text-sm text-slate-500">查看预约、管理到课与取消记录</p></div>
        <button className={primaryClass} onClick={() => { setMemberId(""); setSessionId(""); setNotice(""); setDrawer("create"); }}><Plus className="size-5" />代学员预约</button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }, index) => <div key={label} className="flex min-w-0 items-center gap-3 rounded-xl border border-white bg-white p-4 sm:gap-5 sm:px-5 sm:py-6 xl:px-6">
          <div className={`flex size-10 shrink-0 items-center justify-center rounded-full sm:size-16 ${index === 3 ? "bg-orange-50 text-amber-700" : "bg-booking-soft text-emerald-700"}`}><Icon className="size-5 sm:size-7" strokeWidth={1.7} /></div>
          <div className="min-w-0"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums text-slate-950">{value}</p></div>
        </div>)}
      </div>

      <form className="space-y-5 rounded-xl bg-white p-5 xl:p-6" onSubmit={(event) => { event.preventDefault(); setFilters({ ...draft }); setFocusSession(null); setPage(1); }}>
        <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-2 2xl:grid-cols-[1.65fr_1fr_1fr_1.1fr]">
          <div className="flex items-center gap-4"><span className="shrink-0 text-sm font-medium">日期</span><DateRangePicker ariaLabel="预约日期范围" presets={["今天", "昨天", "本周", "下周", "本月"]} from={draft.start} to={draft.end} onChange={(start, end) => setDraft({ ...draft, start, end })} className="h-11 min-w-0 flex-1 border-slate-200" /></div>
          <label className="flex items-center gap-4"><span className="shrink-0 text-sm">课程类型</span><SelectMenu className={`${inputClass} flex-1`} value={draft.type} onValueChange={(value) => setDraft({ ...draft, type: value })}>{["全部", "小班课", "私教课"].map((type) => <option key={type}>{type}</option>)}</SelectMenu></label>
          <label className="flex items-center gap-4"><span className="shrink-0 text-sm">老师</span><SelectMenu className={`${inputClass} flex-1`} value={draft.teacher} onValueChange={(value) => setDraft({ ...draft, teacher: value })}><option>全部</option>{instructors.map((item) => <option key={item.id}>{item.name}</option>)}</SelectMenu></label>
          <label className="flex items-center gap-4"><span className="shrink-0 text-sm">预约状态</span><SelectMenu className={`${inputClass} flex-1`} value={draft.status} onValueChange={(value) => setDraft({ ...draft, status: value })}><option>全部</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectMenu></label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4"><label className="flex w-full items-center gap-4 md:w-[52%]"><span className="shrink-0 text-sm">关键词</span><div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3.5 size-4 text-slate-400" /><input className={`${inputClass} w-full pl-10`} placeholder="学员姓名 / 手机号" value={draft.keyword} onChange={(event) => setDraft({ ...draft, keyword: event.target.value })} /></div></label><div className="flex gap-3"><button type="submit" className={`${primaryClass} min-w-24`}>查询</button><button type="button" className={`${inputClass} min-w-24 hover:bg-slate-50`} onClick={() => { setDraft(initialFilters); setFilters(initialFilters); setFocusSession(null); setPage(1); }}>重置</button></div></div>
      </form>

      {notice && <div role="status" className="flex items-center gap-2 rounded-lg border border-teal-100 bg-teal-50 px-4 py-3 text-sm text-teal-800"><CheckCircle2 className="size-4 shrink-0" />{notice}</div>}

      {focusSession && (() => {
        const session = sessions.find((item) => item.id === focusSession);
        const name = templates.find((item) => item.id === session?.classId)?.name ?? "课程";
        const waitingList = waitingBookings(focusSession, rows).filter((item) => canCheckIn(item, now));
        const waiting = waitingList.length;
        // Only once the class has started can anyone be marked 缺席.
        const absentable = waitingList.filter((item) => canMarkAbsent(item, now)).length;
        const absentMode = confirmAll === "缺席";
        return (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <span>「{name}」{session ? `${session.date.slice(5)} ${session.start}–${session.end} · ${session.instructor}` : ""} · {waiting ? `待签到 ${waiting} 人，签到后计入出勤` : "已全部签到或标记缺席"}</span>
            <span className="flex flex-wrap items-center gap-2">
              {waiting > 0 && <button type="button" onClick={() => setConfirmAll("签到")} className="h-8 whitespace-nowrap rounded-md bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-700">全部签到（{waiting} 人）</button>}
              {absentable > 0 && <button type="button" onClick={() => setConfirmAll("缺席")} className="h-8 whitespace-nowrap rounded-md border border-amber-300 bg-white px-3 text-xs font-medium text-amber-700 hover:bg-amber-50">其余标记缺席（{absentable} 人）</button>}
              <button type="button" onClick={() => { setFocusSession(null); setPage(1); }} className="h-8 whitespace-nowrap px-1 text-xs text-emerald-700 hover:underline">查看全部预约</button>
            </span>
            {confirmAll && (absentMode ? absentable : waiting) > 0 && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation" onMouseDown={() => setConfirmAll(null)}>
                <div role="alertdialog" aria-modal="true" aria-label={absentMode ? "其余标记缺席" : "全部签到"} className="w-full max-w-md rounded-xl bg-white p-6 text-slate-700 shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
                  <h2 className="text-base font-semibold text-slate-900">{absentMode ? "其余标记缺席" : "全部签到"}</h2>
                  <p className="mt-2 text-sm">{absentMode ? "将" : "为"}「{name}」{session ? `${session.date.slice(5)} ${session.start}` : ""} 的以下 {absentMode ? absentable : waiting} 位学员{absentMode ? "标记缺席" : "签到"}：</p>
                  <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto rounded-lg bg-slate-50 p-3 text-sm">
                    {waitingList.filter((item) => !absentMode || canMarkAbsent(item, now)).map((item) => <li key={item.id} className="flex items-center justify-between gap-3"><span>{item.member}</span><span className="text-xs text-slate-500">{item.benefit === "扣次 1 次" ? (absentMode ? `${item.pack ?? "课时包"} 冻结的 1 次退回` : `${item.pack ?? "课时包"} 扣 1 次`) : item.benefit}</span></li>)}
                  </ul>
                  <p className="mt-3 text-xs text-slate-500">{absentMode ? `${session && rule === "预约即扣" && formatOfBooking({ sessionId: session.id }) === "私教" ? "按「预约即扣」，私教缺席也扣次并确认消课收入" : "缺席不扣次"}，计入缺席率；来了的学员请先在列表中单独签到，标错了可点「补签到」。` : "签到后计入出勤；没来的学员请先在列表中单独标记缺席。"}</p>
                  <div className="mt-5 flex justify-end gap-2">
                    <button type="button" onClick={() => setConfirmAll(null)} className="h-10 rounded-lg border border-slate-200 px-4 text-sm hover:bg-slate-50">取消</button>
                    {absentMode
                      ? <button type="button" onClick={() => markRestAbsent(focusSession)} className="h-10 rounded-lg bg-amber-600 px-4 text-sm font-medium text-white hover:bg-amber-700">确认标记 {absentable} 人缺席</button>
                      : <button type="button" onClick={() => signInAll(focusSession)} className="h-10 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700">确认签到 {waiting} 人</button>}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      <section className="overflow-hidden rounded-xl bg-white">
        <div role="tablist" aria-label="预约类型" className="flex gap-6 border-b border-slate-100 px-6">
          {["全部预约", "小班课", "私教课"].map((type) => <button role="tab" aria-selected={tab === type} key={type} onClick={() => { setTab(type); setPage(1); }} className={`border-b-[3px] px-2 py-5 text-sm transition ${tab === type ? "border-emerald-600 font-semibold text-emerald-700" : "border-transparent text-slate-600 hover:text-emerald-700"}`}>{type}</button>)}
        </div>
        <div>
          {/* A table from 768px up; on a phone each booking is a card with its facts and buttons. */}
          <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="bg-slate-50/90 text-slate-600"><tr>{["学员", "课程 / 类型", "上课时间", "老师", "权益处理", "预约状态", "操作"].map((heading) => <th key={heading} className="whitespace-nowrap px-5 py-4 font-medium first:pl-6">{heading}</th>)}</tr></thead>
            <tbody>{visible.map((record) => <tr key={record.id} className={`border-b border-slate-100 transition hover:bg-slate-50/60 ${record.id === markedId ? "bg-emerald-50/70" : ""}`}>
              <td className="py-5 pl-6 pr-5"><div className="flex items-center gap-3"><div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-base text-slate-600">{record.member.slice(0, 1)}</div><div><p className="font-medium text-slate-900">{record.member}</p><p className="mt-1 text-xs text-slate-500">{record.memberInfo?.phone ?? "—"}</p></div></div></td>
              <td className="px-5 py-5"><div className="flex items-center gap-3 whitespace-nowrap"><span className="font-medium text-slate-800">{record.className}</span><span className={`rounded-lg px-2.5 py-1 text-xs ${record.type === "私教课" ? "bg-blue-50 text-blue-800" : "bg-booking-soft text-emerald-700"}`}>{record.type}</span></div></td>
              <td className="whitespace-nowrap px-5 py-5 tabular-nums">{record.date.slice(5, 7)}月{record.date.slice(8, 10)}日 {record.time}{record.session?.end ? ` – ${record.session.end}` : ""}</td>
              <td className="whitespace-nowrap px-5 py-5">{record.teacher}</td>
              <td className="whitespace-nowrap px-5 py-5">{record.outcome}{record.pack && <div className="mt-0.5 text-xs text-slate-400">{record.pack}</div>}</td>
              <td className="px-5 py-5"><span className={`inline-flex min-w-18 justify-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${statusStyles[record.status]}`}>{statusLabels[record.status]}</span>{statusTags(record)}</td>
              <td className="whitespace-nowrap px-5 py-5 text-emerald-700"><div className="flex items-center gap-3">{actionsOf(record).map((action, index) => <Fragment key={action.label}>{index > 0 && <span className="text-slate-300">|</span>}<button className={`hover:underline ${action.tone === "amber" ? "text-amber-700" : ""}`} onClick={action.onClick}>{action.label}</button></Fragment>)}</div></td>
            </tr>)}</tbody>
          </table>
          </div>
          <ul aria-label="预约列表" className="divide-y divide-slate-100 md:hidden">{visible.map((record) => <li key={record.id} className={`px-4 py-4 ${record.id === markedId ? "bg-emerald-50/70" : ""}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">{record.member}<span className="ml-2 text-xs font-normal text-slate-500">{record.memberInfo?.phone ?? ""}</span></p>
                <p className="mt-1 flex flex-wrap items-center gap-2"><span className="font-medium text-slate-800">{record.className}</span><span className={`rounded-lg px-2 py-0.5 text-xs ${record.type === "私教课" ? "bg-blue-50 text-blue-800" : "bg-booking-soft text-emerald-700"}`}>{record.type}</span></p>
              </div>
              <div className="flex shrink-0 flex-wrap justify-end gap-y-1"><span className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${statusStyles[record.status]}`}>{statusLabels[record.status]}</span>{statusTags(record)}</div>
            </div>
            <p className="mt-2 text-xs tabular-nums text-slate-500">{record.date.slice(5, 7)}月{record.date.slice(8, 10)}日 {record.time}{record.session?.end ? ` – ${record.session.end}` : ""} · {record.teacher}</p>
            <p className="mt-1 text-xs text-slate-500">权益处理：{record.outcome}{record.pack ? ` · ${record.pack}` : ""}</p>
            <div className="mt-3 flex flex-wrap gap-2">{actionsOf(record).map((action) => <button key={action.label} onClick={action.onClick} className={`h-8 rounded-md px-3 text-xs ${action.tone === "primary" ? "bg-emerald-600 text-white" : action.tone === "amber" ? "border border-amber-300 text-amber-800" : "border border-slate-200 text-slate-700"}`}>{action.label}</button>)}</div>
          </li>)}</ul>
          {visible.length === 0 && <div className="py-16 text-center text-sm text-slate-500">没有符合条件的预约，请调整筛选条件。</div>}
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6"><span className="shrink-0 whitespace-nowrap text-xs text-slate-500">共 {filtered.length} 条</span><nav aria-label="预约分页" className="flex gap-2"><button aria-label="上一页" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="flex size-8 items-center justify-center rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-35"><ChevronLeft className="size-4" /></button>{/* On a phone: "4 / 8" between the arrows instead of a button per page. */}<span className="flex min-w-14 items-center justify-center text-xs tabular-nums text-slate-600 sm:hidden">{currentPage} / {pages}</span>{Array.from({ length: pages }, (_, index) => index + 1).map((number) => <button key={number} aria-label={`第 ${number} 页`} aria-current={number === currentPage ? "page" : undefined} onClick={() => setPage(number)} className={`hidden size-8 rounded-md border text-xs sm:block ${number === currentPage ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 hover:bg-slate-50"}`}>{number}</button>)}<button aria-label="下一页" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} className="flex size-8 items-center justify-center rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-35"><ChevronRight className="size-4" /></button></nav></div>
      </section>
      <p className="flex items-center gap-2 text-xs text-slate-500"><Info className="size-4 shrink-0" />{windowHours > 0 ? `开课前 ${windowHours} 小时内取消记为迟取消（违约），次数照常退回` : "管理员取消不受时间限制"}；上课当天可签到，课程开始后可标记缺席（{rule === "预约即扣" ? "私教缺席扣次，其他不扣次" : "不扣次"}），标错可补签到。操作将保留记录，并在当前应用会话内跨页面同步。</p>

      {drawer !== null && <div className="fixed inset-0 z-50 flex justify-end bg-black/50" role="presentation" onMouseDown={() => { setDrawer(null); setCancelId(null); }}>
        <div role="dialog" aria-modal="true" aria-label={drawer === "create" ? "代学员预约" : "预约详情"} className="h-full w-full max-w-md overflow-y-auto bg-white shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
          <div className="flex items-start justify-between border-b border-slate-100 p-6"><div><div className="font-semibold text-slate-950">{drawer === "create" ? "代学员预约" : "预约详情"}</div><div className="mt-1 text-sm text-slate-500">{drawer === "create" ? "选择学员与已排课程，为学员创建预约。" : "查看课程信息与预约状态"}</div></div><button aria-label="关闭" className="flex size-8 items-center justify-center rounded-md hover:bg-slate-100" onClick={() => { setDrawer(null); setCancelId(null); }}><X className="size-4" /></button></div>
          {drawer === "create" ? <form onSubmit={createBooking} className="space-y-6 p-6"><label className="block space-y-2"><span className="text-sm">学员</span><SelectMenu required value={memberId} onValueChange={(value) => { setMemberId(value); setNotice(""); }} placeholder="请选择学员" className={`${inputClass} w-full`}>{members.map((member) => <option key={member.id} value={member.id}>{member.name} · {member.phone}{bookingSession && !canBook(member, bookingSession).ok ? ` · ${canBook(member, bookingSession).reason}` : ""}</option>)}</SelectMenu></label><label className="block space-y-2"><span className="text-sm">课程 / 上课时间</span><SelectMenu required value={sessionId} onValueChange={(value) => { setSessionId(value); setNotice(""); }} placeholder={bookable.length ? "请选择课程" : "暂无未开始的可见排课"} className={`${inputClass} w-full`}>{bookable.map((session) => { const why = seatsLeft(session, templates) <= 0 ? "已满" : bookingMember && alreadyBooked(bookingMember.id, session.id, reservations) ? "已预约" : ""; return <option key={session.id} value={session.id} disabled={Boolean(why)}>{templates.find((template) => template.id === session.classId)?.name} · {session.date} {session.start}–{session.end}{why ? ` · ${why}` : pastCutoff(session, now, cutoff) ? " · 已过预约截止" : ""}</option>; })}</SelectMenu></label>{(() => { const picked = sessions.find((item) => item.id === sessionId); return picked && pastCutoff(picked, now, cutoff) ? <div role="note" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{cutoffWarning(cutoff)}</div> : null; })()}{(notice || (bookingEligibility && !bookingEligibility.ok)) && <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><div>{notice || `${bookingEligibility?.reason}，${bookingEligibility?.otherClass ? "请选择其他课程" : "请先办卡"}`}</div>{bookingMember && bookingEligibility && !bookingEligibility.ok && !bookingEligibility.otherClass && <button type="button" className="mt-3 rounded-md bg-amber-800 px-4 py-2 text-white" onClick={() => setCardMemberId(memberId)}>去办卡</button>}</div>}{bookingEligibility?.ok && bookingMember && <div className="rounded-lg border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">本次预约将使用：{bookingEligibility.label}{bookingEligibility.note && <div className="mt-1 text-xs text-emerald-700">{bookingEligibility.note}</div>}</div>}<button className={`${primaryClass} w-full`} type="submit" disabled={!bookingEligibility?.ok}>确认预约</button><p className="text-xs text-slate-500">预约会同步到会员详情与对应排课名单。</p></form> : selected && <div className="space-y-6 p-6"><div className="flex items-center gap-3"><div className="flex size-12 items-center justify-center rounded-full bg-booking-soft text-lg text-emerald-700">{selected.member.slice(0, 1)}</div><div><p className="font-medium">{selected.member}</p><p className="text-sm text-slate-500">{selected.memberInfo?.phone}</p></div></div><dl className="space-y-5 text-sm">{[["课程", selected.className], ["类型", selected.type], ["日期", selected.date], ["时间", `${selected.time}${selected.session?.end ? ` – ${selected.session.end}` : ""}`], ["老师", selected.teacher], ["权益处理", selected.pack ? `${selected.outcome}（${selected.pack}）` : selected.outcome], ["预约时间", selected.bookedAt], ["预约状态", statusLabels[selected.status]], ...(selected.lateCancel ? [["迟取消", `${selected.lateCancel}取消，记违约`]] : []), ...(selected.noShowCharged ? [["缺席扣次", "预约即扣，已扣 1 次"]] : [])].map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-slate-500">{label}</dt><dd>{value}</dd></div>)}</dl>{audit[selected.id] && <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">{audit[selected.id]}</p>}{selected.status === "已确认" && (cancelId === selected.id ? <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4"><p className="text-sm text-amber-900">{(() => { const lateBy = lateCancel(selected, now, windowHours); return lateBy ? `距开课不足 ${windowHours} 小时（${lateBy}），取消将记为迟取消（违约）${selected.benefit === "扣次 1 次" ? "，冻结的 1 次照常退回" : ""}。确认取消？` : "确认取消该预约？操作将保留记录。"; })()}</p><div className="flex gap-3"><button className="rounded-md bg-amber-800 px-4 py-2 text-sm text-white" onClick={() => updateStatus(selected.id, "已取消")}>确认取消</button><button className="px-3 text-sm" onClick={() => setCancelId(null)}>返回</button></div></div> : <div className="flex flex-wrap gap-3">{canCheckIn(selected, now) && <button className={`${primaryClass} flex-1`} onClick={() => updateStatus(selected.id, "已签到")}>签到</button>}{canMarkAbsent(selected, now) && <button className={`${inputClass} text-amber-800`} onClick={() => updateStatus(selected.id, "未到")}>标记缺席</button>}<button className={inputClass} onClick={() => setCancelId(selected.id)}>取消预约</button></div>)}{selected.status === "已确认" && !canMarkAbsent(selected, now) && <p className="text-xs text-slate-500">{canCheckIn(selected, now) ? "课程开始后可标记缺席。" : "上课当天可签到，课程开始后可标记缺席。"}</p>}{selected.status === "未到" && <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4"><p className="text-sm text-amber-900">该学员已标记缺席，不扣次。如学员实际到课，可补签到。</p><button className={primaryClass} onClick={() => updateStatus(selected.id, "已签到")}>补签到</button></div>}</div>}
        </div>
      </div>}
      {cardMemberId && members.find((member) => member.id === cardMemberId) && <MemberCardDrawer member={members.find((member) => member.id === cardMemberId)!} onClose={() => setCardMemberId(null)} onSuccess={(message) => { setNotice(message); setCardMemberId(null); }} />}
    </div>
  );
}
