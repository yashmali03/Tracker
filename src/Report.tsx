import { goalValue } from "./planning";
import { useState } from "react";
import {
  startOfMonth,
  startOfYear,
  startOfWeek,
  parseISO,
  eachDayOfInterval,
  differenceInCalendarDays,
} from "date-fns";
import {
  ComposedChart,
  Area,
  LineChart,
  Line,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import {
  date,
  plus,
  active,
  Item,
  percent,
  mins,
  make,
  due,
  hit,
  segments,
} from "./model";
import { useApp, edit, prefs, notify } from "./store";
import { Panel, Tabs, List } from "./ui";
export default function Report({ review }: { review: boolean }) {
  const { items, today, p } = useApp(),
    [metric, measure] = useState("Logged minutes"),
    [style, display] = useState("Bar"),
    [scope, limit] = useState(""),
    [group, groupBy] = useState("Day"),
    [chartName, rename] = useState(""),
    [period, choose] = useState("Last 7 days"),
    [a, from] = useState(plus(today, -6)),
    [b, to] = useState(today);
  const all = items.filter(active),
    tasks = all.filter((i) => i.kind === "Task"),
    events = all.filter((i) => i.kind === "Event"),
    habits = all.filter((i) => i.kind === "Habit" && i.status !== "Paused");
  function change(v: string) {
    choose(v);
    to(today);
    from(
      v === "Today"
        ? today
        : v === "Month"
          ? date(startOfMonth(new Date()))
          : v === "Year"
            ? date(startOfYear(new Date()))
            : v === "Week"
              ? date(startOfWeek(new Date(), { weekStartsOn: p.week }))
              : plus(today, v === "Last 30 days" ? -29 : -6),
    );
  }
  if (
    !a ||
    !b ||
    a > b ||
    differenceInCalendarDays(parseISO(b), parseISO(a)) > 366
  )
    return (
      <button onClick={() => change("Last 7 days")}>
        Invalid range (maximum 367 days). Reset
      </button>
    );
  const inside = (d?: string) => !!d && d >= a && d <= b;
  const done = tasks.filter((i) => i.done && inside(date(new Date(i.done)))),
    remaining = tasks.filter((i) => !i.done && inside(i.day));
  const times = all.filter((i) => i.kind === "Time" && inside(i.day)),
    sum = (rows: Item[]) => rows.reduce((n, i) => n + (i.minutes || 0), 0);
  let checks = 0,
    total = 0,
    planned = 0;
  const data = eachDayOfInterval({ start: parseISO(a), end: parseISO(b) }).map(
    (x) => {
      const day = date(x);
      for (const h of habits)
        if (due(h, day)) {
          total++;
          if (hit(h, day)) checks++;
        }
      const booked = sum(events.flatMap((i) => segments(i, day)));
      planned += booked;
      return {
        day,
        minutes:
          metric === "Habit checks"
            ? habits.filter((h) => due(h, day) && hit(h, day)).length
            : metric === "Time entries"
              ? times.filter(
                  (i) => i.day === day && (!scope || i.project === scope),
                ).length
              : metric === "Tasks scheduled"
                ? tasks.filter(
                    (i) =>
                      (i.scheduled || i.day) === day &&
                      (!scope || i.project === scope),
                  ).length
                : metric === "Tasks completed"
                  ? done.filter(
                      (t) =>
                        (!scope || t.project === scope) &&
                        date(new Date(t.done!)) === day,
                    ).length
                  : metric === "Scheduled minutes"
                    ? Math.round(booked)
                    : Math.round(
                        sum(
                          times.filter(
                            (i) =>
                              i.day === day && (!scope || i.project === scope),
                          ),
                        ),
                      ),
      };
    },
  );
  const grouped = new Map<string, number>();
  for (const point of data) {
    const bucket =
      group === "Month"
        ? point.day.slice(0, 7)
        : group === "Week"
          ? date(startOfWeek(parseISO(point.day), { weekStartsOn: p.week }))
          : point.day;
    grouped.set(bucket, (grouped.get(bucket) || 0) + point.minutes);
  }
  const chartData = [...grouped].map(([day, minutes]) => ({ day, minutes }));
  const saved = p.charts || [];
  const focus = times.filter((i) => i.category === "Focus");
  const values = {
    "Completed tasks": done.length,
    "Completion rate": percent(done.length, done.length + remaining.length),
    "Open past due": remaining.filter((i) => i.day! < today).length,
    "Habit consistency": percent(checks, total),
    "Focus time": mins(sum(focus)),
    "Average session": focus.length ? mins(sum(focus) / focus.length) : "—",
    "Event plan / logged": mins(planned) + " / " + mins(sum(times)),
    "Goals achieved": all.filter(
      (i) => i.kind === "Goal" && i.done && inside(date(new Date(i.done))),
    ).length,
  };
  const breakdown = [
    ...new Set(times.map((i) => i.category || "Uncategorized")),
  ].map(
    (c) =>
      c +
      " · " +
      mins(sum(times.filter((i) => (i.category || "Uncategorized") === c))),
  );
  const metrics = all
    .filter(
      (i) =>
        i.kind === "Tracker" &&
        !["Date", "Text", "Boolean", "Selection"].includes(i.type || ""),
    )
    .map((i) => {
      const series = data.map(({ day }) => ({
        day,
        value: i.logs?.[day] === undefined ? null : Number(i.logs?.[day]),
      }));
      const samples = series.flatMap((x) =>
        x.value === null ? [] : [x.value],
      );
      const sum = samples.reduce((a, b) => a + b, 0);
      return {
        i,
        series,
        summary:
          i.title +
          " · " +
          (samples.length
            ? samples.length +
              " entries · total " +
              Number(sum.toFixed(2)) +
              " " +
              (i.unit || "") +
              " · mean " +
              Number((sum / samples.length).toFixed(2))
            : "No entries"),
      };
    });
  const projects = all
    .filter((i) => i.kind === "Project")
    .map((i) => {
      const linked = tasks.filter((t) => t.project === i.id);
      const count = done.filter((t) => t.project === i.id).length;
      const spent = sum(times.filter((t) => t.project === i.id));
      return (
        i.title +
        " · " +
        count +
        " completed in period · " +
        mins(spent) +
        " logged · " +
        percent(linked.filter((t) => t.done).length, linked.length) +
        " complete overall"
      );
    });
  const goals = all
    .filter((i) => i.kind === "Goal")
    .map(
      (i) =>
        i.title +
        " · " +
        goalValue(i, all) +
        " / " +
        (i.target || 1) +
        " " +
        (i.unit || ""),
    );
  const summary = Object.entries(values)
    .map(([k, v]) => k + " · " + v)
    .concat(
      breakdown,
      "",
      "Project status",
      ...projects,
      "",
      "Goal status",
      ...goals,
      "",
      "Personal tracking",
      ...metrics.map((m) => m.summary),
      "",
      "Completed",
      ...done.map((i) => i.title),
      "",
      "Unfinished",
      ...remaining.map((i) => i.title),
      "",
      "Wins",
      "",
      "Challenges",
      "",
      "Lessons",
      "",
      "Next priorities",
      "",
    )
    .join("\n");
  return (
    <div className="stack">
      <Tabs
        values={[
          "Today",
          "Week",
          "Last 7 days",
          "Last 30 days",
          "Month",
          "Year",
        ]}
        value={period}
        change={change}
      />
      <div className="actions reportRange">
        <label>
          From
          <input
            type="date"
            value={a}
            max={b}
            onChange={(e) => {
              from(e.target.value);
              choose("Custom");
            }}
          />
        </label>
        <label>
          Through
          <input
            type="date"
            value={b}
            min={a}
            onChange={(e) => {
              to(e.target.value);
              choose("Custom");
            }}
          />
        </label>
        {review && (
          <button
            className="primary"
            onClick={() =>
              edit({
                ...make("Review", b, a + " – " + b + " review"),
                body: summary,
              })
            }
          >
            Write snapshot
          </button>
        )}
      </div>
      {review && (
        <Panel title="Saved reviews">
          <List items={all.filter((i) => i.kind === "Review")} />
        </Panel>
      )}
      <div className="cards reportMetrics">
        {Object.entries(values).map(([k, v]) => (
          <Panel title={k} key={k}>
            <h2>{v}</h2>
          </Panel>
        ))}
      </div>
      <Panel title="Activity chart">
        <div className="actions">
          <label>
            Measure
            <select
              value={metric}
              onChange={(e) => {
                measure(e.target.value);
                limit("");
              }}
            >
              {[
                "Logged minutes",
                "Scheduled minutes",
                "Tasks completed",
                "Tasks scheduled",
                "Time entries",
                "Habit checks",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {!["Scheduled minutes", "Habit checks"].includes(metric) && (
            <label>
              Project
              <select value={scope} onChange={(e) => limit(e.target.value)}>
                <option value="">All projects</option>
                {all
                  .filter((i) => i.kind === "Project")
                  .map((i) => (
                    <option value={i.id} key={i.id}>
                      {i.title}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label>
            Group by
            <select value={group} onChange={(e) => groupBy(e.target.value)}>
              {["Day", "Week", "Month"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Chart
            <select value={style} onChange={(e) => display(e.target.value)}>
              {["Bar", "Line", "Area"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <details>
          <summary>Saved charts · {saved.length}</summary>
          <div className="actions">
            <input
              aria-label="Chart name"
              className="grow"
              value={chartName}
              onChange={(e) => rename(e.target.value)}
              placeholder="Name this chart"
            />
            <button
              disabled={!chartName.trim()}
              onClick={async () => {
                const name = chartName.trim();
                if (
                  await prefs({
                    charts: [
                      ...saved.filter((c) => c.name !== name),
                      { name, metric, group, scope, style },
                    ],
                  })
                ) {
                  rename("");
                  notify("Chart saved");
                }
              }}
            >
              Save chart
            </button>
          </div>
          {saved.map((c) => (
            <div className="line" key={c.name}>
              <button
                className="link"
                onClick={() => {
                  if (c.scope && !all.some((i) => i.id === c.scope))
                    return notify("This project is unavailable");
                  measure(c.metric);
                  groupBy(c.group);
                  display(c.style);
                  limit(c.scope);
                  rename(c.name);
                }}
              >
                {c.name}
              </button>
              <button
                onClick={() =>
                  prefs({ charts: saved.filter((s) => s.name !== c.name) })
                }
              >
                Remove
              </button>
            </div>
          ))}
        </details>
        {chartData.some((d) => d.minutes) ? (
          <ResponsiveContainer width="100%" height={220}>
            <ComposedChart data={chartData}>
              <XAxis
                dataKey="day"
                minTickGap={28}
                tickFormatter={(v) => (v.length === 7 ? v : v.slice(5))}
                stroke="var(--muted)"
              />
              <YAxis stroke="var(--muted)" />
              <Tooltip contentStyle={{ background: "var(--panel)" }} />
              {style === "Bar" ? (
                <Bar name={metric} dataKey="minutes" fill="var(--accent)" />
              ) : style === "Area" ? (
                <Area
                  name={metric}
                  dataKey="minutes"
                  stroke="var(--blue)"
                  fill="var(--accent)"
                />
              ) : (
                <Line name={metric} dataKey="minutes" stroke="var(--blue)" />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <p>No matching activity in this period.</p>
        )}
        {metric === "Logged minutes" && !scope && (
          <p>{breakdown.join(" / ")}</p>
        )}
      </Panel>
      <div className="cards">
        {metrics.map(({ i, series, summary }) => (
          <Panel key={i.id} title={i.title}>
            <p>{summary}</p>
            {series.some((s) => s.value !== null) && (
              <ResponsiveContainer width="100%" height={175}>
                <ComposedChart data={series}>
                  <XAxis
                    dataKey="day"
                    minTickGap={28}
                    tickFormatter={(v) => (v.length === 7 ? v : v.slice(5))}
                    stroke="var(--muted)"
                  />
                  <YAxis stroke="var(--muted)" />
                  <Tooltip contentStyle={{ background: "var(--panel)" }} />
                  {i.chart === "Bar" ? (
                    <Bar
                      dataKey="value"
                      fill="var(--accent)"
                      isAnimationActive={false}
                    />
                  ) : i.chart === "Area" ? (
                    <Area
                      dataKey="value"
                      fill="var(--accent)"
                      stroke="var(--blue)"
                      isAnimationActive={false}
                    />
                  ) : (
                    <Line
                      dataKey="value"
                      isAnimationActive={false}
                      stroke="var(--accent)"
                      connectNulls={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </Panel>
        ))}
      </div>
      {projects.length > 0 && (
        <Panel title="Project status">
          {projects.map((x, j) => (
            <p key={j}>{x}</p>
          ))}
        </Panel>
      )}
      {goals.length > 0 && (
        <Panel title="Current goal progress">
          {goals.map((x, j) => (
            <p key={j}>{x}</p>
          ))}
        </Panel>
      )}
      <details>
        <summary>How these numbers are calculated</summary>
        <p>
          Completed tasks and goals use local completion dates. Completion rate
          divides tasks completed in range by those tasks plus unfinished tasks
          due in range. Past due uses today. Habit consistency counts successful
          scheduled days over scheduled days for active habits. Focus averages
          use saved Focus entries only. Plans sum event durations per
          occurrence, including overlaps. A dash means no denominator. Project
          time counts direct project links. Project completion uses all linked
          tasks. Goal values are current. Tracker means exclude dates with no
          entry. Archived records and templates are excluded.
        </p>
      </details>
      <div className="columns">
        <Panel title="Completed">
          <List items={done} />
        </Panel>
        <Panel title="Unfinished">
          <List items={remaining} />
        </Panel>
      </div>
    </div>
  );
}
