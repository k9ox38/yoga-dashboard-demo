/**
 * The rules saved in 设置, as the rest of the app applies them:
 * - 取消窗口: a cancel inside it is a 迟取消, recorded as 违约; the 次 still goes back.
 * - 预约截止时间: past it staff see a warning, and may still book.
 * - 私教扣课时机: under 预约即扣 a no-show on a 私教 booking keeps its 次 used, and that counts as 消课.
 * - 积分规则: new orders earn 购卡积分比例 points per ¥1; 积分抵扣 takes 积分抵扣比例 points per ¥1.
 * The daily limit of a 月卡 / 季卡 is each pass's own (套餐管理), not a 设置 value.
 */
import type { Reservation } from "../components/data";
import type { PackageRules } from "./settings";

/** Minutes from `now` ("YYYY-MM-DD HH:mm[:ss]") until a class starts; negative once it has. */
export function minutesUntil(date: string, time: string, now: string): number {
  return (new Date(`${date}T${time}:00`).getTime() - new Date(now.slice(0, 19).replace(" ", "T")).getTime()) / 60000;
}

/** "45 分钟", "2 小时", "2 小时 10 分钟". */
export function leadText(minutes: number): string {
  const whole = Math.max(1, Math.floor(minutes));
  if (whole < 60) return `${whole} 分钟`;
  const rest = whole % 60;
  return `${Math.floor(whole / 60)} 小时${rest ? ` ${rest} 分钟` : ""}`;
}

/**
 * 取消窗口: how close to its start a booking is being cancelled ("开课前 2 小时", or "已开课"), when
 * that is inside the window; undefined for an ordinary cancel, or with the window set to 0.
 */
export function lateCancel(booking: Pick<Reservation, "date" | "time" | "status">, now: string, windowHours: number): string | undefined {
  if (windowHours <= 0 || booking.status !== "已确认") return undefined;
  const minutes = minutesUntil(booking.date, booking.time, now);
  if (minutes >= windowHours * 60) return undefined;
  return minutes <= 0 ? "已开课" : `开课前 ${leadText(minutes)}`;
}

/** 预约截止时间: the class hasn't started, but members can no longer book it. */
export function pastCutoff(session: { date: string; start: string }, now: string, cutoffMinutes: number): boolean {
  if (cutoffMinutes <= 0) return false;
  const minutes = minutesUntil(session.date, session.start, now);
  return minutes > 0 && minutes < cutoffMinutes;
}

/** The warning staff see when booking past the cutoff. */
export const cutoffWarning = (cutoffMinutes: number) =>
  `已过预约截止时间（开课前 ${cutoffMinutes} 分钟），会员已不能自行预约；仍可代为预约，操作记录会注明。`;

/** 私教扣课时机: under 预约即扣 a no-show on a 私教 booking paid by 扣次 keeps its 次 used. */
export const chargesNoShow = (rule: PackageRules["privateDeduct"], booking: Pick<Reservation, "benefit">, format?: string) =>
  rule === "预约即扣" && booking.benefit === "扣次 1 次" && format === "私教";

/** What a 私教 pack's sessions do, as members and staff are told. */
export const privateChargeText = (rule: PackageRules["privateDeduct"]) => rule === "预约即扣"
  ? "预约时冻结 1 次；签到或缺席都扣次，取消退回"
  : "预约时冻结 1 次，完成上课后扣次；取消或缺席不扣次";

/** 购卡积分比例: points an order earns on what was paid. */
export const pointsEarned = (paid: number, perYuan: number) => Math.max(0, Math.floor(paid * perYuan));
/** 积分抵扣比例: points a 积分抵扣 of `yuan` takes. */
export const pointsForDeduction = (yuan: number, pointsPerYuan: number) => Math.max(0, Math.round(yuan * pointsPerYuan));

/** A member's 违约: bookings cancelled inside 取消窗口 (迟取消) and bookings marked 缺席 (未到). */
export function memberViolations(memberId: string, reservations: Pick<Reservation, "memberId" | "status" | "lateCancel">[]) {
  const own = reservations.filter((booking) => booking.memberId === memberId);
  const lateCancels = own.filter((booking) => booking.status === "已取消" && booking.lateCancel).length;
  const noShows = own.filter((booking) => booking.status === "未到").length;
  return { lateCancels, noShows, total: lateCancels + noShows };
}

/** "迟取消 1 · 缺席 2", or "" with none. */
export const violationText = (counts: { lateCancels: number; noShows: number }) =>
  [counts.lateCancels ? `迟取消 ${counts.lateCancels}` : "", counts.noShows ? `缺席 ${counts.noShows}` : ""].filter(Boolean).join(" · ");
