import { useState } from "react";
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronRight,
  Clock3,
  Crosshair,
  Folder,
  NotebookPen,
  Play,
  Plus,
  ChartNoAxesColumn,
  AlarmClock,
  Activity,
  Repeat2,
  ArrowUp,
  ArrowDown,
  Columns2,
  PanelRight,
} from "lucide-react";
import {
  active,
  date,
  Item,
  layouts,
  make,
  mins,
  occurs,
  percent,
  rank,
  widgets,
  hit,
  due,
} from "./model";
import {
  mobile,
  get,
  add,
  complete,
  edit,
  go,
  prefs,
  set,
  useApp,
  write,
  notify,
} from "./store";
import { Bar, Empty, Icon, Modal, Month, Panel, Row } from "./ui";
import { ClockCard, Planner, Rings, SessionCard } from "./Overview";
export function Customize() {
  const p = useApp((s) => s.p);
  const [name, change] = useState("");
  function move(w: string, n: number) {
    const list = [...p.widgets],
      j = list.indexOf(w);
    list.splice(j, 1);
    list.splice(Math.max(0, j + n), 0, w);
    prefs({ widgets: list });
  }
  return (
    <Modal title="Customize dashboard" close={() => set({ modal: "" })}>
      <form
        className="actions"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) {
            prefs({
              layouts: [
                ...(p.layouts || []).filter((x) => x.name !== name),
                { name, widgets: p.widgets, wide: p.wide, context: p.context },
              ],
            });
            change("");
          }
        }}
      >
        <input
          className="grow"
          placeholder="Name this layout"
          aria-label="Layout name"
          value={name}
          onChange={(e) => change(e.target.value)}
        />
        <button>Save layout</button>
      </form>
      {(p.layouts || []).map((l) => (
        <div key={l.name} className="line">
          <button
            onClick={() =>
              prefs({ widgets: l.widgets, wide: l.wide, context: l.context })
            }
          >
            {l.name}
          </button>
          <button
            onClick={() =>
              prefs({ layouts: p.layouts?.filter((x) => x !== l) })
            }
          >
            Remove
          </button>
        </div>
      ))}
      <div className="actions">
        {Object.keys(layouts).map((k) => (
          <button
            key={k}
            onClick={() =>
              prefs({
                widgets: layouts[k],
                wide: ["Daily notes"],
                context: true,
              })
            }
          >
            {k}
          </button>
        ))}
      </div>
      {[...new Set([...p.widgets, ...widgets])].map((w) => (
        <div className="record" key={w}>
          <label className="inline grow">
            <input
              type="checkbox"
              checked={p.widgets.includes(w)}
              onChange={(e) =>
                prefs({
                  widgets: e.target.checked
                    ? [...p.widgets, w]
                    : p.widgets.filter((x) => x !== w),
                })
              }
            />
            {w}
          </label>
          {p.widgets.includes(w) && (
            <>
              <Icon
                label="Toggle full width"
                onClick={() =>
                  prefs({
                    wide: p.wide.includes(w)
                      ? p.wide.filter((x) => x !== w)
                      : [...p.wide, w],
                  })
                }
              >
                <Columns2 className={p.wide.includes(w) ? "blue" : ""} />
              </Icon>
              <Icon label="Move up" onClick={() => move(w, -1)}>
                <ArrowUp />
              </Icon>
              <Icon label="Move down" onClick={() => move(w, 1)}>
                <ArrowDown />
              </Icon>
            </>
          )}
        </div>
      ))}
      <button onClick={() => prefs({ context: !p.context })}>
        <PanelRight />
        {p.context ? "Hide" : "Show"} context column
      </button>
    </Modal>
  );
}
function Daily() {
  const [text, change] = useState("");
  return (
    <form
      className="actions"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          text.trim() &&
          (await write({
            ...make("Note", date(), text.trim().split("\n")[0].slice(0, 80)),
            body: text,
            tags: "daily",
          }))
        ) {
          change("");
          notify("Saved to Notes");
        }
      }}
    >
      <input
        className="grow"
        placeholder="Write a quick note…"
        aria-label="Daily note"
        value={text}
        onChange={(e) => change(e.target.value)}
      />
      <button
        disabled={!text.trim()}
        className="icon"
        aria-label="Save daily note"
      >
        <ArrowRight />
      </button>
    </form>
  );
}
export default function Dashboard() {
  const { items, p, today, timer } = useApp();
  const all = items.filter(active),
    tasks = all.filter((i) => i.kind === "Task").sort(rank),
    open = tasks.filter((i) => !i.done);
  const focus = open.find((i) => i.id === p.focus) || open[0],
    project = all.find((i) => i.id === focus?.project);
  const agenda = all
    .filter((i) => i.kind === "Event" && occurs(i, today))
    .sort((a, b) => (a.at || "").localeCompare(b.at || ""));
  const done = tasks.filter(
      (i) => i.done && date(new Date(i.done)) === today,
    ).length,
    total = done + open.filter((i) => i.day === today).length;
  const time = all.filter((i) => i.kind === "Time" && i.day === today),
    sum = (list: Item[]) => list.reduce((a, b) => a + (b.minutes || 0), 0);
  const habits = all.filter(
    (i) => i.kind === "Habit" && due(i, today) && i.status !== "Paused",
  );
  const data: [string, number, number][] = [
    ["Tasks", done, total],
    ["Habits", habits.filter((i) => hit(i, today)).length, habits.length],
  ];
  data.push([
    "Focus",
    sum(time.filter((i) => i.category === "Focus")),
    p.minutes,
  ]);
  function widget(w: string) {
    if (w === "Agenda") return <Planner key={w} />;
    const map: Record<
      string,
      [React.ReactNode, string, Item[], string, Item["kind"]]
    > = {
      Agenda: [
        <CalendarClock />,
        "Calendar",
        agenda,
        "No events scheduled today",
        "Event",
      ],
      "Priority tasks": [
        <CheckSquare />,
        "Tasks",
        open,
        "No open tasks",
        "Task",
      ],
      "Daily notes": [
        <NotebookPen />,
        "Notes",
        all.filter((i) => i.kind === "Note" && i.day === today),
        "",
        "Note",
      ],
      "Active projects": [
        <Folder />,
        "Projects",
        all.filter((i) => i.kind === "Project" && !i.done),
        "No active projects",
        "Project",
      ],
      "Upcoming deadlines": [
        <AlarmClock />,
        "Tasks",
        open.filter((i) => i.day).sort((a, b) => a.day!.localeCompare(b.day!)),
        "No deadlines",
        "Task",
      ],
      Habits: [<Repeat2 />, "Habits", habits, "No habits due today", "Habit"],
      Momentum: [
        <Activity />,
        "Analytics",
        tasks
          .filter((i) => i.done)
          .sort((a, b) => b.done!.localeCompare(a.done!)),
        "No completed tasks yet",
        "Task",
      ],
    };
    const [icon, page, list, empty, kind] = map[w],
      daily = w === "Daily notes";
    return (
      <Panel
        key={w}
        title={w === "Agenda" ? "Today’s agenda" : w}
        icon={icon}
        cls={p.wide.includes(w) ? "wide" : ""}
        action={
          <Icon label={"Open " + page} onClick={() => go(page)}>
            <ChevronRight />
          </Icon>
        }
      >
        {daily && <Daily />}
        {list.slice(0, 4).map((i) => (
          <Row
            key={i.id}
            i={i}
            detail={
              i.kind === "Project"
                ? percent(
                    tasks.filter((x) => x.project === i.id && x.done).length,
                    tasks.filter((x) => x.project === i.id).length,
                  ) + " complete"
                : undefined
            }
          />
        ))}
        {!daily &&
          (list.length ? (
            <button className="link" onClick={() => add(kind, today)}>
              <Plus />
              Add {kind.toLowerCase()}
            </button>
          ) : (
            <Empty
              title={empty}
              label={"Add " + kind.toLowerCase()}
              onClick={() => add(kind, today)}
            />
          ))}
      </Panel>
    );
  }
  const spent = sum(
    all.filter((i) => i.kind === "Time" && i.task === focus?.id),
  );
  return (
    <div className={"overview " + (p.context ? "" : "noContext")}>
      <ClockCard />
      {mobile && (
        <div className="phoneProgress">
          {data.map(([name, n, target], index) => {
            const I = [CheckSquare, Repeat2, Clock3][index];
            return (
              <button
                key={name}
                onClick={() => go(["Today", "Habits", "Time Tracker"][index])}
              >
                <span>
                  <I />
                  {name}
                </span>
                <strong>
                  {index === 2 ? mins(n) : target ? n + " / " + target : "0"}
                </strong>
                <i>
                  <b
                    style={{
                      width:
                        (target ? Math.min(100, (100 * n) / target) : 0) + "%",
                    }}
                  />
                </i>
              </button>
            );
          })}
        </div>
      )}
      <SessionCard focus={focus} spent={spent} project={project} />
      {!mobile && <Rings data={data} />}
      {p.context && (
        <div className="context">
          <Month
            mini
            value={today}
            select={(d) => go("Calendar", d)}
            items={all.filter((i) => i.kind === "Task" || i.kind === "Event")}
          />
          <Panel
            title="Time today"
            action={
              <Icon label="Time tracker" onClick={() => go("Time Tracker")}>
                <ArrowRight />
              </Icon>
            }
          >
            <div className="totals">
              <span>
                {mins(sum(agenda))}
                <small>Scheduled</small>
              </span>
              <span>
                {mins(sum(time))}
                <small>Logged</small>
              </span>
            </div>
          </Panel>
          <Panel title="Up next">
            {open
              .filter((i) => i.day)
              .sort((a, b) => a.day!.localeCompare(b.day!))
              .slice(0, 3)
              .map((i) => (
                <Row key={i.id} i={i} />
              ))}
            {!open.some((i) => i.day) && (
              <button className="link" onClick={() => add("Task", today)}>
                <Plus />
                Add a deadline
              </button>
            )}
          </Panel>
        </div>
      )}
      <div className="lower">{p.widgets.map(widget)}</div>
    </div>
  );
}
