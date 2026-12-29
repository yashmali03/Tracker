import { Statement } from "./Statement";
import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  Download,
  WalletCards,
  ChartNoAxesCombined,
} from "lucide-react";
import { make, Item, active, date } from "./model";
import { edit, notify, useApp, write, get } from "./store";
import { Bar, Panel, Tabs, Icon } from "./ui";
import { budget, money, cents, copyPlans, shift, key } from "./business";
import { ask } from "./Feedback";
import { download } from "./transfer";
import "./business.css";

import { Outlook } from "./Outlook";
export default function Budget() {
  const { items, today, busy, budgetContext } = useApp();
  const [month, select] = useState(today.slice(0, 7)),
    [book, ledger] = useState(budgetContext?.book || "Personal"),
    [unit, currency] = useState(budgetContext?.unit || "INR"),
    [tab, choose] = useState("Overview"),
    [q, find] = useState(""),
    [growth, adjust] = useState(0),
    [inflation, raise] = useState(0);
  const data = budget(items, month, book, unit);
  const {
    entries,
    income,
    spent,
    net,
    limit,
    remaining,
    opening,
    closing,
    unpaid,
    categories,
    bills,
    goals,
    expected,
    plans,
  } = data;
  const fmt = (v: number) => money(v, unit);
  const day = today.startsWith(month) ? today : month + "-01";
  function add(type: string) {
    if (!/^[A-Z]{3}$/.test(unit))
      return notify("Enter a three-letter currency code");
    edit({
      ...make(
        ["Income", "Expense"].includes(type) ? "Transaction" : "Budget",
        day,
        type === "Opening balance" ? "Opening balance" : "",
      ),
      type,
      book,
      unit,
    });
  }
  async function copy() {
    const prev = budget(items, shift(month, -1), book, unit);
    const fresh = copyPlans(prev.plans, plans, month);
    if (!fresh.length) return notify("No new limits or income plans to copy");
    if (
      (await ask(
        "Copy last month’s plan?",
        "Add " +
          fresh.length +
          " missing lines. Existing plans and balances stay unchanged.",
        "Copy plan",
      )) &&
      (await write(...fresh))
    )
      notify("Plan copied");
  }
  async function post(i: Item, due: string) {
    if (
      !(await ask(
        "Record bill payment?",
        i.title +
          " · " +
          fmt(cents(i.value)) +
          " on " +
          due +
          ". This creates an expense in the " +
          book.toLowerCase() +
          " ledger.",
        "Record payment",
      ))
    )
      return;
    const current = budget(get().items, month, book, unit).bills.find(
      (b) => b.i.id === i.id,
    );
    if (!current || current.posted)
      return notify("This bill is already recorded or unavailable");
    if (
      await write({
        ...make("Transaction", due, i.title),
        category: i.category,
        type: "Expense",
        value: i.value,
        unit,
        book,
        bill: i.id,
        account: i.account,
      })
    )
      notify("Payment recorded");
  }
  const planRow = (i: Item) => (
    <button className="bizRow" key={i.id} onClick={() => edit(i)}>
      <span className="grow">
        {i.title}
        <small>{i.type}</small>
      </span>
      <b>{fmt(cents(i.value))}</b>
    </button>
  );
  const categoryRows = categories.map((c) => (
    <button
      key={key(c.name)}
      className="bizLine"
      onClick={() =>
        c.plan
          ? edit(c.plan)
          : edit({
              ...make("Budget", day, c.name),
              type: "Expense limit",
              unit,
              book,
            })
      }
    >
      <span className="line">
        <b>{c.name}</b>
        <span className={c.used > c.cap ? "gold" : ""}>
          {!c.cap
            ? "Set limit"
            : c.used > c.cap
              ? fmt(c.used - c.cap) + " over"
              : fmt(c.cap - c.used) + " left"}
        </span>
      </span>
      <Bar a={c.used} b={c.cap || c.used} />
      <small>
        {fmt(c.used)} spent · {c.cap ? fmt(c.cap) + " planned" : "Unplanned"}
      </small>
    </button>
  ));
  const annual =
    tab === "Year & forecast"
      ? Array.from({ length: 12 }, (_, j) => {
          const m = month.slice(0, 4) + "-" + String(j + 1).padStart(2, "0");
          return { m, ...budget(items, m, book, unit) };
        })
      : [];
  const peak = Math.max(1, ...annual.flatMap((r) => [r.income, r.spent]));
  const projectedIncome = Math.round((expected * (100 + growth)) / 100),
    projectedCost = Math.round((limit * (100 + inflation)) / 100);
  const matched = entries.filter((i) =>
    [i.title, i.category, i.account, i.type].some((x) =>
      x?.toLowerCase().includes(q.trim().toLowerCase()),
    ),
  );
  const transactions = (list: Item[]) =>
    list.map((i) => (
      <div key={i.id} className="bizRow">
        <button className="bizLink grow" onClick={() => edit(i)}>
          {i.title}
          <small>
            {[i.day, i.category, i.account].filter(Boolean).join(" · ")}
          </small>
        </button>
        <b className={i.type === "Income" ? "green" : ""}>
          {i.type === "Income" ? "+" : "−"}
          {fmt(cents(i.value))}
        </b>
        <label className="inline">
          <input
            type="checkbox"
            aria-label={"Cleared " + i.title}
            checked={!!i.cleared}
            onChange={(e) =>
              write({ ...i, cleared: e.target.checked ? date() : "" })
            }
          />
          Cleared
        </label>
      </div>
    ));
  return (
    <div className="biz stack">
      <div className="bizTools budgetActions">
        <Tabs values={["Personal", "Company"]} value={book} change={ledger} />
        <div className="inline">
          <Icon label="Previous month" onClick={() => select(shift(month, -1))}>
            <ChevronLeft />
          </Icon>
          <input
            aria-label="Budget month"
            type="month"
            value={month}
            onChange={(e) => {
              if (/^\d{4}-\d\d$/.test(e.target.value)) select(e.target.value);
            }}
          />
          <Icon label="Next month" onClick={() => select(shift(month, 1))}>
            <ChevronRight />
          </Icon>
        </div>
        <input
          list="moneyCodes"
          className="bizUnit"
          aria-label="Budget currency"
          value={unit}
          maxLength={3}
          onBlur={() => {
            if (!/^[A-Z]{3}$/.test(unit)) currency("INR");
          }}
          onChange={(e) => currency(e.target.value.toUpperCase())}
        />
        <datalist id="moneyCodes">
          {[
            ...new Set([
              "INR",
              "USD",
              "EUR",
              "GBP",
              ...items
                .filter(
                  (i) =>
                    active(i) &&
                    ["Budget", "Transaction"].includes(i.kind) &&
                    i.unit,
                )
                .map((i) => i.unit!),
            ]),
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </datalist>
        <button onClick={() => add("Income")}>
          <ArrowDownLeft />
          Income
        </button>
        <button className="primary" onClick={() => add("Expense")}>
          <ArrowUpRight />
          Add expense
        </button>
      </div>
      <div className="bizStats">
        {[
          ["Closing balance", closing],
          ["Income", income],
          ["Expenses", spent],
          ["Budget left", remaining],
        ].map(([name, v]) => (
          <div key={name}>
            <small>{name}</small>
            <strong className={+v < 0 ? "gold" : ""}>{fmt(+v)}</strong>
          </div>
        ))}
      </div>
      <Tabs
        values={[
          "Overview",
          "Outlook",
          "Monthly plan",
          "Transactions",
          "Bills & savings",
          "Year & forecast",
        ]}
        value={tab}
        change={choose}
      />
      {tab === "Outlook" && (
        <Outlook
          key={book + unit}
          book={book}
          unit={unit}
          add={(type) => {
            if (!/^[A-Z]{3}$/.test(unit))
              return notify("Enter a three-letter currency code");
            edit({ ...make("Budget", today), book, unit, type });
          }}
        />
      )}
      {tab === "Overview" && (
        <div className="bizGrid">
          <Panel
            title="Spending by category"
            icon={<WalletCards />}
            action={
              <button onClick={() => add("Expense limit")}>Set limit</button>
            }
          >
            <h2>
              {limit
                ? Math.round((100 * spent) / limit) + "% used"
                : "No spending limits"}
            </h2>
            <p>
              {fmt(spent)} of {fmt(limit)} ·{" "}
              {categories.filter((c) => c.used > c.cap).length} over or
              unplanned
            </p>
            {categoryRows.length ? (
              categoryRows
            ) : (
              <p>
                Add spending limits for categories such as rent, payroll or
                groceries. Matching expenses appear here automatically.
              </p>
            )}
          </Panel>
          <div className="stack">
            <Panel title="Cash flow" icon={<ChartNoAxesCombined />}>
              {(
                [
                  ["Opening balance", opening],
                  ["Planned income", expected],
                  ["Net activity", net],
                  ["Unpaid bills", unpaid],
                  ["After unpaid bills", closing - unpaid],
                ] as const
              ).map(([label, v]) => (
                <div className="bizRow" key={label}>
                  <span className="grow">{label}</span>
                  <b>{fmt(v)}</b>
                </div>
              ))}
              <p>
                {income
                  ? "Net margin " + ((100 * net) / income).toFixed(1) + "%"
                  : "Record income to calculate net margin."}
              </p>
              <button onClick={() => choose("Monthly plan")}>
                Manage plan
              </button>
            </Panel>
            <Panel
              title="Latest transactions"
              action={
                <button onClick={() => choose("Transactions")}>View all</button>
              }
            >
              {entries.length ? (
                transactions(entries.slice(0, 4))
              ) : (
                <p>No activity for this month and currency.</p>
              )}
            </Panel>
          </div>
        </div>
      )}
      {tab === "Monthly plan" && (
        <>
          <div className="actions">
            {["Expense limit", "Income plan", "Opening balance"].map((t) => (
              <button key={t} onClick={() => add(t)}>
                <Plus />
                {t}
              </button>
            ))}
            <button onClick={copy}>Copy last month</button>
          </div>
          <div className="bizGrid">
            <Panel title="Plan versus actual">
              {categoryRows.length ? (
                categoryRows
              ) : (
                <p>
                  Create your first expense limit to compare spending with your
                  plan.
                </p>
              )}
            </Panel>
            <Panel title="Monthly allocation">
              {plans.map(planRow)}
              <div className="bizRow">
                <b className="grow">Planned surplus</b>
                {fmt(expected - limit)}
              </div>
              <p>
                Planned closing balance {fmt(opening + expected - limit)}. Enter
                the opening balance for each month. Category limits should
                include bills.
              </p>
            </Panel>
          </div>
        </>
      )}
      {tab === "Transactions" && (
        <Panel
          title="Monthly ledger"
          action={
            <button
              disabled={!matched.length}
              onClick={() => download("CSV", matched)}
            >
              <Download />
              CSV
            </button>
          }
        >
          <Statement
            key={month + book + unit}
            month={month}
            book={book}
            unit={unit}
            entries={entries}
          />
          <input
            type="search"
            placeholder="Search by name, category, account or type"
            aria-label="Filter transactions"
            value={q}
            onChange={(e) => find(e.target.value)}
          />
          <p>
            {matched.length} transactions ·{" "}
            {entries.filter((i) => !i.cleared).length} uncleared this month
          </p>
          {transactions(matched)}
        </Panel>
      )}
      {tab === "Bills & savings" && (
        <div className="bizGrid">
          <Panel
            title="Monthly bills"
            action={
              <button onClick={() => add("Monthly bill")}>Add bill</button>
            }
          >
            <p>Unpaid {fmt(unpaid)} · Payments post on their due date.</p>
            {bills.map(({ i, due, posted }) => (
              <div className="bizRow" key={i.id}>
                <button className="grow bizLink" onClick={() => edit(i)}>
                  {i.title}
                  <small className={!posted && due < today ? "gold" : ""}>
                    {due} · {i.category}
                  </small>
                </button>
                {fmt(cents(i.value))}
                <button
                  disabled={!!busy}
                  onClick={() => (posted ? edit(posted) : post(i, due))}
                >
                  {posted ? "Paid" : "Record payment"}
                </button>
              </div>
            ))}
          </Panel>
          <Panel
            title="Savings goals"
            action={
              <button onClick={() => add("Savings goal")}>New goal</button>
            }
          >
            <p>
              Track saved amounts manually across months. These balances do not
              change ledger totals.
            </p>
            {goals.map((i) => (
              <button className="bizLine" key={i.id} onClick={() => edit(i)}>
                <b>{i.title}</b>
                <Bar a={i.value || 0} b={i.target || 1} />
                <small>
                  {fmt(cents(i.value))} of {fmt(cents(i.target))} · Due {i.day}
                </small>
              </button>
            ))}
          </Panel>
        </div>
      )}
      {tab === "Year & forecast" && (
        <div className="bizGrid">
          <Panel title={"Annual cash flow · " + month.slice(0, 4)}>
            <h2>{fmt(annual.reduce((n, r) => n + r.net, 0))} net</h2>
            <div className="bizTrend">
              {annual.map((r) => (
                <button
                  key={r.m}
                  aria-label={
                    r.m +
                    " income " +
                    fmt(r.income) +
                    " expenses " +
                    fmt(r.spent)
                  }
                  title={
                    r.m +
                    " · " +
                    fmt(r.income) +
                    " in · " +
                    fmt(r.spent) +
                    " out"
                  }
                  aria-pressed={month === r.m}
                  onClick={() => select(r.m)}
                >
                  <span>
                    <i style={{ height: (100 * r.income) / peak + "%" }} />
                    <i style={{ height: (100 * r.spent) / peak + "%" }} />
                  </span>
                  <small>{r.m.slice(-2)}</small>
                </button>
              ))}
            </div>
            <small>Income on the left · Expenses on the right · {unit}</small>
            <div className="bizYear">
              <b>Month</b>
              <b>Income</b>
              <b>Expenses</b>
              <b>Net</b>
            </div>
            {annual.map((r) => (
              <button
                className="bizYear"
                key={r.m}
                onClick={() => select(r.m)}
                aria-pressed={r.m === month}
              >
                <span>{r.m}</span>
                {[r.income, r.spent, r.net].map((n, j) => (
                  <span key={j} className={n < 0 ? "gold" : ""}>
                    {(n / 100).toFixed(2)}
                  </span>
                ))}
              </button>
            ))}
          </Panel>
          <Panel title="What if the plan changes?">
            <p>
              Scenario based on the selected month’s plan. Adjustments do not
              edit your records.
            </p>
            <label>
              Income change · {growth}%
              <input
                type="range"
                min="-100"
                max="100"
                value={growth}
                onChange={(e) => adjust(+e.target.value)}
              />
            </label>
            <label>
              Expense change · {inflation}%
              <input
                type="range"
                min="-100"
                max="100"
                value={inflation}
                onChange={(e) => raise(+e.target.value)}
              />
            </label>
            <h2>{fmt(opening + projectedIncome - projectedCost)}</h2>
            <p>
              Estimated closing balance · {fmt(projectedIncome - projectedCost)}{" "}
              monthly net
            </p>
            <p>
              {projectedCost > projectedIncome
                ? "Opening cash covers " +
                  (
                    Math.max(0, opening) /
                    (projectedCost - projectedIncome)
                  ).toFixed(1) +
                  " months at this fixed rate."
                : "No monthly cash deficit in this scenario."}
            </p>
            <button
              onClick={() => {
                adjust(0);
                raise(0);
              }}
            >
              Reset scenario
            </button>
          </Panel>
        </div>
      )}
    </div>
  );
}
