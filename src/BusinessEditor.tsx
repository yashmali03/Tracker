import { ClockField } from "./ClockField";
import { mobile } from "./store";
import { holdings } from "./holdings";
import { related } from "./rhythm";
import { useEffect, useRef, useState } from "react";
import { Archive, Save, Trash2 } from "lucide-react";
import { active, Item, date, next, make } from "./model";
import { useApp, write, set, notify, get, call, fail } from "./store";
import { Modal } from "./ui";
import { ask } from "./Feedback";
import { budgetTypes, officeTypes, stages, key, scope } from "./business";
import "./business.css";

export default function BusinessEditor({ initial }: { initial: Item }) {
  const { items, busy } = useApp();
  const plan = initial.kind === "Budget",
    types = plan ? budgetTypes : officeTypes;
  const exists = items.some((i) => i.id === initial.id);
  const [i, change] = useState<Item>({
    ...initial,
    type: types.includes(initial.type || "") ? initial.type : types[0],
    day: initial.day || date(),
  });
  const [history, revisions] = useState<Item[]>([]);
  useEffect(() => {
    if (exists)
      call<string[]>("history", initial.id)
        .then((rows) => revisions(rows.map((r) => JSON.parse(r))))
        .catch(fail);
  }, [initial.id, exists]);
  const dirty = useRef(false);
  useEffect(
    () => () => {
      delete document.body.dataset.dirty;
    },
    [],
  );
  function update(p: Partial<Item>) {
    if ("remind" in p) p.dismissed = "";
    dirty.current = true;
    document.body.dataset.dirty = "yes";
    change({ ...i, ...p });
  }
  const close = () => set({ editing: undefined });
  if (plan && initial.type === "Reconciliation")
    return (
      <Modal title={initial.title} close={close}>
        <p>
          {new Date(initial.created).toLocaleString(undefined, {
            hour12: true,
          })}
        </p>
        <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {initial.body}
        </p>
        <div className="actions">
          <button
            onClick={async () => {
              if (
                await write({
                  ...initial,
                  trashed: undefined,
                  archived: !initial.archived,
                })
              )
                close();
            }}
          >
            {initial.archived ? "Restore" : "Archive"}
          </button>
          <button
            onClick={async () => {
              if (
                (await ask(
                  "Delete this snapshot?",
                  "Ledger entries will remain.",
                  "Delete snapshot",
                  true,
                )) &&
                (await write({ kind: "delete", id: initial.id }))
              )
                close();
            }}
          >
            Delete snapshot
          </button>
        </div>
      </Modal>
    );
  const leave = async () => {
    if (
      !dirty.current ||
      (await ask(
        "Discard changes?",
        "Your unsaved edits will be lost.",
        "Discard",
        true,
      ))
    )
      close();
  };
  const t = i.type!,
    holding = plan && holdings.includes(t),
    goal = t === "Savings goal",
    bill = t === "Monthly bill",
    deal = t === "Deal",
    risk = t === "Risk",
    metric = ["KPI", "Objective"].includes(t);
  const currency = plan || deal;
  const stage = plan ? [] : stages[t] || [];
  function field(
    name: keyof Item,
    label: string,
    required = false,
    type = "text",
    min?: number,
    max?: number,
    step = 0.01,
  ) {
    if (type === "time" || type === "datetime-local")
      return (
        <ClockField
          label={label}
          value={String(i[name] ?? "")}
          withDate={type === "datetime-local"}
          change={(v) => update({ [name]: v })}
        />
      );
    return (
      <label>
        {label}
        <input
          aria-label={label}
          type={type}
          required={required}
          min={min}
          max={max}
          step={type === "number" ? step : undefined}
          value={String(i[name] ?? "")}
          onChange={(e) =>
            update({
              [name]:
                type === "number"
                  ? e.target.value === ""
                    ? undefined
                    : Number(e.target.value)
                  : e.target.value,
            })
          }
        />
      </label>
    );
  }
  async function save() {
    if (!i.title.trim()) return notify("Enter a name first");

    if ((bill || holding) && i.until && i.day && i.until < i.day)
      return notify("Choose an end date after the first bill");
    const row = {
      ...i,
      title: i.title.trim(),
      unit: currency ? (i.unit ?? "INR").trim().toUpperCase() : i.unit,
      book: plan ? i.book || "Personal" : undefined,
      status: stage.length ? i.status || stage[0] : undefined,
      day:
        plan && !holding && !bill && !goal ? i.day?.slice(0, 7) + "-01" : i.day,
    };
    if (currency && !/^[A-Z]{3}$/.test(row.unit || ""))
      return notify("Use a three-letter currency code");
    if (
      plan &&
      !holding &&
      !goal &&
      !bill &&
      get().items.some(
        (r) =>
          active(r) &&
          r.kind === "Budget" &&
          r.id !== row.id &&
          r.type === row.type &&
          scope(r, row.book!, row.unit!) &&
          r.day?.slice(0, 7) === row.day?.slice(0, 7) &&
          (t === "Opening balance" || key(r.title) === key(row.title)),
      )
    )
      return notify(
        "This plan already exists. Edit the existing amount instead.",
      );
    const follow: Item[] = [];
    if (
      t === "Meeting" &&
      row.repeat &&
      row.status === "Held" &&
      initial.status !== "Held"
    ) {
      const day = next(row);
      if (
        day &&
        !items.some(
          (x) =>
            active(x) &&
            x.type === "Meeting" &&
            x.day === day &&
            x.title === row.title,
        )
      ) {
        follow.push({
          ...make("Executive", day, row.title),
          type: "Meeting",
          contact: row.contact,
          at: row.at,
          project: row.project,
          assignee: row.assignee,
          minutes: row.minutes,
          repeat: row.repeat,
          status: "Scheduled",
          links: row.id,
          body: "Review previous actions\n\nAgenda\n\nDecisions",
        });
      }
    }
    if (await write(row, ...follow)) {
      close();
      notify(t + " saved");
    }
  }
  return (
    <Modal title={(exists ? "Edit " : "New ") + t.toLowerCase()} close={leave}>
      <form
        className="stack bizForm"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="fields">
          <label>
            Record type
            <select
              disabled={exists}
              value={t}
              onChange={(e) =>
                update({
                  type: e.target.value,
                  value: undefined,
                  target: undefined,
                  status: "",
                  unit: plan ? i.unit : undefined,
                  until: undefined,
                  repeat: undefined,
                  direction: undefined,
                  position: undefined,
                  start: undefined,
                  location: undefined,
                  minutes: undefined,
                })
              }
            >
              {types.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {plan ? (
            <label>
              Ledger
              <select
                value={i.book || "Personal"}
                onChange={(e) => update({ book: e.target.value })}
              >
                <option>Personal</option>
                <option>Company</option>
              </select>
            </label>
          ) : (
            <label>
              Stage
              <select
                value={i.status || stage[0]}
                onChange={(e) => update({ status: e.target.value })}
              >
                {stage.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <label>
          {t === "Expense limit" ? "Expense category" : "Name"}
          <input
            required
            data-focus
            aria-label="Title"
            value={i.title}
            placeholder={
              t === "Expense limit" ? "Match a ledger category" : "Enter a name"
            }
            onChange={(e) => update({ title: e.target.value })}
          />
        </label>
        <div className="fields">
          {plan && !holding && !bill && !goal ? (
            <label>
              Budget month
              <input
                required
                type="month"
                value={i.day?.slice(0, 7) || ""}
                onChange={(e) =>
                  update({ day: e.target.value ? e.target.value + "-01" : "" })
                }
              />
            </label>
          ) : (
            field(
              "day",
              bill
                ? "First due date"
                : goal
                  ? "Target date"
                  : holding
                    ? ["Subscription", "Payroll", "Loan"].includes(t)
                      ? "Next payment date"
                      : ["Receivable", "Payable", "Credit card"].includes(t)
                        ? "Due date"
                        : "Valuation date"
                    : t === "Meeting"
                      ? "Meeting date"
                      : "Due or review date",
              true,
              "date",
            )
          )}
          {currency && (
            <label>
              Currency
              <input
                required
                aria-label="Currency"
                pattern="[A-Z]{3}"
                maxLength={3}
                value={i.unit ?? "INR"}
                onChange={(e) => update({ unit: e.target.value.toUpperCase() })}
              />
            </label>
          )}
          {plan &&
            field(
              "value",
              goal ? "Saved so far" : "Amount",
              true,
              "number",
              goal ? 0 : t === "Opening balance" ? undefined : 0.01,
              999999999999,
            )}
          {holding && (
            <>
              {field("account", "Account or counterparty")}
              {["Subscription", "Loan", "Payroll"].includes(t) &&
                field("until", "Last payment date", t === "Loan", "date")}
              {t === "Loan" &&
                field("target", "Monthly payment", true, "number", 0.01)}
              {t === "Investment" &&
                field("target", "Cost basis", false, "number", 0)}
              {t === "Credit card" &&
                field("target", "Credit limit", true, "number", 0.01)}
              {field("remind", "Reminder", false, "datetime-local")}
            </>
          )}
          {goal && field("target", "Savings target", true, "number", 0.01)}
          {bill && (
            <>
              {field("category", "Expense category", true)}
              {field("until", "Last due date", false, "date")}
              {field("account", "Account")}
            </>
          )}
          {!plan && (
            <>
              {field("assignee", "Owner")}
              {field(
                "category",
                t === "Hiring"
                  ? "Department"
                  : t === "Stakeholder"
                    ? "Company or role"
                    : "Team or area",
              )}
              {metric && (
                <>
                  {field("value", "Current result", true, "number")}
                  {field("target", "Target", true, "number")}
                  {field("unit", "Unit")}
                  <label>
                    Success means
                    <select
                      value={i.direction || "Higher"}
                      onChange={(e) => update({ direction: e.target.value })}
                    >
                      <option value="Higher">At or above target</option>
                      <option value="Lower">At or below target</option>
                    </select>
                  </label>
                </>
              )}
              {risk && (
                <>
                  {field("value", "Likelihood (1–5)", true, "number", 1, 5, 1)}
                  {field("target", "Impact (1–5)", true, "number", 1, 5, 1)}
                </>
              )}
              {deal && (
                <>
                  {field("value", "Deal amount", true, "number", 0.01)}
                  {field(
                    "target",
                    "Win probability (%)",
                    true,
                    "number",
                    0,
                    100,
                  )}
                </>
              )}
              {t === "Employee" && (
                <>
                  {field("position", "Role and responsibilities")}
                  {field("start", "Start date", false, "date")}
                  {field("direction", "Development plan")}
                  {field("location", "Successor or backup")}
                </>
              )}
              {t === "Appraisal" && (
                <>
                  {field("position", "Performance and objectives")}
                  {field("direction", "Compensation proposal")}
                  {field("location", "Development milestones")}
                </>
              )}
              {t === "Decision" && (
                <>
                  {field("position", "Expected outcome")}
                  {field("direction", "Actual outcome")}
                </>
              )}
              {t === "Meeting" && (
                <>
                  <label>
                    Repeat after marking held
                    <select
                      value={i.repeat || ""}
                      onChange={(e) => update({ repeat: e.target.value })}
                    >
                      <option value="">Never</option>
                      <option>Weekly</option>
                      <option>Monthly</option>
                    </select>
                  </label>
                  {field(
                    "minutes",
                    "Duration in minutes",
                    false,
                    "number",
                    1,
                    1440,
                    1,
                  )}
                  {field("direction", "Decisions and effectiveness")}
                </>
              )}
              {t === "Meeting" && field("at", "Start time", false, "time")}
              {field(
                "contact",
                t === "Meeting" ? "Attendees" : "Contact or sponsor",
              )}
              <label>
                Linked project
                <select
                  value={i.project || ""}
                  onChange={(e) => update({ project: e.target.value })}
                >
                  <option value="">None</option>
                  {items
                    .filter((x) => x.kind === "Project" && active(x))
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                </select>
              </label>
              {field("remind", "Reminder", false, "datetime-local")}
            </>
          )}
        </div>
        <label>
          {t === "Decision"
            ? "Options and rationale"
            : t === "Meeting"
              ? "Agenda and minutes"
              : risk
                ? "Exposure and mitigation"
                : "Notes"}
          <textarea
            rows={3}
            value={i.body || ""}
            onChange={(e) => update({ body: e.target.value })}
          />
        </label>
        {!plan &&
          ["Meeting", "Employee", "Appraisal", "Decision"].includes(t) && (
            <details>
              <summary>Related history and commitments</summary>
              {related(i, items)
                .slice(0, 30)
                .map((x) => (
                  <p key={x.id}>
                    {x.day} · {x.title} · {x.done ? "Done" : x.status || x.kind}{" "}
                    {x.nextStep || ""}
                  </p>
                ))}
            </details>
          )}
        {!plan && field("nextStep", "Next action")}
        {history.length > 0 && (
          <details>
            <summary>Change history · {history.length}</summary>
            <div className="bizHistory">
              {history.map((r, n) => (
                <p key={n}>
                  <small>
                    {new Date(r.updated).toLocaleString(undefined, {
                      hour12: true,
                    })}
                  </small>
                  <br />
                  {[
                    r.title,
                    r.assignee,
                    r.status,
                    r.value !== undefined
                      ? r.value +
                        (r.target !== undefined ? " / " + r.target : "")
                      : "",
                    r.unit,
                    r.day,
                    r.nextStep,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ))}
            </div>
          </details>
        )}
        <div className="actions">
          {exists && (
            <>
              <button
                type="button"
                disabled={!!busy}
                onClick={async () => {
                  if (
                    (await ask(
                      initial.trashed
                        ? "Delete record?"
                        : "Move to recycle bin?",
                      !initial.trashed
                        ? "Restore from Archive at any time. Unsaved edits will be lost."
                        : "“" +
                            initial.title +
                            "” and its history will be removed. Posted transactions will remain.",
                      initial.trashed ? "Delete permanently" : "Move to bin",
                      true,
                    )) &&
                    (await write(
                      initial.trashed
                        ? { id: i.id, kind: "delete" }
                        : { ...initial, archived: true, trashed: date() },
                    ))
                  )
                    close();
                }}
                hidden={!!(mobile && initial.trashed)}
                aria-label="Delete record"
              >
                <Trash2 />
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={async () => {
                  if (
                    await write({
                      ...initial,
                      trashed: undefined,
                      archived: !initial.archived,
                    })
                  )
                    close();
                }}
              >
                <Archive />
                {initial.archived ? "Restore" : "Archive"}
              </button>
            </>
          )}
          <span className="grow" />
          <button type="submit" className="primary" disabled={!!busy}>
            <Save />
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
