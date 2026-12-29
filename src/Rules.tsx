import { ask } from "./Feedback";
import { useState } from "react";
import { active, Item, uid, order } from "./model";
import { useApp, prefs, write, notify } from "./store";
import { Panel } from "./ui";
export type Rule = {
  id: string;
  field: "title" | "tags" | "category";
  match: string;
  action: "priority" | "status" | "project" | "assignee";
  value: string;
  enabled: boolean;
};
export function applyRules(i: Item, rules: Rule[]) {
  if (i.kind !== "Task" || i.done || !active(i)) return i;
  return rules.reduce(
    (r, rule) =>
      rule.enabled &&
      rule.match.trim() &&
      r[rule.field]?.toLowerCase().includes(rule.match.toLowerCase())
        ? { ...r, [rule.action]: rule.value }
        : r,
    i,
  );
}
export function Rules() {
  const { items, p } = useApp(),
    list = p.rules || [];
  const [field, filter] = useState<Rule["field"]>("title"),
    [action, choose] = useState<Rule["action"]>("priority"),
    [match, type] = useState(""),
    [value, pick] = useState("");
  const projects = items.filter((i) => i.kind === "Project" && active(i));
  const values =
    action === "priority"
      ? order
      : action === "status"
        ? ["Inbox", "Planned", "In progress", "Waiting"]
        : projects.map((i) => i.id);
  const label = (v: string) => projects.find((i) => i.id === v)?.title || v;
  return (
    <Panel title="Task rules">
      <div className="stack">
        <p>
          Apply enabled rules in order to new tasks saved in the editor. Run a
          rule manually to update existing open tasks.
        </p>
        <form
          className="actions"
          onSubmit={(e) => {
            e.preventDefault();
            if (match.trim() && value) {
              prefs({
                rules: [
                  ...list,
                  {
                    field,
                    match: match.trim(),
                    action,
                    value,
                    id: uid(),
                    enabled: true,
                  },
                ],
              });
              type("");
            }
          }}
        >
          <select
            aria-label="Match field"
            value={field}
            onChange={(e) => filter(e.target.value as Rule["field"])}
          >
            <option>title</option>
            <option>tags</option>
            <option>category</option>
          </select>
          <input
            className="grow"
            aria-label="Contains"
            placeholder="contains…"
            required
            value={match}
            onChange={(e) => type(e.target.value)}
          />
          <select
            aria-label="Set field"
            value={action}
            onChange={(e) => {
              choose(e.target.value as Rule["action"]);
              pick("");
            }}
          >
            <option>priority</option>
            <option>status</option>
            <option>project</option>
            <option>assignee</option>
          </select>
          {action === "assignee" ? (
            <input
              required
              aria-label="Assigned to"
              value={value}
              onChange={(e) => pick(e.target.value)}
            />
          ) : (
            <select
              required
              aria-label="Set value"
              value={value}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Choose…</option>
              {values.map((x) => (
                <option key={x} value={x}>
                  {label(x)}
                </option>
              ))}
            </select>
          )}
          <button>Add rule</button>
        </form>
        {list.map((r) => (
          <div className="record" key={r.id}>
            <label className="inline grow">
              <input
                type="checkbox"
                checked={r.enabled}
                onChange={(e) =>
                  prefs({
                    rules: list.map((x) =>
                      x === r ? { ...x, enabled: e.target.checked } : x,
                    ),
                  })
                }
              />
              {r.field} contains “{r.match}” → {r.action} · {label(r.value)}
            </label>
            <button
              disabled={!r.enabled}
              onClick={async () => {
                const rows = items
                  .filter(
                    (i) => i[r.action] !== r.value && i !== applyRules(i, [r]),
                  )
                  .map((i) => applyRules(i, [r]));
                if (!rows.length) return notify("No changes needed");
                if (
                  (await ask(
                    "Apply rule?",
                    "This will update " + rows.length + " tasks.",
                    "Apply rule",
                  )) &&
                  (await write(...rows))
                )
                  notify("Rule applied");
              }}
            >
              Run
            </button>
            <button
              onClick={() => prefs({ rules: list.filter((x) => x !== r) })}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    </Panel>
  );
}
