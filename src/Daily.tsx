import { clockLabel } from "./clock";
import { useState, useMemo, useEffect } from "react";
import { format, parseISO, eachDayOfInterval } from "date-fns";
import { active, date, Item, make, mins, plus } from "./model";
import { edit, go, prefs, useApp, notify, write } from "./store";
import { Panel, Row, Tabs, List } from "./ui";
import { briefing, history, period, related } from "./rhythm";
import { budget, money } from "./business";
import "./daily.css";

function Records({ rows }: { rows: Item[] }) {
  return rows.length ? <List items={rows} /> : <p>Nothing here yet.</p>;
}
export default function Daily() {
  const { items, p, today, timer } = useApp();
  const [tab, select] = useState("Today");
  const d = useMemo(
    () => briefing(items, today, p.workStart, p.workEnd),
    [items, today, p.workStart, p.workEnd],
  );
  const mode = p.routine?.day === today ? p.routine.mode : "Normal";
  const ids = p.routine?.day === today ? p.routine.ids : [];
  const picks = ids
    .map((id) => items.find((i) => active(i) && i.id === id))
    .filter(Boolean) as Item[];
  const save = (ids: string[], m = mode) =>
    prefs({ routine: { day: today, ids, mode: m } });
  const [q, search] = useState("");
  const book = p.company ? "Company" : "Personal";
  const unit = p.briefUnit || "INR";
  const cash = budget(items, today.slice(0, 7), book, unit);
  const [query, ask] = useState("");
  const prompt = query.trim().toLowerCase();
  const matches = !prompt
    ? []
    : items.filter(
        (i) =>
          active(i) &&
          [i.title, i.assignee, i.contact, i.body, i.tags, i.category].some(
            (v) => v?.toLowerCase().includes(prompt),
          ),
      );
  const [clock, tick] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => tick(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  const time = format(clock, "HH:mm");
  const free = d.gaps
    .map((g) => g.split("–"))
    .map(([a, b]) => [a < time ? time : a, b])
    .filter(([a, b]) => a < b);
  const duration = (t: string) =>
    Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const windows = free.filter(([a, b]) => duration(b) - duration(a) >= 120);
  const overspent = cash.categories.filter((c) => c.cap && c.used > c.cap);
  const recent =
    tab === "Ask ARK"
      ? Array.from(
          new Set([...history(items, plus(today, -29), today).values()].flat()),
        )
      : [];
  const questions: [RegExp, string, Item[], string?][] = [
    [
      /30 days|last month/,
      "Last 30 days",
      recent,
      recent.filter((i) => i.done).length +
        " completed · " +
        mins(
          recent
            .filter((i) => i.kind === "Time")
            .reduce((s, i) => s + (i.minutes || 0), 0),
        ) +
        " logged",
    ],
    [/forget|overdue|late/, "Overdue commitments", d.late],
    [/waiting|follow|promise/, "Waiting on others", d.waiting],
    [/decision/, "Open decisions", d.decisions],
    [
      /delegate/,
      "Unassigned tasks to review",
      d.ready.filter((i) => i.priority !== "High"),
    ],
    [
      /delay|block/,
      "Blocked work",
      [...d.blockers, ...d.pending.filter((i) => i.status === "Blocked")],
    ],
    [
      /spend|spent|budget/,
      "Above plan · " + book,
      cash.expenses.filter((i) =>
        overspent.some(
          (c) =>
            c.name.toLowerCase() ===
            (i.category || "Uncategorized").toLowerCase(),
        ),
      ),
      overspent
        .map((c) => c.name + " +" + money(c.used - c.cap, unit))
        .join(" · ") || "No category over a set limit.",
    ],
    [
      /two.hour|2.hour|free/,
      "Two-hour openings",
      d.agenda,
      windows.map((w) => w.map(clockLabel).join("–")).join(" · ") ||
        "No remaining two-hour window today.",
    ],
    [
      /focus|priority|priorities/,
      "Suggested next actions",
      d.ready.slice(0, 3),
    ],
    [/meet|agenda/, "Today’s agenda", d.agenda],
  ];
  const answer = questions.find(([pattern]) => pattern.test(prompt));
  const limit = mode === "Low energy" ? 1 : 3;
  const suggestions = d.ready
    .filter(
      (i) =>
        !ids.includes(i.id) && i.title.toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      mode === "Low energy" ? (a.minutes || 60) - (b.minutes || 60) : 0,
    );
  const scratch = items.find(
    (i) =>
      active(i) &&
      i.kind === "Note" &&
      i.category === "Scratchpad" &&
      i.day === today,
  );
  return (
    <div className="stack rhythm">
      <Tabs
        values={["Today", "Ask ARK", "Rewind", "Library", "Connections"]}
        value={tab}
        change={select}
      />
      {tab === "Today" && (
        <>
          <div className="line">
            <h2>
              Good{" "}
              {clock.getHours() < 12
                ? "morning"
                : clock.getHours() < 18
                  ? "afternoon"
                  : "evening"}
              {p.name ? ", " + p.name : ""}
            </h2>
            <div className="actions">
              <select
                aria-label="Day mode"
                value={mode}
                onChange={(e) => save(ids, e.target.value)}
              >
                {["Normal", "Low energy", "Vacation"].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <button
                onClick={() =>
                  edit(
                    scratch || {
                      ...make("Note", today, "Scratchpad · " + today),
                      category: "Scratchpad",
                    },
                  )
                }
              >
                Scratchpad
              </button>
              {timer ? (
                <button className="primary" onClick={() => go("Focus")}>
                  Resume focus
                </button>
              ) : (
                p.lastRecord &&
                items.some((i) => active(i) && i.id === p.lastRecord) && (
                  <button
                    onClick={() =>
                      edit(items.find((i) => i.id === p.lastRecord)!)
                    }
                  >
                    Resume work
                  </button>
                )
              )}
            </div>
          </div>
          <div className="dailyGrid">
            {mode !== "Vacation" && (
              <Panel
                title={
                  mode === "Low energy" ? "One small win" : "Today’s big three"
                }
                action={
                  <span>
                    {picks.filter((i) => i.done).length} / {picks.length} done
                  </span>
                }
              >
                {picks.map((i) => (
                  <div key={i.id} className="pick">
                    <Row i={i} />
                    {!timer && !i.done && (
                      <button
                        onClick={() => {
                          prefs({ focus: i.id });
                          go("Focus");
                        }}
                      >
                        Focus
                      </button>
                    )}
                    <button
                      aria-label={"Unpin " + i.title}
                      onClick={() => save(ids.filter((x) => x !== i.id))}
                    >
                      ×
                    </button>
                  </div>
                ))}
                {picks.length < limit && (
                  <>
                    <input
                      aria-label="Find a priority"
                      placeholder="Find an available task…"
                      value={q}
                      onChange={(e) => search(e.target.value)}
                    />
                    {suggestions.slice(0, 4).map((i) => (
                      <button
                        key={i.id}
                        className="suggest"
                        onClick={() => {
                          save([...picks.map((x) => x.id), i.id]);
                          search("");
                        }}
                      >
                        + {i.title}
                        <small className="suggestDate">{i.day}</small>
                      </button>
                    ))}
                    <button onClick={() => edit(make("Task", today))}>
                      New task
                    </button>
                  </>
                )}
              </Panel>
            )}
            <Panel
              title="Your day"
              action={<button onClick={() => go("Calendar")}>Calendar</button>}
            >
              <p>
                {free.length
                  ? "Free today · " +
                    free.map((w) => w.map(clockLabel).join("–")).join(" · ")
                  : "No remaining work windows"}
                {d.conflicts ? " · " + d.conflicts + " overlaps" : ""}
              </p>
              <Records rows={d.agenda} />
            </Panel>
            {mode !== "Vacation" && (
              <Panel
                title="Needs attention"
                action={
                  <button onClick={() => go("CEO Office")}>Office</button>
                }
              >
                {Object.entries({
                  Overdue: d.late,
                  "Waiting on": d.waiting,
                  "Open decisions": d.decisions,
                  "Blocked tasks": d.blockers,
                }).map(([s, rows]) => (
                  <details key={s}>
                    <summary>
                      {s} · {rows.length}
                    </summary>
                    <Records rows={rows} />
                  </details>
                ))}
              </Panel>
            )}
            <Panel
              title="Month to date"
              action={
                <button onClick={() => prefs({ company: !p.company })}>
                  {book} ⇄
                </button>
              }
            >
              <div className="line">
                <h2>
                  {money(
                    budget(
                      items.filter((i) => !i.day || i.day <= today),
                      today.slice(0, 7),
                      book,
                      unit,
                    ).net,
                    unit,
                  )}
                </h2>
                <button
                  onClick={() => {
                    go("Budget");
                    useApp.setState({ budgetContext: { book, unit } });
                  }}
                >
                  Budget
                </button>
              </div>
              <p>
                Net transactions · {overspent.length} categories above plan this
                month
              </p>
              <select
                aria-label="Brief currency"
                value={unit}
                onChange={(e) => prefs({ briefUnit: e.target.value })}
              >
                {Array.from(
                  new Set([
                    unit,
                    "INR",
                    ...items
                      .filter(
                        (i) =>
                          ["Transaction", "Budget"].includes(i.kind) && i.unit,
                      )
                      .map((i) => i.unit!),
                  ]),
                ).map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </Panel>
          </div>
          <button className="primary" onClick={() => select("Rewind")}>
            Review & close the day
          </button>
        </>
      )}
      {tab === "Ask ARK" && (
        <Panel title="Ask your workspace">
          <p>
            Offline keyword matching · choose a question or search records by
            name.
          </p>
          <input
            aria-label="Ask ARK"
            value={query}
            onChange={(e) => ask(e.target.value)}
            placeholder="What am I forgetting?"
          />
          <div className="actions">
            {[
              "Overdue",
              "Waiting on",
              "Decisions",
              "Delegate",
              "Blocked",
              "Overspent",
              "Two-hour window",
              "Last 30 days",
              "Focus",
              "Meetings",
            ].map((x) => (
              <button key={x} onClick={() => ask(x)}>
                {x}
              </button>
            ))}
          </div>
          {prompt && (
            <>
              <h3>{answer?.[1] || "Search results"}</h3>
              <p>{answer?.[3]}</p>
              <Records rows={answer?.[2] || matches} />
            </>
          )}
        </Panel>
      )}
      {tab === "Rewind" && <Rewind />}
      {tab === "Library" && <Library />}
      {tab === "Connections" && <Connections />}
    </div>
  );
}
function Rewind() {
  const { items, today } = useApp();
  const [day, choose] = useState(today),
    [span, setSpan] = useState("Day");
  const year = day.slice(0, 4),
    start = year + "-01-01",
    end = year + "-12-31";
  const days = useMemo(() => history(items, start, end), [items, start, end]);
  const from = period(day, span);
  const periodDays = from < start ? history(items, from, day) : days;
  const rows = Array.from(
    new Set(
      [...periodDays]
        .filter(([d]) => d >= from && d <= day)
        .flatMap(([, r]) => r),
    ),
  );
  const wins = rows.filter((i) => i.done),
    time = rows
      .filter((i) => i.kind === "Time")
      .reduce((a, i) => a + (i.minutes || 0), 0);
  const hours = Array(24).fill(0) as number[];
  const logged = new Map<string, number>();
  for (const i of rows.filter((i) => i.kind === "Time")) {
    if (i.at) hours[Number(i.at.slice(0, 2))] += i.minutes || 0;
    if (i.task)
      logged.set(i.task, (logged.get(i.task) || 0) + (i.minutes || 0));
  }
  const peak = Math.max(...hours);
  const metrics = rows.filter(
    (i) => i.kind === "Habit" || i.kind === "Tracker",
  );
  const touched = Array.from(periodDays).filter(([d]) => d >= from && d <= day);
  const checks = touched.reduce(
    (n, [, r]) => n + r.filter((i) => i.kind === "Habit").length,
    0,
  );
  const review = items.find(
    (i) =>
      active(i) && i.kind === "Review" && i.day === day && i.category === span,
  );
  const summary =
    wins.length +
    " completed · " +
    mins(time) +
    " logged · " +
    rows.filter((i) => i.kind === "Journal").length +
    " journal entries";
  return (
    <>
      <Panel
        title={"ARK Rewind · " + year}
        action={
          <input
            aria-label="Through date"
            type="date"
            min="1900-01-01"
            max={today}
            value={day}
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid)
                choose(e.target.value);
            }}
          />
        }
      >
        <div className="reel">
          {eachDayOfInterval({
            start: parseISO(start),
            end: parseISO(end),
          }).map((v, j) => {
            const d = date(v),
              n = days.get(d)?.length || 0;
            return (
              <button
                key={d}
                title={d + " · " + n}
                aria-label={d + " · " + n}
                disabled={d > today}
                aria-pressed={day === d}
                style={{
                  gridRow: j === 0 ? v.getDay() + 1 : undefined,
                  background: n
                    ? "color-mix(in srgb,var(--accent) " +
                      Math.min(100, 25 + 15 * n) +
                      "%,var(--input))"
                    : undefined,
                }}
                onClick={() => {
                  choose(d);
                  setSpan("Day");
                }}
              />
            );
          })}
        </div>
        <p>
          Brighter days have more recorded activity. Includes scheduled dates
          and original event dates.
        </p>
        <Tabs
          values={["Day", "Week", "Month", "Quarter", "Year"]}
          value={span}
          change={setSpan}
        />
        <h2>{summary}</h2>
        <div className="line">
          <span>
            {from} – {day}
          </span>
          <button
            className="primary"
            onClick={() =>
              edit(
                review || {
                  ...make("Review", day, span + " review · " + day),
                  category: span,
                  body: [
                    summary,
                    "Completed",
                    ...wins.slice(0, 25).map((i) => "• " + i.title),
                    "Wins and lessons",
                    "What needs attention?",
                    "Next priorities",
                  ].join("\n\n"),
                },
              )
            }
          >
            {review ? "Open review" : "Write review"}
          </button>
        </div>
        <details>
          <summary>
            {touched.length} active days · {checks} habit logs
          </summary>
          {metrics.map((i) => (
            <button key={i.id} className="suggest" onClick={() => edit(i)}>
              {i.title}
              <small>
                {touched.filter(([, r]) => r.includes(i)).length} days
              </small>
            </button>
          ))}
        </details>
        <details>
          <summary>Focus patterns & estimates</summary>
          <p>
            {peak
              ? "Most logged time by session start hour · " +
                clockLabel(hours.indexOf(peak) + ":00") +
                " · " +
                mins(peak)
              : "No timed sessions in this period."}
          </p>
          {items
            .filter((i) => active(i) && logged.has(i.id))
            .map((i) => (
              <button key={i.id} className="suggest" onClick={() => edit(i)}>
                {i.title}
                <small>
                  {mins(logged.get(i.id)!)} logged ·{" "}
                  {i.minutes ? mins(i.minutes) + " planned" : "No estimate"}
                </small>
              </button>
            ))}
        </details>
      </Panel>
      <Panel title="Activity">
        <Records rows={rows} />
      </Panel>
    </>
  );
}
const kits: Record<string, string[]> = {
  Tracker: [
    "Sleep · hours",
    "Energy · score",
    "Water · ml",
    "Weight · kg",
    "Workout · minutes",
    "Learning · minutes",
    "Mood · score",
    "Distractions · count",
  ],
  Habit: [
    "Morning routine",
    "Evening routine",
    "Read",
    "Exercise",
    "Call family",
  ],
  Event: ["Birthday", "Anniversary", "Vehicle service", "Insurance renewal"],
  Reminder: ["Document expiry", "Subscription renewal", "Follow up"],
  Note: [
    "Reading list",
    "Travel plan",
    "Wishlist",
    "Bucket list",
    "Recipe",
    "Business SOP",
    "Contract",
    "Research",
    "Idea",
    "Saved website",
    "One-on-one",
    "Relationship notes",
    "Weekly plan",
    "Meeting notes",
    "Personal wiki",
    "Someday",
  ],
  Goal: ["Fitness", "Skill development", "Travel", "Savings"],
};
function Library() {
  const { p, today } = useApp();
  const [kind, choose] = useState("Tracker");
  return (
    <Panel title="Life & vault templates">
      <p>Pick a starting point. Only saved records appear in your workspace.</p>
      <Tabs values={Object.keys(kits)} value={kind} change={choose} />
      <div className="captureGrid">
        {kits[kind].map((s) => (
          <button
            key={s}
            onClick={() => {
              const [title, unit] = s.split(" · ");
              edit({
                ...make(kind as Item["kind"], today, title),
                unit,
                category: title,
                repeat: kind === "Event" ? "Yearly" : undefined,
                priority: p.priority,
                body:
                  kind === "Note"
                    ? s === "Business SOP"
                      ? "Purpose\n\nOwner\n\nSteps\n\nExceptions\n\nReview date"
                      : s === "Meeting notes" || s === "One-on-one"
                        ? "Attendees\n\nAgenda\n\nDecisions\n\nActions and owners"
                        : "Context\n\nDetails\n\nNext step"
                    : undefined,
                remind:
                  kind === "Reminder" ? plus(today) + "T09:00" : undefined,
              });
            }}
          >
            {s}
          </button>
        ))}
      </div>
    </Panel>
  );
}
function Connections() {
  const { items } = useApp();
  const [q, search] = useState(""),
    [id, pick] = useState("");
  const current = items.find((i) => active(i) && i.id === id);
  const linked = current ? related(current, items) : [];
  const nodes = linked.slice(0, 8).map((record, j) => {
    const theta = (j * 2 * Math.PI) / Math.min(8, linked.length);
    return {
      record,
      x: 50 + 34 * Math.cos(theta),
      y: 50 + 38 * Math.sin(theta),
    };
  });
  return (
    <div className="dailyGrid">
      <Panel title="Explore records">
        <input
          placeholder="Find a person, project or record"
          aria-label="Find record"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        {items
          .filter(
            (i) => active(i) && i.title.toLowerCase().includes(q.toLowerCase()),
          )
          .slice(0, 25)
          .map((i) => (
            <button
              key={i.id}
              className="suggest"
              aria-pressed={i.id === id}
              onClick={() => pick(i.id)}
            >
              {i.title}
              <small>{i.kind}</small>
            </button>
          ))}
      </Panel>
      <Panel title={current?.title || "Connections"}>
        {current ? (
          <>
            <button onClick={() => edit(current)}>Open record</button>
            <p>Linked records, shared projects and matching names</p>
            {nodes.length > 0 && (
              <div className="recordGraph" aria-label="Nearest connections">
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden
                >
                  {nodes.map(({ record, x, y }) => (
                    <line
                      key={record.id}
                      x1="50"
                      y1="50"
                      x2={x}
                      y2={y}
                      stroke="var(--muted)"
                      strokeWidth=".25"
                    />
                  ))}
                </svg>
                <button
                  className="primary"
                  style={{ left: "50%", top: "50%" }}
                  title={current.title}
                  onClick={() => edit(current)}
                >
                  {current.title}
                </button>
                {nodes.map(({ record, x, y }) => (
                  <button
                    title={record.title}
                    style={{ left: x + "%", top: y + "%" }}
                    key={record.id}
                    onClick={() => pick(record.id)}
                  >
                    {record.title}
                  </button>
                ))}
              </div>
            )}
            <Records rows={linked} />
          </>
        ) : (
          <p>Select a record to see its connections.</p>
        )}
      </Panel>
    </div>
  );
}
