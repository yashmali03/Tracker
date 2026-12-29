import { ask } from "./Feedback";
import { useState } from "react";
import { Item, make, date, active } from "./model";
import { useApp, write, notify } from "./store";
import { Panel } from "./ui";
export const money = (r: Item) =>
  r.type === "Expense" ? -(r.value || 0) : r.value || 0;
export function Ledger() {
  const { items } = useApp();
  const [statement, enter] = useState("");
  const [day, change] = useState(date()),
    [currency, unit] = useState("INR");
  const rows = items
    .filter(
      (i) =>
        active(i) &&
        i.kind === "Transaction" &&
        i.book !== "Company" &&
        i.unit === currency &&
        i.day?.startsWith(day.slice(0, 7)),
    )
    .sort((a, b) => b.day!.localeCompare(a.day!));
  const total = (list: Item[]) =>
    list.reduce((s, r) => s + Math.round(money(r) * 100), 0) / 100;
  return (
    <Panel title="Personal ledger">
      <div className="stack">
        <form
          className="fields"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              d = new FormData(form);
            const title = String(d.get("title")).trim();
            if (!title || !currency || !day) return;
            if (
              await write({
                ...make("Transaction", day, title),
                unit: currency,
                category: String(d.get("category")),
                value: Number(d.get("amount")),
                type: String(d.get("type")),
              })
            ) {
              form.reset();
              notify("Transaction saved");
            }
          }}
        >
          <label>
            Date
            <input
              type="date"
              required
              value={day}
              onChange={(e) => {
                change(e.target.value);
                enter("");
              }}
            />
          </label>
          <label>
            Currency
            <input
              required
              maxLength={3}
              pattern="[A-Z]{3}"
              list="units"
              value={currency}
              onChange={(e) => {
                unit(e.target.value.toUpperCase());
                enter("");
              }}
            />
            <datalist id="units">
              {[
                ...new Set(
                  items
                    .filter((i) => i.kind === "Transaction")
                    .map((i) => i.unit),
                ),
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </datalist>
          </label>
          <label>
            Type
            <select name="type">
              <option>Expense</option>
              <option>Income</option>
            </select>
          </label>
          <label>
            Amount
            <input
              name="amount"
              required
              type="number"
              min="0.01"
              step="0.01"
            />
          </label>
          <label>
            Description
            <input name="title" required />
          </label>
          <label>
            Category
            <input name="category" required />
          </label>
          <button className="primary wide">Record transaction</button>
        </form>
        <h3>
          {day.slice(0, 7)} · {currency}
        </h3>
        <div className="totals">
          {["Income", "Expense", "Net"].map((k) => (
            <span key={k}>
              {total(
                k === "Net" ? rows : rows.filter((i) => i.type === k),
              ).toFixed(2)}
              <small>{k}</small>
            </span>
          ))}
        </div>
        <details>
          <summary>Reconcile monthly activity</summary>
          <label>
            Statement net change ({currency})
            <input
              type="number"
              step="0.01"
              value={statement}
              onChange={(e) => enter(e.target.value)}
            />
          </label>
          <p>
            Cleared {total(rows.filter((r) => r.cleared)).toFixed(2)} ·{" "}
            {rows.filter((r) => !r.cleared).length} pending
          </p>
          {statement !== "" && (
            <strong>
              {Math.round(+statement * 100) ===
              Math.round(total(rows.filter((r) => r.cleared)) * 100)
                ? "Balanced"
                : "Difference " +
                  (+statement - total(rows.filter((r) => r.cleared))).toFixed(
                    2,
                  )}
            </strong>
          )}
        </details>
        {Array.from(new Set(rows.map((r) => r.category))).map((c) => (
          <div className="line" key={c}>
            {c}
            <strong>
              {total(rows.filter((r) => r.category === c)).toFixed(2)}
            </strong>
          </div>
        ))}
        {rows.map((r) => (
          <div className="record" key={r.id}>
            <label className="inline">
              <input
                type="checkbox"
                checked={!!r.cleared}
                onChange={(e) =>
                  write({ ...r, cleared: e.target.checked ? date() : "" })
                }
              />
              Cleared
            </label>
            <small>{r.day}</small>
            <span className="grow">{r.title}</span>
            <strong>{money(r).toFixed(2)}</strong>
            <button
              onClick={async () => {
                if (
                  await ask(
                    "Archive transaction?",
                    "“" +
                      r.title +
                      "” will be removed from the ledger. You can restore it from Archive.",
                    "Archive",
                  )
                )
                  write({ ...r, archived: true });
              }}
            >
              Archive
            </button>
          </div>
        ))}
      </div>
    </Panel>
  );
}
