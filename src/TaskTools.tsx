import { ask } from "./Feedback";
import { useState } from "react";
import { Item, order } from "./model";
import { LongList } from "./LongList";
import { prefs, useApp, write, notify } from "./store";
import { Row, Panel } from "./ui";
export function TaskTools({
  list,
  query,
  tab,
  restore,
}: {
  list: Item[];
  query: string;
  tab: string;
  restore: (q: string, v: string) => void;
}) {
  const views = useApp((s) => s.p.views) || [];
  const [name, input] = useState("");
  const [p, priority] = useState(""),
    [project, select] = useState(""),
    [ids, change] = useState<string[]>([]),
    [bulk, toggle] = useState(false),
    [limit, more] = useState(60);
  const projects = useApp((s) => s.items).filter(
    (i) => i.kind === "Project" && !i.archived,
  );
  const visible = list.filter(
    (i) => (!p || p === i.priority) && (!project || project === i.project),
  );
  const selected = visible.filter((i) => ids.includes(i.id));
  async function apply(patch: Partial<Item>) {
    if (!selected.length) return;
    if (
      (await ask(
        "Update tasks?",
        "This change applies to " + selected.length + " selected tasks.",
        "Update tasks",
      )) &&
      (await write(...selected.map((i) => ({ ...i, ...patch }))))
    ) {
      notify("Tasks updated");
      change([]);
    }
  }
  return (
    <Panel
      title={visible.length + " tasks"}
      action={
        <button
          onClick={() => {
            toggle(!bulk);
            change([]);
          }}
        >
          {bulk ? "Finish selecting" : "Select tasks"}
        </button>
      }
    >
      <details>
        <summary>
          Filters{p || project ? " · Active" : ""}
          {views.length ? " · " + views.length + " saved" : ""}
        </summary>
        <div className="actions">
          <select
            aria-label="Priority filter"
            value={p}
            onChange={(e) => priority(e.target.value)}
          >
            <option value="">Any priority</option>
            {order.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="Project filter"
            value={project}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Any project</option>
            {projects.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title}
              </option>
            ))}
          </select>
        </div>

        <div className="actions">
          <input
            className="grow"
            aria-label="Filter name"
            placeholder="Save current view as…"
            value={name}
            onChange={(e) => input(e.target.value)}
          />
          <button
            disabled={!name.trim()}
            onClick={() => {
              prefs({
                views: [
                  ...views.filter((x) => x.name !== name),
                  { name, q: query, tab, priority: p, project },
                ],
              });
              input("");
            }}
          >
            Save filter
          </button>
        </div>
        {views.map((v) => (
          <div key={v.name} className="line">
            <button
              className="link"
              onClick={() => {
                priority(v.priority);
                select(v.project);
                restore(v.q, v.tab);
              }}
            >
              {v.name}
            </button>
            <button
              onClick={() => prefs({ views: views.filter((x) => x !== v) })}
            >
              Remove
            </button>
          </div>
        ))}
      </details>
      {bulk && (
        <div className="stack">
          <div className="actions">
            <button onClick={() => change(visible.map((i) => i.id))}>
              Select all matches
            </button>
            <button onClick={() => change([])}>Clear</button>
            {selected.length} selected
          </div>
          {selected.length > 0 && (
            <div className="actions">
              {order.map((x) => (
                <button key={x} onClick={() => apply({ priority: x })}>
                  {x} priority
                </button>
              ))}
              <label>
                Move deadline
                <input
                  type="date"
                  onChange={(e) => {
                    if (e.target.value) apply({ day: e.target.value });
                  }}
                />
              </label>
              <button onClick={() => apply({ archived: true })}>Archive</button>
            </div>
          )}
        </div>
      )}
      <LongList
        items={visible}
        render={(i) => (
          <div className={bulk ? "selectrow" : ""} key={i.id}>
            {bulk && (
              <input
                type="checkbox"
                aria-label={"Select " + i.title}
                checked={ids.includes(i.id)}
                onChange={(e) =>
                  change(
                    e.target.checked
                      ? [...ids, i.id]
                      : ids.filter((id) => id !== i.id),
                  )
                }
              />
            )}
            <Row i={i} />
          </div>
        )}
      />
    </Panel>
  );
}
