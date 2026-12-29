import { ask } from "./Feedback";
import { useState, useRef } from "react";
import { Plus, ArrowRight } from "lucide-react";
import { Kind, kinds, entry, date, make } from "./model";
import { set, write, notify, get, add, edit } from "./store";
import { applyRules } from "./Rules";
export function Capture() {
  const [text, type] = useState(""),
    [kind, pick] = useState<Kind>("Task");
  const pending = useRef(false);
  async function submit() {
    if (pending.current || !text.trim()) return;
    const { p, items } = get(),
      title = text.trim();
    const row =
      kind === "Task"
        ? applyRules(
            { ...make("Task"), ...entry(title), priority: p.priority },
            p.rules || [],
          )
        : {
            ...make(kind, date(), title.split("\n")[0].slice(0, 96)),
            body: title,
          };
    if (
      row.day &&
      kind === "Task" &&
      p.limit &&
      items.filter(
        (i) =>
          i.kind === "Task" &&
          !i.done &&
          !i.archived &&
          !i.template &&
          (i.scheduled || i.day) === row.day,
      ).length >= p.limit &&
      !(await ask(
        "Daily limit reached",
        "Adding this task will exceed your daily limit.",
        "Add anyway",
      ))
    )
      return;
    pending.current = true;
    if (await write(row)) {
      set({ modal: "" });
      notify(kind + " saved");
    }
    pending.current = false;
  }
  return (
    <>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="tabs">
          {(["Task", "Note", "Journal"] as Kind[]).map((k) => (
            <button
              type="button"
              key={k}
              aria-pressed={k === kind}
              onClick={() => pick(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <input
          autoFocus
          data-focus
          aria-label="Quick entry"
          required
          placeholder={
            kind === "Task"
              ? "Review proposal Friday at 2:00 PM"
              : "Write a short entry…"
          }
          value={text}
          onChange={(e) => type(e.target.value)}
        />
        <div className="line">
          <button
            type="button"
            onClick={() => {
              add(kind);
              const i = get().editing!;
              edit({
                ...i,
                ...(kind === "Task"
                  ? entry(text)
                  : { title: text, body: text }),
              });
            }}
          >
            More details
          </button>
          <button className="primary" disabled={!text.trim()}>
            Save {kind.toLowerCase()} <ArrowRight />
          </button>
        </div>
      </form>
      <details>
        <summary>Other records</summary>
        <div className="captureGrid">
          {kinds
            .filter((k) => !["Task", "Note", "Journal"].includes(k))
            .map((k) => (
              <button key={k} onClick={() => add(k)}>
                <Plus />
                {k}
              </button>
            ))}
        </div>
      </details>
    </>
  );
}
