/**
 * 系统设置 and 个人资料: what they hold, how a change reads in 审计日志, and what a save checks.
 * The store keeps the saved values; the pages edit a draft and save it here.
 */

export type BrandInfo = { name: string; phone: string; address: string; intro: string };
/** A picture on 照片资料 or 首页轮播图: an uploaded file (`src`), or a sample shown as a colour block. */
export type Photo = { id: string; tone: string; src?: string; name?: string };
export type BookingRules = { cancelWindowHours: number; bookingCutoffMinutes: number };
export type PackageRules = { privateDeduct: "预约即扣" | "签到后扣"; passDailyLimit: number };
export type PointsRules = { purchaseRate: number; referralPoints: number; redeemRate: number };
export type ConfigEntry = { key: string; value: string; updatedAt: string };

export type StudioSettings = {
  brand: BrandInfo;
  photos: Photo[];
  banners: Photo[];
  booking: BookingRules;
  package: PackageRules;
  points: PointsRules;
  configs: ConfigEntry[];
};
/** The parts of 设置 that are saved with one 保存 button each (高级配置 saves row by row). */
export type SettingsSection = Exclude<keyof StudioSettings, "configs">;

export const PHOTO_TONES = ["from-emerald-200 to-teal-300", "from-teal-200 to-cyan-300", "from-stone-200 to-stone-300", "from-amber-100 to-orange-200", "from-sky-200 to-indigo-200"];
export const PHOTO_LIMIT: Record<"photos" | "banners", number> = { photos: 8, banners: 6 };

export const DEFAULT_SETTINGS: StudioSettings = {
  brand: {
    name: "瑜伽管理演示",
    phone: "+86 21 5588 0099",
    address: "上海市徐汇区安福路 200 号",
    intro: "本馆致力于提供专业、安全、温暖的练习空间，服务都市练习者。",
  },
  photos: ["A", "B", "C"].map((letter, index) => ({ id: `photo-${index + 1}`, tone: PHOTO_TONES[index], name: `示例图 ${letter}` })),
  banners: ["A", "B", "C"].map((letter, index) => ({ id: `banner-${index + 1}`, tone: PHOTO_TONES[index], name: `示例图 ${letter}` })),
  booking: { cancelWindowHours: 4, bookingCutoffMinutes: 30 },
  package: { privateDeduct: "预约即扣", passDailyLimit: 2 },
  points: { purchaseRate: 10, referralPoints: 200, redeemRate: 100 },
  configs: [
    { key: "feature.auto_confirm_booking", value: "false", updatedAt: "2026-06-01" },
    { key: "session.reminder_lead_minutes", value: "30", updatedAt: "2026-05-20" },
    { key: "booking.max_future_days", value: "14", updatedAt: "2026-04-15" },
    { key: "member.deactivate_after_days", value: "90", updatedAt: "2026-03-08" },
  ],
};

export type AdminPrefs = { newBooking: boolean; cancelBooking: boolean; dailyReport: boolean; weeklyEmail: boolean; language: string; timezone: string };
export type AdminProfile = { name: string; nickname: string; email: string; phone: string; bio: string; role: string; staffNo: string; prefs: AdminPrefs };

export const DEFAULT_ADMIN: AdminProfile = {
  name: "林梅",
  nickname: "Linda",
  email: "admin@example.com",
  phone: "138****0099",
  bio: "瑜伽行业从业 12 年，持 RYT500 认证，擅长哈他与阴瑜伽。",
  role: "超级管理员",
  staffNo: "YS-A001",
  prefs: { newBooking: true, cancelBooking: true, dailyReport: false, weeklyEmail: true, language: "简体中文", timezone: "Asia/Shanghai (UTC+8)" },
};

/* ─── How a change reads ─────────────────────────── */

type FieldSpec<T> = { [K in keyof T]?: { label: string; unit?: string; long?: boolean; show?: (value: T[K]) => string } };
const onOff = (value: boolean) => (value ? "开" : "关");

export const BRAND_FIELDS: FieldSpec<BrandInfo> = { name: { label: "馆所名称" }, phone: { label: "联系电话" }, address: { label: "馆所地址", long: true }, intro: { label: "品牌简介", long: true } };
export const BOOKING_FIELDS: FieldSpec<BookingRules> = { cancelWindowHours: { label: "取消窗口", unit: "小时" }, bookingCutoffMinutes: { label: "预约截止时间", unit: "分钟" } };
export const PACKAGE_FIELDS: FieldSpec<PackageRules> = { privateDeduct: { label: "私教课包扣课时机" }, passDailyLimit: { label: "Pass / 月卡每日预约上限", unit: "节" } };
export const POINTS_FIELDS: FieldSpec<PointsRules> = { purchaseRate: { label: "购卡积分比例", unit: "分 / ¥1" }, referralPoints: { label: "推荐积分", unit: "分" }, redeemRate: { label: "积分抵扣比例", unit: "分抵 ¥1" } };
export const PROFILE_FIELDS: FieldSpec<AdminProfile> = { nickname: { label: "昵称" }, email: { label: "邮箱" }, phone: { label: "手机号" }, bio: { label: "个人简介", long: true } };
export const PREF_FIELDS: FieldSpec<AdminPrefs> = {
  newBooking: { label: "新预约通知", show: onOff }, cancelBooking: { label: "取消预约通知", show: onOff },
  dailyReport: { label: "日报推送", show: onOff }, weeklyEmail: { label: "周报邮件", show: onOff },
  language: { label: "界面语言" }, timezone: { label: "时区" },
};

export type Change = { text: string; before: Record<string, unknown>; after: Record<string, unknown> };

/** What an edit changed, as one 审计日志 line ("取消窗口 4 → 6 小时") with the old and new values; undefined when nothing changed. Long texts are only named. */
export function describeChanges<T extends object>(before: T, after: T, spec: FieldSpec<T>): Change | undefined {
  const keys = (Object.keys(spec) as Array<keyof T>).filter((key) => after[key] !== before[key]);
  if (!keys.length) return undefined;
  const show = (key: keyof T, value: T[keyof T]) => (spec[key]!.show ? spec[key]!.show!(value as never) : String(value));
  const text = keys.map((key) => {
    const field = spec[key]!;
    return field.long ? `${field.label}已修改` : `${field.label} ${show(key, before[key])} → ${show(key, after[key])}${field.unit ? ` ${field.unit}` : ""}`;
  }).join("，");
  const pick = (source: T) => Object.fromEntries(keys.map((key) => [spec[key]!.label, source[key]]));
  return { text, before: pick(before), after: pick(after) };
}

/** What a photo wall's save did: pictures uploaded, deleted, and whether the kept ones were reordered. */
export function photoChanges(before: Photo[], after: Photo[]): Change | undefined {
  const was = new Set(before.map((photo) => photo.id));
  const now = new Set(after.map((photo) => photo.id));
  const added = after.filter((photo) => !was.has(photo.id)).length;
  const removed = before.filter((photo) => !now.has(photo.id)).length;
  const reordered = before.filter((photo) => now.has(photo.id)).map((photo) => photo.id).join() !== after.filter((photo) => was.has(photo.id)).map((photo) => photo.id).join();
  const parts = [added ? `上传 ${added} 张` : "", removed ? `删除 ${removed} 张` : "", reordered ? "调整排序" : ""].filter(Boolean);
  if (!parts.length) return undefined;
  return { text: `${parts.join("、")}，现共 ${after.length} 张`, before: { 张数: before.length }, after: { 张数: after.length } };
}

/* ─── What a save checks ─────────────────────────── */

/** A whole number from min to max, typed as text; the error to show, or undefined when it is fine. */
export function wholeNumberError(raw: string, min: number, max: number): string | undefined {
  if (!/^\d+$/.test(raw.trim())) return "请输入整数";
  const value = Number(raw);
  return value < min || value > max ? `请输入 ${min}–${max} 之间的整数` : undefined;
}

export function brandErrors(brand: BrandInfo): Partial<Record<keyof BrandInfo, string>> {
  const errors: Partial<Record<keyof BrandInfo, string>> = {};
  if (!brand.name.trim()) errors.name = "请填写馆所名称";
  else if (brand.name.trim().length > 20) errors.name = "馆所名称最多 20 个字";
  if (!/^\+?[\d\s-]{7,20}$/.test(brand.phone.trim())) errors.phone = "请填写有效的联系电话";
  if (!brand.address.trim()) errors.address = "请填写馆所地址";
  return errors;
}

const MASKED_PHONE = /^1\d{2}\*{4}\d{4}$/;
/** 138****0099: how a phone number is shown and kept. */
export const maskPhone = (phone: string) => (/^1\d{10}$/.test(phone) ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : phone);

export function profileErrors(profile: AdminProfile): Partial<Record<"nickname" | "email" | "phone", string>> {
  const errors: Partial<Record<"nickname" | "email" | "phone", string>> = {};
  if (profile.nickname.trim().length > 20) errors.nickname = "昵称最多 20 个字";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) errors.email = "请填写有效的邮箱";
  if (!/^1\d{10}$/.test(profile.phone.trim()) && !MASKED_PHONE.test(profile.phone.trim())) errors.phone = "请填写 11 位手机号";
  return errors;
}

export const CONFIG_KEY = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;
/** Why a 高级配置 row can't be saved, or undefined. `editing` is the key of the row being edited. */
export function configError(configs: ConfigEntry[], draft: { key: string; value: string }, editing?: string): string | undefined {
  const key = draft.key.trim();
  if (!editing) {
    if (!key) return "请填写配置项 Key";
    if (!CONFIG_KEY.test(key)) return "Key 由小写字母、数字、下划线组成，用点分段，如 feature.new_key";
    if (configs.some((entry) => entry.key === key)) return "已有同名配置项";
  }
  if (!draft.value.trim()) return "请填写值";
  return undefined;
}
