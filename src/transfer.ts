import { ask } from "./Feedback";
import { localZone } from "./model";
import ICAL from "ical.js";
import { date, Item, kinds, make, now, uid } from "./model";
import { get, write, notify } from "./store";
import { format, parseISO } from "date-fns";
export function encode(type: string, items: Item[]) {
  if (type === "JSON") return JSON.stringify(items, null, 2);
  if (type === "Markdown")
    return items
      .map(
        (i) =>
          "# " +
          i.title +
          "\n\n" +
          i.kind +
          " · " +
          (i.day || "") +
          "\n\n" +
          (i.markdown || i.body || ""),
      )
      .join("\n\n---\n\n");
  if (type === "CSV") {
    const keys = [
      "kind",
      "title",
      "day",
      "at",
      "minutes",
      "category",
      "tags",
      "body",
      "done",
      "value",
      "unit",
      "logs",
      "book",
      "type",
      "account",
      "cleared",
      "assignee",
      "status",
      "target",
      "nextStep",
      "contact",
    ] as const;
    return [
      keys.join(","),
      ...items.map((i) =>
        keys
          .map((k) => {
            const v = String(
              k === "logs" ? JSON.stringify(i.logs || {}) : (i[k] ?? ""),
            );
            return (
              '"' +
              (/^[=+@\-\t\r]/.test(v) ? "'" : "") +
              v.replaceAll('"', '""') +
              '"'
            );
          })
          .join(","),
      ),
    ].join("\r\n");
  }
  const cal = new ICAL.Component("vcalendar");
  cal.addPropertyWithValue("version", "2.0");
  cal.addPropertyWithValue("prodid", "-//ARK OS//Local//EN");
  for (const i of items.filter(
    (x) => x.kind === "Event" && x.day && !x.archived && !x.template,
  )) {
    const ev = new ICAL.Event();
    ev.uid = i.sourceUid || i.id;
    if (i.calendarData) {
      const source = new ICAL.Component(ICAL.parse(i.calendarData));
      for (const p of [...source.getAllProperties()])
        if (
          p.name.startsWith("x-") ||
          [
            "recurrence-id",
            "rdate",
            "status",
            "transp",
            "class",
            "sequence",
            "url",
            "organizer",
            "attendee",
          ].includes(p.name)
        )
          ev.component.addProperty(p);
      for (const alarm of [...source.getAllSubcomponents("valarm")])
        ev.component.addSubcomponent(alarm);
    }
    if (
      i.remind &&
      !ev.component.getFirstSubcomponent("valarm") &&
      Number.isFinite(Date.parse(i.remind))
    ) {
      const a = new ICAL.Component("valarm");
      a.addPropertyWithValue("action", "DISPLAY");
      a.addPropertyWithValue("description", i.title);
      a.addPropertyWithValue(
        "trigger",
        ICAL.Time.fromJSDate(new Date(i.remind), true),
      );
      ev.component.addSubcomponent(a);
    }
    ev.summary = i.title;
    ev.description = i.body || "";
    ev.location = i.location || "";
    ev.startDate = ICAL.Time.fromString(
      i.day + (i.at ? "T" + i.at + ":00" : ""),
      null,
    );
    const end = ICAL.Time.fromString(
      (i.end || i.day) + (i.at ? "T" + i.at + ":00" : ""),
      null,
    );
    end.adjust(i.at ? 0 : 1, 0, i.at ? i.minutes || 60 : 0, 0);
    ev.endDate = end;
    if (i.repeat)
      ev.component.addPropertyWithValue(
        "rrule",
        ICAL.Recur.fromString(
          "FREQ=" +
            i.repeat.toUpperCase() +
            ";INTERVAL=" +
            (i.interval || 1) +
            (i.repeat === "Monthly" && i.position
              ? ";BYDAY=" + i.weekdays + ";BYSETPOS=" + i.position
              : "") +
            (i.repeat === "Weekly" && i.days
              ? ";BYDAY=" +
                i.days
                  .split("")
                  .map((n) => ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][+n])
                  .join(",")
              : "") +
            (i.count
              ? ";COUNT=" + i.count
              : i.until
                ? ";UNTIL=" +
                  i.until.replaceAll("-", "") +
                  (i.at ? "T235959" : "")
                : ""),
        ),
      );
    for (const day of (i.skip || "").split(",").filter(Boolean)) {
      ev.component.addPropertyWithValue(
        "exdate",
        ICAL.Time.fromString(day + (i.at ? "T" + i.at + ":00" : ""), null),
      );
    }
    if (i.at && i.zone)
      for (const key of ["dtstart", "dtend", "exdate"])
        for (const prop of ev.component.getAllProperties(key))
          prop.setParameter("tzid", i.zone);
    if (i.category) ev.component.addPropertyWithValue("categories", i.category);
    ev.component.addPropertyWithValue(
      "dtstamp",
      ICAL.Time.fromJSDate(new Date(i.updated), true),
    );
    cal.addSubcomponent(ev.component);
  }
  return cal.toString();
}
export function download(type: string, items: Item[]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([encode(type, items)], { type: "application/octet-stream" }),
  );
  a.download =
    "ARK-" + date() + "." + (type === "Markdown" ? "md" : type.toLowerCase());
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function decode(text: string, ics: boolean): Item[] {
  if (ics) {
    const components = new ICAL.Component(ICAL.parse(text)).getAllSubcomponents(
      "vevent",
    );
    const overrides = new Map<string, string[]>();
    for (const c of components) {
      if (!c.hasProperty("recurrence-id")) continue;
      const uid = String(c.getFirstPropertyValue("uid"));
      const day = String(c.getFirstPropertyValue("recurrence-id")).slice(0, 10);
      overrides.set(uid, [...(overrides.get(uid) || []), day]);
    }
    return components
      .filter((c) => c.getFirstPropertyValue("status") !== "CANCELLED")
      .map((c) => {
        const ev = new ICAL.Event(c),
          start = ev.startDate,
          rule = c.getFirstPropertyValue("rrule") as ICAL.Recur | null;
        const position = rule?.parts.BYSETPOS?.join(",") || "";
        const weekdays = rule?.parts.BYDAY?.join(",") || "";
        const positional =
          rule?.freq === "MONTHLY" && /^-?[1-5]$/.test(position) && !!weekdays;
        if (
          rule &&
          (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(rule.freq) ||
            Object.keys(rule.parts).some((k) =>
              positional
                ? !["BYDAY", "BYSETPOS"].includes(k)
                : k !== "BYDAY" || rule.freq !== "WEEKLY",
            ) ||
            (weekdays &&
              !/^(SU|MO|TU|WE|TH|FR|SA)(,(SU|MO|TU|WE|TH|FR|SA))*$/.test(
                weekdays,
              )))
        )
          throw Error("Unsupported recurrence rule");
        const extraDays = c
          .getAllProperties("rdate")
          .flatMap((p) =>
            p.getValues().map((t) => {
              if (String(t).slice(10) !== start.toString().slice(10))
                throw Error(
                  "Additional occurrences must use the series start time",
                );
              return String(t).slice(0, 10);
            }),
          )
          .join(",");
        const override = c.hasProperty("recurrence-id")
          ? String(c.getFirstPropertyValue("recurrence-id"))
          : "";
        const sourceUid = ev.uid || uid();
        const zone = String(
          c.getFirstProperty("dtstart")?.getParameter("tzid") ||
            (start.zone.tzid === "UTC" ? "UTC" : localZone),
        );
        try {
          new Intl.DateTimeFormat("en", { timeZone: zone });
        } catch {
          throw Error("Unknown zone " + zone);
        }
        const d = start.toString().slice(0, 10),
          day = d;
        const end = ev.endDate;
        const stamp = (t: ICAL.Time) =>
          Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
        const span = (stamp(end) - stamp(start)) / 60000;
        const endDay = new Date(stamp(end) - (start.isDate ? 86400000 : 0))
          .toISOString()
          .slice(0, 10);
        const exceptions = c
          .getAllProperties("exdate")
          .flatMap((p) => p.getValues().map((t) => String(t).slice(0, 10)));
        return {
          ...make("Event", day, ev.summary || "Event"),
          sourceUid,
          override,
          position,
          weekdays,
          extraDays,
          calendarData: c.toString(),
          body: ev.description || "",
          location: ev.location || "",
          at: start.isDate ? "" : start.toString().slice(11, 16),
          zone,
          category: String(c.getFirstPropertyValue("categories") || ""),
          skip: [
            ...new Set([
              ...exceptions,
              ...(override ? [] : overrides.get(sourceUid) || []),
            ]),
          ].join(","),
          end: start.isDate && endDay > day ? endDay : "",
          minutes: start.isDate ? 0 : Math.max(0, span),
          repeat: rule ? rule.freq[0] + rule.freq.slice(1).toLowerCase() : "",
          count: rule?.count || undefined,
          days: (rule?.parts.BYDAY || [])
            .map((s) =>
              String(["SU", "MO", "TU", "WE", "TH", "FR", "SA"].indexOf(s)),
            )
            .join(""),
          interval: rule?.interval || 1,
          until: rule?.until ? rule.until.toString().slice(0, 10) : "",
        };
      });
  }
  const rows = JSON.parse(text);
  if (!Array.isArray(rows)) throw Error("Expected ARK record array");
  const ids = new Set();
  for (const i of rows) {
    if (
      !i ||
      !kinds.includes(i.kind) ||
      typeof i.id !== "string" ||
      !i.id ||
      ["prefs", "timer", "__proto__"].includes(i.id) ||
      ids.has(i.id) ||
      typeof i.title !== "string" ||
      !i.title.trim() ||
      !i.created ||
      isNaN(Date.parse(i.created))
    )
      throw Error("Invalid or duplicate record");
    ids.add(i.id);
    for (const key of ["day", "start", "end", "until", "scheduled"])
      if (i[key] && date(parseISO(i[key])) !== i[key])
        throw Error("Invalid date");
    for (const [key, v] of Object.entries(i)) {
      if (
        ["favorite", "template", "archived"].includes(key)
          ? typeof v !== "boolean"
          : [
                "capacity",
                "target",
                "value",
                "minutes",
                "interval",
                "grace",
                "count",
              ].includes(key)
            ? typeof v !== "number"
            : key === "logs"
              ? !v ||
                typeof v !== "object" ||
                Object.values(v).some((x) => typeof x !== "string")
              : typeof v !== "string"
      )
        throw Error("Invalid " + key);
    }
    if (i.done && isNaN(Date.parse(i.done)))
      throw Error("Invalid completion date");
    if (
      i.repeat &&
      !["Daily", "Weekly", "Monthly", "Yearly"].includes(i.repeat)
    )
      throw Error("Unsupported repeat rule");
    if (
      i.interval !== undefined &&
      (!Number.isInteger(i.interval) || i.interval < 1 || i.interval > 1000)
    )
      throw Error("Invalid interval");
    if (i.count && (!Number.isInteger(i.count) || i.count < 1))
      throw Error("Invalid event count");
    if (i.zone) new Intl.DateTimeFormat("en", { timeZone: i.zone });
    if (i.at && !/^([01]\d|2[0-3]):[0-5]\d$/.test(i.at))
      throw Error("Invalid time");
    if (i.readings) {
      const obj = JSON.parse(i.readings);
      if (
        !obj ||
        Object.values(obj).some(
          (r) =>
            !Array.isArray(r) ||
            r.some(
              (x) =>
                typeof x?.value !== "string" || typeof x?.time !== "string",
            ),
        )
      )
        throw Error("Invalid tracker data");
    }
    if (i.rich) {
      const doc = JSON.parse(i.rich);
      if (doc?.type !== "doc" || !Array.isArray(doc.content))
        throw Error("Invalid note document");
      const check = (node: unknown, depth = 0) => {
        if (!node || typeof node !== "object" || depth > 64)
          throw Error("Invalid rich content");
        const n = node as Record<string, unknown>;
        if (
          typeof n.type !== "string" ||
          ![
            "doc",
            "paragraph",
            "blockquote",
            "bulletList",
            "orderedList",
            "listItem",
            "taskItem",
            "taskList",
            "text",
            "table",
            "tableHeader",
            "tableCell",
            "tableRow",
            "heading",
            "codeBlock",
            "horizontalRule",
            "hardBreak",
            "image",
          ].includes(n.type)
        )
          throw Error("Unknown rich content");
        if (n.type === "text" && typeof n.text !== "string")
          throw Error("Invalid text");
        if (n.content !== undefined) {
          if (!Array.isArray(n.content)) throw Error("Invalid node list");
          n.content.forEach((child) => check(child, depth + 1));
        }
        if (
          n.marks !== undefined &&
          (!Array.isArray(n.marks) ||
            n.marks.some((m) => !m || typeof m.type !== "string"))
        )
          throw Error("Invalid formatting");
      };
      check(doc);
    }
  }
  return rows;
}
export async function readFile(f: File) {
  if (f.size > 50000000) throw Error("Import files up to 50 MB.");
  const rows = decode(await f.text(), f.name.toLowerCase().endsWith(".ics"));
  const key = (i: Item) =>
    JSON.stringify([i.sourceUid || i.id, i.override || ""]);
  const seen = new Set(
    get()
      .items.filter((i) => i.kind === "Event")
      .map(key),
  );
  const ids = new Set(get().items.map((i) => i.id));
  const fresh = rows.filter((i) => {
    if (ids.has(i.id) || (i.kind === "Event" && seen.has(key(i)))) return false;
    if (i.kind === "Event") seen.add(key(i));
    return true;
  });
  if (!fresh.length) return notify("No new records");
  if (
    (await ask(
      "Import records?",
      "Add " +
        fresh.length +
        " records to this workspace? Existing IDs will be skipped.",
      "Import",
    )) &&
    (await write(...fresh))
  )
    notify("Import complete");
}
