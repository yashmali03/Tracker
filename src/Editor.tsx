import { clockLabel } from "./clock";
import { ClockField } from "./ClockField";
import { ask } from "./Feedback";
import { EditorTabs, Section, Steps } from "./EditorTabs";
import { useState, useEffect, useRef } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { eventTime, localZone } from "./model";
import { applyRules } from "./Rules";
import { splitTask } from "./planning";
import { TableKit } from "@tiptap/extension-table";
import { Image } from "@tiptap/extension-image";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { Archive, Copy, Trash2, Star, Save } from "lucide-react";
import {
  active,
  date,
  entry,
  Item,
  Kind,
  make,
  now,
  order,
  uid,
} from "./model";
import { LinkField } from "./LinkField";
import { mobile } from "./store";
import Attachments from "./Attachments";
import {
  desktop,
  add,
  call,
  edit,
  fail,
  get,
  notify,
  set,
  useApp,
  write,
} from "./store";
import { Icon, Modal } from "./ui";
function Rich({ i, update }: { i: Item; update: (p: Partial<Item>) => void }) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: false } }),
      Markdown,
      TableKit,
      Image.configure({ allowBase64: true }),
      TaskList,
      TaskItem,
    ],
    content: i.rich
      ? JSON.parse(i.rich)
      : {
          type: "doc",
          content: (i.body || "").split("\n").map((text) => ({
            type: "paragraph",
            content: text ? [{ type: "text", text }] : [],
          })),
        },
    onUpdate: ({ editor }) =>
      update({
        rich: JSON.stringify(editor.getJSON()),
        markdown: editor.getMarkdown(),
        body: editor.getText({ blockSeparator: "\n" }),
      }),
  });
  if (!editor) return null;
  const chain = () => editor.chain().focus();
  const tools = {
    Bold: () => chain().toggleBold(),
    Italic: () => chain().toggleItalic(),
    Heading: () => chain().toggleHeading({ level: 2 }),
    List: () => chain().toggleBulletList(),
    Checklist: () => chain().toggleTaskList(),
    Quote: () => chain().toggleBlockquote(),
    Code: () => chain().toggleCodeBlock(),
    Table: () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
    Undo: () => chain().undo(),
    Redo: () => chain().redo(),
  };
  return (
    <div className="rich">
      <div className="actions">
        <label className="upload">
          Image
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (
                file.size > 1500000 ||
                !["image/png", "image/jpeg", "image/webp"].includes(file.type)
              ) {
                notify("Use PNG, JPEG or WebP under 1.5 MB");
                return;
              }
              const reader = new FileReader();
              reader.onload = () =>
                editor
                  .chain()
                  .focus()
                  .setImage({ src: String(reader.result), alt: file.name })
                  .run();
              reader.readAsDataURL(file);
              e.target.value = "";
            }}
          />
        </label>
        <label className="upload">
          Import Markdown
          <input
            type="file"
            accept=".md,.markdown"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 1000000) {
                notify("Markdown limit is 1 MB");
                return;
              }
              try {
                const md = await file.text();
                editor
                  .chain()
                  .focus()
                  .insertContent(md, { contentType: "markdown" })
                  .run();
              } catch (e) {
                fail(e);
              }
            }}
          />
        </label>
        {editor.isActive("table") && (
          <>
            <button type="button" onClick={() => chain().addRowAfter().run()}>
              + Row
            </button>
            <button
              type="button"
              onClick={() => chain().addColumnAfter().run()}
            >
              + Column
            </button>
            <button type="button" onClick={() => chain().deleteTable().run()}>
              Remove table
            </button>
          </>
        )}
        {Object.entries(tools).map(([name, f]) => (
          <button type="button" key={name} onClick={() => f().run()}>
            {name}
          </button>
        ))}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
export default function Editor({ initial }: { initial: Item }) {
  const { items, busy } = useApp(),
    [i, change] = useState(initial),
    [history, show] = useState<Item[]>([]),
    [version, bump] = useState(0);
  const dirty = useRef(false),
    locked = useRef(false),
    ref = useRef(initial);
  const k = i.kind,
    exists = items.some((x) => x.id === i.id),
    is = (...ks: Kind[]) => ks.includes(k),
    rich = is("Note", "Journal", "Review");
  const [section, choose] = useState<Section>("Details");
  const pane = useRef<HTMLDivElement>(null);
  const plan = is("Task", "Event");
  useEffect(() => {
    if (pane.current) pane.current.scrollTop = 0;
    if (section === "History")
      call<string[]>("history", initial.id)
        .then((rows) => show(rows.map((r) => JSON.parse(r))))
        .catch(fail);
  }, [section, initial.id]);
  const area = (name: Section) => ({
    hidden: name !== section,
    id: "panel-" + name,
    role: "tabpanel",
    "aria-labelledby": "tab-" + name,
  });
  const [parts, split] = useState("");
  const [findNote, filterNotes] = useState("");
  function update(p: Partial<Item>) {
    document.body.dataset.dirty = "yes";
    dirty.current = true;
    ref.current = {
      ...ref.current,
      ...p,
      ...("remind" in p ? { dismissed: "" } : {}),
    };
    change(ref.current);
  }
  const close = () => set({ editing: undefined });
  async function save(exit = true) {
    if (locked.current) {
      if (exit) notify("Finishing your save…");
      return;
    }
    let row = ref.current;
    if (!row.title.trim()) {
      if (exit) notify("Enter a title first");
      return;
    }
    if (
      (row.end && row.day && row.end < row.day) ||
      (row.until && row.day && row.until < row.day)
    ) {
      notify("End date must follow the start");
      return;
    }
    if (k === "Task" && !exists && !row.day)
      row = { ...row, ...entry(row.title) };
    if (row.kind === "Event" && !row.day) {
      notify("Choose an event date");
      return;
    }
    if (
      row.interval !== undefined &&
      (!Number.isInteger(row.interval) ||
        row.interval < 1 ||
        row.interval > 1000)
    ) {
      notify("Repeat interval must be a whole number from 1 to 1000");
      return;
    }
    if (row.kind === "Time" && (!row.minutes || !row.day)) {
      notify("Set a date and positive duration");
      return;
    }
    if (
      row.kind === "Transaction" &&
      (!row.day ||
        !row.value ||
        row.value < 0.01 ||
        row.value > 999999999999 ||
        Math.abs(row.value * 100 - Math.round(row.value * 100)) > 0.01 ||
        !["Income", "Expense"].includes(row.type || "") ||
        !row.unit?.match(/^[A-Z]{3}$/))
    ) {
      notify(
        "Set a date, positive amount with up to two decimals, type and 3-letter currency",
      );
      return;
    }
    if (row.kind === "Reminder" && !row.remind) {
      notify("Set the local reminder time");
      return;
    }
    if (
      row.count !== undefined &&
      (!Number.isInteger(row.count) || row.count < 1)
    ) {
      notify("Enter a whole number of occurrences.");
      return;
    }
    if (
      row.kind === "Event" &&
      row.repeat === "Weekly" &&
      row.days &&
      row.day &&
      !row.days.includes(String(new Date(row.day + "T12:00").getDay()))
    ) {
      notify("Include the starting weekday in this series.");
      return;
    }
    if (row.dependency) {
      const seen = new Set([row.id]);
      let id: string | undefined = row.dependency;
      const links = new Map(items.map((x) => [x.id, x.dependency]));
      while (id) {
        if (seen.has(id)) {
          notify("Choose a dependency that does not form a cycle");
          return;
        }
        seen.add(id);
        id = links.get(id);
      }
    }
    if (row.parent) {
      const seen = new Set([row.id]);
      let id: string | undefined = row.parent;
      while (id) {
        if (seen.has(id)) {
          notify("Subtasks cannot be their own ancestor");
          return;
        }
        seen.add(id);
        id = items.find((r) => r.id === id)?.parent;
      }
    }
    const sub = k === "Task" ? splitTask(row, parts) : [];
    const limit = get().p.limit,
      d = row.scheduled || row.day;
    if (
      k === "Task" &&
      limit &&
      d &&
      !row.done &&
      items.filter(
        (x) =>
          active(x) &&
          x.kind === "Task" &&
          !x.done &&
          x.id !== row.id &&
          (x.scheduled || x.day) === d,
      ).length +
        1 +
        sub.length >
        limit &&
      !(await ask(
        "Daily limit reached",
        "Saving these changes will exceed your daily task limit.",
        "Save anyway",
      ))
    )
      return;
    locked.current = true;
    dirty.current = false;
    const rules = get().p.rules || [];
    const ok = await write(
      { ...(exists ? row : applyRules(row, rules)), title: row.title.trim() },
      ...sub.map((i) => applyRules(i, rules)),
    );
    locked.current = false;
    if (ok && sub.length) split("");
    if (ok && !dirty.current) delete document.body.dataset.dirty;
    if (!ok) dirty.current = true;
    else if (exit && !dirty.current) close();
  }
  useEffect(() => {
    return () => {
      delete document.body.dataset.dirty;
    };
  }, []);
  const screenLocked = useApp((s) => s.locked);
  useEffect(() => {
    if (!screenLocked && rich && dirty.current && i.title.trim()) {
      const id = setTimeout(() => {
        if (dirty.current) save(false);
      }, 650);
      return () => clearTimeout(id);
    }
  }, [i, screenLocked]);
  function field(
    key: keyof Item,
    label: string,
    type = "text",
    options?: string[],
  ) {
    if (type === "time" || type === "datetime-local")
      return (
        <ClockField
          label={label}
          value={String(i[key] ?? "")}
          withDate={type === "datetime-local"}
          change={(v) => update({ [key]: v })}
        />
      );
    const props = {
      value: String(i[key] ?? ""),
      onChange: (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >,
      ) =>
        update({
          [key]:
            type === "number"
              ? e.target.value === ""
                ? undefined
                : +e.target.value
              : e.target.value,
        }),
    };
    return (
      <label>
        {label}
        {options ? (
          <select {...props}>
            <option value="">—</option>
            {options.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : type === "area" ? (
          <textarea {...props} />
        ) : (
          <input
            type={type}
            list={
              k === "Transaction" && key === "category"
                ? "budgetCategories"
                : undefined
            }
            min={type === "number" ? 0 : undefined}
            step={
              key === "interval"
                ? 1
                : key === "value" && k === "Transaction"
                  ? 0.01
                  : type === "number"
                    ? "any"
                    : undefined
            }
            {...props}
          />
        )}
      </label>
    );
  }
  function link(
    key: "project" | "goal" | "note" | "task" | "dependency" | "parent",
    kind: Kind,
  ) {
    return (
      <LinkField
        kind={kind}
        label={
          key === "parent"
            ? "Parent task"
            : key === "dependency"
              ? "Depends on"
              : kind
        }
        item={i}
        value={i[key]}
        choose={(value) => update({ [key]: value })}
      />
    );
  }
  const related = items.filter(
    (x) =>
      active(x) &&
      x.id !== i.id &&
      [
        x.project,
        x.goal,
        x.task,
        x.note,
        x.dependency,
        x.parent,
        ...(x.links || "").split(","),
      ].includes(i.id),
  );
  async function remove() {
    if (mobile && i.trashed)
      return notify("Use the PC for permanent deletion.");
    if (!i.trashed) {
      if (
        !(await ask(
          "Move to recycle bin?",
          "Keep this record, its files and history in Archive until you permanently delete it.",
          "Move to bin",
          true,
        ))
      )
        return;
      if (locked.current)
        return notify("Finishing your save. Try again in a moment.");
      locked.current = true;
      if (await write({ ...i, archived: true, trashed: date() })) {
        dirty.current = false;
        close();
        notify(k + " moved to bin");
      } else locked.current = false;
      return;
    }
    if (
      !(await ask(
        "Delete " + k.toLowerCase() + " permanently?",
        "“" +
          (i.title.trim() || initial.title) +
          "” and its attachments and revision history will be deleted. Linked records will remain. This cannot be undone.",
        "Delete permanently",
        true,
      ))
    )
      return;
    if (locked.current) {
      notify("Finishing your save. Try deleting again in a moment.");
      return;
    }
    locked.current = true;
    const changes = get()
      .items.filter((x) =>
        [
          x.project,
          x.goal,
          x.task,
          x.note,
          x.dependency,
          x.parent,
          ...(x.links || "").split(","),
        ].includes(i.id),
      )
      .map(
        (x) =>
          Object.fromEntries(
            Object.entries(x).filter(
              ([a, v]) =>
                !(
                  [
                    "project",
                    "goal",
                    "task",
                    "note",
                    "dependency",
                    "parent",
                  ].includes(a) && v === i.id
                ),
            ),
          ) as Item,
      );
    for (const c of changes)
      if (c.links)
        c.links = c.links
          .split(",")
          .filter((x) => x !== i.id)
          .join(",");
    if (await write(...changes, { kind: "delete", id: i.id })) {
      dirty.current = false;
      close();
      notify(k + " deleted");
    } else locked.current = false;
  }
  return (
    <Modal
      large
      title={(exists ? "Edit " : "New ") + k.toLowerCase()}
      close={async () => {
        if (rich && dirty.current && i.title.trim()) save();
        else if (
          !dirty.current ||
          (await ask(
            "Discard changes?",
            "Your unsaved edits will be lost.",
            "Discard",
            true,
          ))
        )
          close();
      }}
    >
      <form
        className="recordForm"
        onInvalid={(e) => {
          const el = e.target as HTMLElement;
          const panel = el.closest("[role=tabpanel]");
          if (panel?.id) {
            choose(panel.id.slice(6) as Section);
            requestAnimationFrame(() => el.focus());
          }
        }}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        onKeyDown={(e) => {
          if (e.ctrlKey && ["Enter", "s"].includes(e.key)) {
            e.preventDefault();
            save();
          }
        }}
      >
        <div className="actions recordTitle">
          <input
            className="grow"
            autoFocus
            required
            aria-label="Title"
            data-focus="true"
            placeholder={
              k === "Task" ? "Task title · try “Plan sprint tomorrow”" : "Title"
            }
            value={i.title}
            onChange={(e) => update({ title: e.target.value })}
          />
          <Icon
            label="Favorite"
            onClick={() => update({ favorite: !i.favorite })}
          >
            <Star className={i.favorite ? "gold" : ""} />
          </Icon>
        </div>
        <EditorTabs
          item={i}
          existing={exists}
          section={section}
          choose={choose}
          count={related.length}
        />
        <div className="editorPane" ref={pane}>
          <div {...area("Details")} className="stack">
            {k === "Journal" && !i.body && (
              <div className="actions">
                {[
                  "Gratitude|What helped me today?|Who made a difference?",
                  "Daily|Wins|Challenges|Lessons|Tomorrow",
                  "Weekly|What moved forward?|What drained energy?|Next week",
                  "Monthly|Highlights|Patterns|What will I change?",
                ].map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => {
                      update({
                        body: t.split("|").slice(1).join("\n\n"),
                        rich: "",
                      });
                      bump(version + 1);
                    }}
                  >
                    {t.split("|")[0]}
                  </button>
                ))}
              </div>
            )}
            {rich && <Rich key={version} i={i} update={update} />}
            <div className="fields">
              {field(
                "day",
                is("Task", "Goal", "Project")
                  ? "Due date"
                  : is("Habit", "Tracker")
                    ? "Start date"
                    : "Date",
                "date",
              )}

              {is("Event", "Time") && field("at", "Start time", "time")}
              {is("Event", "Task", "Time") &&
                field(
                  "minutes",
                  is("Task") ? "Estimate (minutes)" : "Duration (minutes)",
                  "number",
                )}

              {is("Habit") &&
                field("grace", "Consecutive misses allowed", "number")}
              {is("Goal") &&
                field("aggregate", "Calculate progress from", "", [
                  "Manual",
                  "Tasks",
                  "Habit checks",
                  "Milestones",
                  "Minutes",
                ])}
              {is("Project") &&
                field("capacity", "Daily project capacity (minutes)", "number")}

              {is("Task", "Project") &&
                field("priority", "Priority", "", order)}
              {is("Task") && link("project", "Project")}
            </div>
            {!rich && (
              <label>
                Description
                <textarea
                  placeholder="Add context, links or next actions…"
                  value={i.body || ""}
                  onChange={(e) => update({ body: e.target.value })}
                />
              </label>
            )}
            {is("Task") && (
              <div className="fields">
                {field("status", "Stage", "", [
                  "Inbox",
                  "Planned",
                  "In progress",
                  "Waiting",
                ])}
                {field("assignee", "Assigned to")}
              </div>
            )}
          </div>
          <div
            {...area(plan ? "Schedule" : "Details")}
            id={plan ? "panel-Schedule" : "details-extra"}
            role={plan ? "tabpanel" : "group"}
            className="stack"
          >
            <div className="fields">
              {is("Task") && field("scheduled", "Scheduled date", "date")}
              {is("Task") && field("at", "Start time", "time")}
              {is("Task", "Project") && (
                <>
                  {field("start", "Start date", "date")}
                  {k === "Project" &&
                    field("status", "Stage", "", [
                      "Inbox",
                      "Planned",
                      "In progress",
                      "Waiting",
                    ])}
                </>
              )}
              {is("Event") && (
                <>
                  {field("end", "Through (multi-day)", "date")}
                  {field("location", "Location")}
                  <label>
                    Time zone
                    <select
                      value={i.zone || localZone}
                      onChange={(e) =>
                        update({ zone: e.target.value, zoneData: undefined })
                      }
                    >
                      {[
                        ...new Set([
                          localZone,
                          "UTC",
                          i.zone || "UTC",
                          ...Intl.supportedValuesOf("timeZone"),
                        ]),
                      ].map((z) => (
                        <option key={z}>{z}</option>
                      ))}
                    </select>
                  </label>
                  <p>
                    {i.at && i.day
                      ? "Local start · " +
                        eventTime(i, i.day).day +
                        " " +
                        clockLabel(eventTime(i, i.day).at)
                      : "All day"}
                    <br />
                    Clear the start time for an all-day event.
                  </p>
                </>
              )}
              {k === "Transaction" && (
                <>
                  <datalist id="budgetCategories">
                    {Array.from(
                      new Set(
                        items
                          .filter(
                            (r) =>
                              r.kind === "Budget" &&
                              active(r) &&
                              r.type === "Expense limit" &&
                              r.book === (i.book || "Personal") &&
                              r.unit === i.unit &&
                              r.day?.slice(0, 7) === i.day?.slice(0, 7),
                          )
                          .map((r) => r.title),
                      ),
                    ).map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </datalist>
                  {field("book", "Ledger", "", ["Personal", "Company"])}
                  {field("account", "Account or payment method")}
                  {field("contact", "Client or vendor")}
                  {field("location", "Department")}
                  {field("type", "Transaction", "", ["Expense", "Income"])}
                  {field("value", "Amount", "number")}
                  {field("unit", "Currency (e.g. USD)")}
                </>
              )}
              {k === "Tracker" &&
                field("chart", "Analytics chart", "", ["Line", "Bar", "Area"])}
              {is("Habit", "Goal", "Tracker") && (
                <>
                  {field("target", "Target", "number")}
                  {field("unit", "Unit")}
                  {is("Goal") && (!i.aggregate || i.aggregate === "Manual")
                    ? field("value", "Current progress", "number")
                    : null}
                  {is("Tracker")
                    ? field("type", "Value type", "", [
                        "Number",
                        "Boolean",
                        "Duration",
                        "Rating",
                        "Text",
                        "Date",
                        "Selection",
                      ])
                    : is("Goal")
                      ? field("type", "Horizon", "", [
                          "Daily",
                          "Weekly",
                          "Monthly",
                          "Quarterly",
                          "Annual",
                          "Long term",
                        ])
                      : field("status", "Status", "", ["Active", "Paused"])}
                </>
              )}
              {is("Tracker") &&
                i.type === "Selection" &&
                field("check", "Options separated by commas")}
              {(is("Habit", "Tracker") ||
                (k === "Event" && i.repeat === "Weekly")) && (
                <div className="wide">
                  <p>
                    {k === "Event"
                      ? "Repeat on · empty uses the starting weekday"
                      : "Schedule · empty means daily"}
                  </p>
                  <div className="tabs">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                      (v, j) => (
                        <button
                          type="button"
                          key={j}
                          aria-pressed={!!i.days?.includes(String(j))}
                          onClick={() =>
                            update({
                              days: i.days?.includes(String(j))
                                ? i.days.replace(String(j), "")
                                : (i.days || "") + j,
                            })
                          }
                        >
                          {v}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              )}
              {is("Task", "Event") && (
                <>
                  {field("repeat", "Repeat", "", [
                    "Daily",
                    "Weekly",
                    "Monthly",
                    "Yearly",
                  ])}
                  {i.repeat && (
                    <>
                      {field("interval", "Every (whole units)", "number")}
                      {(!i.count || k === "Task") &&
                        field("until", "Repeat through", "date")}
                      {k === "Event" &&
                        !i.until &&
                        field("count", "Occurrences (optional)", "number")}
                      {k === "Event" && (
                        <div className="wide">
                          <label>
                            Skip a date in the event’s time zone
                            <input
                              type="date"
                              value=""
                              onChange={(e) => {
                                if (e.target.value)
                                  update({
                                    skip: [
                                      ...new Set([
                                        ...(i.skip || "")
                                          .split(",")
                                          .filter(Boolean),
                                        e.target.value,
                                      ]),
                                    ].join(","),
                                  });
                              }}
                            />
                          </label>
                          <div className="actions">
                            {i.skip
                              ?.split(",")
                              .filter(Boolean)
                              .map((d) => (
                                <button
                                  type="button"
                                  key={d}
                                  onClick={() =>
                                    update({
                                      skip: i
                                        .skip!.split(",")
                                        .filter((t) => t !== d)
                                        .join(","),
                                    })
                                  }
                                >
                                  Restore {d}
                                </button>
                              ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
              {is("Journal") && field("type", "Mood")}
              {field("category", is("Note") ? "Notebook / folder" : "Category")}
              {field("tags", "Tags")}
              {field("remind", "Local reminder", "datetime-local")}
              {i.dismissed && (
                <p>
                  Dismissed{" "}
                  {new Date(i.dismissed).toLocaleString(undefined, {
                    hour12: true,
                  })}
                  . Change reminder time to reactivate.
                </p>
              )}
            </div>
          </div>
          {is("Task", "Project", "Goal") && (
            <div {...area("Steps")} className="stack">
              <Steps item={i} update={update} />
              {is("Task") && (
                <>
                  <h3>Subtasks</h3>
                  {link("parent", "Task")}
                  {related
                    .filter((r) => r.parent === i.id)
                    .map((t) => (
                      <div key={t.id} className="line">
                        {t.title}
                        <small>{t.done ? "Done" : "Open"}</small>
                      </div>
                    ))}
                  <label>
                    Create linked subtasks
                    <textarea
                      placeholder="Enter one title per line"
                      value={parts}
                      onChange={(e) => {
                        document.body.dataset.dirty = "yes";
                        dirty.current = true;
                        split(e.target.value);
                      }}
                    />
                  </label>
                  <small>
                    New subtasks inherit the project, schedule and deadline when
                    you save.
                  </small>
                </>
              )}
            </div>
          )}
          <div {...area("Links")} className="stack">
            <div className="fields">
              <div>
                <label>
                  Additional notes
                  <input
                    placeholder="Find a note…"
                    value={findNote}
                    onChange={(e) => filterNotes(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Additional notes"
                  multiple
                  value={i.links?.split(",") || []}
                  onChange={(e) =>
                    update({
                      links: Array.from(
                        e.target.selectedOptions,
                        (o) => o.value,
                      ).join(","),
                    })
                  }
                >
                  {items
                    .filter(
                      (x) => x.kind === "Note" && x.id !== i.id && active(x),
                    )
                    .filter(
                      (x) =>
                        i.links?.split(",").includes(x.id) ||
                        x.title.toLowerCase().includes(findNote.toLowerCase()),
                    )
                    .sort(
                      (a, b) =>
                        Number(!!i.links?.includes(b.id)) -
                        Number(!!i.links?.includes(a.id)),
                    )
                    .slice(0, 100)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                </select>
              </div>
              {!is("Project", "Task") && link("project", "Project")}
              {!is("Goal") && link("goal", "Goal")}
              {link("note", "Note")}
              {is("Task") ? link("dependency", "Task") : link("task", "Task")}
              <label className="inline">
                <input
                  type="checkbox"
                  checked={!!i.template}
                  onChange={(e) => update({ template: e.target.checked })}
                />
                Keep as template
              </label>
            </div>
            {!!related.length && <h3>Linked from</h3>}
            {related.map((r) => (
              <button
                type="button"
                key={r.id}
                onClick={async () => {
                  if (
                    !dirty.current ||
                    (await ask(
                      "Leave this record?",
                      "Your unsaved changes will be lost.",
                      "Discard and open",
                      true,
                    ))
                  )
                    edit(r);
                }}
              >
                {r.kind} · {r.title}
              </button>
            ))}
          </div>
          {exists && (
            <div {...area("History")} className="stack">
              {desktop && !mobile && section === "History" && (
                <Attachments owner={i.id} />
              )}
              <h3>Revision history</h3>
              {history.length === 0
                ? "No earlier revisions"
                : history.map((r, j) => (
                    <button
                      type="button"
                      key={j}
                      onClick={() => {
                        ref.current = r;
                        update(r);
                        choose("Details");
                        bump(version + 1);
                      }}
                    >
                      Load{" "}
                      {new Date(r.updated).toLocaleString(undefined, {
                        hour12: true,
                      })}{" "}
                      · {r.title} {r.value}
                    </button>
                  ))}
            </div>
          )}
        </div>
        <div className="actions editorFoot">
          {exists && (
            <>
              <Icon
                label={i.trashed ? "Delete permanently" : "Move to bin"}
                onClick={remove}
              >
                <Trash2 />
              </Icon>
              <button
                type="button"
                onClick={async () => {
                  if (
                    await write({
                      ...i,
                      trashed: undefined,
                      archived: !i.archived,
                    })
                  )
                    close();
                }}
              >
                <Archive />
                {i.archived ? "Restore" : "Archive"}
              </button>
              <button
                type="button"
                onClick={() =>
                  edit({
                    ...i,
                    id: uid(),
                    bill: undefined,
                    sourceUid: undefined,
                    override: undefined,
                    calendarData: undefined,
                    created: now(),
                    template: false,
                    done: "",
                    archived: false,
                    trashed: undefined,
                  })
                }
              >
                <Copy />
                Duplicate
              </button>
            </>
          )}
          <span className="grow" />
          {rich && (
            <small>
              {busy ? "Saving…" : dirty.current ? "Unsaved" : "Autosave on"}
            </small>
          )}
          <button type="submit" className="primary" disabled={!!busy}>
            <Save />
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
