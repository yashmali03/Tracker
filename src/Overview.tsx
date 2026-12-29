import { clockLabel } from "./clock";
import { memo, useEffect, useState } from "react";
import { format, parseISO, startOfWeek } from "date-fns";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Play,
  Plus,
  Check,
  Timer,
  Sun,
  CalendarDays,
  ArrowRight,
} from "lucide-react";
import {
  segments,
  active,
  Item,
  date,
  plus,
  occurs,
  mins,
  elapsed,
  percent,
  make,
} from "./model";
import {
  mobile,
  get,
  useApp,
  edit,
  go,
  add,
  complete,
  timer,
  prefs,
} from "./store";
import { Icon, Panel, Row } from "./ui";
const Landscape = memo(function Landscape() {
  // Layered ridges and individual pine silhouettes use deterministic geometry.
  const layers = Array.from({ length: 7 }, (_, n) => {
    const y = (x: number) =>
      146 +
      n * 24 +
      (Math.sin(x * 0.012 + n * 3) * 35 +
        Math.cos(x * 0.033 + n) * 9 +
        Math.sin(x * 0.085 + n) * 3 +
        Math.sin(x * 0.371 + n) * 1.6) *
        (n === 0 ? 1.4 : 1);
    let d = "M-5 400";
    for (let x = -5; x <= 370; x += 2) {
      const h =
        n < 3 ? 0 : (n - 2) ** 2 * (1 + Math.cos(33 * x + n) * 0.65) * 1.15;
      d += "L" + x + " " + y(x).toFixed(1);
      if (h)
        d +=
          "l-2 -1 1.4 -" +
          (h * 0.5).toFixed(1) +
          " -1 1 1.6 -" +
          (h * 0.5).toFixed(1) +
          " 2 " +
          h.toFixed(1);
    }
    return (
      <path
        key={n}
        d={d + "V400Z"}
        fill={
          [
            "#bcbcbc",
            "#999999",
            "#747474",
            "#545454",
            "#353535",
            "#202020",
            "#111111",
          ][n]
        }
      />
    );
  });
  return (
    <svg
      className="landscape"
      viewBox="0 0 360 350"
      preserveAspectRatio="none"
      aria-hidden
    >
      <linearGradient id="sky" x2="0" y2="1">
        <stop stopColor="#fafafa" />
        <stop offset=".48" stopColor="#e8e8e8" />
      </linearGradient>
      <rect width="360" height="350" fill="url(#sky)" />
      <circle cx="301" cy="116" r="26" fill="#e32929" />
      {layers}
    </svg>
  );
});
export function ClockCard() {
  const [t, tick] = useState(new Date());
  useEffect(() => {
    const h = setInterval(() => tick(new Date()), 10000);
    return () => clearInterval(h);
  }, []);
  return (
    <button
      className="scene"
      onClick={() => go(mobile ? "Daily brief" : "Today")}
    >
      <Landscape />
      <span className="sceneClock">
        {format(t, "h:mm")} <b>{format(t, "a")}</b>
        <small>{format(t, "EEEE, MMMM d")}</small>
      </span>
      <span className="sceneFoot">
        {mobile ? "Daily brief" : "Open today"} <ArrowUpRight />
      </span>
    </button>
  );
}
export function SessionCard({
  focus,
  project,
  spent,
}: {
  focus?: Item;
  project?: Item;
  spent: number;
}) {
  const { timer: s, p } = useApp();
  const [t, tick] = useState(Date.now);
  useEffect(() => {
    if (!s?.start) return;
    const h = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(h);
  }, [s?.start]);
  const used = s ? elapsed(s, t) : 0,
    seconds = Math.max(
      0,
      Math.ceil(
        (s ? (s.duration ? s.duration - used : used) : p.minutes * 60000) /
          1000,
      ),
    );
  const start = () => {
    if (!s) {
      timer({
        title: focus?.title || "Focus",
        task: focus?.id,
        project: focus?.project,
        mode: "Focus",
        duration: p.minutes * 60000,
        start: Date.now(),
        elapsed: 0,
        interruptions: 0,
        notes: "",
      });
    }
    go("Focus");
  };
  if (mobile)
    return (
      <section className="hero phoneFocus">
        <button className="focusChoice" onClick={() => go("Focus")}>
          <small>
            {s ? (s.start ? "In session" : "Paused") : "Focus timer"}
          </small>
          <span>{s?.title || focus?.title || "Choose a task"}</span>
        </button>
        <button
          className="phoneStart"
          aria-label={s ? "Open session" : "Start focus"}
          onClick={start}
        >
          <strong>
            {String(Math.floor(seconds / 60)).padStart(2, "0")}:
            {String(seconds % 60).padStart(2, "0")}
          </strong>
          <i>{s ? <ArrowUpRight /> : <Play fill="currentColor" />}</i>
        </button>
      </section>
    );
  return (
    <Panel
      title="Focus timer"
      cls="hero"
      action={
        <Icon label="Timer options" onClick={() => go("Focus")}>
          <ArrowUpRight />
        </Icon>
      }
    >
      <button
        onClick={start}
        className="timerTile"
        aria-label={s ? "Open session" : "Start focus"}
      >
        <span>
          {s ? (s.start ? "In session" : "Paused") : "Focus session"}
          <strong>
            {String(Math.floor(seconds / 60)).padStart(2, "0")}:
            {String(seconds % 60).padStart(2, "0")}
          </strong>
        </span>
        <i>
          <Play fill="currentColor" />
        </i>
      </button>
      <button
        className="focusTitle"
        onClick={() =>
          s ? go("Focus") : focus ? edit(focus) : add("Task", date())
        }
      >
        {s?.title || focus?.title || "Set your focus"}
      </button>
      <small>
        {s
          ? s.mode
          : focus
            ? [
                project?.title,
                focus.priority,
                focus.minutes
                  ? mins(Math.max(0, focus.minutes - spent)) + " left"
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : "Choose a task or start a free session."}
      </small>
      {!s &&
        (focus ? (
          <button className="link" onClick={() => complete(focus)}>
            <Check />
            Complete
          </button>
        ) : (
          <button className="link" onClick={() => add("Task", date())}>
            <Plus />
            Add task
          </button>
        ))}
    </Panel>
  );
}
export function Rings({ data }: { data: [string, number, number][] }) {
  return (
    <Panel
      title="Daily progress"
      cls="rings"
      action={
        <Icon label="Open analytics" onClick={() => go("Analytics")}>
          <ArrowUpRight />
        </Icon>
      }
    >
      <div className="ringBox">
        <svg viewBox="0 0 160 160" aria-label="Daily completion">
          <g transform="rotate(-90 80 80)">
            {data.map(([name, a, b], n) => (
              <g key={name} fill="none" strokeWidth="8">
                <circle cx="80" cy="80" r={73 - n * 13} stroke="var(--line)" />
                {a > 0 && b > 0 && (
                  <circle
                    cx="80"
                    cy="80"
                    r={73 - n * 13}
                    stroke={["var(--accent)", "#999999", "var(--txt)"][n]}
                    pathLength="100"
                    strokeDasharray={Math.min((a / b) * 100, 100) + " 100"}
                    strokeLinecap="round"
                  />
                )}
              </g>
            ))}
          </g>
        </svg>
        <strong>
          {percent(data[0][1], data[0][2])}
          <small>Tasks done</small>
        </strong>
      </div>
      <div className="legend">
        {data.map(([label, a, b], j) => (
          <span key={label}>
            <b>
              <i />
              {j === 2 ? mins(a) : a + " / " + b}
            </b>
            <small>{label}</small>
          </span>
        ))}
      </div>
    </Panel>
  );
}
export function Planner() {
  const { today, items, p } = useApp();
  const [day, select] = useState(today);
  const start = date(startOfWeek(parseISO(day), { weekStartsOn: p.week }));
  const days = Array.from({ length: 7 }, (_, n) => plus(start, n));
  const records = items.filter(
    (i) => active(i) && !i.done && (i.kind === "Event" || i.kind === "Task"),
  );
  const onDay = (i: Item, d: string) =>
    i.kind === "Event" ? occurs(i, d) : (i.scheduled || i.day) === d;
  const agenda = records
    .filter((i) => onDay(i, day))
    .flatMap((i) => segments(i, day))
    .sort((a, b) => (a.at || "").localeCompare(b.at || ""));
  return (
    <Panel
      title={mobile ? "Schedule" : "Weekly schedule"}
      cls={p.wide.includes("Agenda") ? "planner wide" : "planner"}
      action={
        <div className="inline">
          <Icon label="Previous week" onClick={() => select(plus(day, -7))}>
            <ChevronLeft />
          </Icon>
          <button className="plain" onClick={() => select(today)}>
            {format(parseISO(day), "MMM yyyy")}
          </button>
          <Icon label="Next week" onClick={() => select(plus(day, 7))}>
            <ChevronRight />
          </Icon>
          <Icon label="Open calendar" onClick={() => go("Calendar", day)}>
            <CalendarDays />
          </Icon>
        </div>
      }
    >
      <div className="weekstrip">
        {days.map((d) => (
          <button
            key={d}
            title={d}
            aria-pressed={day === d}
            onClick={() => select(d)}
          >
            <small>{format(parseISO(d), "EEE")}</small>
            {Number(d.slice(-2))}
            <i className={records.some((i) => onDay(i, d)) ? "marked" : ""} />
          </button>
        ))}
      </div>
      {agenda.length ? (
        <>
          {agenda.slice(0, 4).map((i) => (
            <Row key={i.id + (i.at || "")} i={i} grouped={i.kind === "Event"} />
          ))}
          {agenda.length > 4 && (
            <button className="link" onClick={() => go("Calendar", day)}>
              View all {agenda.length} items
            </button>
          )}
          <button className="link" onClick={() => add("Event", day)}>
            <Plus />
            Add event
          </button>
        </>
      ) : mobile ? (
        <button className="phoneFree" onClick={() => add("Event", day)}>
          <span>
            No plans{" "}
            {day === today ? "today" : "on " + format(parseISO(day), "MMM d")}
          </span>
          <b>
            <Plus />
            Add event
          </b>
        </button>
      ) : (
        <div className="slots">
          {[
            p.workStart,
            Math.floor((p.workStart + p.workEnd) / 2),
            p.workEnd - 1,
          ].map((h, j) => (
            <button
              key={j}
              onClick={() =>
                edit({
                  ...make("Event", day),
                  minutes: 60,
                  at: String(h).padStart(2, "0") + ":00",
                  zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                })
              }
            >
              <time>{clockLabel(h + ":00")}</time>
              <span>
                {j === 1 ? (
                  <>
                    <Plus />
                    Add time block
                  </>
                ) : null}
              </span>
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}
