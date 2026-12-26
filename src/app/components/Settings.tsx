import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Plus, X, Upload, Pencil, Trash2, ChevronRight, ChevronLeft, Check } from "lucide-react";
import { useStore } from "../store-context";
import {
  PHOTO_LIMIT, PHOTO_TONES, brandErrors, configError, wholeNumberError,
  type BrandInfo, type ConfigEntry, type PackageRules, type Photo,
} from "../lib/settings";
import { SelectMenu } from "./SelectMenu";
import { useIsMobile } from "./ui/use-mobile";

type Tab = "brand" | "booking" | "package" | "points" | "homepage" | "advanced";

const TABS: { id: Tab; label: string }[] = [
  { id: "brand",    label: "品牌与馆所信息" },
  { id: "booking",  label: "预约规则" },
  { id: "package",  label: "套餐规则" },
  { id: "points",   label: "积分规则" },
  { id: "homepage", label: "首页内容" },
  { id: "advanced", label: "高级配置" },
];

export function Settings() {
  const [tab, setTab] = useState<Tab>("brand");

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6 lg:flex-row lg:items-start lg:gap-6 lg:p-8">
      {/* 左侧 Tab 导航（窄屏为横向滚动的标签条） */}
      <nav className="flex overflow-x-auto rounded-xl border border-stone-200 bg-white lg:block lg:w-44 lg:shrink-0 lg:overflow-hidden">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 whitespace-nowrap px-4 py-3 text-sm transition-colors lg:w-full lg:border-b lg:border-stone-100 lg:text-left lg:last:border-0 ${
              tab === t.id
                ? "bg-emerald-50 text-emerald-700 shadow-[inset_0_-2px_0_var(--color-emerald-600)] lg:border-l-2 lg:border-l-emerald-600 lg:shadow-none"
                : "text-stone-600 hover:bg-stone-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* 右侧内容 */}
      <div className="flex-1 min-w-0 space-y-4">
        {tab === "brand"    && <BrandSection />}
        {tab === "booking"  && <BookingSection />}
        {tab === "package"  && <PackageSection />}
        {tab === "points"   && <PointsSection />}
        {tab === "homepage" && <HomepageSection />}
        {tab === "advanced" && <AdvancedSection />}
      </div>
    </div>
  );
}

/** "已保存" for a moment after a save that changed something. */
function useSavedFlash() {
  const [saved, setSaved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = () => { setSaved(true); clearTimeout(timer.current); timer.current = setTimeout(() => setSaved(false), 2000); };
  return [saved, flash] as const;
}

/* ─────────────────────────────────────
   1. 品牌与馆所信息
───────────────────────────────────── */
function BrandSection() {
  const { settings, saveSettings } = useStore();
  const [draft, setDraft] = useState<BrandInfo>(settings.brand);
  const [errors, setErrors] = useState<Partial<Record<keyof BrandInfo, string>>>({});
  const [saved, flash] = useSavedFlash();
  const dirty = (Object.keys(draft) as Array<keyof BrandInfo>).some((key) => draft[key].trim() !== settings.brand[key]);
  const set = (key: keyof BrandInfo) => (value: string) => { setDraft((prev) => ({ ...prev, [key]: value })); setErrors((prev) => ({ ...prev, [key]: undefined })); };
  const save = () => {
    const next = { name: draft.name.trim(), phone: draft.phone.trim(), address: draft.address.trim(), intro: draft.intro.trim() };
    const found = brandErrors(next);
    setErrors(found);
    if (Object.keys(found).length) return;
    setDraft(next);
    if (saveSettings("brand", next)) flash();
  };

  return (
    <>
      <Card title="基础资料" desc="馆所对外展示的核心信息">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="馆所名称" error={errors.name}><input value={draft.name} onChange={(e) => set("name")(e.target.value)} className={inp(errors.name)} /></Field>
          <Field label="联系电话" error={errors.phone}><input value={draft.phone} onChange={(e) => set("phone")(e.target.value)} className={inp(errors.phone)} /></Field>
          <Field label="馆所地址" className="sm:col-span-2" error={errors.address}>
            <input value={draft.address} onChange={(e) => set("address")(e.target.value)} className={inp(errors.address)} />
          </Field>
          <Field label="品牌简介" className="sm:col-span-2">
            <textarea value={draft.intro} onChange={(e) => set("intro")(e.target.value)} rows={2} className={inp() + " h-auto py-2 resize-none"} />
          </Field>
        </div>
        <SaveRow dirty={dirty} saved={saved} onSave={save} onReset={() => { setDraft(settings.brand); setErrors({}); }} />
      </Card>

      <PhotoCard section="photos" title="照片资料" desc="品牌图片将在小程序馆所主页展示，建议上传 16:9 横版图，最多 8 张" />
    </>
  );
}

/** A photo wall: upload, delete and move pictures, then 保存 keeps the new set and order. */
function PhotoCard({ section, title, desc }: { section: "photos" | "banners"; title: string; desc: string }) {
  const { settings, saveSettings } = useStore();
  const [draft, setDraft] = useState<Photo[]>(settings[section]);
  const [saved, flash] = useSavedFlash();
  const input = useRef<HTMLInputElement>(null);
  const limit = PHOTO_LIMIT[section];
  const dirty = draft.map((photo) => photo.id).join() !== settings[section].map((photo) => photo.id).join();
  const move = (index: number, by: number) => setDraft((prev) => {
    const next = [...prev];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    return next;
  });
  const upload = (files: FileList | null) => {
    const room = limit - draft.length;
    const added = Array.from(files ?? []).filter((file) => file.type.startsWith("image/")).slice(0, room).map((file, index): Photo => ({
      id: `${section}-${crypto.randomUUID().slice(0, 8)}`, tone: PHOTO_TONES[(draft.length + index) % PHOTO_TONES.length], src: URL.createObjectURL(file), name: file.name,
    }));
    if (added.length) setDraft((prev) => [...prev, ...added]);
  };
  const save = () => { if (saveSettings(section, draft)) flash(); };

  return (
    <Card title={title} desc={desc}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {draft.map((photo, index) => (
          <div key={photo.id} className={`relative rounded-lg overflow-hidden bg-gradient-to-br ${photo.tone} aspect-video group`}>
            {photo.src
              ? <img src={photo.src} alt={photo.name ?? `第 ${index + 1} 张`} className="absolute inset-0 size-full object-cover" />
              : <span className="absolute bottom-1.5 left-2 text-xs text-stone-600/80">{photo.name ?? "示例图"}</span>}
            <span className="absolute left-1.5 top-1.5 rounded bg-white/90 px-1.5 text-[11px] text-stone-600">{index + 1}</span>
            <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 transition-opacity">
              <button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`第 ${index + 1} 张左移`} className="w-6 h-6 rounded bg-white/90 flex items-center justify-center text-stone-600 hover:bg-white disabled:opacity-40">
                <ChevronLeft className="w-3 h-3" />
              </button>
              <button type="button" disabled={index === draft.length - 1} onClick={() => move(index, 1)} aria-label={`第 ${index + 1} 张右移`} className="w-6 h-6 rounded bg-white/90 flex items-center justify-center text-stone-600 hover:bg-white disabled:opacity-40">
                <ChevronRight className="w-3 h-3" />
              </button>
              <button type="button" onClick={() => setDraft((prev) => prev.filter((item) => item.id !== photo.id))} aria-label={`删除第 ${index + 1} 张`} className="w-6 h-6 rounded bg-white/90 flex items-center justify-center text-rose-500 hover:bg-white">
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        ))}
        {draft.length < limit ? (
          <button type="button" onClick={() => input.current?.click()} className="rounded-lg border-2 border-dashed border-stone-200 hover:border-emerald-400 hover:bg-emerald-50 aspect-video flex flex-col items-center justify-center gap-1.5 text-stone-400 hover:text-emerald-600 transition-colors">
            <Upload className="w-4 h-4" />
            <span className="text-xs">上传图片</span>
          </button>
        ) : (
          <div className="rounded-lg border border-stone-200 bg-stone-50 aspect-video flex items-center justify-center px-2 text-center text-xs text-stone-500">已达上限 {limit} 张</div>
        )}
        <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
      </div>
      <SaveRow dirty={dirty} saved={saved} onSave={save} onReset={() => setDraft(settings[section])} />
    </Card>
  );
}

/* ─────────────────────────────────────
   Rules: numbers kept as text while typed, checked on 保存
───────────────────────────────────── */
type NumberField<T> = { key: keyof T & string; label: string; unit: string; desc: string; min: number; max: number; hint?: string; disabled?: boolean };

function useNumberDraft<T extends Record<string, unknown>>(saved: T, fields: NumberField<T>[]) {
  const toText = (source: T) => Object.fromEntries(fields.map((field) => [field.key, String(source[field.key])])) as Record<string, string>;
  const [text, setText] = useState(() => toText(saved));
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const dirty = fields.some((field) => text[field.key].trim() !== String(saved[field.key]));
  const set = (key: string, value: string) => { setText((prev) => ({ ...prev, [key]: value })); setErrors((prev) => ({ ...prev, [key]: undefined })); };
  /** The numbers, or undefined (with the errors shown) when one isn't valid. */
  const parse = () => {
    const found = Object.fromEntries(fields.map((field) => [field.key, wholeNumberError(text[field.key], field.min, field.max)]));
    setErrors(found);
    if (Object.values(found).some(Boolean)) return undefined;
    const numbers = Object.fromEntries(fields.map((field) => [field.key, Number(text[field.key].trim())]));
    setText(Object.fromEntries(fields.map((field) => [field.key, String(numbers[field.key])])));
    return numbers;
  };
  return { text, errors, dirty, set, parse, reset: () => { setText(toText(saved)); setErrors({}); } };
}

function NumberRows<T>({ fields, text, errors, set }: { fields: NumberField<T>[]; text: Record<string, string>; errors: Record<string, string | undefined>; set: (key: string, value: string) => void }) {
  return (
    <>
      {fields.map((field, index) => (
        <div key={field.key}>
          {index > 0 && <div className="border-t border-stone-100 mb-5" />}
          <NumericRule label={field.label} unit={field.unit} hint={field.hint} desc={field.desc} value={text[field.key]} error={errors[field.key]} disabled={field.disabled} onChange={(value) => set(field.key, value)} />
        </div>
      ))}
    </>
  );
}

/* ─────────────────────────────────────
   2. 预约规则
───────────────────────────────────── */
const BOOKING_NUMBERS: NumberField<{ cancelWindowHours: number; bookingCutoffMinutes: number }>[] = [
  { key: "cancelWindowHours", label: "取消窗口", unit: "小时", min: 0, max: 72, desc: "开课前多少小时内取消预约，记为迟取消（违约），冻结的次数照常退回。设为 0 则不记录。" },
  { key: "bookingCutoffMinutes", label: "预约截止时间", unit: "分钟", min: 0, max: 240, desc: "开课前多少分钟起，会员不能再自行预约；管理员代约时会看到提醒，仍可预约。设为 0 则不限制。" },
];

function BookingSection() {
  const { settings, saveSettings } = useStore();
  const form = useNumberDraft(settings.booking, BOOKING_NUMBERS);
  const [saved, flash] = useSavedFlash();
  const save = () => { const numbers = form.parse(); if (numbers && saveSettings("booking", numbers as typeof settings.booking)) flash(); };
  return (
    <Card title="预约规则" desc="控制会员预约与取消的时间限制">
      <div className="space-y-5"><NumberRows fields={BOOKING_NUMBERS} {...form} /></div>
      <SaveRow dirty={form.dirty} saved={saved} onSave={save} onReset={form.reset} />
    </Card>
  );
}

function NumericRule({ label, unit, hint, desc, value, error, disabled, onChange }: { label: string; unit: string; hint?: string; desc: string; value: string; error?: string; disabled?: boolean; onChange: (value: string) => void }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
      <div className="min-w-0 flex-1 basis-56">
        <div className="text-sm text-stone-900">{label}</div>
        <div className="text-xs text-stone-500 mt-0.5">{desc}</div>
      </div>
      <div className="shrink-0">
        <div className="flex items-center gap-1.5 text-xs text-stone-500">
          {hint && <span>{hint}</span>}
          <input
            type="number"
            inputMode="numeric"
            aria-label={label}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            min={0}
            disabled={disabled}
            className={`w-20 h-9 px-3 rounded-lg border bg-white text-sm disabled:cursor-not-allowed disabled:bg-stone-50 disabled:text-stone-400 text-right focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 ${error ? "border-rose-400" : "border-stone-200"}`}
          />
          <span className="whitespace-nowrap">{unit}</span>
        </div>
        {error && <div className="mt-1 text-right text-xs text-rose-600">{error}</div>}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────
   3. 套餐规则
───────────────────────────────────── */
function PackageSection() {
  const { settings, saveSettings, packages } = useStore();
  const navigate = useNavigate();
  const [deduct, setDeduct] = useState<PackageRules["privateDeduct"]>(settings.package.privateDeduct);
  const [saved, flash] = useSavedFlash();
  const save = () => { if (saveSettings("package", { privateDeduct: deduct })) flash(); };
  const passes = packages.filter((item) => item.type === "pass" && item.status === "上架中");
  return (
    <Card title="套餐规则" desc="适用于私教课包与 Pass / 月卡的预约扣费规则">
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="min-w-0 flex-1 basis-56">
            <div className="text-sm text-stone-900">私教课包扣课时机</div>
            <div className="text-xs text-stone-500 mt-0.5">两种方式都在预约时冻结 1 次、取消时退回。签到后扣：缺席退回次数；预约即扣：缺席也扣次，并确认消课收入。只影响之后标记的缺席。</div>
          </div>
          <SelectMenu value={deduct} onValueChange={(value) => setDeduct(value as PackageRules["privateDeduct"])} aria-label="私教课包扣课时机" className="h-9 shrink-0">
            <option value="签到后扣">签到后扣</option>
            <option value="预约即扣">预约即扣</option>
          </SelectMenu>
        </div>
        <div className="border-t border-stone-100" />
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="min-w-0 flex-1 basis-56">
            <div className="text-sm text-stone-900">Pass / 月卡每日预约上限</div>
            <div className="text-xs text-stone-500 mt-0.5">每张卡各自设定，在套餐管理中修改；超过当天上限时，从会员的课时包扣次。</div>
            <ul className="mt-2 flex flex-wrap gap-2 text-xs">
              {passes.map((pass) => <li key={pass.id} className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-700">{pass.name}：每天最多 {pass.dailyLimit ?? 1} 节</li>)}
              {!passes.length && <li className="text-stone-400">暂无上架的 Pass / 月卡</li>}
            </ul>
          </div>
          <button type="button" onClick={() => navigate("/packages")} className="h-8 shrink-0 px-3 rounded-lg border border-stone-200 hover:bg-stone-50 text-sm text-stone-700 flex items-center gap-1.5">
            去套餐管理 <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <SaveRow dirty={deduct !== settings.package.privateDeduct} saved={saved} onSave={save} onReset={() => setDeduct(settings.package.privateDeduct)} />
    </Card>
  );
}

/* ─────────────────────────────────────
   4. 积分规则
───────────────────────────────────── */
const POINTS_NUMBERS: NumberField<{ purchaseRate: number; referralPoints: number; redeemRate: number }>[] = [
  { key: "purchaseRate", label: "购卡积分比例", hint: "消费每 ¥1 积", unit: "分", min: 0, max: 100, desc: "之后新建的订单按实付金额折算积分（订单详情可见）；已有订单不变。" },
  { key: "referralPoints", label: "推荐积分", hint: "成功推荐每人积", unit: "分", min: 0, max: 10000, desc: "推荐功能暂未开放，此项暂不生效。", disabled: true },
  { key: "redeemRate", label: "积分抵扣比例", hint: "每", unit: "分抵 ¥1", min: 1, max: 10000, desc: "线下录入订单时，按此比例换算积分抵扣金额所需的积分。" },
];

function PointsSection() {
  const { settings, saveSettings } = useStore();
  const form = useNumberDraft(settings.points, POINTS_NUMBERS);
  const [saved, flash] = useSavedFlash();
  const save = () => { const numbers = form.parse(); if (numbers && saveSettings("points", numbers as typeof settings.points)) flash(); };
  return (
    <Card title="积分规则" desc="控制会员积分的获取与消耗比例">
      <div className="space-y-5"><NumberRows fields={POINTS_NUMBERS} {...form} /></div>
      <SaveRow dirty={form.dirty} saved={saved} onSave={save} onReset={form.reset} />
    </Card>
  );
}

/* ─────────────────────────────────────
   5. 首页内容
───────────────────────────────────── */
const INTERVAL_FIELD: NumberField<{ seconds: number }>[] = [
  { key: "seconds", label: "通知条滚动间隔", unit: "秒", min: 1, max: 30, desc: "相邻通知条目切换的时间间隔，与通知管理中的「切换间隔」是同一设置。" },
];

function HomepageSection() {
  const { bannerInterval, setBannerInterval } = useStore();
  const navigate = useNavigate();
  const form = useNumberDraft({ seconds: bannerInterval }, INTERVAL_FIELD);
  const [saved, flash] = useSavedFlash();
  const save = () => { const numbers = form.parse(); if (numbers && numbers.seconds !== bannerInterval) { setBannerInterval(numbers.seconds); flash(); } };
  return (
    <>
      <PhotoCard section="banners" title="首页轮播图" desc="在小程序首页展示的轮播图片，建议比例 16:9，最多 6 张" />

      <Card title="通知条配置" desc="小程序首页顶部滚动通知条的展示设置">
        <div className="space-y-5"><NumberRows fields={INTERVAL_FIELD} {...form} /></div>
        <div className="mt-5 pt-4 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm text-stone-900">通知内容管理</div>
            <div className="text-xs text-stone-500 mt-0.5">通知条文案在通知管理模块中维护</div>
          </div>
          <button type="button" onClick={() => navigate("/notifications")} className="h-8 px-3 rounded-lg border border-stone-200 hover:bg-stone-50 text-sm text-stone-700 flex items-center gap-1.5">
            前往通知管理 <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <SaveRow dirty={form.dirty} saved={saved} onSave={save} onReset={form.reset} />
      </Card>
    </>
  );
}

/* ─────────────────────────────────────
   6. 高级配置
───────────────────────────────────── */
function AdvancedSection() {
  const { settings, saveConfig, deleteConfig } = useStore();
  const configs = settings.configs;
  // A phone gets cards with the buttons always in view; one or the other is rendered, so each input exists once.
  const phone = useIsMobile();
  const [editing, setEditing] = useState<ConfigEntry | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [draft, setDraft] = useState({ key: "", value: "" });
  const [error, setError] = useState("");

  const saveEdit = () => {
    const problem = configError(configs, draft, editing?.key);
    if (problem) { setError(problem); return; }
    saveConfig(draft, editing?.key);
    cancel();
  };
  const startEdit = (c: ConfigEntry) => { setEditing(c); setAdding(false); setDeleting(null); setDraft({ key: c.key, value: c.value }); setError(""); };
  const startAdd  = () => { setAdding(true); setEditing(null); setDeleting(null); setDraft({ key: "", value: "" }); setError(""); };
  const cancel    = () => { setEditing(null); setAdding(false); setError(""); setDraft({ key: "", value: "" }); };
  const typed = (key: "key" | "value") => (e: React.ChangeEvent<HTMLInputElement>) => { setDraft((p) => ({ ...p, [key]: e.target.value })); setError(""); };
  const keyDown = (e: React.KeyboardEvent) => { if (e.key === "Enter") saveEdit(); if (e.key === "Escape") cancel(); };
  const errorRow = error && <div role="alert" className="px-5 py-1.5 border-b border-stone-100 bg-rose-50 text-xs text-rose-600">{error}</div>;
  const rowBtns = (
    <div className="flex gap-1">
      <button onClick={saveEdit} className="h-7 px-2 rounded bg-emerald-600 text-white text-xs hover:bg-emerald-700">保存</button>
      <button onClick={cancel} className="h-7 px-2 rounded border border-stone-200 text-xs hover:bg-stone-100">取消</button>
    </div>
  );

  return (
    <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-stone-100">
        <div>
          <div className="text-sm text-stone-900">高级配置</div>
          <div className="text-xs text-stone-500 mt-0.5">面向开发者与系统管理员的原始配置项，修改前请确认影响范围；每次新增、修改、删除都会记入审计日志</div>
        </div>
        <button onClick={startAdd} className="h-8 shrink-0 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs flex items-center gap-1.5">
          <Plus className="w-3.5 h-3.5" /> 新增配置
        </button>
      </div>

      {phone ? (
        <ul aria-label="高级配置" className="divide-y divide-stone-100">
          {adding && <li className="space-y-2 bg-emerald-50 px-5 py-3">
            <input autoFocus aria-label="配置项 Key" value={draft.key} onChange={typed("key")} onKeyDown={keyDown} placeholder="feature.new_key" className="h-9 w-full rounded border border-stone-300 px-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30" />
            <input aria-label="值" value={draft.value} onChange={typed("value")} onKeyDown={keyDown} placeholder="值" className="h-9 w-full rounded border border-stone-300 px-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30" />
            {error && <div role="alert" className="text-xs text-rose-600">{error}</div>}
            {rowBtns}
          </li>}
          {configs.map((c) => editing?.key === c.key ? (
            <li key={c.key} className="space-y-2 bg-amber-50 px-5 py-3">
              <div className="break-all font-mono text-xs text-stone-500">{c.key}</div>
              <input autoFocus aria-label={`${c.key} 的值`} value={draft.value} onChange={typed("value")} onKeyDown={keyDown} className="h-9 w-full rounded border border-stone-300 px-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30" />
              {error && <div role="alert" className="text-xs text-rose-600">{error}</div>}
              {rowBtns}
            </li>
          ) : deleting === c.key ? (
            <li key={c.key} className="space-y-2 bg-rose-50 px-5 py-3">
              <div className="text-xs text-rose-700">删除 <span className="break-all font-mono">{c.key}</span>？当前值 {c.value}</div>
              <div className="flex gap-1">
                <button onClick={() => { deleteConfig(c.key); setDeleting(null); }} className="h-8 px-3 rounded bg-rose-600 text-white text-xs hover:bg-rose-700">删除</button>
                <button onClick={() => setDeleting(null)} className="h-8 px-3 rounded border border-stone-200 bg-white text-xs hover:bg-stone-100">取消</button>
              </div>
            </li>
          ) : (
            <li key={c.key} className="px-5 py-3">
              <div className="break-all font-mono text-xs text-stone-700">{c.key}</div>
              <div className="mt-1 flex items-center justify-between gap-3 text-xs"><span className="min-w-0 break-all text-stone-900">{c.value}</span><span className="shrink-0 text-stone-400">更新于 {c.updatedAt}</span></div>
              <div className="mt-2 flex gap-2">
                <button onClick={() => startEdit(c)} aria-label={`修改 ${c.key}`} className="flex h-8 items-center gap-1 rounded border border-stone-200 px-3 text-xs text-stone-600"><Pencil className="w-3 h-3" /> 修改</button>
                <button onClick={() => { setDeleting(c.key); cancel(); }} aria-label={`删除 ${c.key}`} className="flex h-8 items-center gap-1 rounded border border-stone-200 px-3 text-xs text-rose-600"><Trash2 className="w-3 h-3" /> 删除</button>
              </div>
            </li>
          ))}
          {!configs.length && !adding && <li className="px-5 py-6 text-center text-xs text-stone-400">暂无配置项</li>}
        </ul>
      ) : (
      <div className="overflow-x-auto"><div className="min-w-[560px]">
      {/* 表头 */}
      <div className="grid grid-cols-[1fr_160px_100px_96px] px-5 py-2 bg-stone-50 border-b border-stone-100 text-xs text-stone-500">
        <div>配置项 Key</div>
        <div>值</div>
        <div>更新时间</div>
        <div />
      </div>

      {/* 新增行 */}
      {adding && (
        <>
          <div className="grid grid-cols-[1fr_160px_100px_96px] items-center px-5 py-2 border-b border-stone-100 bg-emerald-50">
            <input autoFocus aria-label="配置项 Key" value={draft.key} onChange={typed("key")} onKeyDown={keyDown} placeholder="feature.new_key" className="mr-3 h-7 px-2 rounded border border-stone-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/30" />
            <input aria-label="值" value={draft.value} onChange={typed("value")} onKeyDown={keyDown} placeholder="值" className="mr-3 h-7 px-2 rounded border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30" />
            <span className="text-xs text-stone-400">保存后记录</span>
            {rowBtns}
          </div>
          {errorRow}
        </>
      )}

      {configs.map((c) => (
        editing?.key === c.key ? (
          <div key={c.key}>
            <div className="grid grid-cols-[1fr_160px_100px_96px] items-center px-5 py-2 border-b border-stone-100 bg-amber-50">
              <span className="text-xs text-stone-500 font-mono mr-3 truncate">{c.key}</span>
              <input autoFocus aria-label={`${c.key} 的值`} value={draft.value} onChange={typed("value")} onKeyDown={keyDown} className="mr-3 h-7 px-2 rounded border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30" />
              <span className="text-xs text-stone-400">{c.updatedAt}</span>
              {rowBtns}
            </div>
            {errorRow}
          </div>
        ) : deleting === c.key ? (
          <div key={c.key} className="grid grid-cols-[1fr_160px_100px_96px] items-center px-5 py-2 border-b border-stone-100 bg-rose-50">
            <span className="text-xs text-rose-700 truncate pr-3">删除 <span className="font-mono">{c.key}</span>？</span>
            <span className="text-xs text-stone-500 truncate pr-3">当前值 {c.value}</span>
            <span />
            <div className="flex gap-1">
              <button onClick={() => { deleteConfig(c.key); setDeleting(null); }} className="h-7 px-2 rounded bg-rose-600 text-white text-xs hover:bg-rose-700">删除</button>
              <button onClick={() => setDeleting(null)} className="h-7 px-2 rounded border border-stone-200 bg-white text-xs hover:bg-stone-100">取消</button>
            </div>
          </div>
        ) : (
          <div key={c.key} className="grid grid-cols-[1fr_160px_100px_96px] items-center px-5 py-2.5 border-b border-stone-100 last:border-0 hover:bg-stone-50 group">
            <span className="text-xs text-stone-700 font-mono truncate pr-3">{c.key}</span>
            <span className="text-xs text-stone-500 truncate pr-3">{c.value}</span>
            <span className="text-xs text-stone-400">{c.updatedAt}</span>
            <div className="flex gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 transition-opacity">
              <button onClick={() => startEdit(c)} aria-label={`修改 ${c.key}`} className="w-7 h-7 rounded border border-stone-200 hover:bg-stone-100 flex items-center justify-center text-stone-500">
                <Pencil className="w-3 h-3" />
              </button>
              <button onClick={() => { setDeleting(c.key); cancel(); }} aria-label={`删除 ${c.key}`} className="w-7 h-7 rounded border border-stone-200 hover:bg-rose-50 hover:border-rose-200 flex items-center justify-center text-stone-400 hover:text-rose-500">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        )
      ))}
      {!configs.length && !adding && <div className="px-5 py-6 text-center text-xs text-stone-400">暂无配置项</div>}
      </div></div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────
   共用组件
───────────────────────────────────── */
function Card({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-stone-200 p-5 space-y-4">
      <div>
        <div className="text-sm text-stone-900">{title}</div>
        {desc && <div className="text-xs text-stone-500 mt-0.5">{desc}</div>}
      </div>
      {children}
    </div>
  );
}

function Field({ label, className, error, children }: { label: string; className?: string; error?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="text-xs text-stone-500">{label}</span>
      <div className="mt-1">{children}</div>
      {error && <div className="mt-1 text-xs text-rose-600">{error}</div>}
    </label>
  );
}

/** 保存 for one card: enabled once something is edited, with 撤销修改 to go back to what is saved. */
function SaveRow({ dirty, saved, onSave, onReset }: { dirty: boolean; saved: boolean; onSave: () => void; onReset: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-stone-100">
      {saved && !dirty && <span role="status" className="mr-auto flex basis-full items-center gap-1 text-sm text-emerald-700 sm:basis-auto"><Check className="w-4 h-4" /> 已保存，已记入审计日志</span>}
      {dirty && <span className="mr-auto basis-full text-xs text-amber-700 sm:basis-auto">有未保存的修改</span>}
      {dirty && <button type="button" onClick={onReset} className="h-8 px-3 rounded-lg border border-stone-200 hover:bg-stone-50 text-sm text-stone-600">撤销修改</button>}
      <button type="button" onClick={onSave} disabled={!dirty} className="h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm disabled:cursor-not-allowed disabled:opacity-50">
        保存
      </button>
    </div>
  );
}

function inp(error?: string) {
  return `w-full h-9 px-3 rounded-lg border bg-stone-50 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 ${error ? "border-rose-400" : "border-stone-200"}`;
}
