import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Mail, Phone, Shield, Clock, Key, LogOut, Check } from "lucide-react";
import { readSession } from "../lib/auth";
import { recentSignIns } from "../lib/auditLog";
import { useStore } from "../store-context";
import { buildSeedLogs } from "../components/AuditLog";
import { LogoutDialog } from "../components/LogoutDialog";
import { SelectMenu } from "../components/SelectMenu";
import { profileErrors, type AdminPrefs, type AdminProfile } from "../lib/settings";

type Errors = ReturnType<typeof profileErrors>;

type Tab = "info" | "security" | "preferences";

export function ProfilePage() {
  const [tab, setTab] = useState<Tab>("info");
  const [saved, setSaved] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  // The same sign-ins as 审计日志: this session's and the ones on record before it.
  const { auditLog, adminProfile, saveAdminProfile, settings } = useStore();
  // One draft for 基本信息 and 偏好设置: 保存修改 saves both, 取消 puts both back.
  const [draft, setDraft] = useState<AdminProfile>(adminProfile);
  const [errors, setErrors] = useState<Errors>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const dirty = JSON.stringify({ ...draft, nickname: draft.nickname.trim(), email: draft.email.trim(), phone: draft.phone.trim(), bio: draft.bio.trim() }) !== JSON.stringify(adminProfile);
  const setInfo = (key: "nickname" | "email" | "phone" | "bio") => (value: string) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setSaved(false);
  };
  const setPref = <K extends keyof AdminPrefs>(key: K, value: AdminPrefs[K]) => { setDraft((prev) => ({ ...prev, prefs: { ...prev.prefs, [key]: value } })); setSaved(false); };
  const signIns = useMemo(() => recentSignIns([...auditLog, ...buildSeedLogs()]), [auditLog]);
  const current = readSession()?.signedInAt;

  const handleSave = () => {
    const found = profileErrors(draft);
    setErrors(found);
    if (Object.values(found).some(Boolean)) { setTab("info"); return; }
    if (!saveAdminProfile(draft)) return;
    setSaved(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaved(false), 2500);
  };
  // After a save the store holds the tidied values (trimmed, phone masked): show those.
  useEffect(() => { if (saved) setDraft(adminProfile); }, [saved, adminProfile]);
  const handleCancel = () => { setDraft(adminProfile); setErrors({}); };

  return (
    <div className="max-w-4xl space-y-4 p-4 sm:p-6 lg:p-8">
      <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
        <div className="h-28 bg-gradient-to-r from-emerald-400 via-teal-500 to-emerald-600" />
        <div className="flex flex-wrap items-end gap-3 px-4 pb-5 sm:flex-nowrap sm:gap-4 sm:px-6 sm:pb-6">
          {/* Only the avatar overlaps the banner; the name and role sit below it. */}
          <div className="relative -mt-10 shrink-0 self-start sm:-mt-12">
            <div className="size-20 sm:size-24 rounded-full bg-gradient-to-br from-emerald-300 to-teal-600 ring-4 ring-white flex items-center justify-center text-white text-2xl">
              {adminProfile.name.slice(0, 1)}
            </div>
            <span aria-hidden className="absolute bottom-1 right-1 w-7 h-7 rounded-full bg-white border border-stone-200 flex items-center justify-center text-stone-300" title="演示版暂不支持更换头像">
              <Camera className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="order-last min-w-0 basis-full sm:order-none sm:basis-auto sm:flex-1 sm:pt-3">
            <div className="text-stone-900 text-lg">{adminProfile.name}{adminProfile.nickname && <span className="ml-2 text-sm text-stone-500">{adminProfile.nickname}</span>}</div>
            <div className="text-sm text-stone-500 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs">
                <Shield className="w-3 h-3" /> {adminProfile.role}
              </span>
              <span>馆长 · {settings.brand.name}</span>
            </div>
          </div>
          <button type="button" onClick={() => setLogoutOpen(true)} aria-label="退出登录" className="mb-1 ml-auto h-9 shrink-0 px-2.5 sm:mb-0 sm:ml-0 sm:px-3 rounded-lg border border-stone-200 hover:bg-stone-50 text-sm flex items-center gap-1.5 text-stone-700">
            <LogOut className="w-4 h-4" /><span className="hidden sm:inline">退出登录</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-stone-200">
        <div className="border-b border-stone-200 px-4 pt-3 flex items-center gap-1">
          {([
            { k: "info", label: "基本信息" },
            { k: "security", label: "账号与安全" },
            { k: "preferences", label: "偏好设置" },
          ] as const).map((t) => (
            <button
              key={t.k}
              onClick={() => setTab(t.k)}
              className={`px-4 h-9 text-sm rounded-t-lg border-b-2 -mb-px transition-colors ${
                tab === t.k
                  ? "border-emerald-600 text-emerald-700"
                  : "border-transparent text-stone-600 hover:text-stone-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="space-y-5 p-4 sm:p-6">
          {tab === "info" && <InfoTab draft={draft} errors={errors} set={setInfo} />}
          {tab === "security" && <SecurityTab />}
          {tab === "preferences" && <PreferencesTab prefs={draft.prefs} set={setPref} />}
        </div>

        {tab !== "security" && (
          <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-4 sm:px-6 border-t border-stone-200 bg-stone-50 rounded-b-xl">
            {saved && !dirty && (
              <span role="status" className="mr-auto flex basis-full items-center gap-1.5 text-sm text-emerald-700 sm:basis-auto">
                <Check className="w-4 h-4" /> 已保存，已记入审计日志
              </span>
            )}
            {dirty && <span className="mr-auto basis-full text-xs text-amber-700 sm:basis-auto">有未保存的修改</span>}
            <button type="button" onClick={handleCancel} disabled={!dirty} className="h-9 px-4 rounded-lg border border-stone-200 hover:bg-white text-sm disabled:cursor-not-allowed disabled:opacity-50">取消</button>
            <button type="button" onClick={handleSave} disabled={!dirty} className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm disabled:cursor-not-allowed disabled:opacity-50">
              保存修改
            </button>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-stone-200 p-5">
        <div className="text-stone-900">最近登录</div>
        <div className="text-xs text-stone-500 mb-3">仅显示最近 5 次成功登录</div>
        <ul className="divide-y divide-stone-100">
          {signIns.map((l) => (
            <li key={l.id} className="py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 text-sm">
              <div className="flex items-center gap-2 text-stone-700">
                <Clock className="w-3.5 h-3.5 text-stone-400" />
                {l.timestamp.slice(0, 16)}
              </div>
              <div className="text-xs text-stone-500">{l.timestamp === current ? "本设备 · 本次登录" : l.ip ? `IP ${l.ip}` : "本设备"}</div>
            </li>
          ))}
          {!signIns.length && <li className="py-2.5 text-sm text-stone-500">暂无登录记录</li>}
        </ul>
      </div>
      <LogoutDialog open={logoutOpen} onOpenChange={setLogoutOpen} />
    </div>
  );
}

function InfoTab({ draft, errors, set }: { draft: AdminProfile; errors: Errors; set: (key: "nickname" | "email" | "phone" | "bio") => (value: string) => void }) {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="姓名" value={draft.name} disabled hint="姓名与登录账号绑定，审计日志按此记录操作人" />
        <Field label="昵称" value={draft.nickname} onChange={set("nickname")} error={errors.nickname} />
        <Field label="邮箱" value={draft.email} onChange={set("email")} error={errors.email} icon={Mail} />
        <Field label="手机号" value={draft.phone} onChange={set("phone")} error={errors.phone} icon={Phone} hint="填写新的 11 位手机号，保存后脱敏显示" />
        <Field label="角色" value={draft.role} disabled />
        <Field label="员工编号" value={draft.staffNo} disabled />
      </div>
      <Field label="个人简介" textarea value={draft.bio} onChange={set("bio")} />
    </>
  );
}

function SecurityTab() {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-stone-200 p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
          <Key className="w-4 h-4" />
        </div>
        <div className="flex-1">
          <div className="text-sm text-stone-900">登录密码</div>
          <div className="text-xs text-stone-500">上次更新于 2026-02-14。建议每 90 天更换一次。</div>
        </div>
        <button disabled title="演示账号的密码固定为 demo1234" className="h-8 px-3 rounded-lg border border-stone-200 text-sm text-stone-400 cursor-not-allowed">修改</button>
      </div>

      <div className="rounded-lg border border-stone-200 p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
          <Shield className="w-4 h-4" />
        </div>
        <div className="flex-1">
          <div className="text-sm text-stone-900">两步验证</div>
          <div className="text-xs text-stone-500">已启用 · 通过短信验证码登录。</div>
        </div>
        <button disabled title="演示版暂不支持" className="h-8 px-3 rounded-lg border border-stone-200 text-sm text-stone-400 cursor-not-allowed">管理</button>
      </div>

      <div className="rounded-lg border border-stone-200 p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
          <Phone className="w-4 h-4" />
        </div>
        <div className="flex-1">
          <div className="text-sm text-stone-900">微信绑定</div>
          <div className="text-xs text-stone-500">已绑定 · linda_yoga</div>
        </div>
        <button disabled title="演示版暂不支持" className="h-8 px-3 rounded-lg border border-stone-200 text-sm text-stone-400 cursor-not-allowed">解绑</button>
      </div>
    </div>
  );
}

function PreferencesTab({ prefs, set }: { prefs: AdminPrefs; set: <K extends keyof AdminPrefs>(key: K, value: AdminPrefs[K]) => void }) {
  return (
    <div className="space-y-3">
      <Toggle label="新预约通知" desc="会员预约课程时通过邮件通知。" on={prefs.newBooking} onChange={(on) => set("newBooking", on)} />
      <Toggle label="取消预约通知" desc="会员取消预约时即时提醒。" on={prefs.cancelBooking} onChange={(on) => set("cancelBooking", on)} />
      <Toggle label="日报推送" desc="每天 21:00 推送当日经营摘要。" on={prefs.dailyReport} onChange={(on) => set("dailyReport", on)} />
      <Toggle label="周报邮件" desc="每周一 09:00 推送上周数据周报。" on={prefs.weeklyEmail} onChange={(on) => set("weeklyEmail", on)} />

      <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
        <Select label="界面语言" value={prefs.language} onChange={(value) => set("language", value)} options={["简体中文", "English"]} />
        <Select label="时区" value={prefs.timezone} onChange={(value) => set("timezone", value)} options={["Asia/Shanghai (UTC+8)", "Asia/Hong_Kong (UTC+8)", "Asia/Singapore (UTC+8)"]} />
      </div>
    </div>
  );
}

function Field({ label, value, onChange, error, hint, icon: Icon, disabled, textarea }: { label: string; value: string; onChange?: (value: string) => void; error?: string; hint?: string; icon?: React.ComponentType<{ className?: string }>; disabled?: boolean; textarea?: boolean }) {
  const border = error ? "border-rose-400" : "border-stone-200";
  return (
    <label className={`block ${textarea ? "sm:col-span-2" : ""}`}>
      <span className="text-xs text-stone-600">{label}</span>
      <div className="mt-1 relative">
        {Icon && <Icon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />}
        {textarea ? (
          <textarea
            value={value}
            onChange={(e) => onChange?.(e.target.value)}
            rows={3}
            disabled={disabled}
            className={`w-full px-3 py-2 rounded-lg border ${border} bg-stone-50 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 resize-none`}
          />
        ) : (
          <input
            value={value}
            onChange={(e) => onChange?.(e.target.value)}
            disabled={disabled}
            className={`w-full h-9 ${Icon ? "pl-9" : "pl-3"} pr-3 rounded-lg border ${border} bg-stone-50 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 ${disabled ? "text-stone-500 cursor-not-allowed" : ""}`}
          />
        )}
      </div>
      {error ? <div className="mt-1 text-xs text-rose-600">{error}</div> : hint && <div className="mt-1 text-xs text-stone-400">{hint}</div>}
    </label>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[] }) {
  return (
    <label className="block">
      <span className="text-xs text-stone-600">{label}</span>
      <SelectMenu value={value} onValueChange={onChange} aria-label={label} className="mt-1 h-9 w-full bg-stone-50">
        {options.map((o) => <option key={o}>{o}</option>)}
      </SelectMenu>
    </label>
  );
}

function Toggle({ label, desc, on, onChange }: { label: string; desc: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-4 py-1 cursor-pointer">
      <div>
        <div className="text-sm text-stone-900">{label}</div>
        <div className="text-xs text-stone-500">{desc}</div>
      </div>
      <input type="checkbox" role="switch" aria-label={label} checked={on} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <div className="w-10 h-5 bg-stone-200 rounded-full relative peer-checked:bg-emerald-600 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:bg-white after:rounded-full after:transition-transform peer-checked:after:translate-x-5" />
    </label>
  );
}
