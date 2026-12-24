import { describe, expect, it } from "vitest";
import { classSessions, classTemplates, instructors, packageProducts, reservations, type ClassSession, type Reservation } from "../../components/data";
import { addDays, localDate } from "../dates";
import { bookingsAfterMove, bookingsAhead, byClassTime, checkInProgress, classCancellation, classMoved, coachUpcomingClasses, endedWithWaiting, waitingBookings, canCheckIn, canMarkAbsent, classStatus, classesOn, holdsSeat, seatsLeft, sessionsToBook } from "../liveClasses";
import { ALL_COACHES, coachRows, createSampleModel, sampleCoachName, type ReportFilter } from "../reportSamples";

// Seed sessions and bookings are dated from the real today, so these tests are too.
const today = localDate();
const yesterday = addDays(today, -1);
const at = (time: string) => `${today} ${time}`;
const noon = at("12:00");
const withStatus = (id: string, status: Reservation["status"], bookings: Reservation[] = reservations) => bookings.map((item) => item.id === id ? { ...item, status } : item);
// 林晓 (r1) and 孙菲 (r12) signed in at 晨间流动.
const twoSignedIn = () => withStatus("r12", "已签到", withStatus("r1", "已签到"));
const source = (bookings: Reservation[] = reservations, sessions: ClassSession[] = classSessions) =>
  ({ sessions, templates: classTemplates, reservations: bookings });
const session = (id: string) => classSessions.find((item) => item.id === id)!;

describe("today's classes from 排课 and 预约管理", () => {
  it("counts a started group class as 预约管理 shows it: 签到 as 出勤, 未到 as 缺席, the rest 待签到", () => {
    const day = classesOn(today, noon, source());
    expect(day.group.map((cls) => cls.sessionId)).toEqual(["s1", "s2"]);
    expect(day.laterGroup).toBe(1);
    const [s1, s2] = day.group;
    // 林晓, 孙菲, 叶青 and 冯露 are booked; 陈悦 (r2) cancelled.
    // Nobody has been signed in yet.
    expect(s1).toMatchObject({ coach: "吴安雅", booked: 4, attended: 0, waiting: 4, absent: 0, cancelled: 1 });
    // 吴桐 (r10) is marked 未到, 宋怡 and 唐佳 are booked; 赵清 (r6) cancelled.
    expect(s2).toMatchObject({ coach: "陈丽", booked: 3, attended: 0, waiting: 2, absent: 1, cancelled: 1 });
    expect(classesOn(today, at("06:59"), source()).group).toHaveLength(0);
    expect(classesOn(today, at("07:00"), source()).group).toHaveLength(1);
  });

  it("签到 moves a booking from 待签到 to 出勤, and 未到 moves it to 缺席", () => {
    const signed = classesOn(today, noon, source(twoSignedIn())).group[0];
    expect(signed).toMatchObject({ attended: 2, waiting: 2, absent: 0 });
    const missed = classesOn(today, noon, source(withStatus("r1", "未到"))).group[0];
    expect(missed).toMatchObject({ attended: 0, waiting: 3, absent: 1 });
    for (const cls of [signed, missed]) expect(cls.attended + cls.waiting + cls.absent).toBe(cls.booked);
  });

  it("counts a private session at 签到, whatever the time", () => {
    const waiting = classesOn(today, at("08:00"), source());
    expect(waiting.private).toEqual([]);
    expect(waiting.waitingPrivate).toBe(1);
    const checkedIn = classesOn(today, at("08:00"), source(withStatus("r11", "已签到")));
    expect(checkedIn.private).toEqual([{ coach: "吴安雅", sessions: 1, absent: 0, cancelled: 0 }]);
    expect(checkedIn.waitingPrivate).toBe(0);
    expect(classesOn(today, noon, source(withStatus("r11", "未到"))).private).toEqual([{ coach: "吴安雅", sessions: 0, absent: 1, cancelled: 0 }]);
  });

  it("gives each class today a status the schedule list can show", () => {
    expect(classStatus(session("s2"), noon, source())).toEqual({ kind: "group", started: true, attended: 0, waiting: 2, absent: 1, cancelled: 1 });
    expect(classStatus(session("s1"), noon, source(twoSignedIn()))).toEqual({ kind: "group", started: true, attended: 2, waiting: 2, absent: 0, cancelled: 1 });
    expect(classStatus(session("s3"), noon, source())).toMatchObject({ kind: "group", started: false });
    expect(classStatus(session("s11"), noon, source())).toEqual({ kind: "private", started: false, status: "已确认" });
  });

  it("a booking can be marked 缺席 only once its class has started, and only while 已确认", () => {
    const r1 = reservations.find((item) => item.id === "r1")!;
    expect(r1).toMatchObject({ time: "07:00", status: "已确认" });
    expect(canMarkAbsent(r1, at("06:59"))).toBe(false);
    expect(canMarkAbsent(r1, at("07:00"))).toBe(true);
    expect(canMarkAbsent(r1, `${addDays(today, 1)} 06:00`)).toBe(true);
    expect(canMarkAbsent({ ...r1, status: "已签到" }, noon)).toBe(false);
    expect(canMarkAbsent({ ...r1, status: "未到" }, noon)).toBe(false);
  });

  it("a booking can be checked in from its class's day, early arrivals included, but not before", () => {
    // r7 is 王蕾's 力量塑形 the day after tomorrow at 18:00.
    const r7 = reservations.find((item) => item.id === "r7")!;
    expect(r7).toMatchObject({ date: addDays(today, 2), time: "18:00", status: "已确认" });
    expect(canCheckIn(r7, noon)).toBe(false);
    expect(canCheckIn(r7, `${addDays(today, 1)} 23:59`)).toBe(false);
    expect(canCheckIn(r7, `${addDays(today, 2)} 00:00`)).toBe(true);
    expect(canCheckIn(r7, `${addDays(today, 2)} 17:45`)).toBe(true);
    expect(canCheckIn(r7, `${addDays(today, 5)} 09:00`)).toBe(true);
  });

  it("a 缺席 can be changed to 补签到, but a checked-in or cancelled booking can't be checked in again", () => {
    const r10 = reservations.find((item) => item.id === "r10")!;
    expect(r10).toMatchObject({ date: today, status: "未到" });
    expect(canCheckIn(r10, noon)).toBe(true);
    expect(canCheckIn({ ...r10, status: "已签到" }, noon)).toBe(false);
    expect(canCheckIn({ ...r10, status: "已取消" }, noon)).toBe(false);
  });

  it("only a cancelled booking gives its seat back", () => {
    expect((["已确认", "已签到", "未到"] as const).every(holdsSeat)).toBe(true);
    expect(holdsSeat("已取消")).toBe(false);
  });
});

describe("classes a booking can be made for", () => {
  const today = localDate();
  const at = (time: string) => `${today} ${time}:00`;
  const keys = (list: ClassSession[]) => list.map((session) => `${session.date} ${session.start}`);

  it("leaves out classes that have started, and lists the rest soonest first", () => {
    const morning = sessionsToBook(classSessions, at("08:00"));
    expect(keys(morning)).toEqual([...keys(morning)].sort());
    expect(morning.every((session) => `${session.date} ${session.start}` > `${today} 08:00`)).toBe(true);
    // Today's 07:00 class has started by 08:00; its 09:30 class has not.
    expect(morning.some((session) => session.date === today && session.start === "07:00")).toBe(false);
    expect(morning.some((session) => session.date === today && session.start === "09:30")).toBe(true);
    // A class starting this minute has started.
    expect(sessionsToBook(classSessions, at("09:30")).some((session) => session.date === today && session.start === "09:30")).toBe(false);
    // Late at night only later days are left.
    expect(sessionsToBook(classSessions, at("23:59")).every((session) => session.date > today)).toBe(true);
  });

  it("leaves out classes hidden from members", () => {
    const hidden = classSessions.map((session, index) => (index === 0 ? { ...session, isVisible: false } : session));
    expect(sessionsToBook(hidden, `${addDays(today, -1)} 23:00:00`).some((session) => session.id === classSessions[0].id)).toBe(false);
  });
});

describe("概览's 未来 7 天预约 chart", () => {
  it("counts each day's bookings holding a seat, as 今日预约 does, and today's 签到", () => {
    const days = bookingsAhead(reservations, today);
    expect(days.map((day) => day.date)).toEqual(Array.from({ length: 7 }, (_, offset) => addDays(today, offset)));
    expect(days[0]).toMatchObject({ label: "今天", bookings: reservations.filter((item) => item.date === today && item.status !== "已取消").length, signedIn: 0 });
    expect(days.slice(1).every((day) => day.signedIn === null && day.label.startsWith("周"))).toBe(true);
    for (const day of days) expect(day.bookings, day.date).toBe(reservations.filter((item) => item.date === day.date && holdsSeat(item.status)).length);
  });

  it("follows 签到 and cancellations in 预约管理", () => {
    expect(bookingsAhead(twoSignedIn(), today)[0]).toMatchObject({ signedIn: 2 });
    expect(bookingsAhead(withStatus("r1", "已取消"), today)[0].bookings).toBe(bookingsAhead(reservations, today)[0].bookings - 1);
  });
});

describe("the report model takes today's classes from the store", () => {
  const build = (bookings: Reservation[] = reservations, sessions: ClassSession[] = classSessions, now = noon) => createSampleModel({
    templates: classTemplates, sessions, packages: packageProducts, today,
    liveFrom: today, classes: (day) => classesOn(day, now, source(bookings, sessions)),
  });
  const sample = createSampleModel({ templates: classTemplates, sessions: classSessions, packages: packageProducts, today });
  const todayOnly = { start: today, end: today };
  const lastWeek = { start: addDays(today, -6), end: today };
  const untilYesterday = { start: addDays(today, -6), end: yesterday };

  it("counts today from the store and leaves earlier days on the sample", () => {
    // Two classes have started; nobody is signed in yet, so they are held but no one has attended.
    expect(build().figures(todayOnly)).toMatchObject({
      groupSessions: 2, privateSessions: 0, sessions: 2, attended: 0, absent: 1, cancelled: 2,
      classesSource: "live", classesLive: { sessions: 2, attended: 0 },
    });
    const model = build(twoSignedIn());
    expect(model.figures(todayOnly)).toMatchObject({ sessions: 2, attended: 2, absent: 1, cancelled: 2, classesLive: { sessions: 2, attended: 2 } });
    const week = model.figures(lastWeek);
    const before = sample.figures(untilYesterday);
    expect(week.sessions).toBe(before.sessions + 2);
    expect(week.attended).toBe(before.attended + 2);
    expect(week.absent).toBe(before.absent + 1);
    expect(week.cancelled).toBe(before.cancelled + 2);
    expect(week).toMatchObject({ classesSource: "mixed", classesLive: { sessions: 2, attended: 2 } });
    expect(model.figures(untilYesterday)).toMatchObject({ sessions: before.sessions, attended: before.attended, classesSource: "sample", classesLive: null });
  });

  it("a private 签到 adds a session for its coach, and only outside the 小班课 filter", () => {
    const after = build(withStatus("r11", "已签到"));
    const coach = (model: ReturnType<typeof build>, filter?: ReportFilter) =>
      coachRows(model.figures(todayOnly, filter), instructors).find((row) => row.name === "吴安雅");
    expect(after.figures(todayOnly).privateSessions).toBe(1);
    expect(coach(after)?.privateSessions).toBe(1);
    expect(coach(after)!.sessions - coach(build())!.sessions).toBe(1);
    expect(after.figures(todayOnly, { type: "小班课", coach: ALL_COACHES }).privateSessions).toBe(0);
  });

  it("the coach filter keeps only that coach's classes", () => {
    expect(build().figures(todayOnly, { type: "全部", coach: "陈丽" })).toMatchObject({ groupSessions: 1, attended: 0, absent: 1 });
    expect(build(twoSignedIn()).figures(todayOnly, { type: "全部", coach: "吴安雅" })).toMatchObject({ groupSessions: 1, attended: 2, absent: 0 });
  });

  it("a class that matches no usual slot gets its own row, only in periods that include it", () => {
    const extra: ClassSession = { id: "x1", classId: "t2", instructor: "谭美", room: "B 馆", date: today, start: "11:00", end: "12:00", booked: 7, difficulty: 1, isVisible: true };
    const model = build(reservations, [...classSessions, extra]);
    const row = model.figures(todayOnly).slots.find((slot) => slot.time === "11:00");
    // No one is signed in to it, so it is held with no attendance yet.
    expect(row).toMatchObject({ classId: "t2", coach: "谭美", sessions: 1, attended: 0, classesPerWeek: 1 });
    expect(model.figures(untilYesterday).slots.some((slot) => slot.time === "11:00")).toBe(false);
    expect(model.figures(todayOnly, { type: "全部", coach: "陈丽" }).slots.some((slot) => slot.time === "11:00")).toBe(false);
  });
});

describe("seats a class has left", () => {
  const templates = [{ id: "t", capacity: 18 }];
  it("is the course's capacity less every seat taken, never below none", () => {
    expect(seatsLeft({ classId: "t", booked: 12 }, templates)).toBe(6);
    expect(seatsLeft({ classId: "t", booked: 18 }, templates)).toBe(0);
    expect(seatsLeft({ classId: "t", booked: 20 }, templates)).toBe(0);
    expect(seatsLeft({ classId: "unknown", booked: 99 }, templates)).toBe(Infinity);
  });

  it("finds the booked one-to-one class full in the seed, and no group class", () => {
    const full = classSessions.filter((session) => seatsLeft(session, classTemplates) === 0).map((session) => session.id);
    expect(full).toEqual(["s11"]);
  });
});

describe("预约管理's order", () => {
  const today = "2026-12-21";
  const booking = (id: string, date: string, time: string, extra: Partial<Reservation> = {}) =>
    ({ id, date, time, sessionId: `${date}-${time}`, status: "已确认" as Reservation["status"], bookedAt: "2026-12-20 10:00", ...extra });
  const order = (list: ReturnType<typeof booking>[]) => [...list].sort(byClassTime(today)).map((item) => item.id);

  it("today first, then the days ahead soonest first, then earlier days latest first", () => {
    expect(order([
      booking("past-old", "2026-12-18", "10:00"), booking("next-week", "2026-12-28", "09:00"), booking("today-late", today, "18:30"),
      booking("tomorrow", "2026-12-22", "06:30"), booking("today-early", today, "07:00"), booking("yesterday", "2026-12-20", "20:00"),
    ])).toEqual(["today-early", "today-late", "tomorrow", "next-week", "yesterday", "past-old"]);
  });

  it("within a class, seat holders before cancellations, then in the order they were booked", () => {
    expect(order([
      booking("cancelled", today, "07:00", { status: "已取消", bookedAt: "2026-12-19 08:00" }),
      booking("late", today, "07:00", { bookedAt: "2026-12-20 21:00" }),
      booking("early", today, "07:00", { status: "未到", bookedAt: "2026-12-19 09:00" }),
    ])).toEqual(["early", "late", "cancelled"]);
  });

  it("puts the seed's bookings in class order", () => {
    const sorted = [...reservations].sort(byClassTime(localDate()));
    const days = sorted.map((item) => item.date);
    expect(days).toEqual([...days].sort());
    expect(sorted[0]).toMatchObject({ sessionId: "s1", status: "已确认" });
  });
});

describe("classes that ended with members still 待签到", () => {
  it("lists ended classes with 已确认 bookings, earliest first, and drops them once everyone is signed in or 缺席", () => {
    // s1 (07:00–08:00) has 4 waiting, s2 (09:30–10:45) has 2; at 08:30 only s1 is over.
    expect(endedWithWaiting(at("08:30"), source()).map((item) => [item.session.id, item.waiting])).toEqual([["s1", 4]]);
    expect(endedWithWaiting(noon, source()).map((item) => [item.session.id, item.className, item.waiting])).toEqual([["s1", "晨间流动", 4], ["s2", "舒缓基础", 2]]);
    expect(endedWithWaiting(at("07:59"), source())).toEqual([]);
    const done = ["r1", "r12", "r13"].reduce((list, id) => withStatus(id, "已签到", list), withStatus("r14", "未到"));
    expect(endedWithWaiting(noon, source(done)).map((item) => item.session.id)).toEqual(["s2"]);
  });

  it("全部签到 signs in exactly the bell's 待签到: the class's 已确认 bookings, not 缺席 or 已取消", () => {
    expect(waitingBookings("s1", reservations).map((item) => item.member)).toEqual(["林晓", "孙菲", "叶青", "冯露"]);
    expect(waitingBookings("s1", withStatus("r13", "未到")).map((item) => item.id)).toEqual(["r1", "r12", "r14"]);
    expect(waitingBookings("s2", reservations).map((item) => item.id)).toEqual(["r15", "r16"]);
    for (const item of endedWithWaiting(noon, source())) expect(item.waiting).toBe(waitingBookings(item.session.id, reservations).length);
  });
});

describe("其余标记缺席", () => {
  it("takes the class's 待签到 bookings only once the class has started, leaving those signed in alone", () => {
    const rest = (now: string, bookings: Reservation[] = reservations) => waitingBookings("s1", bookings).filter((item) => canMarkAbsent(item, now)).map((item) => item.member);
    expect(rest(at("06:59"))).toEqual([]);
    expect(rest(at("08:30"))).toEqual(["林晓", "孙菲", "叶青", "冯露"]);
    expect(rest(at("08:30"), twoSignedIn())).toEqual(["叶青", "冯露"]);
  });
});

describe("签到 progress on 概览 and 排课", () => {
  it("shows nothing before a class starts, then 签到 x/booked with what is still 待签到 or 未到", () => {
    expect(checkInProgress(classStatus(session("s1"), at("06:59"), source()))).toBeNull();
    expect(checkInProgress(classStatus(session("s1"), noon, source()))).toEqual({ text: "签到 0/4 · 待签到 4", short: "签到 0/4", detail: "待签到 4", pending: true });
    expect(checkInProgress(classStatus(session("s1"), noon, source(twoSignedIn())))).toEqual({ text: "签到 2/4 · 待签到 2", short: "签到 2/4", detail: "待签到 2", pending: true });
    expect(checkInProgress(classStatus(session("s2"), noon, source()))).toEqual({ text: "签到 0/3 · 待签到 2 · 未到 1", short: "签到 0/3", detail: "待签到 2 · 未到 1", pending: true });
    const done = ["r1", "r12", "r13"].reduce((list, id) => withStatus(id, "已签到", list), withStatus("r14", "未到"));
    expect(checkInProgress(classStatus(session("s1"), noon, source(done)))).toEqual({ text: "签到 3/4 · 未到 1", short: "签到 3/4", detail: "未到 1", pending: false });
    const all = ["r1", "r12", "r13", "r14"].reduce((list, id) => withStatus(id, "已签到", list), reservations);
    expect(checkInProgress(classStatus(session("s1"), noon, source(all)))).toEqual({ text: "签到 4/4", short: "签到 4/4", detail: "", pending: false });
  });

  it("gives a private session 待签到, 已签到 or 未到 once it has started", () => {
    const s11 = session("s11");
    expect(checkInProgress(classStatus(s11, `${s11.date} 00:00`, source()))).toBeNull();
    expect(checkInProgress(classStatus(s11, "9999-12-31 23:59", source()))).toEqual({ text: "待签到", short: "待签到", detail: "", pending: true });
    expect(checkInProgress(classStatus(s11, "9999-12-31 23:59", source(withStatus("r11", "已签到"))))).toMatchObject({ text: "已签到", pending: false });
    expect(checkInProgress(classStatus(s11, "9999-12-31 23:59", source(withStatus("r11", "未到"))))).toMatchObject({ text: "未到", pending: false });
  });
});

describe("cancelling a class", () => {
  it("cancels its bookings still 已确认 and leaves 已取消 ones alone", () => {
    const plan = classCancellation(["s1"], reservations);
    expect(plan.cancel.map((item) => item.member)).toEqual(["林晓", "孙菲", "叶青", "冯露"]);
    expect(plan.blocked).toEqual([]);
    // Several classes at once, as when a course is deleted: 吴桐's 未到 at s2 means it has taken place.
    const both = classCancellation(["s1", "s2"], reservations);
    expect(both.cancel.map((item) => item.id)).toEqual(["r1", "r12", "r13", "r14", "r15", "r16"]);
    expect(both.blocked.map((item) => item.id)).toEqual(["r10"]);
  });

  it("is refused once anyone was signed in or marked 未到: the class has taken place", () => {
    expect(classCancellation(["s1"], twoSignedIn()).blocked.map((item) => item.member)).toEqual(["林晓", "孙菲"]);
    expect(classCancellation(["s2"], reservations).blocked.map((item) => item.member)).toEqual(["吴桐"]);
  });
});

describe("moving a class", () => {
  it("counts a new date, start or course as a move, not a new coach or room", () => {
    const s1 = session("s1");
    expect(classMoved(s1, { ...s1, start: "09:00" })).toBe(true);
    expect(classMoved(s1, { ...s1, date: addDays(s1.date, 1) })).toBe(true);
    expect(classMoved(s1, { ...s1, classId: "t2" })).toBe(true);
    expect(classMoved(s1, { ...s1, instructor: "陈丽", room: "C 馆" } as ClassSession)).toBe(false);
  });

  it("moves the class's bookings to its new date, time and name, and no others", () => {
    const moved = { ...session("s1"), date: addDays(today, 1), start: "09:00" };
    const after = bookingsAfterMove(reservations, moved, "晨间流动");
    for (const item of after.filter((booking) => booking.sessionId === "s1")) expect(item, item.id).toMatchObject({ date: addDays(today, 1), time: "09:00", className: "晨间流动" });
    expect(after.filter((booking) => booking.sessionId !== "s1")).toEqual(reservations.filter((booking) => booking.sessionId !== "s1"));
    // So 签到 and 缺席 follow the new time.
    const r1 = after.find((booking) => booking.id === "r1")!;
    expect(canMarkAbsent(r1, at("08:30"))).toBe(false);
    expect(canMarkAbsent(r1, `${addDays(today, 1)} 09:00`)).toBe(true);
  });
});

describe("a coach's upcoming classes (停用 waits for them)", () => {
  it("lists the classes that haven't started, soonest first", () => {
    for (const coach of ["吴安雅", "陈丽", "谭美", "拉吉"]) {
      const upcoming = coachUpcomingClasses(coach, classSessions, noon);
      const expected = classSessions.filter((item) => item.instructor === coach && `${item.date} ${item.start}` > noon);
      expect(upcoming.map((item) => item.id).sort(), coach).toEqual(expected.map((item) => item.id).sort());
      const times = upcoming.map((item) => `${item.date} ${item.start}`);
      expect(times, coach).toEqual([...times].sort());
    }
    // 陈丽's 09:30 class today has started by noon, so it no longer holds her up.
    expect(coachUpcomingClasses("陈丽", classSessions, noon).some((item) => item.id === "s2")).toBe(false);
    expect(coachUpcomingClasses("陈丽", classSessions, at("09:00")).some((item) => item.id === "s2")).toBe(true);
    expect(coachUpcomingClasses("苏菲娅", classSessions, noon)).toEqual([]);
  });
});

describe("renaming a coach", () => {
  it("keeps their classes and sample history under the new name, with the same numbers", () => {
    const renamedSessions = classSessions.map((item) => item.instructor === "吴安雅" ? { ...item, instructor: "吴老师" } : item);
    const renamedCoaches = instructors.map((item) => item.name === "吴安雅" ? { ...item, name: "吴老师" } : item);
    const period = { start: addDays(today, -27), end: addDays(today, 6) };
    const rows = (sessions: ClassSession[], coaches: typeof instructors) => coachRows(
      createSampleModel({ templates: classTemplates, sessions, packages: packageProducts, today, coachName: sampleCoachName(coaches) }).figures(period), coaches,
    ).map((row) => [row.name, row.sessions, row.groupSessions, row.privateSessions, row.attended]);
    const before = rows(classSessions, instructors);
    const after = rows(renamedSessions, renamedCoaches);
    expect(after.map((row) => row[0])).toContain("吴老师");
    expect(after.map((row) => row[0])).not.toContain("吴安雅");
    expect(after.map(([name, ...rest]) => [name === "吴老师" ? "吴安雅" : name, ...rest])).toEqual(before);
  });
});
