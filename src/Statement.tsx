import { useState } from "react";
import { parseISO, isValid } from "date-fns";
import { active, date, Item, make } from "./model";
import { key, money, cents, scope } from "./business";
import { edit, notify, useApp, write, get } from "./store";
import { ask } from "./Feedback";

function csv(text: string) {
  const rows: string[][] = [];
  let field = "",
    row: string[] = [],
    quoted = false;
  for (let n = 0; n <= text.length; n++) {
    const c = text[n] ?? "\n";
    if (c === '"') {
      if (quoted && text[n + 1] === '"') {
        field += '"';
        n++;
      } else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n" || c === "\r")) {
      row.push(field.trim());
      field = "";
      if (c !== ",") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted || rows.length < 2 || rows.length > 5001)
    throw Error("Choose a valid CSV with a header and 1–5,000 entries.");
  return rows;
}
export function statementRows(
  text: string,
  month: string,
  book: string,
  unit: string,
) {
  const [head, ...rows] = csv(text.replace(/^\uFEFF/, ""));
  const cols = head.map((s) => s.toLowerCase());
  const col = (...names: string[]) => cols.findIndex((c) => names.includes(c));
  return rows.map((fields, n) => {
    const read = (...names: string[]) => fields[col(...names)] || "";
    const day = read("date", "day"),
      title = read("description", "title", "payee"),
      type = read("type").toLowerCase(),
      raw = read("amount", "value");
    const value = Number(raw),
      cur = read("currency", "unit"),
      ledger = read("book");
    if (
      fields.length !== head.length ||
      !title ||
      !day.startsWith(month + "-") ||
      !isValid(parseISO(day)) ||
      date(parseISO(day)) !== day ||
      !/^[-+]?\d+(\.\d{1,2})?$/.test(raw) ||
      !value ||
      Math.abs(value) > 999999999999 ||
      (type && !["income", "expense"].includes(type)) ||
      (type === "income" && value < 0) ||
      (cur && cur.toUpperCase() !== unit) ||
      (ledger && ledger !== book)
    )
      throw Error(
        "Check row " +
          (n + 2) +
          ". Use dates in " +
          month +
          ", " +
          book +
          " amounts in " +
          unit +
          " and a description.",
      );
    return {
      ...make("Transaction", day, title),
      unit,
      book,
      type: type
        ? type === "income"
          ? "Income"
          : "Expense"
        : value < 0
          ? "Expense"
          : "Income",
      value: Math.abs(value),
      account: read("account"),
      category: read("category") || "Uncategorized",
    };
  });
}
export function unmatched(imported: Item[], existing: Item[]) {
  const id = (r: Item) =>
    JSON.stringify([
      r.day,
      key(r.title),
      r.type,
      cents(r.value),
      key(r.account),
      r.book || "Personal",
      r.unit,
    ]);
  const seen = new Map<string, number>();
  for (const r of existing.filter((i) => i.kind === "Transaction" && active(i)))
    seen.set(id(r), (seen.get(id(r)) || 0) + 1);
  return imported.filter((r) => {
    const left = seen.get(id(r)) || 0;
    if (!left) return true;
    seen.set(id(r), left - 1);
    return false;
  });
}
export const net = (rows: Item[]) =>
  rows.reduce(
    (sum, i) => sum + (i.type === "Expense" ? -1 : 1) * cents(i.value),
    0,
  );
export function Statement({
  month,
  book,
  unit,
  entries,
}: {
  month: string;
  book: string;
  unit: string;
  entries: Item[];
}) {
  const { items, busy } = useApp();
  const [preview, show] = useState<Item[]>([]),
    [amount, enter] = useState(""),
    [error, warn] = useState("");
  const rows = unmatched(preview, entries),
    cleared = entries.filter((i) => i.cleared),
    balance = net(cleared);
  const history = items.filter(
    (i) =>
      active(i) &&
      i.kind === "Budget" &&
      i.type === "Reconciliation" &&
      scope(i, book, unit) &&
      i.day?.startsWith(month),
  );
  const fmt = (v: number) => money(v, unit);
  const diff = cents(+amount) - balance;
  return (
    <div className="statement">
      <details>
        <summary>Import statement</summary>
        <p>
          Use a CSV with Date, Description and Amount columns. Dates must be
          YYYY-MM-DD in {month}. Use negative amounts for expenses, positive for
          income. Optional columns include Account, Category, Currency and Type.
        </p>
        <input
          type="file"
          accept=".csv"
          aria-label="Statement CSV"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            warn("");
            show([]);
            if (!file) return;
            try {
              if (file.size > 5000000) throw Error("Choose a file up to 5 MB.");
              show(statementRows(await file.text(), month, book, unit));
            } catch (e) {
              warn((e as Error).message);
            }
          }}
        />
        {error && (
          <p role="alert" className="gold">
            {error}
          </p>
        )}
        {!!preview.length && (
          <div className="stack">
            <b>
              {rows.length} new · {preview.length - rows.length} matched · Net{" "}
              {fmt(net(rows))}
            </b>
            <div className="previewList">
              {rows.map((i) => (
                <div key={i.id} className="record">
                  <small>{i.day}</small>
                  <span className="grow">{i.title}</span>
                  {fmt(net([i]))}
                </div>
              ))}
            </div>
            <div className="actions">
              <button onClick={() => show([])}>Cancel</button>
              <button
                className="primary"
                disabled={!rows.length || !!busy}
                onClick={async () => {
                  if (
                    await ask(
                      "Import statement?",
                      rows.length +
                        " entries will be added to " +
                        book +
                        " for " +
                        month +
                        ". Check for existing manually entered payments before importing.",
                      "Import",
                    )
                  ) {
                    const fresh = unmatched(preview, get().items);
                    if (fresh.length && (await write(...fresh))) {
                      show([]);
                      notify("Statement imported");
                    }
                  }
                }}
              >
                Import entries
              </button>
            </div>
          </div>
        )}
      </details>
      <details>
        <summary>
          Reconcile month
          {history.length ? " · " + history.length + " saved" : ""}
        </summary>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const row = {
              ...make(
                "Budget",
                month + "-01",
                book + " reconciliation · " + month,
              ),
              book,
              unit,
              type: "Reconciliation",
              value: +amount,
              body: [
                "Statement change " + fmt(cents(+amount)),
                "Cleared " + fmt(balance),
                "Difference " + fmt(diff),
                cleared.length +
                  " cleared · " +
                  (entries.length - cleared.length) +
                  " outstanding",
                "",
                ...entries.map((i) =>
                  [
                    i.day,
                    i.title,
                    fmt(net([i])),
                    i.account,
                    i.cleared ? "Cleared" : "Pending",
                  ]
                    .filter(Boolean)
                    .join(" · "),
                ),
              ].join("\n"),
            };
            if (await write(row)) {
              enter("");
              notify("Reconciliation saved");
            }
          }}
        >
          <p>
            All accounts · {cleared.length} cleared · {fmt(balance)}
          </p>
          <label>
            Statement net change ({unit})
            <input
              type="number"
              step="0.01"
              min="-999999999999"
              max="999999999999"
              required
              value={amount}
              onChange={(e) => enter(e.target.value)}
            />
          </label>
          {amount !== "" && (
            <strong>
              {diff === 0 ? "Balanced" : "Difference " + fmt(diff)}
            </strong>
          )}
          <button disabled={!entries.length || amount === "" || !!busy}>
            Save snapshot
          </button>
        </form>
        {history.map((i) => (
          <button key={i.id} onClick={() => edit(i)}>
            {new Date(i.created).toLocaleString(undefined, { hour12: true })} ·{" "}
            {fmt(cents(i.value))}
          </button>
        ))}
      </details>
    </div>
  );
}
