import { Schedule } from "../components/Schedule";
import { useStore } from "../store-context";
import { localDateTime } from "../lib/dates";
import { checkInProgress, classStatus } from "../lib/liveClasses";
import type { ClassSession } from "../components/data";

export function SchedulePage() {
  const { sessions, templates, reservations, openEditSession, openCreateSession } = useStore();
  // Once a class has started, its 签到 progress from 预约管理.
  const progress = (session: ClassSession) => checkInProgress(classStatus(session, localDateTime(), { templates, reservations }));
  return <Schedule sessions={sessions} templates={templates} progress={progress} onEdit={openEditSession} onCreate={(date, start, end) => openCreateSession(undefined, date, start, end)} />;
}
