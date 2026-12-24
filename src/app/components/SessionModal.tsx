import { useEffect, useRef, useState } from "react";
import { X, Trash2, Eye, EyeOff, Users, Plus, Search, CheckCircle2 } from "lucide-react";
import type { ClassSession, ClassTemplate, Instructor, Member, PackageProduct, Reservation } from "./data";
import { ROOMS } from "./data";
import { alreadyBooked, bookingOutcome, bookingPackName, type BookingEligibility } from "../lib/memberCards";
import { useStore } from "../store-context";
import { MemberCardDrawer } from "./MemberCardDrawer";
import { DateField } from "./DatePicker";
import { SelectMenu } from "./SelectMenu";
import { TimeField } from "./TimeField";
import { DifficultyInput } from "./Difficulty";
import { durationMinutes, formatDuration, shiftEnd } from "../lib/time";
import { DEFAULT_DIFFICULTY, difficultyLabel } from "../lib/difficulty";
import { localDateTime, localMinute } from "../lib/dates";
import { canCheckIn, canMarkAbsent, classCancellation, classMoved } from "../lib/liveClasses";
import { chargesNoShow, cutoffWarning, lateCancel, pastCutoff } from "../lib/studioRules";

function makeEmpty(): ClassSession {
  return {
    id: "",
    classId: "",
    instructor: "",
    room: ROOMS[0],
    date: (() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,"0")}-${String(n.getDate()).padStart(2,"0")}`; })(),
    start: "09:00",
    end: "10:00",
    booked: 0,
    difficulty: DEFAULT_DIFFICULTY,
    isVisible: true,
  };
}

type Props = {
  open: boolean;
  mode: "create" | "edit";
  initial?: ClassSession | null;
  templates: ClassTemplate[];
  instructors: Instructor[];
  onClose: () => void;
  onSubmit: (values: ClassSession) => void;
  onDelete?: (id: string) => unknown;
};

export function SessionModal({ open, mode, initial, templates, instructors, onClose, onSubmit, onDelete }: Props) {
  const [values, setValues] = useState<ClassSession>(makeEmpty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // 取消该排课 asks first, naming the members whose bookings go with the class.
  const [confirmCancel, setConfirmCancel] = useState(false);
  const { reservations, members } = useStore();
  const plan = initial?.id ? classCancellation([initial.id], reservations) : { cancel: [], blocked: [] };
  const nameOf = (memberId: string, fallback: string) => members.find((member) => member.id === memberId)?.name ?? fallback;
  // Editing the date, start or course moves the class: its bookings go with it.
  const moving = mode === "edit" && Boolean(initial?.id) && !!initial && classMoved(initial, values);
  useEffect(() => { if (!open) setConfirmCancel(false); }, [open]);

  useEffect(() => {
    if (!open) return;
    const defaultFor = (classId: string) => templates.find((t) => t.id === classId)?.difficulty ?? DEFAULT_DIFFICULTY;
    if (initial?.id) {
      setValues({
        ...initial,
        instructor: initial.instructor || instructors[0]?.name || "",
        difficulty:  initial.difficulty  ?? defaultFor(initial.classId),
        isVisible:   initial.isVisible   ?? true,
      });
    } else if (initial) {
      // A new class opened from a course, a day or a coach starts at the course's difficulty.
      setValues({ ...initial, instructor: initial.instructor || instructors[0]?.name || "", difficulty: defaultFor(initial.classId), isVisible: true });
    } else {
      const classId = templates[0]?.id ?? "";
      setValues({ ...makeEmpty(), classId, instructor: instructors[0]?.name ?? "", difficulty: defaultFor(classId) });
    }
    setErrors({});
  }, [open, initial, templates, instructors]);

  const set = <K extends keyof ClassSession>(k: K, v: ClassSession[K]) =>
    setValues((p) => ({ ...p, [k]: v }));

  const template = templates.find((t) => t.id === values.classId);
  const classLength = durationMinutes(values.start, values.end);

  const handleSubmit = () => {
    const e: Record<string, string> = {};
    if (!values.classId) e.classId = "请选择课程";
    if (!values.date)    e.date    = "请选择日期";
    if (values.start >= values.end) e.end = "结束时间需晚于开始时间";
    // A class someone was already signed in to (or marked 未到 at) has taken place: its time stays.
    if (moving && plan.blocked.length) e.date = "这节课已有学员签到或标记缺席，不能修改日期、时间或课程";
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    onSubmit({ ...values, id: values.id || `s_${Date.now()}` });
    onClose();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-stone-900/30 backdrop-blur-sm transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0 pointer-events-none"}`}
        onClick={onClose}
      />

      {/* Drawer */}
      <div
        className={`fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white shadow-2xl flex flex-col transition-transform duration-300 ease-in-out ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 shrink-0">
          <div>
            <div className="text-stone-900 font-semibold">{mode === "create" ? "排课" : "编辑排课"}</div>
            <div className="text-xs text-stone-500 mt-0.5">为已有课程安排具体时间与教练</div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-stone-100 flex items-center justify-center text-stone-500 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-6 py-5 space-y-5 flex-1">
          <Field label="选择课程" error={errors.classId}>
            <SelectMenu
              value={values.classId}
              // Choosing another course brings that course's difficulty with it.
              onValueChange={(classId) => setValues((p) => ({ ...p, classId, difficulty: templates.find((t) => t.id === classId)?.difficulty ?? p.difficulty }))}
              placeholder="请选择课程" aria-invalid={!!errors.classId} className={inputCls(errors.classId)}>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>{t.name} · {t.format} · {difficultyLabel(t.difficulty)}</option>
              ))}
            </SelectMenu>
          </Field>

          {template && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 space-y-0.5">
              <div>{template.description || "暂无描述"}</div>
              <div className="opacity-80">容量 {template.capacity} 人 · {template.format}</div>
            </div>
          )}

          <Field label="教练">
            <SelectMenu value={values.instructor} onValueChange={(v) => set("instructor", v)} placeholder="请选择教练" className={inputCls()}>
              {instructors.filter((i) => i.status === "启用").map((i) => (
                <option key={i.id} value={i.name}>{i.name}　{i.phone}</option>
              ))}
            </SelectMenu>
          </Field>

          <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-4">
            <Field label="日期" error={errors.date}>
              <DateField ariaLabel="日期" value={values.date} onChange={(day) => set("date", day)} invalid={Boolean(errors.date)} />
            </Field>
            <Field label="开始时间">
              {/* Moving the start keeps the class length, so the end moves with it. */}
              <TimeField ariaLabel="开始时间" value={values.start} onChange={(start) => setValues((p) => ({ ...p, start, end: shiftEnd(p.start, p.end, start) }))} />
            </Field>
            <Field label="结束时间" error={errors.end}>
              <TimeField ariaLabel="结束时间" value={values.end} onChange={(end) => set("end", end)} after={values.start} durations={[45, 60, 75, 90]} invalid={Boolean(errors.end)} />
            </Field>
          </div>
          {classLength !== null && !errors.end && (
            <p className="-mt-3 text-xs text-stone-500">课程时长 {formatDuration(classLength)}</p>
          )}
          {moving && !plan.blocked.length && plan.cancel.length > 0 && (
            <p className="-mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">已预约的 {plan.cancel.length} 位学员将同步调整到新的时间，并记入其操作记录。</p>
          )}

          <div>
            <div className="text-xs text-stone-600 mb-2">难度</div>
            <DifficultyInput value={values.difficulty} onChange={(difficulty) => set("difficulty", difficulty)} />
            {template && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                {values.difficulty === template.difficulty ? (
                  <span>与课程默认难度一致</span>
                ) : (
                  <>
                    <span>本节已调整，课程默认为 {template.difficulty} 星 · {difficultyLabel(template.difficulty)}</span>
                    <button type="button" onClick={() => set("difficulty", template.difficulty)} className="text-xs font-normal text-emerald-700 hover:underline">
                      恢复默认
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between rounded-lg border border-stone-200 px-4 py-3">
            <div className="flex items-center gap-2.5">
              {values.isVisible
                ? <Eye className="w-4 h-4 text-emerald-600" />
                : <EyeOff className="w-4 h-4 text-stone-400" />
              }
              <div>
                <div className="text-sm text-stone-900">对用户可见</div>
                <div className="text-xs text-stone-400">
                  {values.isVisible ? "会员可在小程序中看到并预约此课程" : "此课程对会员隐藏，不可预约"}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => set("isVisible", !values.isVisible)}
              className={`relative w-10 h-5 rounded-full transition-colors ${values.isVisible ? "bg-emerald-600" : "bg-stone-200"}`}
            >
              <span className={`absolute left-0 top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${values.isVisible ? "translate-x-5" : "translate-x-0.5"}`} />
            </button>
          </div>

          {/* Student list */}
          <StudentList
            sessionId={values.id}
            capacity={template?.capacity}
            sessionMeta={template ? {
              className: template.name,
              date: values.date,
              start: values.start,
              end: values.end,
              instructor: values.instructor,
            } : undefined}
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-stone-200 bg-stone-50 shrink-0">
          <div>
            {mode === "edit" && onDelete && initial && (
              <button onClick={() => setConfirmCancel(true)} className="h-9 px-3 rounded-lg text-rose-600 hover:bg-rose-50 text-sm flex items-center gap-1.5">
                <Trash2 className="w-4 h-4" /> 取消该排课
              </button>
            )}
            {confirmCancel && onDelete && initial && (
              <div className="fixed inset-0 z-[70] flex items-center justify-center bg-stone-900/40 p-4" role="presentation" onMouseDown={() => setConfirmCancel(false)}>
                <div role="alertdialog" aria-modal="true" aria-label="取消该排课" className="w-full max-w-md rounded-xl bg-white p-6 text-sm text-stone-700 shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
                  <h2 className="text-base font-semibold text-stone-900">取消该排课</h2>
                  <p className="mt-2">「{templates.find((t) => t.id === initial.classId)?.name ?? "课程"}」{initial.date.slice(5)} {initial.start}–{initial.end} · {initial.instructor}</p>
                  {plan.blocked.length ? (
                    <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-amber-800">已有 {plan.blocked.length} 位学员签到或标记缺席，这节课已经上过，不能取消。</p>
                  ) : plan.cancel.length ? (
                    <>
                      <p className="mt-3">以下 {plan.cancel.length} 位学员的预约将一并取消，课时包冻结的次数退回，并记入其操作记录：</p>
                      <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-lg bg-stone-50 p-3">
                        {plan.cancel.map((booking) => <li key={booking.id} className="flex justify-between gap-3"><span>{nameOf(booking.memberId, booking.member)}</span><span className="text-xs text-stone-500">{booking.benefit}</span></li>)}
                      </ul>
                    </>
                  ) : <p className="mt-3 text-stone-500">这节课暂无预约。</p>}
                  <div className="mt-5 flex justify-end gap-2">
                    <button onClick={() => setConfirmCancel(false)} className="h-9 rounded-lg border border-stone-200 px-4 hover:bg-stone-50">返回</button>
                    {!plan.blocked.length && <button onClick={() => { onDelete(initial.id); setConfirmCancel(false); onClose(); }} className="h-9 rounded-lg bg-rose-600 px-4 font-medium text-white hover:bg-rose-700">{plan.cancel.length ? `确认取消排课及 ${plan.cancel.length} 个预约` : "确认取消排课"}</button>}
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="h-9 px-4 rounded-lg border border-stone-200 hover:bg-white text-sm">取消</button>
            <button onClick={handleSubmit} className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm">
              {mode === "create" ? "排课" : "保存修改"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

const STATUS_STYLE: Record<string, string> = {
  "已确认": "bg-emerald-50 text-emerald-700",
  "已签到": "bg-blue-50 text-blue-700",
  "已取消": "bg-stone-100 text-stone-400 line-through",
  "未到":   "bg-amber-50 text-amber-700",
};

const STATUS_ACTIONS: Record<string, { label: string; next: string }[]> = {
  "已确认": [{ label: "签到", next: "已签到" }, { label: "标记缺席", next: "未到" }, { label: "取消", next: "已取消" }],
  "已签到": [{ label: "撤销签到", next: "已确认" }, { label: "取消", next: "已取消" }],
  "已取消": [{ label: "恢复预约", next: "已确认" }],
  "未到":   [{ label: "补签到", next: "已签到" }, { label: "取消", next: "已取消" }],
};

/** 签到 from the class's day; 标记缺席 once it has started; 恢复预约 while it can take the seat again. */
const rosterActions = (booking: Pick<Reservation, "date" | "time" | "status">, full: boolean) => {
  const now = localDateTime();
  return (STATUS_ACTIONS[booking.status] ?? []).filter((action) =>
    action.next === "已签到" ? canCheckIn(booking, now) : action.next === "未到" ? canMarkAbsent(booking, now) : booking.status === "已取消" ? !full : true);
};

/* ─── Proxy Booking Modal ─── */
type ProxyBookingModalProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: (member: Member, note: string) => void;
  availableMembers: Member[];
  getEligibility: (member: Member) => BookingEligibility;
  session: { className: string; date: string; start: string; end: string; instructor: string; capacity: number; bookedCount: number };
  /** Shown above the confirm button, such as the 预约截止时间 warning. */
  notice?: string;
};

function ProxyBookingModal({ open, onClose, onConfirm, availableMembers, getEligibility, session, notice }: ProxyBookingModalProps) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Member | null>(null);
  const [note, setNote] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [cardMember, setCardMember] = useState<Member | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) { setQuery(""); setSelected(null); setNote(""); setShowDropdown(false); }
  }, [open]);

  useEffect(() => {
    if (!selected) return;
    const current = availableMembers.find((member) => member.id === selected.id);
    if (current && current !== selected) setSelected(current);
  }, [availableMembers, selected]);

  const filtered = availableMembers.filter((m) =>
    m.name.includes(query) || m.phone.includes(query)
  );

  const handleSelect = (m: Member) => {
    setSelected(m);
    setQuery(`${m.name} · ${m.phone}`);
    setShowDropdown(false);
  };

  const handleClear = () => {
    setSelected(null);
    setQuery("");
    setShowDropdown(false);
    inputRef.current?.focus();
  };

  const spotsLeft = session.capacity - session.bookedCount;

  const bookingEligibility = selected ? getEligibility(selected) : null;
  const eligibility = selected ? [
    { label: bookingEligibility?.ok ? bookingEligibility.label : bookingEligibility?.reason ?? "无法预约", ok: Boolean(bookingEligibility?.ok) },
    ...(bookingEligibility?.benefit === "月卡权益" ? [{ label: "当天尚未用月卡预约小班课", ok: true }] : []),
    ...(bookingEligibility?.note ? [{ label: bookingEligibility.note, ok: true }] : []),
    { label: `课程剩余 ${spotsLeft} 个名额`, ok: spotsLeft > 0 },
  ] : [];

  const canConfirm = selected && bookingEligibility?.ok && eligibility.every((e) => e.ok);

  const fmtDate = (dateStr: string) => {
    const d = new Date(dateStr + "T00:00:00");
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  };

  return (
    <>
      {/* Scrim (above the drawer backdrop, below this modal) */}
      <div
        className={`fixed inset-0 z-[60] bg-stone-900/40 backdrop-blur-[2px] transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0 pointer-events-none"}`}
        onClick={onClose}
      />
      {/* Modal card */}
      <div
        className={`fixed z-[70] inset-x-0 bottom-0 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 w-full sm:w-[420px] bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col transition-all duration-300 ${open ? "opacity-100 translate-y-0 sm:scale-100" : "opacity-0 translate-y-8 sm:scale-95 pointer-events-none"}`}
        style={{ maxHeight: "90vh" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-4 shrink-0">
          <h2 className="text-base font-semibold text-stone-900">代学员预约</h2>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-stone-100 text-stone-400 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 pb-5 space-y-4 flex-1">
          {/* Member search */}
          <div>
            <div className="text-xs text-stone-500 mb-1.5">选择学员</div>
            <div className="relative">
              <div className={`flex items-center gap-2 h-10 px-3 rounded-xl border bg-white transition-colors ${showDropdown ? "border-emerald-400 ring-2 ring-emerald-500/20" : "border-stone-200"}`}>
                <Search className="w-4 h-4 text-stone-400 shrink-0" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setSelected(null); setShowDropdown(true); }}
                  onFocus={() => setShowDropdown(true)}
                  placeholder="搜索姓名或手机号"
                  className="flex-1 text-sm bg-transparent outline-none text-stone-900 placeholder:text-stone-400"
                />
                {query && (
                  <button onClick={handleClear} className="text-stone-400 hover:text-stone-600 transition-colors">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {showDropdown && query && (
                <>
                  <div className="fixed inset-0 z-[5]" onClick={() => setShowDropdown(false)} />
                  <div className="absolute top-full left-0 right-0 mt-1 z-10 bg-white border border-stone-200 rounded-xl shadow-lg overflow-hidden max-h-48 overflow-y-auto">
                    {filtered.length === 0 ? (
                      <div className="py-4 text-center text-xs text-stone-400">未找到匹配学员</div>
                    ) : (
                      filtered.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => handleSelect(m)}
                          className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-stone-50 transition-colors text-left"
                        >
                          <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-sm font-semibold text-emerald-700 shrink-0">
                            {m.name[0]}
                          </div>
                          <div>
                            <div className="text-sm text-stone-900">{m.name}</div>
                            <div className="text-xs text-stone-400">{m.phone}{getEligibility(m).ok ? "" : ` · ${getEligibility(m).reason}`}</div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Selected member card */}
          {selected && (
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-base font-semibold text-emerald-700 shrink-0">
                {selected.name[0]}
              </div>
              <div>
                <div className="text-sm font-semibold text-stone-900">{selected.name}</div>
                <div className="text-xs text-stone-400">{selected.phone}</div>
              </div>
            </div>
          )}

          {/* Eligibility checks */}
          {selected && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4 space-y-2.5">
              <div className="text-xs font-medium text-stone-700">预约资格</div>
              {eligibility.map((e, i) => (
                <div key={i} className="flex items-center gap-2.5">
                  <CheckCircle2 className={`w-5 h-5 shrink-0 ${e.ok ? "text-emerald-600" : "text-stone-300"}`} fill={e.ok ? "currentColor" : "none"} />
                  <span className={`text-sm ${e.ok ? "text-stone-800" : "text-stone-400"}`}>{e.label}</span>
                </div>
              ))}
              {bookingEligibility && !bookingEligibility.ok && <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><div>{bookingEligibility.reason}，请先办卡</div><button type="button" className="mt-2 rounded-lg bg-amber-800 px-4 py-2 text-xs text-white hover:bg-amber-900" onClick={() => setCardMember(selected)}>去办卡</button></div>}
            </div>
          )}

          {/* Session info */}
          <div className="rounded-xl bg-stone-50 border border-stone-100 p-4">
            <div className="text-xs text-stone-400 mb-1">预约场次</div>
            <div className="text-sm font-semibold text-stone-900">{session.className}</div>
            <div className="text-xs text-stone-500 mt-0.5">
              {fmtDate(session.date)} {session.start}–{session.end} · {session.instructor}
            </div>
          </div>

          {/* Notes */}
          <div>
            <div className="text-xs text-stone-500 mb-1.5">备注</div>
            <div className="relative">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 200))}
                placeholder="填写备注（选填）"
                rows={4}
                className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 placeholder:text-stone-400 resize-none focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 transition-colors"
              />
              <div className="absolute bottom-2 right-3 text-[11px] text-stone-400">{note.length}/200</div>
            </div>
          </div>
          {notice && <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{notice}</div>}
          {bookingEligibility?.ok && selected && (
            <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              本次预约将使用：{bookingEligibility.label}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-3 px-5 pb-5 pt-2 shrink-0">
          <button
            onClick={onClose}
            className="flex-1 h-11 rounded-xl border border-stone-200 text-sm font-medium text-stone-700 hover:bg-stone-50 transition-colors"
          >
            取消
          </button>
          <button
            disabled={!canConfirm}
            onClick={() => { if (selected) { onConfirm(selected, note); onClose(); } }}
            className="flex-1 h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors"
          >
            确认预约
          </button>
        </div>
      </div>
      {cardMember && <MemberCardDrawer member={cardMember} onClose={() => setCardMember(null)} onSuccess={() => setCardMember(null)} />}
    </>
  );
}

/** What a roster row's booking uses: 月卡权益 or the pack it draws on; the member's pass status once cancelled. */
function rosterBenefit(row: Reservation & { memberInfo?: Member }, packages: PackageProduct[]): string {
  if (row.status === "已取消" || row.benefit === "无") return `${row.memberInfo?.monthlyStatus ?? ""}${row.memberInfo?.privateRemaining ? ` · 私教 ${row.memberInfo.privateRemaining} 次` : ""}`;
  const pack = bookingPackName(row, row.memberInfo, packages);
  return [bookingOutcome(row), pack].filter(Boolean).join(" · ");
}

/* ─── Student List ─── */
function StudentList({ sessionId, capacity, sessionMeta }: {
  sessionId: string;
  capacity?: number;
  sessionMeta?: { className: string; date: string; start: string; end: string; instructor: string };
}) {
  const { reservations, members, sessions, packages, templates, addReservation, updateReservationStatus, canBook, settings } = useStore();
  const rows = reservations
    .filter((r) => r.sessionId === sessionId)
    .map((r) => ({ ...r, memberInfo: members.find((m) => m.id === r.memberId) }));

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [recentAddedIds, setRecentAddedIds] = useState<string[]>([]);
  const [proxyOpen, setProxyOpen] = useState(false);

  const changeStatus = (id: string, next: Reservation["status"]) => {
    updateReservationStatus(id, next);
    setOpenMenu(null);
  };

  const bookedMemberIds = new Set(rows.filter((r) => r.status !== "已取消").map((r) => r.memberId));
  const availableMembers = members.filter((m) => !bookedMemberIds.has(m.id));
  const activeCount = rows.filter((r) => r.status !== "已取消").length;
  const currentSession = sessions.find((session) => session.id === sessionId);
  // 已约 counts every seat taken, as on 排课; the roster names only some of them.
  const bookedCount = currentSession?.booked ?? activeCount;
  const isFull = capacity != null && bookedCount >= capacity;

  const handleConfirmProxy = (member: Member, _note: string) => {
    if (!sessionMeta || !currentSession) return;
    const eligibility = canBook(member, currentSession);
    if (!eligibility.ok) return;
    const id = crypto.randomUUID();
    addReservation({ id, memberId: member.id, member: member.name, sessionId, className: sessionMeta.className, date: sessionMeta.date, time: sessionMeta.start, status: "已确认", benefit: eligibility.benefit, bookedAt: localMinute() });
    setRecentAddedIds((previous) => [...previous, id]);
  };

  return (
    <>
      {proxyOpen && sessionMeta && (
        <ProxyBookingModal
          open={proxyOpen}
          onClose={() => setProxyOpen(false)}
          onConfirm={handleConfirmProxy}
          availableMembers={availableMembers}
          getEligibility={(member) => currentSession ? canBook(member, currentSession) : { ok: false, reason: "排课尚未保存", benefit: "无", label: "" }}
          session={{ ...sessionMeta, capacity: capacity ?? 999, bookedCount }}
          notice={currentSession && pastCutoff(currentSession, localDateTime(), settings.booking.bookingCutoffMinutes) ? cutoffWarning(settings.booking.bookingCutoffMinutes) : undefined}
        />
      )}

      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs text-stone-600">
            <Users className="w-3.5 h-3.5" />
            <span>已预约学员</span>
          </div>
          <div className="flex items-center gap-2">
            {capacity != null && (
              <span className="text-xs text-stone-400">已约 {bookedCount} / {capacity} 人{bookedCount !== activeCount ? ` · 名单 ${activeCount} 人` : ""}{isFull ? " · 已满" : ""}</span>
            )}
            {sessionId && (
              <button
                type="button"
                disabled={isFull}
                onClick={() => setProxyOpen(true)}
                className="flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed px-2 py-0.5 rounded-md hover:bg-emerald-50 transition-colors"
                title={isFull ? "课程已满" : "代学员预约"}
              >
                <Plus className="w-3 h-3" />
                <span>代学员预约</span>
              </button>
            )}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-stone-200 py-6 flex flex-col items-center gap-1 text-stone-400">
            <Users className="w-5 h-5 opacity-40" />
            <span className="text-xs">暂无预约</span>
          </div>
        ) : (
          <div className="rounded-lg border border-stone-200 overflow-hidden">
            {rows.map((r, idx) => (
              <div
                key={r.id}
                className={`flex items-center gap-3 px-3 py-2.5 relative ${idx !== rows.length - 1 ? "border-b border-stone-100" : ""} ${recentAddedIds.includes(r.id) ? "bg-emerald-50/40" : ""}`}
              >
                <div className="w-7 h-7 rounded-full bg-stone-100 flex items-center justify-center text-xs font-medium text-stone-600 shrink-0">
                  {r.memberInfo?.name?.[0] ?? r.member[0] ?? "?"}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-stone-900 leading-tight">
                    {r.memberInfo?.name ?? r.member}
                    {recentAddedIds.includes(r.id) && (
                      <span className="ml-1.5 text-[10px] text-emerald-600 bg-emerald-100 px-1 py-0.5 rounded">新增</span>
                    )}
                  </div>
                  <div className="text-xs text-stone-400 truncate">{rosterBenefit(r, packages)} · {r.memberInfo?.phone}</div>
                </div>
                <div className="relative shrink-0">
                  <button
                    onClick={() => setOpenMenu(openMenu === r.id ? null : r.id)}
                    className={`text-xs px-1.5 py-0.5 rounded-full cursor-pointer select-none transition-opacity hover:opacity-70 ${STATUS_STYLE[r.status] ?? "bg-stone-100 text-stone-500"}`}
                  >
                    {r.status}{r.lateCancel ? " · 迟取消" : r.noShowCharged ? " · 已扣次" : ""} ▾
                  </button>
                  {openMenu === r.id && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setOpenMenu(null)} />
                      <div className="absolute right-0 top-full mt-1 z-20 bg-white border border-stone-200 rounded-lg shadow-lg overflow-hidden min-w-[96px]">
                        {rosterActions(r, isFull || alreadyBooked(r.memberId, sessionId, reservations, r.id)).map((action) => (
                          <button
                            key={action.next}
                            onClick={() => changeStatus(r.id, action.next as Reservation["status"])}
                            className="w-full text-left text-xs px-3 py-2 hover:bg-stone-50 text-stone-700 whitespace-nowrap"
                          >
                            {action.next === "已取消" && lateCancel(r, localDateTime(), settings.booking.cancelWindowHours) ? `${action.label}（迟取消）`
                              : action.next === "未到" && chargesNoShow(settings.package.privateDeduct, r, templates.find((t) => t.id === currentSession?.classId)?.format) ? `${action.label}（扣次）`
                              : action.label}
                          </button>
                        ))}
                        {rosterActions(r, isFull || alreadyBooked(r.memberId, sessionId, reservations, r.id)).length === 0 && (
                          <div className="text-xs px-3 py-2 text-stone-400">无可用操作</div>
                        )}
                        {r.status === "已确认" && !canCheckIn(r, localDateTime()) && (
                          <div className="border-t border-stone-100 text-[11px] px-3 py-2 text-stone-400 whitespace-nowrap">上课当天可签到</div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs text-stone-600">{label}</span>
      <div className="mt-1">{children}</div>
      {error && <div className="text-xs text-rose-600 mt-1">{error}</div>}
    </label>
  );
}

function inputCls(error?: string) {
  return `w-full h-9 px-3 rounded-lg border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 ${
    error ? "border-rose-300" : "border-stone-200 focus:border-emerald-500"
  }`;
}
