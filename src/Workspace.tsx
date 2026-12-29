import { clockLabel } from "./clock";
import { ask } from "./Feedback";
import { lazy, useState } from "react";
import { format, parseISO, startOfWeek, addMonths } from "date-fns";
import {
  active,
  available,
  date,
  due,
  hit,
  Item,
  make,
  mins,
  segments,
  occurs,
  percent,
  plus,
  rank,
  streak,
  uid,
  now,
} from "./model";
import {
  add,
  complete,
  edit,
  get,
  go,
  prefs,
  set,
  useApp,
  write,
  notify,
} from "./store";
import { Bar, Empty, List, Month, Panel, Row, Tabs } from "./ui";
import { Timeline } from "./Timeline";
import { Ledger } from "./Ledger";
import Folders from "./Folders";
import { recordReadings, readings, goalValue } from "./planning";
import { TaskTools } from "./TaskTools";
import { types } from "./main";
const Budget = lazy(() => import("./Budget"));
const Office = lazy(() => import("./Office"));
const Settings = lazy(() => import("./Settings"));
const Report = lazy(() => import("./Report"));
export default function Workspace() {
  const { items, p, page, day, today, timer: session } = useApp(),
    [path, folder] = useState(""),
    [q, search] = useState(""),
    [tab, select] = useState(""),
    [limit, more] = useState(36);
  const kind = types[page] || "Reminder",
    all = items.filter(active),
    tasks = all.filter((i) => i.kind === "Task"),
    times = all.filter((i) => i.kind === "Time");
  if (page === "Budget") return <Budget />;
  if (page === "CEO Office") return <Office />;
  if (page === "Settings") return <Settings />;
  if (page === "Analytics" || page === "Review Center")
    return <Report review={page === "Review Center"} />;
  const archive = page === "Archive",
    vault = page === "Knowledge Vault",
    calendar = page === "Calendar",
    todayPage = page === "Today";
  const options = calendar
    ? ["Month", "Day", "Week", "Agenda", "3 days", "Timeline", "Year"]
    : page === "Tasks"
      ? [
          "Open",
          "Inbox",
          "Today",
          "Upcoming",
          "Overdue",
          "Completed",
          "All",
          "Kanban",
          "Matrix",
          "Calendar",
          "Templates",
        ]
      : kind === "Project"
        ? [
            "Active",
            "List",
            "Kanban",
            "Timeline",
            "Milestones",
            "Completed",
            "Templates",
          ]
        : kind === "Tracker"
          ? ["Active", "Favorites", "Ledger", "Templates"]
          : vault
            ? ["Recent", "Favorites", "Unlinked", "Templates"]
            : kind === "Time"
              ? ["Day", "Week", "Month", "All"]
              : kind === "Reminder" && !archive
                ? ["Pending", "Dismissed", "All"]
                : archive
                  ? []
                  : kind === "Goal"
                    ? ["Active", "Favorites", "Completed", "Templates"]
                    : ["Active", "Favorites", "Templates"];
  const view = tab || options[0];
  const start = date(startOfWeek(parseISO(day), { weekStartsOn: p.week }));
  const titles = new Map(items.map((i) => [i.id, i.title])),
    backlinks = new Set(
      all.flatMap((x) => [x.note, ...(x.links || "").split(",")]),
    );
  const matches = (i: Item) =>
    !q ||
    [i.title, i.body, i.tags, i.category, titles.get(i.project || "")].some(
      (s) => s?.toLowerCase().includes(q.toLowerCase()),
    );
  let list = items
    .filter((i) =>
      archive
        ? i.archived && !i.trashed
        : !i.archived &&
          !!i.template === (view === "Templates") &&
          i.kind === kind,
    )
    .filter(matches);
  if (kind === "Note" && path)
    list = list.filter(
      (x) => x.category === path || x.category?.startsWith(path + "/"),
    );
  if (!archive)
    switch (view) {
      case "Open":
      case "Active":
        list = list.filter((i) => !i.done);
        break;
      case "Pending":
        list = all.filter(
          (i) => i.remind && !i.dismissed && !i.done && matches(i),
        );
        break;
      case "Dismissed":
        list = all.filter((i) => i.dismissed && matches(i));
        break;
      case "Inbox":
        list = list.filter((i) => !i.day && !i.scheduled && !i.done);
        break;
      case "Today":
        list = list.filter((i) => (i.scheduled || i.day) === today);
        break;
      case "Upcoming":
        list = list.filter((i) => !i.done && i.day && i.day > today);
        break;
      case "Overdue":
        list = list.filter((i) => !i.done && i.day && i.day < today);
        break;
      case "Completed":
        list = list.filter((i) => i.done);
        break;
      case "Favorites":
        list = list.filter((i) => i.favorite);
        break;
      case "Unlinked":
        list = list.filter((i) => !i.note && !i.links && !backlinks.has(i.id));
        break;
    }
  if (kind === "Task") list.sort(rank);
  if (kind === "Time")
    list = list.filter(
      (i) =>
        view === "All" ||
        (i.day &&
          (view === "Day"
            ? i.day === day
            : view === "Month"
              ? i.day.startsWith(day.slice(0, 7))
              : i.day >= start && i.day <= plus(start, 6))),
    );
  const sum = (rows: Item[]) => rows.reduce((a, b) => a + (b.minutes || 0), 0);
  const schedule = calendar || todayPage || view === "Calendar";
  const dates = Array.from(
    {
      length:
        view === "Week"
          ? 7
          : view === "3 days"
            ? 3
            : view === "Agenda"
              ? 30
              : 1,
    },
    (_, j) => plus(view === "Week" ? start : todayPage ? today : day, j),
  );
  function daily(d: string) {
    const events = all
      .filter((i) => i.kind === "Event" && matches(i))
      .flatMap((i) => segments(i, d))
      .sort((a, b) => (a.at || "").localeCompare(b.at || ""));
    const planned = tasks
      .filter((i) => (i.scheduled || i.day) === d && matches(i))
      .sort(rank);
    const { busy, conflicts, gaps } = available(events, p.workStart, p.workEnd);
    return (
      <Panel
        key={d}
        title={format(parseISO(d), "EEEE, MMM d")}
        action={<button onClick={() => add("Event", d)}>+ Event</button>}
      >
        <div className="stack">
          <p>
            {mins(busy)} booked in work hours · {conflicts} overlaps ·{" "}
            {mins(sum(times.filter((i) => i.day === d)))} logged
          </p>
          <div className="freeSlots">
            <small>Free</small>
            {gaps.length
              ? gaps.map((g) => (
                  <span key={g}>{g.split("–").map(clockLabel).join("–")}</span>
                ))
              : "—"}
          </div>
          <List items={events} grouped />
          <div className="line">
            <h3>Tasks</h3>
            <button onClick={() => add("Task", d)}>+ Task</button>
          </div>
          <List items={planned} />
          {todayPage && (
            <>
              <h3>Habits</h3>
              <List
                items={all.filter(
                  (i) =>
                    i.kind === "Habit" && due(i, d) && i.status !== "Paused",
                )}
              />
              <h3>Earlier unfinished tasks</h3>
              <List
                items={tasks.filter((i) => !i.done && i.day && i.day < d)}
              />
            </>
          )}
        </div>
      </Panel>
    );
  }
  const board = view === "Kanban" || view === "Matrix",
    matrix = view === "Matrix";
  function card(i: Item) {
    const linked = tasks.filter((t) => t.project === i.id || t.goal === i.id),
      completed = linked.filter((t) => t.done).length;
    const invested = times.filter(
      (t) => t.project === i.id || linked.some((r) => r.id === t.task),
    );
    return (
      <Panel
        key={i.id}
        title={i.title}
        action={<button onClick={() => edit(i)}>Edit</button>}
      >
        <div className="stack">
          <p>
            {i.day && i.day < today && !i.done && (
              <strong className="gold">Past deadline · </strong>
            )}
            {[i.type, i.status, i.day].filter(Boolean).join(" · ")}
          </p>
          {kind === "Goal" ? (
            <>
              <h2>
                {goalValue(i, all)} / {i.target || 1} {i.unit}
              </h2>
              <Bar a={goalValue(i, all)} b={i.target || 1} />
            </>
          ) : (
            <>
              <h2>{percent(completed, linked.length)} complete</h2>
              <Bar a={completed} b={linked.length} />
              <p>
                {mins(sum(linked.filter((t) => !t.done)))} remaining ·{" "}
                {mins(sum(invested))} logged
              </p>
            </>
          )}
          <p>
            {completed} of {linked.length} tasks done ·{" "}
            {linked.filter((t) => !t.done && t.day && t.day < today).length}{" "}
            overdue
          </p>
          {kind === "Project" && linked.length > 0 && (
            <details>
              <summary>Workload · next 7 days</summary>
              {Array.from({ length: 7 }, (_, j) => plus(today, j)).map((d) => {
                const planned = linked.filter(
                  (x) => !x.done && (x.scheduled || x.day) === d,
                );
                const minutes = sum(planned),
                  capacity = i.capacity || (p.workEnd - p.workStart) * 60;
                return (
                  <div className="stat" key={d}>
                    <div className="line">
                      {format(parseISO(d), "EEE d")}
                      <strong>
                        {planned.length} tasks · {mins(minutes)} /{" "}
                        {mins(sum(invested.filter((x) => x.day === d)))} logged
                      </strong>
                    </div>
                    <Bar a={minutes} b={capacity} />
                    <small className={minutes > capacity ? "gold" : ""}>
                      {mins(capacity)} capacity ·{" "}
                      {minutes > capacity
                        ? mins(minutes - capacity) + " over"
                        : mins(capacity - minutes) + " free"}
                    </small>
                    {Array.from(
                      new Set(
                        planned.map((t) => t.assignee?.trim() || "Unassigned"),
                      ),
                    ).map((person) => (
                      <div key={person} className="line">
                        <span>{person}</span>
                        {mins(
                          sum(
                            planned.filter(
                              (t) =>
                                (t.assignee?.trim() || "Unassigned") === person,
                            ),
                          ),
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}
            </details>
          )}
          <List items={linked} limit={5} />
          <div className="actions">
            <button
              onClick={() =>
                edit({
                  ...make("Task"),
                  [kind === "Goal" ? "goal" : "project"]: i.id,
                  priority: p.priority,
                })
              }
            >
              + Task
            </button>
            <button onClick={() => complete(i)}>
              {i.done ? "Reopen" : "Mark complete"}
            </button>
          </div>
        </div>
      </Panel>
    );
  }
  return (
    <div className="stack">
      {archive && (
        <Panel title="Recycle bin" cls="recycle">
          <p>
            Open an item to delete permanently. Items older than{" "}
            {p.retention || 30} days are marked for review and kept until you
            decide.
          </p>
          <label>
            Review after (days)
            <input
              type="number"
              min={1}
              max={3650}
              defaultValue={p.retention || 30}
              onBlur={(e) => {
                if (e.target.value && e.target.validity.valid)
                  prefs({ retention: +e.target.value });
              }}
            />
          </label>
          {items
            .filter((i) => i.trashed && i.archived)
            .map((i) => (
              <div className="line" key={i.id}>
                <button onClick={() => edit(i)}>
                  {i.title} · {i.trashed}{" "}
                  {i.trashed! <= plus(today, -(p.retention || 30))
                    ? " · Review"
                    : ""}
                </button>
                <button
                  onClick={async () => {
                    if (
                      await write({ ...i, archived: false, trashed: undefined })
                    )
                      notify("Restored");
                  }}
                >
                  Restore
                </button>
              </div>
            ))}
        </Panel>
      )}
      {!todayPage && (
        <div className="actions recordFilters">
          <input
            className="grow"
            type="search"
            value={q}
            placeholder={"Filter " + page.toLowerCase() + "…"}
            aria-label="Filter records"
            onChange={(e) => search(e.target.value)}
          />
          {(schedule ||
            view === "Timeline" ||
            ["Time", "Habit", "Tracker"].includes(kind)) && (
            <>
              <label className="inline">
                Date
                <input
                  type="date"
                  value={day}
                  onChange={(e) => {
                    if (e.target.value) set({ day: e.target.value });
                  }}
                />
              </label>
              <button onClick={() => set({ day: today })}>Today</button>
            </>
          )}
        </div>
      )}
      {kind === "Note" && (
        <Folders
          rows={all.filter((i) => i.kind === "Note")}
          path={path}
          select={folder}
        />
      )}
      {board && list.length > limit && (
        <button onClick={() => more(limit + 80)}>Show more cards</button>
      )}
      {kind === "Time" && (
        <button className="link timerLink" onClick={() => go("Focus")}>
          {session ? "Open running timer" : "Open focus timer or stopwatch"}
        </button>
      )}
      {!todayPage && <Tabs values={options} value={view} change={select} />}
      {view === "Ledger" ? (
        <Ledger />
      ) : view === "Timeline" ? (
        <Timeline
          items={kind === "Project" ? list : all.filter(matches)}
          start={day}
          projects={kind === "Project"}
        />
      ) : view === "Milestones" ? (
        <div className="cards">
          {list.filter((i) => i.check).length ? (
            list
              .filter((i) => i.check)
              .map((i) => (
                <Panel
                  key={i.id}
                  title={i.title}
                  action={<button onClick={() => edit(i)}>Update</button>}
                >
                  {i.check!.split("\n").map((s, j) => (
                    <p key={j}>
                      {s.startsWith("[x] ") ? "✓ " + s.slice(4) : "□ " + s}
                    </p>
                  ))}
                </Panel>
              ))
          ) : (
            <p>No milestones yet. Add one per line in a project.</p>
          )}
        </div>
      ) : view === "List" ? (
        <Panel title="Projects">
          <List items={list} />
        </Panel>
      ) : schedule ? (
        <>
          {["Month", "Calendar"].includes(view) && (
            <Month
              value={day}
              select={(d) => set({ day: d })}
              items={all.filter(
                (i) => ["Task", "Event"].includes(i.kind) && matches(i),
              )}
            />
          )}
          {view === "Year" ? (
            <div className="cards">
              {Array.from({ length: 12 }, (_, j) => (
                <Month
                  mini
                  key={day + j}
                  value={date(
                    addMonths(parseISO(day.slice(0, 4) + "-01-01"), j),
                  )}
                  items={all.filter((i) => i.kind === "Event" && matches(i))}
                  select={(d) => {
                    set({ day: d });
                    select("Month");
                  }}
                />
              ))}
            </div>
          ) : (
            dates.map(daily)
          )}
        </>
      ) : board ? (
        <div className="columns">
          {(matrix
            ? [
                "Urgent & important",
                "Important, not urgent",
                "Urgent, not important",
                "Neither",
              ]
            : ["Inbox", "Planned", "In progress", "Waiting"]
          ).map((v) => (
            <div
              key={v}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const i = list.find(
                  (i) => i.id === e.dataTransfer.getData("application/ark"),
                );
                if (i) write({ ...i, [matrix ? "type" : "status"]: v });
              }}
            >
              <Panel title={v}>
                {list
                  .filter(
                    (i) =>
                      !i.done &&
                      (matrix ? i.type || "Neither" : i.status || "Inbox") ===
                        v,
                  )
                  .slice(0, limit)
                  .map((i) => (
                    <div key={i.id}>
                      <Row i={i} />
                      {matrix && (
                        <select
                          aria-label="Move quadrant"
                          value={v}
                          onChange={(e) =>
                            write({ ...i, type: e.target.value })
                          }
                        >
                          {[
                            "Urgent & important",
                            "Important, not urgent",
                            "Urgent, not important",
                            "Neither",
                          ].map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  ))}
              </Panel>
            </div>
          ))}
        </div>
      ) : page === "Tasks" &&
        view !== "Templates" &&
        !!p.views?.length &&
        !list.length ? (
        <TaskTools
          list={list}
          query={q}
          tab={view}
          restore={(query, view) => {
            search(query);
            select(view);
          }}
        />
      ) : !list.length ? (
        <Panel title={page}>
          {archive ? (
            <p>No archived records match.</p>
          ) : (
            <Empty
              title="No matching records"
              label={"Create " + kind.toLowerCase()}
              onClick={() => add(kind)}
            />
          )}
        </Panel>
      ) : page === "Tasks" && view !== "Templates" ? (
        <TaskTools
          list={list}
          query={q}
          tab={view}
          restore={(query, view) => {
            search(query);
            select(view);
          }}
        />
      ) : !archive &&
        view !== "Templates" &&
        ["Habit", "Tracker", "Project", "Goal"].includes(kind) ? (
        <div className="cards">
          {list
            .slice(0, limit)
            .map((i) =>
              ["Habit", "Tracker"].includes(kind) ? (
                <Log key={i.id + day} i={i} day={day} />
              ) : (
                card(i)
              ),
            )}
          {limit < list.length && (
            <button onClick={() => more(limit + 36)}>Show more</button>
          )}
        </div>
      ) : (
        <Panel
          cls={kind === "Time" ? "" : "counted"}
          title={
            kind === "Time"
              ? mins(sum(list)) + " logged"
              : list.length + " records"
          }
        >
          <List items={list} />
        </Panel>
      )}
    </div>
  );
}
function Log({ i, day }: { i: Item; day: string }) {
  const [value, change] = useState(
      i.kind === "Tracker" ? "" : i.logs?.[day] || "",
    ),
    habit = i.kind === "Habit",
    stats = habit ? streak(i, date()) : null;
  const logs = Object.entries(i.logs || {}).sort(([a], [b]) =>
    b.localeCompare(a),
  );
  return (
    <Panel
      title={i.title}
      action={<button onClick={() => edit(i)}>Edit</button>}
    >
      <div className="stack">
        <p>
          {i.status === "Paused"
            ? "Paused"
            : due(i, day)
              ? "Scheduled"
              : "Rest day"}{" "}
          · {i.target || 1} {i.unit}
        </p>
        {stats && (
          <>
            <p>
              {stats.current} day streak · best {stats.longest} · {stats.rate}{" "}
              consistency
            </p>
            <div className="heat">
              {Array.from({ length: 28 }, (_, j) => {
                const d = plus(day, j - 27);
                return (
                  <button
                    key={d}
                    title={d}
                    aria-label={d}
                    className={hit(i, d) ? "hit" : ""}
                    onClick={() => set({ day: d })}
                  >
                    {hit(i, d) ? "✓" : due(i, d) ? "·" : "–"}
                  </button>
                );
              })}
            </div>
          </>
        )}
        <form
          className="actions logEntry"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await write(
                habit
                  ? { ...i, logs: { ...i.logs, [day]: value } }
                  : recordReadings(i, day, [
                      ...readings(i, day),
                      { time: format(new Date(), "HH:mm"), value },
                    ]),
              )
            ) {
              if (!habit) change("");
              notify("Entry saved");
            }
          }}
        >
          {i.type === "Boolean" || i.type === "Selection" ? (
            <select
              required
              aria-label="Entry"
              value={value}
              onChange={(e) => change(e.target.value)}
            >
              <option value="">Choose</option>
              {(i.type === "Boolean"
                ? ["Yes", "No"]
                : (i.check || "").split(",")
              ).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          ) : (
            <input
              className="grow"
              required
              aria-label="Entry"
              placeholder={i.unit || "Value"}
              type={
                i.type === "Text"
                  ? "text"
                  : i.type === "Date"
                    ? "date"
                    : "number"
              }
              step="any"
              value={value}
              onChange={(e) => change(e.target.value)}
            />
          )}
          <button>Log</button>
          {habit && (
            <button
              type="button"
              onClick={() => {
                const v = String(i.target || 1);
                change(v);
                write({ ...i, logs: { ...i.logs, [day]: v } });
              }}
            >
              Check in
            </button>
          )}
        </form>
        {!habit && (
          <>
            <p>
              {["Text", "Boolean", "Date", "Selection", "Rating"].includes(
                i.type || "",
              )
                ? "Latest"
                : "Daily total"}{" "}
              · {i.logs?.[day] ?? "—"} {i.unit}
            </p>
            {readings(i, day).map((r, j) => (
              <div className="line" key={j}>
                <small>{clockLabel(r.time) || day}</small>
                {r.value}
                <button
                  onClick={async () => {
                    if (
                      await ask(
                        "Remove reading?",
                        "This will remove the selected value from " +
                          i.title +
                          " and recalculate the daily result.",
                        "Remove reading",
                        true,
                      )
                    )
                      write(
                        recordReadings(
                          i,
                          day,
                          readings(i, day).filter((_, n) => n !== j),
                        ),
                      );
                  }}
                >
                  Remove
                </button>
              </div>
            ))}
          </>
        )}
        <details>
          <summary>{logs.length} logged dates</summary>
          {logs.map(([d, v]) => (
            <button className="link" key={d} onClick={() => set({ day: d })}>
              {d} · {v} {i.unit}
            </button>
          ))}
        </details>
      </div>
    </Panel>
  );
}
