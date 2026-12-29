import { active, date, elapsed, hit, Item, make, plus, Session } from "./model";
import { addDays, startOfDay, format } from "date-fns";
export function goalValue(i: Item, items: Item[]) {
  const linked = items.filter((x) => active(x) && x.goal === i.id);
  if (i.aggregate === "Tasks")
    return linked.filter((x) => x.kind === "Task" && x.done).length;
  if (i.aggregate === "Habit checks")
    return linked
      .filter((x) => x.kind === "Habit")
      .reduce(
        (s, h) => s + Object.keys(h.logs || {}).filter((d) => hit(h, d)).length,
        0,
      );
  if (i.aggregate === "Milestones")
    return i.check?.split("\n").filter((x) => x.startsWith("[x] ")).length || 0;
  if (i.aggregate === "Minutes")
    return linked
      .filter((x) => x.kind === "Time")
      .reduce((s, t) => s + (t.minutes || 0), 0);
  return i.value || 0;
}
export function splitTask(i: Item, lines: string) {
  return lines
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((title) => ({
      ...make("Task", i.day, title),
      parent: i.id,
      scheduled: i.scheduled,
      goal: i.goal,
      project: i.project,
      priority: i.priority,
    }));
}
export function rollovers(rows: Item[], today: string, limit = 0) {
  const pending = rows.filter((i) => active(i) && i.kind === "Task" && !i.done);
  const free = limit
    ? Math.max(
        0,
        limit - pending.filter((i) => (i.scheduled || i.day) === today).length,
      )
    : Infinity;
  return pending
    .filter(
      (i) =>
        i.scheduled &&
        i.scheduled < today &&
        i.priority !== "High" &&
        !i.repeat,
    )
    .sort((a, b) => a.scheduled!.localeCompare(b.scheduled!))
    .slice(0, free)
    .map((i) => ({ ...i, scheduled: today }));
}
export function paused(s: Session, t = Date.now()): Session {
  const used = elapsed(s, t),
    delta = used - s.elapsed;
  return {
    ...s,
    start: 0,
    elapsed: used,
    segments: [
      ...(s.segments || []),
      ...(delta > 0 ? [[s.start, s.start + delta] as [number, number]] : []),
    ],
  };
}
export function entries(s: Session, t = Date.now()) {
  const blocks = paused(s, t).segments || [];
  const old = Math.max(
    0,
    s.elapsed - (s.segments || []).reduce((n, [a, b]) => n + b - a, 0),
  );
  if (old) blocks.unshift([(s.start || t) - old, s.start || t]);
  const result: Item[] = [];
  for (const [from, to] of blocks) {
    let start = from;
    while (start < to) {
      const end = Math.min(+addDays(startOfDay(start), 1), to);
      const day = date(new Date(start)),
        last = result.at(-1);
      const row =
        last?.day === day
          ? last
          : {
              ...make("Time", day, s.title),
              minutes: 0,
              at: format(start, "HH:mm"),
              task: s.task,
              project: s.project,
              category: s.mode,
              body:
                s.notes +
                "\nInterruptions: " +
                s.interruptions +
                (s.appSamples?.length
                  ? "\nWhole session · " +
                    (s.switches || 0) +
                    " sampled switches\n" +
                    s.appSamples
                      .map(([app, n]) => app + " · " + n + " samples")
                      .join("\n")
                  : ""),
            };
      row.minutes = (row.minutes || 0) + (end - start) / 60000;
      if (row !== last) result.push(row);
      start = end;
    }
  }
  return result;
}
export type Reading = { time: string; value: string };
export function readings(i: Item, d: string): Reading[] {
  const list: Reading[] = JSON.parse(i.readings || "{}")[d] || [];
  return list.length
    ? list
    : i.logs?.[d] !== undefined
      ? [{ time: "", value: i.logs[d] }]
      : [];
}
export function recordReadings(i: Item, d: string, values: Reading[]) {
  const logs = { ...i.logs };
  if (!values.length) delete logs[d];
  else
    logs[d] = ["Text", "Selection", "Date", "Boolean", "Rating"].includes(
      i.type || "",
    )
      ? values.at(-1)!.value
      : String(+values.reduce((s, r) => s + Number(r.value), 0).toFixed(8));
  return {
    ...i,
    logs,
    readings: JSON.stringify({
      ...JSON.parse(i.readings || "{}"),
      [d]: values,
    }),
  };
}
