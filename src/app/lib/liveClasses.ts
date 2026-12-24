import type { ClassSession, ClassTemplate, Reservation } from "../components/data";
import { addDays } from "./dates";

/*
 * A day's classes from the live store (排课 and 预约管理), for the reports from today on.
 *
 * Every seat has a named booking (排课's 已约 is the seats they hold), so a group class counts
 * what 预约管理 shows: members signed in (已签到) as 出勤, those marked 未到 as 缺席, and the rest as
 * 待签到 until someone signs them in or marks them 未到. Bookings marked 已取消 count as 取消.
 * A class that has not started yet is not counted.
 *
 * A private session is one booking: 签到 counts it as taught (the same moment 消课 recognises it),
 * 未到 as 缺席 and 已取消 as 取消, whatever the time.
 */

export type ClassesSource = {
  sessions: ClassSession[];
  templates: ClassTemplate[];
  reservations: Reservation[];
};

export type LiveGroupClass = {
  sessionId: string;
  classId: string;
  className: string;
  /** Start time, HH:MM. */
  time: string;
  coach: string;
  capacity: number;
  booked: number;
  /** Signed in (已签到). */
  attended: number;
  /** Still 已确认 after the class started: not signed in and not marked 未到 yet. */
  waiting: number;
  absent: number;
  cancelled: number;
};

export type LivePrivate = { coach: string; sessions: number; absent: number; cancelled: number };

export type DayClasses = {
  /** Group classes that have started by `now`. */
  group: LiveGroupClass[];
  /** Group classes later in the day, not counted yet. */
  laterGroup: number;
  /** Private sessions by coach. */
  private: LivePrivate[];
  /** Private bookings for the day still waiting for 签到. */
  waitingPrivate: number;
};

/** Where a class stands today, for the schedule list. */
export type ClassStatus =
  | { kind: "group"; started: boolean; attended: number; waiting: number; absent: number; cancelled: number }
  | { kind: "private"; started: boolean; status: Reservation["status"] | null };

const ACTIVE: Array<Reservation["status"]> = ["已确认", "已签到", "未到"];

/** True when a booking holds a seat: anything but 已取消. */
export const holdsSeat = (status: Reservation["status"]) => ACTIVE.includes(status);

/** `now` is "YYYY-MM-DD HH:MM" (seconds are ignored). */
const hasStarted = (session: ClassSession, now: string) => `${session.date} ${session.start}` <= now.slice(0, 16);

/**
 * Seats a class has left: its course's capacity less 排课's 已约, which counts every seat taken
 * (the bookings named on the roster and the rest). Unlimited when the course isn't known.
 */
export const seatsLeft = (session: Pick<ClassSession, "classId" | "booked">, templates: Pick<ClassTemplate, "id" | "capacity">[]) => {
  const capacity = templates.find((template) => template.id === session.classId)?.capacity;
  return capacity == null ? Infinity : Math.max(0, capacity - session.booked);
};

/**
 * 预约管理's order: today's classes first, then the days ahead, soonest first, then earlier days,
 * latest first. Within a class, bookings holding a seat come before cancelled ones, then the order
 * they were made in.
 */
export function byClassTime(today: string) {
  const when = (booking: Pick<Reservation, "date" | "time">) => `${booking.date} ${booking.time}`;
  const part = (booking: Pick<Reservation, "date">) => (booking.date === today ? 0 : booking.date > today ? 1 : 2);
  return (a: Pick<Reservation, "date" | "time" | "sessionId" | "status" | "bookedAt">, b: Pick<Reservation, "date" | "time" | "sessionId" | "status" | "bookedAt">) =>
    part(a) - part(b)
    || (part(a) === 2 ? when(b).localeCompare(when(a)) : when(a).localeCompare(when(b)))
    || a.sessionId.localeCompare(b.sessionId)
    || Number(a.status === "已取消") - Number(b.status === "已取消")
    || a.bookedAt.localeCompare(b.bookedAt);
}

/** Classes a booking can still be made for: shown to members and not started yet, soonest first. */
export const sessionsToBook = (sessions: ClassSession[], now: string) => sessions
  .filter((session) => session.isVisible && !hasStarted(session, now))
  .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));

/** A booking can be marked 缺席 once its class has started, and only while it is still 已确认. */
export const canMarkAbsent = (booking: Pick<Reservation, "date" | "time" | "status">, now: string) =>
  booking.status === "已确认" && `${booking.date} ${booking.time}` <= now.slice(0, 16);

/**
 * A booking can be checked in from its class's day (an early arrival before the start counts), and
 * any time after it for a class that was missed in the system. A 缺席 can be changed to 补签到.
 */
export const canCheckIn = (booking: Pick<Reservation, "date" | "status">, now: string) =>
  (booking.status === "已确认" || booking.status === "未到") && booking.date <= now.slice(0, 10);

export function classesOn(day: string, now: string, { sessions, templates, reservations }: ClassesSource): DayClasses {
  const result: DayClasses = { group: [], laterGroup: 0, private: [], waitingPrivate: 0 };
  const privateByCoach = new Map<string, LivePrivate>();
  for (const session of sessions) {
    if (session.date !== day) continue;
    const template = templates.find((item) => item.id === session.classId);
    if (!template) continue;
    const bookings = reservations.filter((item) => item.sessionId === session.id);
    const count = (status: Reservation["status"]) => bookings.filter((item) => item.status === status).length;
    if (template.format === "私教") {
      const own = privateByCoach.get(session.instructor) ?? { coach: session.instructor, sessions: 0, absent: 0, cancelled: 0 };
      own.sessions += count("已签到");
      own.absent += count("未到");
      own.cancelled += count("已取消");
      privateByCoach.set(session.instructor, own);
      result.waitingPrivate += count("已确认");
      continue;
    }
    if (!hasStarted(session, now)) {
      result.laterGroup += 1;
      continue;
    }
    const absent = count("未到");
    result.group.push({
      sessionId: session.id,
      classId: session.classId,
      className: template.name,
      time: session.start,
      coach: session.instructor,
      capacity: template.capacity,
      booked: session.booked,
      attended: count("已签到"),
      waiting: count("已确认"),
      absent,
      cancelled: count("已取消"),
    });
  }
  result.private = [...privateByCoach.values()].filter((row) => row.sessions || row.absent || row.cancelled);
  result.group.sort((a, b) => a.time.localeCompare(b.time));
  return result;
}

/** Today's standing of one scheduled class, as the reports count it. */
export function classStatus(session: ClassSession, now: string, { templates, reservations }: Omit<ClassesSource, "sessions">): ClassStatus {
  const template = templates.find((item) => item.id === session.classId);
  const bookings = reservations.filter((item) => item.sessionId === session.id);
  if (template?.format === "私教") {
    const current = bookings.find((item) => holdsSeat(item.status)) ?? bookings[0];
    return { kind: "private", started: hasStarted(session, now), status: current?.status ?? null };
  }
  const count = (status: Reservation["status"]) => bookings.filter((item) => item.status === status).length;
  return {
    kind: "group",
    started: hasStarted(session, now),
    attended: count("已签到"),
    waiting: count("已确认"),
    absent: count("未到"),
    cancelled: bookings.filter((item) => item.status === "已取消").length,
  };
}

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export type DayBookings = { date: string; label: string; bookings: number; signedIn: number | null };

/**
 * 概览's 预约 chart: today and the six days after it, from 预约管理. Each day has its bookings that
 * hold a seat (counted as 今日预约 counts them) and, for today, how many are signed in; days ahead
 * have no 签到 yet (null, so no bar is drawn).
 */
export function bookingsAhead(reservations: Array<Pick<Reservation, "date" | "status">>, today: string, days = 7): DayBookings[] {
  return Array.from({ length: days }, (_, offset) => {
    const date = addDays(today, offset);
    const own = reservations.filter((item) => item.date === date);
    return {
      date,
      label: offset === 0 ? "今天" : WEEKDAYS[new Date(`${date}T00:00:00`).getDay()],
      bookings: own.filter((item) => holdsSeat(item.status)).length,
      signedIn: offset === 0 ? own.filter((item) => item.status === "已签到").length : null,
    };
  });
}

/** A class's bookings still 待签到 (已确认): the bell's reminder counts them and 预约管理's 全部签到 signs them in. */
export const waitingBookings = <T extends Pick<Reservation, "sessionId" | "status">>(sessionId: string, reservations: T[]) =>
  reservations.filter((item) => item.sessionId === sessionId && item.status === "已确认");

export type EndedWaiting = { session: ClassSession; className: string; waiting: number };

/**
 * Classes that have ended with members still 待签到 (已确认): staff should sign them in, or mark
 * them 缺席, so 出勤 and 消课 are right. Earliest class first.
 */
export function endedWithWaiting(now: string, { sessions, templates, reservations }: ClassesSource): EndedWaiting[] {
  return sessions
    .filter((session) => `${session.date} ${session.end}` <= now.slice(0, 16))
    .map((session) => ({
      session,
      className: templates.find((item) => item.id === session.classId)?.name ?? "课程",
      waiting: waitingBookings(session.id, reservations).length,
    }))
    .filter((item) => item.waiting > 0)
    .sort((a, b) => `${a.session.date} ${a.session.start}`.localeCompare(`${b.session.date} ${b.session.start}`));
}

/** `text` in full; `short` and `detail` split it into two lines where space is tight. */
export type CheckInProgress = { text: string; short: string; detail: string; pending: boolean };

/**
 * 签到 progress for a class that has started, as 概览 and 排课 show it: "签到 3/4 · 待签到 1" (short
 * "签到 3/4"), or 已签到 / 待签到 / 未到 for a private session. `pending` while anyone is still 待签到.
 * Null before the class starts, or when nobody is booked.
 */
export function checkInProgress(status: ClassStatus): CheckInProgress | null {
  if (!status.started) return null;
  if (status.kind === "private") {
    if (!status.status || status.status === "已取消") return null;
    const text = status.status === "已签到" ? "已签到" : status.status === "未到" ? "未到" : "待签到";
    return { text, short: text, detail: "", pending: status.status === "已确认" };
  }
  const booked = status.attended + status.waiting + status.absent;
  if (!booked) return null;
  const short = `签到 ${status.attended}/${booked}`;
  const detail = [status.waiting ? `待签到 ${status.waiting}` : "", status.absent ? `未到 ${status.absent}` : ""].filter(Boolean).join(" · ");
  return { text: detail ? `${short} · ${detail}` : short, short, detail, pending: status.waiting > 0 };
}

/**
 * What cancelling classes (取消该排课, or deleting a course with its classes) does to their bookings:
 * those still 已确认 are cancelled with the class (seat freed, a held 1 次 returned). A class with
 * anyone already 签到 or marked 未到 has taken place and can't be cancelled; `blocked` lists them.
 */
export function classCancellation<T extends Pick<Reservation, "sessionId" | "status">>(sessionIds: string[], reservations: T[]) {
  const own = reservations.filter((item) => sessionIds.includes(item.sessionId));
  return { cancel: own.filter((item) => item.status === "已确认"), blocked: own.filter((item) => item.status === "已签到" || item.status === "未到") };
}

/** Whether an edit moves a class in time or to another course: what its bookings carry a copy of. */
export const classMoved = (before: Pick<ClassSession, "date" | "start" | "classId">, after: Pick<ClassSession, "date" | "start" | "classId">) =>
  before.date !== after.date || before.start !== after.start || before.classId !== after.classId;

/**
 * A class's bookings after it is moved: each keeps a copy of the class's date, start time and name,
 * so they follow it, and 预约管理, 签到 and 缺席 go by the new time. Other bookings are unchanged.
 */
export function bookingsAfterMove<T extends Pick<Reservation, "sessionId" | "date" | "time" | "className">>(reservations: T[], session: Pick<ClassSession, "id" | "date" | "start">, className: string): T[] {
  return reservations.map((item) => item.sessionId === session.id ? { ...item, date: session.date, time: session.start, className } : item);
}

/**
 * A coach's classes that haven't started yet, soonest first. A coach can't be 停用 or deleted while
 * they have any: the classes would stay bookable under a coach the reports no longer count.
 */
export const coachUpcomingClasses = (coach: string, sessions: ClassSession[], now: string) => sessions
  .filter((session) => session.instructor === coach && !hasStarted(session, now))
  .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
