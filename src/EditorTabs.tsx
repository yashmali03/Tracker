import { useRef, useState, type KeyboardEvent } from "react";
import {
  AlignLeft,
  CalendarClock,
  ListChecks,
  Link2,
  History,
  Plus,
  X,
  GripVertical,
  Check,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { Item } from "./model";
import { Icon, Bar } from "./ui";
const tabs = [
  ["Details", AlignLeft],
  ["Schedule", CalendarClock],
  ["Steps", ListChecks],
  ["Links", Link2],
  ["History", History],
] as const;
export type Section = (typeof tabs)[number][0];
export function EditorTabs({
  item,
  section,
  choose,
  existing,
  count,
}: {
  item: Item;
  section: Section;
  choose: (section: Section) => void;
  existing: boolean;
  count: number;
}) {
  const choices = tabs.filter(
    ([label]) =>
      label === "Details" ||
      label === "Links" ||
      (label === "History"
        ? existing
        : label === "Steps"
          ? ["Task", "Goal", "Project"].includes(item.kind)
          : ["Task", "Event"].includes(item.kind)),
  );
  function move(e: KeyboardEvent, j: number) {
    const delta = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!delta && e.key !== "Home" && e.key !== "End") return;
    const to =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? choices.length - 1
          : (j + delta + choices.length) % choices.length;
    e.preventDefault();
    choose(choices[to][0]);
    document.getElementById("tab-" + choices[to][0])?.focus();
  }
  return (
    <div role="tablist" className="editorTabs" aria-label="Record sections">
      {choices.map(([label, I], j) => {
        const total =
          label === "Steps"
            ? item.check?.split("\n").filter(Boolean).length
            : label === "Links"
              ? count
              : 0;
        return (
          <button
            type="button"
            id={"tab-" + label}
            role="tab"
            aria-selected={section === label}
            tabIndex={section === label ? 0 : -1}
            key={label}
            aria-controls={"panel-" + label}
            onClick={() => choose(label)}
            onKeyDown={(e) => move(e, j)}
          >
            <I />
            <span>{label === "History" ? "Files & history" : label}</span>
            {!!total && <small>{total}</small>}
          </button>
        );
      })}
    </div>
  );
}
export function Steps({
  item,
  update,
}: {
  item: Item;
  update: (patch: Partial<Item>) => void;
}) {
  const [draft, change] = useState("");
  const lines = item.check?.split("\n").filter((x) => x.trim()) || [];
  const label = item.kind === "Task" ? "Checklist" : "Milestones";
  const sync = (values: string[]) => update({ check: values.join("\n") });
  function add() {
    if (!draft.trim()) return;
    sync([...lines, draft.trim()]);
    change("");
  }
  const count = lines.filter((l) => l.startsWith("[x] ")).length;
  return (
    <div className="stack steps">
      <div className="line">
        <h3>{label}</h3>
        <small>
          {count} of {lines.length} complete
        </small>
      </div>
      {lines.length > 0 && <Bar a={count} b={lines.length} />}
      {lines.map((s, j) => {
        const done = s.startsWith("[x] ");
        return (
          <div key={j} className="stepRow">
            <input
              type="checkbox"
              aria-label={"Complete " + s.replace(/^\[x\] /, "")}
              checked={done}
              onChange={() =>
                sync(
                  lines.map((l, k) =>
                    k !== j ? l : done ? s.slice(4) : "[x] " + s,
                  ),
                )
              }
            />
            <input
              aria-label={"Step " + (j + 1)}
              className={done ? "done" : ""}
              value={done ? s.slice(4) : s}
              onChange={(e) =>
                sync(
                  lines.map((l, k) =>
                    k !== j ? l : (done ? "[x] " : "") + e.target.value,
                  ),
                )
              }
            />
            {j > 0 && (
              <Icon
                label="Move up"
                onClick={() => {
                  const copy = [...lines];
                  copy.splice(j, 1);
                  copy.splice(j - 1, 0, s);
                  sync(copy);
                }}
              >
                <ArrowUp />
              </Icon>
            )}
            <Icon
              label={"Remove step " + (j + 1)}
              onClick={() => sync(lines.filter((_, k) => k !== j))}
            >
              <X />
            </Icon>
          </div>
        );
      })}
      <div className="actions">
        <input
          className="grow"
          aria-label="New step"
          placeholder={
            item.kind === "Task" ? "Add a checklist item…" : "Add a milestone…"
          }
          value={draft}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.ctrlKey) {
              e.preventDefault();
              add();
            }
          }}
          onBlur={add}
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={add}
        >
          <Plus />
          Add
        </button>
      </div>
    </div>
  );
}
