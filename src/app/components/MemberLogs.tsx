import { useState } from "react";
import { ChevronLeft, ChevronRight, History, WalletCards } from "lucide-react";
import { Button } from "./ui/button";
import { SelectMenu } from "./SelectMenu";
import type { BenefitEntry, BenefitKind, Member } from "./data";

const PAGE_SIZE = 8;
const KINDS: Array<[BenefitKind | "", string]> = [["", "全部卡项"], ["pass", "月卡 / 季卡"], ["group", "小班课时包"], ["private", "私教课时包"]];
const CHANGE_COLOR: Record<BenefitEntry["direction"], string> = { in: "text-emerald-700", out: "text-amber-700", none: "text-slate-600" };

function usePages<T>(items: T[]) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  return { visible: items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE), current, pages, setPage };
}

function Footer({ note, current, pages, onPage }: { note: string; current: number; pages: number; onPage: (page: number) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm text-slate-500">
      <span>{note}</span>
      {pages > 1 && <div className="flex items-center gap-2">
        <Button size="icon" variant="outline" className="size-8" aria-label="上一页" disabled={current === 1} onClick={() => onPage(current - 1)}><ChevronLeft /></Button>
        <span className="tabular-nums">{current} / {pages}</span>
        <Button size="icon" variant="outline" className="size-8" aria-label="下一页" disabled={current === pages} onClick={() => onPage(current + 1)}><ChevronRight /></Button>
      </div>}
    </div>
  );
}

function Empty({ icon: Icon, title, detail }: { icon: typeof History; title: string; detail: string }) {
  return (
    <div className="flex flex-col items-center px-5 py-14 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-booking-soft text-emerald-700"><Icon className="size-6" /></div>
      <div className="mt-4 text-sm font-medium text-slate-800">{title}</div>
      <div className="mt-1 text-xs text-slate-500">{detail}</div>
    </div>
  );
}

const headClass = "whitespace-nowrap px-4 py-3 font-medium";

/** 权益流水: every change to the member's passes and class packs, newest first, with the balance it left. */
export function MemberBenefitLog({ member }: { member: Member }) {
  const [kind, setKind] = useState<BenefitKind | "">("");
  const entries = member.benefitLog.filter((entry) => !kind || entry.kind === kind);
  const { visible, current, pages, setPage } = usePages(entries);

  if (!member.benefitLog.length) return <Empty icon={WalletCards} title="暂无权益流水" detail="办理卡项后，购卡、上课扣次、冻结和退款会逐笔记录在这里。" />;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <SelectMenu aria-label="卡项" value={kind} onValueChange={(value) => { setKind(value as BenefitKind | ""); setPage(1); }} className="h-10 w-40 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700">
          {KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectMenu>
        <span className="text-sm text-slate-500">共 {entries.length} 条流水</span>
      </div>
      {/* A table from 768px up; on a phone each entry is a card. */}
      <div className="hidden overflow-x-auto px-5 md:block">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-50 text-slate-600"><tr>{["时间", "卡项", "变动", "变动后", "说明"].map((item) => <th key={item} className={headClass}>{item}</th>)}</tr></thead>
          <tbody>
            {visible.map((entry) => (
              <tr key={entry.id} className={`border-b border-slate-100 align-top ${entry.opening ? "bg-slate-50/70" : ""}`}>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600">{entry.time.slice(0, 16)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-900">{entry.card}</td>
                <td className={`whitespace-nowrap px-4 py-3 font-medium tabular-nums ${CHANGE_COLOR[entry.direction]}`}>{entry.change}</td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-700">{entry.balance ?? <span className="text-slate-400">—</span>}</td>
                <td className="px-4 py-3"><div className="text-slate-700">{entry.reason}</div><div className="mt-0.5 text-xs text-slate-500">{entry.actor}</div></td>
              </tr>
            ))}
            {!visible.length && <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">该卡项暂无流水</td></tr>}
          </tbody>
        </table>
      </div>
      <ul aria-label="权益流水" className="divide-y divide-slate-100 px-5 md:hidden">
        {visible.map((entry) => (
          <li key={entry.id} className={`py-3 ${entry.opening ? "-mx-5 bg-slate-50/70 px-5" : ""}`}>
            <div className="flex items-baseline justify-between gap-3"><span className="min-w-0 text-slate-900">{entry.card}</span><span className={`shrink-0 font-medium tabular-nums ${CHANGE_COLOR[entry.direction]}`}>{entry.change}</span></div>
            <div className="mt-0.5 flex justify-between gap-3 text-xs text-slate-500"><span className="tabular-nums">{entry.time.slice(0, 16)}</span><span className="shrink-0">变动后 {entry.balance ?? "—"}</span></div>
            <div className="mt-1 text-sm text-slate-700">{entry.reason}</div><div className="text-xs text-slate-500">{entry.actor}</div>
          </li>
        ))}
        {!visible.length && <li className="py-12 text-center text-slate-500">该卡项暂无流水</li>}
      </ul>
      <Footer note="期初余额之后的变动逐笔记录余额" current={current} pages={pages} onPage={setPage} />
    </>
  );
}

/** 操作记录: everything done on the member's record, newest first. 最近操作 beside it shows the latest few. */
export function MemberOperationLog({ member }: { member: Member }) {
  const { visible, current, pages, setPage } = usePages(member.activities);

  if (!member.activities.length) return <Empty icon={History} title="暂无操作记录" detail="预约、签到、购卡和资料修改会记录在这里。" />;
  return (
    <>
      <div className="hidden overflow-x-auto px-5 pt-4 md:block">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="bg-slate-50 text-slate-600"><tr>{["时间", "操作", "操作人"].map((item) => <th key={item} className={headClass}>{item}</th>)}</tr></thead>
          <tbody>{visible.map((activity) => (
            <tr key={activity.id} className="border-b border-slate-100 align-top">
              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600">{activity.time.slice(0, 16)}</td>
              <td className="px-4 py-3 text-slate-900">{activity.description}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{activity.actor}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <ul aria-label="操作记录" className="divide-y divide-slate-100 px-5 pt-2 md:hidden">
        {visible.map((activity) => (
          <li key={activity.id} className="py-3">
            <div className="text-sm text-slate-900">{activity.description}</div>
            <div className="mt-0.5 text-xs text-slate-500"><span className="tabular-nums">{activity.time.slice(0, 16)}</span> · {activity.actor}</div>
          </li>
        ))}
      </ul>
      <Footer note={`共 ${member.activities.length} 条操作记录`} current={current} pages={pages} onPage={setPage} />
    </>
  );
}
