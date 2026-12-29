import { useState } from "react";
import { edit, useApp } from "./store";
import { Panel } from "./ui";
import { Item } from "./model";
import { cents, money } from "./business";
import { holdings } from "./holdings";
import { projection } from "./rhythm";
import "./daily.css";

export function Outlook({
  book,
  unit,
  add,
}: {
  book: string;
  unit: string;
  add: (s: string) => void;
}) {
  const { items, today } = useApp();
  const [purchase, preview] = useState(0),
    [type, choose] = useState(holdings[0]),
    [cost, spend] = useState(0),
    [rate, adjust] = useState(4);
  const { cash, records, assets, debts, worth, weeks, subscriptions, reserve } =
    projection(items, book, unit, today, purchase);
  const fmt = (n: number) => money(n, unit);
  const breakdown = new Map<string, number>();
  const [group, groupBy] = useState<"account" | "contact" | "location">(
    "account",
  );
  for (const i of cash.entries) {
    const key = i[group] || "Unassigned";
    breakdown.set(
      key,
      (breakdown.get(key) || 0) +
        cents(i.value) * (i.type === "Income" ? 1 : -1),
    );
  }
  function detail(i: Item) {
    const { type, value = 0, target = 0 } = i;
    if (type === "Investment" && target)
      return " · Gain " + fmt(cents(value) - cents(target)) + " on cost";
    if (type === "Credit card" && target)
      return " · " + Math.round((value / target) * 100) + "% utilized";
    if (type === "Loan" && target)
      return " · " + fmt(cents(target)) + " monthly";
    return "";
  }
  return (
    <div className="rhythm stack">
      <p>
        As of {today} · {book} · {unit}. This view uses current balances
        regardless of the month selected above. Enter each holding once and
        exclude cash already in the ledger.
      </p>
      <div className="dailyGrid">
        <Panel title="Estimated net worth">
          <h2>{fmt(worth)}</h2>
          <p>
            Ledger cash {fmt(cash.closing)} + assets {fmt(assets)} − liabilities{" "}
            {fmt(debts)}
          </p>
          <p>
            Cash uses this month’s opening balance and posted transactions
            through today.
          </p>
          <details>
            <summary>Monthly allocation & cash flow</summary>
            <p>
              Unallocated plan {fmt(cash.expected - cash.limit)} · planned
              income less limits
            </p>
            <p>
              Income {fmt(cash.income)} − expenses {fmt(cash.spent)} ={" "}
              {fmt(cash.net)}
            </p>
            <p>Subscriptions {fmt(subscriptions)} per month</p>
            <select
              aria-label="Group net cash by"
              value={group}
              onChange={(e) => groupBy(e.target.value as typeof group)}
            >
              <option value="account">Account</option>
              <option value="contact">Client or vendor</option>
              <option value="location">Department</option>
            </select>
            {Array.from(breakdown).map(([s, n]) => (
              <p key={s}>
                {s} · {fmt(n)} net
              </p>
            ))}
          </details>
          <details>
            <summary>Runway & independence scenarios</summary>
            <label>
              Assumed monthly net outflow
              <input
                type="number"
                min={0}
                step=".01"
                value={cost || ""}
                onChange={(e) => spend(Math.max(0, +e.target.value))}
              />
            </label>
            <label>
              Assumed annual withdrawal (%)
              <input
                type="number"
                min=".01"
                max={100}
                step=".01"
                value={rate}
                onChange={(e) => adjust(+e.target.value)}
              />
            </label>
            {cents(cost) > 0 && (
              <>
                <p>
                  Cash runway{" "}
                  {Math.max(
                    0,
                    (cash.closing - cents(purchase)) / cents(cost),
                  ).toFixed(1)}{" "}
                  months · emergency fund {(reserve / cents(cost)).toFixed(1)}{" "}
                  months
                </p>
                {rate > 0 && rate <= 100 && (
                  <p>
                    Annualized outflow divided by assumed rate ·{" "}
                    {fmt(Math.round((cents(cost) * 1200) / rate))}
                  </p>
                )}
              </>
            )}
          </details>
        </Panel>
        <Panel title="Balances & commitments">
          <div className="actions">
            <select
              aria-label="Balance type"
              value={type}
              onChange={(e) => choose(e.target.value)}
            >
              {holdings.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <button className="primary" onClick={() => add(type)}>
              Add record
            </button>
          </div>
          {records.map((i) => (
            <button className="suggest" key={i.id} onClick={() => edit(i)}>
              <span>
                {i.title}
                <small>
                  {i.type} · {i.day}
                  {detail(i)}
                </small>
              </span>
              {fmt(cents(i.value))}
            </button>
          ))}
          <p>
            Update balances manually. Archive settled invoices and expired
            commitments. Entries here do not post ledger transactions.
          </p>
        </Panel>
      </div>
      <Panel title="13-week cash scenario">
        <label>
          Simulate a purchase today
          <input
            type="number"
            min="0"
            step=".01"
            value={purchase || ""}
            onChange={(e) => preview(Math.max(0, +e.target.value))}
          />
        </label>
        <p>
          Starting cash {fmt(cash.closing - cents(purchase))}. Includes open
          receivables and payables, future payroll, subscriptions and loan
          payments from this register only. Overdue invoices fall in week one.
          Monthly payments repeat through their end date.
        </p>
        {weeks.map((w) => (
          <details key={w.start}>
            <summary>
              {w.start} · change {fmt(w.change)} · closing{" "}
              <strong className={w.balance < 0 ? "gold" : ""}>
                {fmt(w.balance)}
              </strong>
            </summary>
            {w.rows.length
              ? w.rows.map((f) => (
                  <button key={f.row.id} onClick={() => edit(f.row)}>
                    {f.row.title} · {fmt(f.value)}
                  </button>
                ))
              : "No scheduled entries"}
          </details>
        ))}
      </Panel>
    </div>
  );
}
