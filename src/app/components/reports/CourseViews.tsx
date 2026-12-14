import { avg, filled, type CourseRow, type SlotRow } from "../../lib/reportSamples";
import { Card, CardHeader, Insight, Meter, TypeTag, cardClass, heatClass, tableHeadClass } from "./ReportUi";

/* Course views shared by 经营总览 (summary) and 课程与排课 (detailed). */

const DAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

export function Heatmap({ slots }: { slots: SlotRow[] }) {
  const evening = filled(slots.filter((slot) => slot.time >= "18:00" && slot.time <= "18:30").flatMap((slot) => slot.values));
  const lowest = [...slots].sort((a, b) => a.fill - b.fill)[0];
  return (
    <Card title="小班课时段热力图" subtitle="平均满班率 · 按上课时段（示例）">
      <div className="relative overflow-x-auto">
        <div className="min-w-[480px]">
          <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] gap-1.5 text-center text-[11px] text-stone-500">
            <span />
            {DAYS.map((day) => <span key={day}>{day}</span>)}
            {slots.flatMap((row) => [
              <span key={`${row.time}-${row.classId}-label`} className="flex flex-col justify-center text-left leading-tight"><span className="tabular-nums text-stone-700">{row.time}</span><span className="truncate text-[10px]">{row.className}</span></span>,
              ...row.values.map((value, index) => <div key={`${row.time}-${row.classId}-${index}`} className={`flex h-10 items-center justify-center rounded-md text-xs font-medium ${heatClass(value)}`}>{value == null ? "—" : `${value}%`}</div>),
            ])}
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-stone-500">
        {["<40", "40–60", "60–75", "75–90", "≥90%"].map((label, index) => <span key={label} className="flex items-center gap-1"><i className="size-3 rounded-sm" style={{ background: ["#ECFDF5", "#A7F3D0", "#6EE7B7", "#047857", "#064E3B"][index] }} />{label}</span>)}
        <span className="flex items-center gap-1"><i className="size-3 rounded-sm border border-dashed border-stone-300" />未排课</span>
      </div>
      {lowest && <Insight>晚间 18:00–18:30 档平均满班 {Math.round(avg(evening))}%，可考虑加开；{lowest.time}「{lowest.className}」平均仅 {lowest.fill}%。</Insight>}
    </Card>
  );
}

/** Per-course figures for the period. `detailed` adds attendances and a totals row. */
export function CourseTable({ rows, onAll, detailed = false }: { rows: CourseRow[]; onAll: () => void; detailed?: boolean }) {
  const totals = rows.reduce((sum, row) => ({ sessions: sum.sessions + row.sessions, attended: sum.attended + row.attended }), { sessions: 0, attended: 0 });
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <CardHeader title="课程表现" subtitle="按区间排课与实际出勤汇总（示例）" action={{ label: "查看全部课程", onClick: onAll }} />
      <div className="relative overflow-x-auto">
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
            {rows.map((course) => (
              <tr key={course.id} className="border-t border-stone-100">
                <td className="px-5 py-3"><div className="font-medium text-stone-900">{course.name}</div><div className="mt-0.5 text-xs text-stone-500">{course.meta}</div></td>
                <td className="px-4"><TypeTag type={course.type} /></td>
                <td className="px-4 text-right tabular-nums text-stone-700">{course.sessions}</td>
                {detailed && <td className="px-4 text-right tabular-nums text-stone-700">{course.attended.toLocaleString()}</td>}
                <td className="px-4">
                  {course.fill == null
                    ? <span className="text-xs text-stone-500">1 对 1，不计满班率</span>
                    : <div className="flex items-center gap-2"><Meter value={course.fill} tone={course.low ? "rose" : "emerald"} /><span className="w-9 tabular-nums text-stone-700">{course.fill}%</span>{course.low && <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-700">偏低</span>}</div>}
                </td>
                <td className="px-5 text-right tabular-nums">{course.attendance}%</td>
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
    </section>
  );
}
