import { wallTime } from "./clock";
import ICAL from "ical.js";
import { fromZonedTime, formatInTimeZone } from "date-fns-tz";
import {
  addDays,
  addMonths,
  addYears,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  format,
  parseISO,
} from "date-fns";
export const kinds = [
  "Task",
  "Event",
  "Note",
  "Project",
  "Goal",
  "Habit",
  "Time",
  "Journal",
  "Tracker",
  "Review",
  "Reminder",
  "Transaction",
  "Budget",
  "Executive",
] as const;
export type Kind = (typeof kinds)[number];
export type Item = {
  id: string;
  kind: Kind;
  title: string;
  created: string;
  updated: string;
  day?: string;
  start?: string;
  end?: string;
  at?: string;
  until?: string;
  body?: string;
  rich?: string;
  tags?: string;
  category?: string;
  location?: string;
  priority?: string;
  status?: string;
  minutes?: number;
  done?: string;
  archived?: boolean;
  trashed?: string;
  project?: string;
  task?: string;
  goal?: string;
  note?: string;
  dependency?: string;
  repeat?: string;
  interval?: number;
  target?: number;
  unit?: string;
  value?: number;
  logs?: Record<string, string>;
  days?: string;
  favorite?: boolean;
  remind?: string;
  dismissed?: string;
  type?: string;
  check?: string;
  template?: boolean;
  count?: number;
  chart?: string;
  zone?: string;
  capacity?: number;
  assignee?: string;
  book?: string;
  bill?: string;
  account?: string;
  contact?: string;
  nextStep?: string;
  direction?: string;
  cleared?: string;
  position?: string;
  weekdays?: string;
  sourceUid?: string;
  extraDays?: string;
  extraStarts?: string;
  zoneData?: string;
  override?: string;
  calendarData?: string;
  scheduled?: string;
  parent?: string;
  skip?: string;
  links?: string;
  aggregate?: string;
  grace?: number;
  readings?: string;
  markdown?: string;
};
export type Session = {
  task?: string;
  project?: string;
  title: string;
  mode: string;
  start: number;
  elapsed: number;
  segments?: [number, number][];
  duration: number;
  notes: string;
  interruptions: number;
  appSamples?: [string, number][];
  lastApp?: string;
  switches?: number;
  trackApps?: boolean;
};
export type Pref = {
  rules?: import("./Rules").Rule[];
  theme: string;
  charts?: {
    name: string;
    metric: string;
    scope: string;
    style: string;
    group: string;
  }[];
  schedules?: { name: string; days: string; minutes: number; away: string }[];
  rail?: boolean;
  name?: string;
  limit?: number;
  rollover?: boolean;
  routine?: { day: string; mode: string; ids: string[] };
  company?: boolean;
  briefHome?: boolean;
  briefUnit?: string;
  lastRecord?: string;
  autoLock?: number;
  retention?: number;
  idle?: number;
  hotkey?: boolean;
  views?: {
    name: string;
    priority: string;
    project: string;
    q: string;
    tab: string;
  }[];
  layouts?: {
    name: string;
    widgets: string[];
    wide: string[];
    context: boolean;
  }[];
  compact: boolean;
  scale: number;
  minutes: number;
  week: 0 | 1;
  priority: string;
  accent: string;
  pins: string[];
  widgets: string[];
  wide: string[];
  context: boolean;
  focus?: string;
  background?: boolean;

  quiet?: boolean;
  muteFrom?: string;
  muteTo?: string;
  capture: string;
  noRepeat?: boolean;
  recent?: string[];
  saved?: string[];
  workStart: number;
  workEnd: number;
  dense?: boolean;
  still?: boolean;
};
export const widgets = [
  "Agenda",
  "Priority tasks",
  "Daily notes",
  "Active projects",
  "Upcoming deadlines",
  "Habits",
  "Momentum",
];
export const layouts: Record<string, string[]> = {
  "Minimal Focus": widgets.slice(0, 3),
  "Balanced Productivity": widgets.slice(0, 5),
  "Comprehensive Overview": widgets,
};
export const defaults: Pref = {
  theme: "Dark",
  idle: 0,
  autoLock: 0,
  retention: 30,
  limit: 0,
  compact: true,
  scale: 100,
  minutes: 25,
  week: 1,
  priority: "Normal",
  accent: "#e32929",
  pins: [],
  widgets: widgets.slice(0, 3),
  wide: ["Daily notes"],
  context: true,
  capture: "Space",
  workStart: 9,
  workEnd: 17,
};
export const date = (d = new Date()) => format(d, "yyyy-MM-dd");
export const plus = (day: string, n = 1) => date(addDays(parseISO(day), n));
export const now = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();
export function make(kind: Kind, day = "", title = ""): Item {
  return { kind, id: uid(), title, day, created: now(), updated: now() };
}
export const order = ["High", "Normal", "Low"];
export const active = (i: Item) => !i.archived && !i.template;
export const rank = (a: Item, b: Item) =>
  Number(!!a.done) - Number(!!b.done) ||
  order.indexOf(a.priority || "Normal") -
    order.indexOf(b.priority || "Normal") ||
  (a.day || "z").localeCompare(b.day || "z");
export const percent = (a: number, b: number) =>
  b ? Math.round((100 * a) / b) + "%" : "—";
export const mins = (n: number) =>
  n < 60
    ? Math.round(n) + "m"
    : Math.floor(n / 60) + "h " + Math.round(n % 60) + "m";
export const elapsed = (s: Session, t = Date.now()) =>
  Math.min(
    s.duration || Infinity,
    s.elapsed + (s.start ? Math.max(0, t - s.start) : 0),
  );
export function next(i: Item, n = 1) {
  if (!i.day || !i.repeat) return "";
  const d = parseISO(i.day),
    k = n * Math.max(1, i.interval || 1);
  return date(
    i.repeat === "Yearly"
      ? addYears(d, k)
      : i.repeat === "Monthly"
        ? addMonths(d, k)
        : addDays(d, i.repeat === "Weekly" ? 7 * k : k),
  );
}
export const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const zones = new Map<string, ICAL.Timezone>();
function instant(i: Item, src: string) {
  const value = src + "T" + i.at + ":00";
  if (i.zoneData) {
    let zone = zones.get(i.zoneData);
    if (!zone) {
      const component = new ICAL.Component(ICAL.parse(i.zoneData));
      if (
        component.name !== "vtimezone" ||
        component.getFirstPropertyValue("tzid") !== i.zone
      )
        throw Error("Invalid time zone definition");
      zone = new ICAL.Timezone(component);
      if (zones.size >= 32) zones.clear();
      zones.set(i.zoneData, zone);
    }
    return new Date(
      Date.parse(value + "Z") -
        zone.utcOffset(ICAL.Time.fromString(value, null)) * 1000,
    );
  }
  return fromZonedTime(value, i.zone || localZone);
}
export function eventTime(i: Item, sourceDay: string, zone = localZone) {
  if (!i.at || !i.zone || zone === i.zone) return { day: sourceDay, at: i.at };
  const t = instant(i, sourceDay);
  return {
    day: formatInTimeZone(t, zone, "yyyy-MM-dd"),
    at: formatInTimeZone(t, zone, "HH:mm"),
  };
}
export function occurrence(i: Item, d: string, zone = localZone) {
  if (!i.zone || !i.at || i.zone === zone) return anchored(i, d) ? d : "";
  if (!i.repeat && !i.extraDays && !i.end && i.day)
    return anchored(i, i.day) && eventTime(i, i.day, zone).day === d
      ? i.day
      : "";
  for (const delta of [0, 1, -1, 2, -2]) {
    const sourceDay = delta ? plus(d, delta) : d;
    if (anchored(i, sourceDay) && eventTime(i, sourceDay, zone).day === d)
      return sourceDay;
  }
  return "";
}
const segmentCache = new WeakMap<Item, Map<string, Item[]>>();
export function segments(i: Item, d: string): Item[] {
  if (i.kind !== "Event") return [i];
  let cache = segmentCache.get(i);
  if (!cache) {
    cache = new Map();
    segmentCache.set(i, cache);
  }
  const hit = cache.get(d);
  if (hit) return hit;
  const result = baseSegments(i, d);
  if (i.extraStarts) {
    for (const wall of i.extraStarts.split(",")) {
      const day = wall.slice(0, 10),
        at = wall.slice(11, 16);
      if (!at || at === i.at) continue;
      result.push(
        ...baseSegments(
          {
            ...i,
            day,
            at,
            extraStarts: undefined,
            repeat: undefined,
            extraDays: undefined,
            end: undefined,
            skip: undefined,
          },
          d,
        ),
      );
    }
    result.sort((a, b) => (a.at || "").localeCompare(b.at || ""));
  }
  if (cache.size >= 64) cache.clear();
  cache.set(d, result);
  return result;
}
const dayLengths = new Map<string, number>();
function dayMinutes(d: string) {
  if (dayLengths.has(d)) return dayLengths.get(d)!;
  const start = parseISO(d),
    length = (addDays(start, 1).getTime() - start.getTime()) / 60000;
  if (dayLengths.size > 730) dayLengths.clear();
  dayLengths.set(d, length);
  return length;
}
function baseSegments(i: Item, d: string): Item[] {
  if (i.kind !== "Event") return [i];
  if (!i.at) return occurrence(i, d) ? [i] : [];
  const length = i.minutes || 60;
  const rows: Item[] = [];
  const [hour, minute] = i.at.split(":").map(Number);
  const foreign = i.zone && i.zone !== localZone;
  if (!foreign && hour * 60 + minute + length <= 1440 && dayMinutes(d) === 1440)
    return anchored(i, d) ? [{ ...i, day: d }] : [];
  const single = !i.repeat && !i.extraDays && !i.end;
  if (single && i.day) {
    const span = Math.ceil(length / 1440);
    if (
      (d < i.day && !foreign) ||
      (i.day.slice(0, 4) !== d.slice(0, 4) &&
        Math.abs(+i.day.slice(0, 4) - +d.slice(0, 4)) > 2 &&
        span < 366)
    )
      return [];
    const days = Math.round((Date.parse(d) - Date.parse(i.day)) / 86400000);
    if (days < -2 || days > span + 2) return [];
  }
  const start = parseISO(d).getTime(),
    end = addDays(new Date(start), 1).getTime();
  const lookback = Math.min(366, Math.ceil(length / 1440) + 1);
  for (let offset = single ? 0 : lookback; offset >= 0; offset--) {
    const day = offset ? plus(d, -offset) : d,
      src = single ? i.day : occurrence(i, day);
    if (!src || (single && !anchored(i, src))) continue;
    const from = instant(i, src).getTime();
    const a = Math.max(from, start),
      b = Math.min(from + length * 60000, end);
    if (b > a)
      rows.push({
        ...i,
        day: d,
        at: format(a, "HH:mm"),
        minutes: (b - a) / 60000,
      });
  }
  return rows;
}
export function occurs(i: Item, d: string) {
  return i.kind === "Event" ? segments(i, d).length > 0 : !!occurrence(i, d);
}
export function localized(i: Item, d: string): Item {
  return segments(i, d)[0] || i;
}
function anchored(i: Item, d: string) {
  if (i.skip?.split(",").includes(d)) return false;
  if (i.extraDays?.split(",").includes(d)) return true;
  if (!i.day || d < i.day) return false;
  if (d === i.day || (i.end && d <= i.end)) return true;
  if (!i.repeat || (i.until && d > i.until)) return false;
  const a = parseISO(d),
    b = parseISO(i.day);
  if (i.repeat === "Monthly" && i.position && i.weekdays) {
    const delta = differenceInCalendarMonths(a, b);
    if (
      delta % (i.interval || 1) ||
      (i.count && delta / (i.interval || 1) >= i.count)
    )
      return false;
    const dates: number[] = [];
    const cursor = new Date(a.getFullYear(), a.getMonth(), 1);
    while (cursor.getMonth() === a.getMonth()) {
      if (
        i.weekdays.includes(
          ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][cursor.getDay()],
        )
      )
        dates.push(cursor.getDate());
      cursor.setDate(cursor.getDate() + 1);
    }
    return (
      dates.at(+i.position > 0 ? +i.position - 1 : +i.position) === a.getDate()
    );
  }
  if (i.repeat === "Weekly" && i.days) {
    const offset = (b.getDay() + 6) % 7,
      dayIndex = (a.getDay() + 6) % 7;
    const weeks = Math.floor((differenceInCalendarDays(a, b) + offset) / 7);
    if (weeks % (i.interval || 1) || !i.days.includes(String(a.getDay())))
      return false;
    const indices = [
      ...new Set(i.days.split("").map((n) => (Number(n) + 6) % 7)),
    ];
    const before =
      (weeks / (i.interval || 1)) * indices.length -
      indices.filter((x) => x < offset).length +
      indices.filter((x) => x <= dayIndex).length;
    return !i.count || before <= i.count;
  }
  const diff =
    i.repeat === "Yearly"
      ? a.getFullYear() - b.getFullYear()
      : i.repeat === "Monthly"
        ? differenceInCalendarMonths(a, b)
        : differenceInCalendarDays(a, b) / (i.repeat === "Weekly" ? 7 : 1);
  const n = Math.floor(diff / (i.interval || 1));
  if (i.count && n >= i.count) return false;
  return (
    next(i, n) === d ||
    !!(
      i.end &&
      d >= next(i, n) &&
      d <= plus(next(i, n), differenceInCalendarDays(parseISO(i.end), b))
    )
  );
}
export function entry(
  title: string,
  today = date(),
): { title: string; day: string; at?: string; remind?: string } {
  const timed = title.match(
    /^(.+?)\s+at\s+(?:(0?[1-9]|1[0-2])(?::([0-5]\d))?\s*(am|pm)|([01]?\d|2[0-3]):([0-5]\d))$/i,
  );
  if (timed) {
    const base = entry(timed[1], today);
    const at = timed[4]
      ? wallTime(+timed[2], timed[3] || "00", timed[4].toUpperCase())
      : timed[5].padStart(2, "0") + ":" + timed[6];
    return {
      ...base,
      day: base.day || today,
      at,
      remind: (base.day || today) + "T" + at,
    };
  }
  const relative = title.match(/^(.+?)\s+in\s+(\d{1,3})\s+days?$/i);
  if (relative) return { title: relative[1], day: plus(today, +relative[2]) };
  const weekday = title.match(
    /^(.+?)\s+(?:next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/i,
  );
  if (weekday) {
    const idx = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(
      weekday[2].toLowerCase().slice(0, 3),
    );
    return {
      title: weekday[1],
      day: plus(today, (idx - parseISO(today).getDay() + 7) % 7 || 7),
    };
  }
  const m = title.match(/\s+(today|tomorrow|\d{4}-\d\d-\d\d)$/i);
  if (!m) return { title, day: "" };
  const when = m[1].toLowerCase();
  return {
    title: title.slice(0, -m[0].length),
    day:
      when === "today"
        ? today
        : when === "tomorrow"
          ? plus(today)
          : isNaN(+parseISO(when))
            ? ""
            : when,
  };
}
export const due = (i: Item, d: string) =>
  d >= (i.day || i.created.slice(0, 10)) &&
  (i.days || "0123456").includes(String(parseISO(d).getDay()));
export const hit = (i: Item, d: string) =>
  Number(i.logs?.[d] || 0) >= (i.target || 1);
export function streak(i: Item, d: string) {
  let misses = 0;
  let current = 0,
    longest = 0,
    run = 0,
    total = 0,
    count = 0;
  for (let a = i.day || i.created.slice(0, 10); a <= d; a = plus(a)) {
    if (!due(i, a)) continue;
    total++;
    if (hit(i, a)) {
      misses = 0;
      run++;
      count++;
    } else if (a !== d && ++misses > (i.grace || 0)) run = 0;
    longest = Math.max(run, longest);
    current = run;
  }
  return { current, longest, rate: percent(count, total) };
}
export function available(items: Item[], start: number, end: number) {
  let pos = start * 60,
    busy = 0,
    conflicts = 0;
  const gaps: string[] = [];
  const stamp = (n: number) =>
    String(Math.floor(n / 60)).padStart(2, "0") +
    ":" +
    String(n % 60).padStart(2, "0");
  let latest = -1;
  for (const i of [...items].sort((a, b) =>
    (a.at || "").localeCompare(b.at || ""),
  )) {
    const [h, m] = (i.at || "00:00").split(":").map(Number),
      a = h * 60 + m,
      b = a + (i.at ? i.minutes || 60 : 1440);
    if (a < latest) conflicts++;
    latest = Math.max(b, latest);
    const left = Math.max(start * 60, a),
      right = Math.min(end * 60, b);
    if (right <= left) continue;
    if (left > pos) gaps.push(stamp(pos) + "–" + stamp(left));
    busy += Math.max(0, right - Math.max(left, pos));
    pos = Math.max(pos, right);
  }
  if (pos < end * 60) gaps.push(stamp(pos) + "–" + stamp(end * 60));
  return { busy, conflicts, gaps };
}
