import { TrendingUp, Users, CalendarCheck, DollarSign, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { useNavigate } from "react-router";
import { useMemo } from "react";
import { BarChart, Bar, Cell, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { bookingsAhead, checkInProgress, classStatus } from "../lib/liveClasses";
import { LiveBadge } from "./reports/ReportUi";
import { useStore } from "../store-context";
import { localDate, localDateTime } from "../lib/dates";
import { difficultyLabel } from "../lib/difficulty";
import { createSampleModel, ledgerStart } from "../lib/reportSamples";
import { monthRanges } from "../lib/reportPeriods";
import { AT_RISK_DAYS, atRiskMembers, holdsGroupCard, holdsPrivateCard, membersWithValidCards, recentlyActiveMembers } from "../lib/reportMetrics";
import { openGroupPacks } from "../lib/memberCards";


function StatCard({ label, value, delta, up = true, icon: Icon, accent, period = "较上周" }: { label: string; value: string; delta?: string; up?: boolean; icon: React.ComponentType<{ className?: string }>; accent: string; period?: string }) {
  return (
    <div className="min-w-0 bg-white rounded-xl border border-stone-200 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        {/* break-keep: a label wraps only at its spaces (or a zero-width space), never mid-word. */}
        <span className="min-w-0 break-keep text-sm text-stone-500">{label}</span>
        <div className={`size-8 shrink-0 rounded-lg flex items-center justify-center sm:size-9 ${accent}`}>
          <Icon className="w-4 h-4 text-white" />
        </div>
      </div>
      <div className="mt-3 text-stone-900 text-2xl">{value}</div>
      {delta ? (
        <div className={`mt-1 flex items-center gap-1 text-xs ${up ? "text-emerald-600" : "text-rose-600"}`}>
          {up ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
          {delta} {period}
        </div>
      ) : (
        <div className="mt-1 text-xs text-stone-500">{period}</div>
      )}
    </div>
  );
}

export function Dashboard() {
  const { sessions, templates, members, reservations, packages, orders } = useStore();
  const navigate = useNavigate();
  const tplById = (id: string) => templates.find((t) => t.id === id);
  const todayKey = localDate();
  const todays = sessions
    .filter((session) => session.date === todayKey && session.isVisible)
    .sort((a, b) => a.start.localeCompare(b.start));
  const todayReservations = reservations.filter((reservation) => reservation.date === todayKey && reservation.status !== "已取消");
  // Today and the next six days from 预约管理: today's bar is the 今日预约 above.
  const ahead = useMemo(() => bookingsAhead(reservations, todayKey), [reservations, todayKey]);
  const aheadTotal = ahead.reduce((sum, day) => sum + day.bookings, 0);
  const activeMembers = membersWithValidCards(members, packages, todayKey);
  const recentlyActive = recentlyActiveMembers(members, todayKey);
  const atRisk = atRiskMembers(members, packages, todayKey);
  // 现金收入 by month, from the same model as 数据报表: 订单管理 from the order ledger's start, the
  // sample before it (marked 示例), so the two pages always show the same amounts.
  const ledgerFrom = ledgerStart(todayKey);
  const monthlyRevenue = useMemo(() => {
    const model = createSampleModel({ templates, sessions, packages, today: todayKey, orders, ledgerFrom });
    return monthRanges(6, todayKey).map((month) => ({ month: month.label, revenue: model.figures(month).cash, sample: month.start < ledgerFrom }));
  }, [templates, sessions, packages, todayKey, orders, ledgerFrom]);
  const monthRevenue = monthlyRevenue[monthlyRevenue.length - 1]?.revenue ?? 0;
  const firstLedgerMonth = Number(ledgerFrom.slice(5, 7));
  const expiringMembers = members.flatMap((member) => {
    const items: Array<{ name: string; type: string; category: "小班课" | "私教"; expires: string; days: number; remaining?: number }> = [];
    if (member.expiry) {
      const days = Math.ceil((new Date(`${member.expiry}T12:00:00`).getTime() - new Date(`${todayKey}T12:00:00`).getTime()) / 86400000);
      if (days >= 0 && days <= 14) items.push({ name: member.name, type: "月卡", category: "小班课", expires: member.expiry, days });
    }
    if (member.privateRemaining > 0 && member.privateRemaining <= 2) items.push({ name: member.name, type: "私教课时包", category: "私教", expires: "", days: 0, remaining: member.privateRemaining });
    for (const pack of openGroupPacks(member, packages, todayKey)) {
      if (pack.left <= 2) items.push({ name: member.name, type: pack.product.name, category: "小班课", expires: "", days: 0, remaining: pack.left });
    }
    return items;
  });
  return (
    <div className="space-y-4 p-4 sm:space-y-6 sm:p-6 lg:p-8">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="今日预约" value={String(todayReservations.length)} icon={CalendarCheck} accent="bg-emerald-500" period={`今日 ${todays.length} 节课`} />
        <div className="bg-white rounded-xl border border-stone-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-stone-500">持卡会员</span>
            <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-teal-500">
              <Users className="w-4 h-4 text-white" />
            </div>
          </div>
          <div className="mt-3 text-stone-900 text-2xl">{activeMembers.length}</div>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-stone-400">
            <span>小班课 <span className="text-stone-600">{members.filter((member) => holdsGroupCard(member, packages, todayKey)).length}</span></span>
            <span className="text-stone-200">·</span>
            <span>私教 <span className="text-stone-600">{members.filter(holdsPrivateCard).length}</span></span>
          </div>
        </div>
        <StatCard label={`近 ${AT_RISK_DAYS} 天\u200B到访会员`} value={String(recentlyActive.length)} icon={TrendingUp} accent="bg-lime-500" period={`共 ${members.length} 位 · ${atRisk.length} 人超 ${AT_RISK_DAYS} 天未到访`} />
        <StatCard label="本月营收" value={`¥${monthRevenue.toLocaleString()}`} icon={DollarSign} accent="bg-amber-500" period="已收款 − 退款 · 本月至今" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2 bg-white rounded-xl border border-stone-200 p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-stone-900">未来 7 天预约 <LiveBadge /></div>
              <div className="text-xs text-stone-500">取自预约管理 · 共 {aheadTotal} 人次 · 今天已签到 {ahead[0]?.signedIn ?? 0}/{ahead[0]?.bookings ?? 0}</div>
            </div>
            <div className="flex shrink-0 items-center gap-3 whitespace-nowrap text-xs text-stone-600">
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500" /> 预约</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-teal-700" /> 签到</span>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ahead} barGap={2}>
                <CartesianGrid key="grid" strokeDasharray="3 3" stroke="#f1f5f4" vertical={false} />
                <XAxis key="x" dataKey="label" stroke="#94a3a0" fontSize={12} tickLine={false} />
                <YAxis key="y" stroke="#94a3a0" fontSize={12} allowDecimals={false} width={28} />
                <Tooltip key="tip" cursor={{ fill: "#f5f5f4" }} contentStyle={{ borderRadius: 8, border: "1px solid #e7e5e4" }}
                  labelFormatter={(_, items) => { const day = items?.[0]?.payload as { date?: string; label?: string } | undefined; return day?.date ? `${day.date.slice(5)}${day.label === "今天" ? "（今天）" : ` ${day.label}`}` : ""; }} />
                <Bar key="bookings" dataKey="bookings" name="预约" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar key="signedIn" dataKey="signedIn" name="签到" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="min-w-0 bg-white rounded-xl border border-stone-200 p-5">
          <div className="text-stone-900">营收趋势</div>
          <div className="text-xs text-stone-500 mb-3">近 6 个月现金收入（¥）· {firstLedgerMonth} 月起取自订单管理，浅色为示例</div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyRevenue}>
                <CartesianGrid key="grid" strokeDasharray="3 3" stroke="#f1f5f4" />
                <XAxis key="x" dataKey="month" stroke="#94a3a0" fontSize={12} />
                <YAxis key="y" stroke="#94a3a0" fontSize={12} />
                <Tooltip key="tip" contentStyle={{ borderRadius: 8, border: "1px solid #e7e5e4" }} />
                <Bar key="revenue" dataKey="revenue" name="现金收入" fill="#10b981" radius={[6, 6, 0, 0]}>
                  {monthlyRevenue.map((month) => <Cell key={month.month} fill={month.sample ? "#a7f3d0" : "#10b981"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2 bg-white rounded-xl border border-stone-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-stone-900">今日课程</div>
              <div className="text-xs text-stone-500">实时预约情况</div>
            </div>
            <button onClick={() => navigate("/schedule")} className="text-xs text-emerald-700 hover:underline">查看全部</button>
          </div>
          <div className="space-y-3">
            {todays.length === 0 && (
              <div className="rounded-lg border border-dashed border-stone-200 bg-stone-50 px-4 py-10 text-center text-sm text-stone-500">
                今日暂无排课
              </div>
            )}
            {todays.map((s) => {
              const t = tplById(s.classId);
              const cap = t?.capacity ?? 0;
              const booked = s.booked;
              const pct = cap ? Math.round((booked / cap) * 100) : 0;
              // Once the class has started: its 签到 progress from 预约管理.
              const progress = checkInProgress(classStatus(s, localDateTime(), { templates, reservations }));
              return (
                <div key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 rounded-lg border border-stone-200 hover:border-emerald-300 transition-colors">
                  <div className="w-14 shrink-0 text-center">
                    <div className="text-stone-900 text-sm">{s.start}</div>
                    <div className="text-xs text-stone-400">{s.end}</div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 truncate text-stone-900 text-sm">{t?.name ?? "未关联课程"}</div>
                      {t && (
                        <span className={`shrink-0 whitespace-nowrap text-xs px-1.5 py-0.5 rounded ${t.format === "私教" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
                          {t.format}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-stone-500">{s.instructor} · {s.room} · {difficultyLabel(s.difficulty)}</div>
                  </div>
                  <div className="w-full sm:w-40 sm:shrink-0">
                    <div className="flex items-center justify-between text-xs text-stone-600 mb-1">
                      <span>{booked}/{cap}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 bg-stone-100 rounded-full overflow-hidden">
                      <div className={`h-full ${pct >= 100 ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                    </div>
                    {progress && (
                      <button type="button" onClick={() => navigate("/reservations", { state: { sessionId: s.id } })} aria-label={`在预约管理中查看「${t?.name ?? "课程"}」的签到`}
                        className={`mt-1 text-left text-[11px] underline-offset-2 hover:underline ${progress.pending ? "font-medium text-amber-700" : "text-emerald-700"}`}>
                        {progress.text} ›
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="min-w-0 bg-white rounded-xl border border-stone-200 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-stone-900">会员卡即将到期</div>
              <div className="text-xs text-stone-500">未来 14 天内到期</div>
            </div>
            <button onClick={() => navigate("/members")} className="text-xs text-emerald-700 hover:underline">查看全部</button>
          </div>
          {(() => {
            const groups = [
              { label: "小班课", items: expiringMembers.filter(m => m.category === "小班课") },
              { label: "私教",   items: expiringMembers.filter(m => m.category === "私教")   },
            ];
            return (
              <div className="space-y-3 flex-1">
                {groups.map((g, gi) => (
                  <div key={g.label}>
                    <div className={`flex items-center gap-2 mb-1.5 ${gi > 0 ? "pt-2 border-t border-stone-100" : ""}`}>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${g.label === "小班课" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                        {g.label}
                      </span>
                      <span className="text-xs text-stone-400">{g.items.length} 人</span>
                    </div>
                    <div className="space-y-1">
                      {g.items.map((m) => (
                        <div key={`${m.name}-${m.type}`} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-stone-50 transition-colors">
                          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-stone-200 to-stone-300 text-stone-600 text-xs flex items-center justify-center shrink-0">
                            {m.name.slice(0, 1)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm text-stone-900">{m.name}</div>
                            <div className="text-xs text-stone-400">
                              {m.remaining != null ? `${m.type} · 剩余 ${m.remaining} 课时` : `${m.type} · 到期 ${m.expires}`}
                            </div>
                          </div>
                          {m.remaining != null ? (
                            <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${
                              m.remaining === 1 ? "bg-rose-50 text-rose-600"
                              : m.remaining === 2 ? "bg-amber-50 text-amber-700"
                              : "bg-stone-100 text-stone-500"
                            }`}>
                              剩余 {m.remaining} 课时
                            </span>
                          ) : (
                            <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${
                              m.days <= 3  ? "bg-rose-50 text-rose-600"
                              : m.days <= 7 ? "bg-amber-50 text-amber-700"
                              : "bg-stone-100 text-stone-500"
                            }`}>
                              {m.days} 天后
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
