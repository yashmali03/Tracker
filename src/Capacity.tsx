import { useState } from "react";
import { format, parseISO, isValid } from "date-fns";
import { active, date, Item, plus, rank, mins, Pref } from "./model";
import { notify, prefs, useApp, write } from "./store";
import { ask } from "./Feedback";

type Calendar = NonNullable<Pref["schedules"]>[number];
const matches = (i: Item, name: string) =>
  i.assignee?.trim().toLowerCase() === name.trim().toLowerCase();
export function level(items: Item[], cal: Calendar, start: string) {
  const days = Array.from({ length: 14 }, (_, n) => plus(start, n));
  const tasks = items.filter((i) => i.kind === "Task" && active(i) && !i.done);
  const projects = new Map(
    items
      .filter((i) => active(i) && i.kind === "Project")
      .map((i) => [i.id, i]),
  );
  const away = new Set(cal.away.split(",").map((d) => d.trim()));
  const free = new Map(
    days.map((d) => [
      d,
      away.has(d) || !cal.days.includes(String(parseISO(d).getDay()))
        ? 0
        : cal.minutes,
    ]),
  );
  const load = new Map<string, number>();
  function reserve(t: Item, d: string) {
    const amount = t.minutes || 0;
    if (matches(t, cal.name)) free.set(d, (free.get(d) || 0) - amount);
    if (t.project)
      load.set(d + t.project, (load.get(d + t.project) || 0) + amount);
  }
  const movable: Item[] = [],
    unplaced: Item[] = [],
    moves: Item[] = [];
  const fixed = new Set(tasks.map((i) => i.dependency));
  for (const t of tasks) {
    const d = t.scheduled || t.day;
    if (!d || !free.has(d)) continue;
    if (
      matches(t, cal.name) &&
      t.minutes &&
      t.minutes > 0 &&
      !t.at &&
      !t.repeat &&
      !t.dependency &&
      !fixed.has(t.id) &&
      t.status !== "In progress" &&
      !t.remind
    )
      movable.push(t);
    else reserve(t, d);
  }
  movable.sort(
    (a, b) => (a.day || "z").localeCompare(b.day || "z") || rank(a, b),
  );
  for (const t of movable) {
    const original = (t.scheduled || t.day)!,
      project = projects.get(t.project || "");
    const fits = (d: string) =>
      d >= (project?.start || start) &&
      d <= (project?.day || "9999") &&
      d <= (t.day || "9999") &&
      free.get(d)! >= t.minutes! &&
      (!project?.capacity ||
        (load.get(d + project.id) || 0) + t.minutes! <= project.capacity);
    const day = fits(original) ? original : days.find(fits);
    if (!day) {
      unplaced.push(t);
      reserve(t, original);
      continue;
    }
    reserve(t, day);
    if (day !== original) moves.push({ ...t, scheduled: day });
  }
  return { moves, unplaced, free };
}
export function Capacity() {
  const { items, p, today, busy } = useApp();
  const calendars = p.schedules || [];
  const names = [
    ...new Set([
      ...items
        .filter((i) => active(i) && i.kind === "Task" && i.assignee?.trim())
        .map((i) => i.assignee!.trim()),
      ...calendars.map((c) => c.name),
    ]),
  ];
  const setup = (name: string) =>
    calendars.find((c) => c.name === name) || {
      name,
      days: "12345",
      minutes: Math.max(1, (p.workEnd - p.workStart) * 60),
      away: "",
    };
  const [cal, change] = useState<Calendar>(() => setup(names[0] || ""));
  const [result, preview] = useState<ReturnType<typeof level>>();
  if (!names.length) return null;
  const update = (c: Partial<Calendar>) => {
    change({ ...cal, ...c });
    preview(undefined);
  };
  const available = level(items, cal, today);
  async function apply() {
    if (
      !result ||
      JSON.stringify(result.moves) !== JSON.stringify(available.moves)
    ) {
      preview(undefined);
      return notify("Schedule changed. Preview again.");
    }
    if (
      (await ask(
        "Apply suggested dates?",
        available.moves.length +
          " tasks for " +
          cal.name +
          " will receive a new scheduled date. Deadlines stay unchanged.",
        "Apply dates",
      )) &&
      (await write(...available.moves))
    ) {
      preview(undefined);
      notify("Schedule updated");
    }
  }
  return (
    <details>
      <summary>Availability & workload</summary>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            cal.away.trim() &&
            cal.away
              .split(",")
              .some(
                (s) =>
                  !isValid(parseISO(s.trim())) ||
                  date(parseISO(s.trim())) !== s.trim(),
              )
          )
            return notify("Enter dates as YYYY-MM-DD separated by commas.");
          if (!cal.days) return notify("Select a working day.");
          if (
            await prefs({
              schedules: [...calendars.filter((c) => c.name !== cal.name), cal],
            })
          ) {
            preview(available);
            notify("Availability saved");
          }
        }}
      >
        <div className="fields">
          <label>
            Assignee
            <select
              value={cal.name}
              onChange={(e) => update(setup(e.target.value))}
            >
              {names.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Available minutes per working day
            <input
              required
              type="number"
              min={1}
              max={1440}
              value={cal.minutes || ""}
              onChange={(e) => update({ minutes: +e.target.value })}
            />
          </label>
        </div>
        <div className="actions">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((s, n) => (
            <button
              key={s}
              type="button"
              className={cal.days.includes(String(n)) ? "primary" : ""}
              aria-pressed={cal.days.includes(String(n))}
              onClick={() =>
                update({
                  days: cal.days.includes(String(n))
                    ? cal.days.replace(String(n), "")
                    : cal.days + n,
                })
              }
            >
              {s}
            </button>
          ))}
        </div>
        <label>
          Days off
          <input
            placeholder="YYYY-MM-DD, YYYY-MM-DD"
            value={cal.away}
            onChange={(e) => update({ away: e.target.value })}
          />
        </label>
        <p>
          Preview the next 14 days. Only estimated tasks with a date can move.
          Timed, recurring, linked dependencies, reminders and in-progress tasks
          stay in place. A task can move earlier within its project dates.
        </p>
        <button disabled={!!busy}>Save availability and preview</button>
      </form>
      {result && (
        <div className="stack">
          <b>
            {available.moves.length} suggested changes ·{" "}
            {available.unplaced.length} cannot fit
          </b>
          {available.moves.map((t) => (
            <div className="record" key={t.id}>
              <span className="grow">{t.title}</span>
              {mins(t.minutes!)} ·{" "}
              {format(parseISO(t.scheduled!), "EEE, MMM d")}
            </div>
          ))}
          {available.unplaced.map((t) => (
            <small key={t.id}>
              {t.title} · No available day before deadline
            </small>
          ))}
          {[...available.free]
            .filter(([, v]) => v < 0)
            .map(([d, v]) => (
              <small key={d} className="gold">
                {d} · {mins(-v)} over capacity
              </small>
            ))}
          {!!available.moves.length && (
            <button className="primary" disabled={!!busy} onClick={apply}>
              Apply dates
            </button>
          )}
        </div>
      )}
    </details>
  );
}
