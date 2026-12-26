import type { CourseRow, PeriodFigures, SlotRow } from "../../lib/reportSamples";
import { Card, CardHeader, Insight, Meter, TypeTag, cardClass, heatClass, sampleTag, tableHeadClass } from "./ReportUi";

/* Course views shared by 经营总览 (summary) and 课程与排课 (detailed). */

const DAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const PENDING = "border border-stone-200 bg-stone-50 text-stone-400";

function heatInsight(slots: SlotRow[]): string | null {
  const held = slots.filter((slot): slot is SlotRow & { fill: number } => slot.fill != null).sort((a, b) => b.fill - a.fill);
  if (!held.length) return null;
  const top = held[0];
  const low = held[held.length - 1];
  const first = `${top.time}「${top.className}」平均满班 ${top.fill}%，最受欢迎`;
  return held.length > 1 ? `${first}；${low.time}「${low.className}」平均仅 ${low.fill}%。` : `${first}。`;
}

export function Heatmap({ slots, source, emptyText = "当前筛选下没有小班课时段" }: { slots: SlotRow[]; source?: PeriodFigures["classesSource"]; emptyText?: string }) {
  const pending = slots.some((slot) => slot.days.some((runs, index) => runs && slot.cells[index] == null));
  const insight = heatInsight(slots);
  return (
    <Card title="小班课时段热力图" subtitle={`本期平均满班率 · 按上课时段${sampleTag(source)}`}>
      {slots.length === 0 ? <div className="py-10 text-center text-sm text-stone-500">{emptyText}</div> : (
        <div data-scroll-x="a heat map of the week" className="relative overflow-x-auto">
          <div className="min-w-[480px]">
            <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] gap-1.5 text-center text-[11px] text-stone-500">
              <span />
              {DAYS.map((day) => <span key={day}>{day}</span>)}
              {slots.flatMap((row) => [
                <span key={`${row.time}-${row.classId}-label`} className="flex flex-col justify-center text-left leading-tight"><span className="tabular-nums text-stone-700">{row.time}</span><span className="truncate text-[10px]">{row.className}</span></span>,
                ...row.cells.map((value, index) => {
                  const waiting = row.days[index] && value == null;
                  return (
                    <div key={`${row.time}-${row.classId}-${index}`} title={waiting ? "本期尚未开课" : undefined} className={`flex h-10 items-center justify-center rounded-md text-xs font-medium ${waiting ? PENDING : heatClass(value)}`}>
                      {waiting ? "未开" : value == null ? "—" : `${value}%`}
                    </div>
                  );
                }),
              ])}
            </div>
          </div>
        </div>
      )}
      {slots.length > 0 && <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-stone-500">
        {["<40", "40–60", "60–75", "75–90", "≥90%"].map((label, index) => <span key={label} className="flex items-center gap-1"><i className="size-3 rounded-sm" style={{ background: ["#ECFDF5", "#A7F3D0", "#6EE7B7", "#047857", "#064E3B"][index] }} />{label}</span>)}
        <span className="flex items-center gap-1"><i className="size-3 rounded-sm border border-dashed border-stone-300" />未排课</span>
        {pending && <span className="flex items-center gap-1"><i className="size-3 rounded-sm border border-stone-200 bg-stone-50" />本期尚未开课</span>}
      </div>}
      {insight && <Insight>{insight}</Insight>}
    </Card>
  );
}

/** Per-course figures for the period. `detailed` adds attendances and a totals row. */
export function CourseTable({ rows, source, onAll, detailed = false }: { rows: CourseRow[]; source?: PeriodFigures["classesSource"]; onAll: () => void; detailed?: boolean }) {
  const columns = detailed ? 6 : 5;
  const totals = rows.reduce((sum, row) => ({ sessions: sum.sessions + row.sessions, attended: sum.attended + row.attended }), { sessions: 0, attended: 0 });
  // 满班率 as a meter, the same in the table and in the phone cards.
  const fillOf = (course: CourseRow) => course.fill == null
    ? <span className="text-xs text-stone-500">1 对 1，不计满班率</span>
    : <div className="flex items-center gap-2"><Meter value={course.fill} tone={course.low ? "rose" : "emerald"} /><span className="w-9 tabular-nums text-stone-700">{course.fill}%</span>{course.low && <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-700">偏低</span>}</div>;
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="课程表现" subtitle={`按区间排课与实际出勤汇总${sampleTag(source)}`} action={{ label: "查看全部课程", onClick: onAll }} />
      {/* A table from 768px up; on a phone each course is a card. */}
      <div className="relative hidden overflow-x-auto md:block">
        <table className="w-full min-w-[700px] text-sm">
          <thead className={tableHeadClass}>
            <tr>
              <th className="px-5 py-3 font-medium">课程</th>
              <th className="px-4 font-medium">类型</th>
              <th className="px-4 text-right font-medium">节数</th>
              {detailed && <th className="px-4 text-right font-medium">出勤人次</th>}
              <th className={`${detailed ? "w-40" : "w-48"} px-4 font-medium`}>满班率</th>
              <th className="px-5 text-right font-medium">出勤率</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={columns} className="px-5 py-10 text-center text-sm text-stone-500">本期当前筛选下暂无上课记录</td></tr>}
            {rows.map((course) => (
              <tr key={course.id} className="border-t border-stone-100">
                <td className="px-5 py-3"><div className="font-medium text-stone-900">{course.name}</div><div className="mt-0.5 text-xs text-stone-500">{course.meta}</div></td>
                <td className="px-4"><TypeTag type={course.type} /></td>
                <td className="px-4 text-right tabular-nums text-stone-700">{course.sessions}</td>
                {detailed && <td className="px-4 text-right tabular-nums text-stone-700">{course.attended.toLocaleString()}</td>}
                <td className="px-4">{fillOf(course)}</td>
                <td className="px-5 text-right tabular-nums">{course.attendance == null ? "—" : `${course.attendance.toFixed(1)}%`}</td>
              </tr>
            ))}
          </tbody>
          {detailed && (
            <tfoot>
              <tr className="border-t border-stone-200 bg-stone-50 text-stone-700">
                <td className="px-5 py-3 font-medium" colSpan={2}>合计</td>
                <td className="px-4 text-right font-medium tabular-nums">{totals.sessions}</td>
                <td className="px-4 text-right font-medium tabular-nums">{totals.attended.toLocaleString()}</td>
                <td className="px-4" />
                <td className="px-5" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <ul aria-label="课程表现" className="divide-y divide-stone-100 md:hidden">
        {rows.length === 0 && <li className="px-5 py-10 text-center text-sm text-stone-500">本期当前筛选下暂无上课记录</li>}
        {rows.map((course) => (
          <li key={course.id} className="px-5 py-3">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="font-medium text-stone-900">{course.name}</div><div className="mt-0.5 text-xs text-stone-500">{course.meta}</div></div><TypeTag type={course.type} /></div>
            <div className="mt-2">{fillOf(course)}</div>
            <div className="mt-1.5 flex gap-4 text-xs text-stone-500"><span>节数 <span className="tabular-nums text-stone-800">{course.sessions}</span></span>{detailed && <span>出勤人次 <span className="tabular-nums text-stone-800">{course.attended.toLocaleString()}</span></span>}<span>出勤率 <span className="tabular-nums text-stone-800">{course.attendance == null ? "—" : `${course.attendance.toFixed(1)}%`}</span></span></div>
          </li>
        ))}
        {detailed && rows.length > 0 && <li className="flex gap-4 bg-stone-50 px-5 py-3 text-sm text-stone-700"><span className="font-medium">合计</span><span>节数 <span className="font-medium tabular-nums">{totals.sessions}</span></span><span>出勤人次 <span className="font-medium tabular-nums">{totals.attended.toLocaleString()}</span></span></li>}
      </ul>
    </section>
  );
}
