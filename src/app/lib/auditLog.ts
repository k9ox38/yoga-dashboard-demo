import type { Member, MemberActivity } from "../components/data";

/*
 * 审计日志 rows. What is done to a member (bookings, 签到, purchases, refunds, card changes, profile
 * edits, reminders) is already in that member's 操作记录, so those rows are made from it and the two
 * always agree. Changes to courses, 排课, coaches and packages are logged by the store as they happen.
 */

export type AuditAction = "创建" | "更新" | "删除" | "发布" | "归档" | "登录" | "导出" | "审核通过" | "审核拒绝";
export type AuditObject = "会员" | "卡包" | "教练" | "课程" | "排课" | "预约" | "套餐" | "订单" | "对账" | "通知" | "报表" | "系统配置";

export const AUDIT_ACTIONS: AuditAction[] = ["创建", "更新", "删除", "发布", "归档", "登录", "导出", "审核通过", "审核拒绝"];
export const AUDIT_OBJECTS: AuditObject[] = ["会员", "卡包", "教练", "课程", "排课", "预约", "套餐", "订单", "对账", "通知", "报表", "系统配置"];

export type AuditEntry = {
  id: string;
  actionType: AuditAction;
  operator: string;
  operatorRole: string;
  objectType: AuditObject;
  objectId: string;
  timestamp: string;
  description: string;
  /** Where it was done from, such as 订单管理 or 数据报表, or how it was paid. */
  via?: string;
  ip?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
};

export type Operator = { name: string; role: string };

/** How each kind of 操作记录 line is filed, by how it starts. More specific starts come first. */
const RULES: Array<[string, AuditAction, AuditObject]> = [
  ["首次签到", "更新", "卡包"], ["撤销首次签到", "更新", "卡包"], ["月卡起算日改为", "更新", "卡包"],
  ["预约课程", "创建", "预约"], ["代约课程", "创建", "预约"],
  ["签到", "更新", "预约"], ["补签到", "更新", "预约"], ["撤销签到", "更新", "预约"],
  ["取消预约", "更新", "预约"], ["课程时间调整", "更新", "预约"], ["标记缺席", "更新", "预约"], ["恢复预约", "更新", "预约"],
  ["办理", "创建", "订单"], ["续费", "创建", "订单"], ["退款", "审核通过", "订单"],
  ["创建订单", "创建", "订单"], ["关闭订单", "更新", "订单"], ["申请退款", "更新", "订单"], ["订单支付失败", "更新", "订单"],
  ["冻结卡包", "更新", "卡包"], ["解冻卡包", "更新", "卡包"], ["卡包延期", "更新", "卡包"], ["调整卡包次数", "更新", "卡包"],
  ["登记会员资料", "创建", "会员"], ["编辑会员资料", "更新", "会员"],
  ["发送", "发布", "通知"],
];

/** How an 操作记录 line is filed in 审计日志; undefined for a line no rule knows. */
export function classifyActivity(description: string): [AuditAction, AuditObject] | undefined {
  const rule = RULES.find(([start]) => description.startsWith(start));
  return rule ? [rule[1], rule[2]] : undefined;
}

const ORDER_NO = /ORD-\d{8}-\d{4}/;

/** An 操作记录 line as a 审计日志 row: done by the signed-in admin, the member themselves, or the system. */
export function auditFromActivity(member: Pick<Member, "id" | "name">, activity: MemberActivity, admin: Operator): AuditEntry {
  const [actionType, objectType] = classifyActivity(activity.description) ?? ["更新", "会员"];
  const [who, via] = activity.actor.split(" · ");
  const operator = who === "学员自行操作" ? { operator: member.name, operatorRole: "学员" }
    : who === "系统" ? { operator: "系统", operatorRole: "自动" }
    : { operator: admin.name, operatorRole: admin.role };
  return {
    id: activity.id,
    actionType,
    objectType,
    objectId: activity.ref ?? activity.description.match(ORDER_NO)?.[0] ?? member.id,
    timestamp: activity.time,
    description: `${member.name} · ${activity.description}`,
    ...operator,
    ...(via ? { via } : {}),
    ...(activity.before ? { before: activity.before } : {}),
    ...(activity.after ? { after: activity.after } : {}),
  };
}

/** The fields an edit changed, before and after; undefined when it changed none of `fields`. */
export function changedFields<T extends object>(before: T, after: Partial<T>, fields: Partial<Record<keyof T, string>>): { before: Record<string, unknown>; after: Record<string, unknown> } | undefined {
  const keys = (Object.keys(fields) as Array<keyof T>).filter((key) => key in after && after[key] !== before[key]);
  if (!keys.length) return undefined;
  const pick = (source: Partial<T>) => Object.fromEntries(keys.map((key) => [fields[key]!, source[key]]));
  return { before: pick(before), after: pick(after) };
}

/** How a successful sign-in reads in 审计日志. */
export const SIGN_IN = "管理员登录系统";

/** The latest successful sign-ins, newest first: what 管理员资料's 最近登录 lists. */
export function recentSignIns(entries: AuditEntry[], count = 5): AuditEntry[] {
  return entries.filter((entry) => entry.actionType === "登录" && entry.description === SIGN_IN).sort(byNewest).slice(0, count);
}

/** Newest first; rows dated by day only go after that day's timed rows. */
export const byNewest = (a: Pick<AuditEntry, "timestamp">, b: Pick<AuditEntry, "timestamp">) => b.timestamp.localeCompare(a.timestamp);
