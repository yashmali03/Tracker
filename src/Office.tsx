import { clockLabel } from "./clock";
import { Capacity } from "./Capacity";
import { useState } from "react";
import {
  Plus,
  ClipboardList,
  ArrowUpRight,
  Target,
  ShieldAlert,
  CalendarClock,
  WalletCards,
} from "lucide-react";
import { Item, active, make, plus } from "./model";
import { edit, useApp, go, notify, write, set } from "./store";
import { Panel, Tabs, Bar, Icon } from "./ui";
import {
  budget,
  boardReport,
  closed,
  officeTypes,
  money,
  score,
  onTarget,
  weighted,
  cents,
  stages,
} from "./business";
import "./business.css";

export default function Office() {
  const { items, today } = useApp();
  const [tab, choose] = useState("Briefing"),
    [query, search] = useState(""),
    [stage, filter] = useState("Active records"),
    [unit, currency] = useState("INR");
  const all = items.filter(active),
    records = all.filter((i) => i.kind === "Executive"),
    open = records.filter((i) => !closed(i));
  const assigned = all.filter(
    (i) => i.kind === "Task" && i.assignee && !i.done,
  );
  const goals = open.filter((i) => i.type === "Objective" || i.type === "KPI");
  const risks = open
    .filter((i) => i.type === "Risk")
    .sort((a, b) => score(b) - score(a));
  const due = [...assigned, ...open]
    .filter((i) => i.day && i.day <= plus(today, 7))
    .sort((a, b) => a.day!.localeCompare(b.day!));
  const deals = records.filter((i) => i.type === "Deal" && i.unit === unit);
  const finance = budget(items, today.slice(0, 7), "Company", unit);
  const create = (type: string) =>
    edit({
      ...make("Executive", today),
      type,
      unit: type === "Deal" ? unit : undefined,
    });
  function row(i: Item) {
    const type = i.type || "",
      metric = type === "Objective" || type === "KPI";
    const flag =
      !closed(i) &&
      ((i.day && i.day < today) ||
        i.status === "Blocked" ||
        i.status === "At risk" ||
        (metric && !onTarget(i)) ||
        (type === "Risk" && score(i) >= 15));
    return (
      <div className="bizRow" key={i.id}>
        <button className="grow bizLink" onClick={() => edit(i)}>
          {i.title}
          <small>
            {[i.type || i.kind, i.assignee, i.status, i.day, clockLabel(i.at)]
              .filter(Boolean)
              .join(" · ")}
          </small>
          {metric && (
            <small>
              {onTarget(i) ? "Target met" : "Off target"} ·{" "}
              {i.direction === "Lower" ? "Lower" : "Higher"} is better
            </small>
          )}
          {i.nextStep && <small>{i.nextStep}</small>}
        </button>
        {type === "Meeting" && i.kind === "Executive" && (
          <Icon
            label={"Schedule " + i.title}
            onClick={() =>
              edit({
                ...make("Event", i.day || today, i.title),
                at: i.at || "09:00",
                minutes: i.minutes || 30,
                links: i.id,
                zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                project: i.project,
                body: [i.contact, i.body].filter(Boolean).join("\n"),
              })
            }
          >
            <CalendarClock />
          </Icon>
        )}
        <span className={flag ? "gold" : "muted"}>
          {metric
            ? (i.value ?? 0) + " / " + i.target + " " + (i.unit || "")
            : type === "Risk"
              ? score(i) + " / 25"
              : type === "Deal"
                ? money(cents(i.value), i.unit || "") + " · " + i.target + "%"
                : flag
                  ? "Needs review"
                  : ""}
        </span>
        {i.kind === "Executive" && i.type === "Employee" && (
          <button
            onClick={() =>
              edit({
                ...make("Executive", today, "One-on-one · " + i.title),
                type: "Meeting",
                contact: i.title,
                repeat: "Weekly",
                minutes: 30,
                links: i.id,
                body: "Previous actions\n\nProgress\n\nBlockers\n\nDevelopment",
              })
            }
          >
            1:1
          </button>
        )}
        {i.kind === "Executive" && (
          <Icon
            label={"Create follow-up for " + i.title}
            onClick={() =>
              edit({
                ...make(
                  "Task",
                  i.day || today,
                  i.nextStep || "Follow up · " + i.title,
                ),
                project: i.project,
                assignee: i.assignee,
                links: i.id,
                body: "From " + type + " · " + i.title + "\n" + (i.body || ""),
                priority: flag ? "High" : "Normal",
              })
            }
          >
            <ArrowUpRight />
          </Icon>
        )}
      </div>
    );
  }
  const summary = (
    title: string,
    rows: Item[],
    dest: string,
    empty: string,
    icon: React.ReactNode,
  ) => (
    <Panel
      title={title}
      icon={icon}
      action={<button onClick={() => switchTab(dest)}>View all</button>}
    >
      {rows.length ? rows.slice(0, 6).map(row) : <p>{empty}</p>}
    </Panel>
  );
  function switchTab(t: string) {
    choose(t);
    search("");
    filter("Active records");
  }
  const selection = (
    tab === "Delegation"
      ? all.filter((i) => i.kind === "Task" && i.assignee)
      : records.filter((i) => i.type === tab)
  )
    .filter(
      (i) =>
        (stage === "All" ||
          (stage === "Active records"
            ? !closed(i)
            : stage === "Finished"
              ? closed(i)
              : stage === i.status)) &&
        [i.title, i.assignee, i.category, i.body, i.contact, i.nextStep].some(
          (x) => x?.toLowerCase().includes(query.trim().toLowerCase()),
        ),
    )
    .sort((a, b) =>
      tab === "Risk"
        ? score(b) - score(a)
        : (a.day || "z").localeCompare(b.day || "z"),
    );
  const units = [
    ...new Set([
      "INR",
      "USD",
      "EUR",
      "GBP",
      ...all
        .filter(
          (i) =>
            i.type === "Deal" ||
            i.kind === "Budget" ||
            i.kind === "Transaction",
        )
        .map((i) => i.unit)
        .filter((s): s is string => !!s),
    ]),
  ];
  async function snapshot() {
    const report = {
      ...make("Review", today, "Board brief · " + today),
      body:
        boardReport(items, today) +
        "\n\nCompany cash flow · " +
        unit +
        " · " +
        today.slice(0, 7) +
        "\nNet " +
        money(finance.net, unit) +
        "\nWeighted pipeline " +
        money(weighted(deals), unit),
    };
    if (await write(report)) {
      notify("Brief saved in Review Center");
      edit(report);
    }
  }
  return (
    <div className="biz stack">
      <div className="bizTools officeActions">
        <div className="inline">
          <select
            aria-label="Reporting currency"
            value={unit}
            onChange={(e) => currency(e.target.value)}
          >
            {units.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
          <button onClick={snapshot}>
            <ClipboardList />
            Save board brief
          </button>
        </div>
        <button
          className="primary"
          onClick={() =>
            tab === "Delegation"
              ? edit({ ...make("Task", today), priority: "Normal" })
              : create(tab === "Briefing" ? "Objective" : tab)
          }
        >
          <Plus />
          {tab === "Delegation"
            ? "Delegate task"
            : "New " +
              (tab === "Briefing"
                ? "objective"
                : tab === "KPI"
                  ? "KPI"
                  : tab.toLowerCase())}
        </button>
      </div>
      {tab === "Briefing" && (
        <div className="bizStats">
          {[
            [
              "Open decisions",
              open.filter((i) => i.type === "Decision").length,
              "Decision",
            ],
            [
              "High risks · 15+",
              risks.filter((i) => score(i) >= 15).length,
              "Risk",
            ],
            ["Delegated tasks", assigned.length, "Delegation"],
            ["Weighted pipeline", money(weighted(deals), unit), "Deal"],
          ].map(([name, n, to]) => (
            <button key={name} onClick={() => switchTab(String(to))}>
              <small>{name}</small>
              <strong>{n}</strong>
            </button>
          ))}
        </div>
      )}
      <Tabs
        values={["Briefing", ...officeTypes, "Delegation"]}
        value={tab}
        change={switchTab}
      />
      {tab === "Briefing" ? (
        <div className="bizGrid">
          <Panel title="Company health">
            <h2>
              {goals.length
                ? Math.round(
                    (goals.filter(onTarget).length * 100) / goals.length,
                  ) + "% on target"
                : "No active measures"}
            </h2>
            <p>
              Equal weight across active KPIs and objectives. Set targets by
              team or area.
            </p>
            {Array.from(new Set(goals.map((i) => i.category || "General"))).map(
              (s) => {
                const group = goals.filter(
                  (i) => (i.category || "General") === s,
                );
                return (
                  <details key={s}>
                    <summary>
                      {s} · {group.filter(onTarget).length} / {group.length}
                    </summary>
                    {group.map(row)}
                  </details>
                );
              },
            )}
            <details>
              <summary>Founder dependency · unassigned critical work</summary>
              {all
                .filter(
                  (i) =>
                    i.kind === "Task" &&
                    !i.done &&
                    !i.assignee &&
                    i.priority === "High",
                )
                .map(row)}
            </details>
          </Panel>
          <Panel title="Due through the next 7 days" icon={<CalendarClock />}>
            <p>
              {due.filter((i) => i.day! < today).length} overdue · {due.length}{" "}
              to review
            </p>
            {due.length ? (
              due.map(row)
            ) : (
              <p>Open commitments and delegated work appear here when due.</p>
            )}
          </Panel>
          <Panel
            title="Company cash flow"
            icon={<WalletCards />}
            action={
              <button
                onClick={() =>
                  set({
                    page: "Budget",
                    budgetContext: { book: "Company", unit },
                    day: today,
                  })
                }
              >
                Budget
              </button>
            }
          >
            <p>
              {today.slice(0, 7)} · {unit}
            </p>
            <h2>{money(finance.net, unit)} net</h2>
            <p>
              Expenses {money(finance.spent, unit)} · Planned{" "}
              {money(finance.limit, unit)}
            </p>
            <Bar a={finance.spent} b={finance.limit} />
            <p>Unpaid bills {money(finance.unpaid, unit)}</p>
          </Panel>
          {summary(
            "Strategic objectives",
            goals.filter((i) => i.type === "Objective"),
            "Objective",
            "Set measurable objectives and assign owners.",
            <Target />,
          )}
          {summary(
            "Key metrics",
            goals.filter((i) => i.type === "KPI"),
            "KPI",
            "Add a KPI with a target and a review date.",
            <ChartIcon />,
          )}
          {summary(
            "Risk register",
            risks,
            "Risk",
            "Score likelihood and impact from 1 to 5.",
            <ShieldAlert />,
          )}
          {summary(
            "Pending decisions",
            open.filter((i) => i.type === "Decision"),
            "Decision",
            "Document alternatives, rationale and next steps.",
            <ClipboardList />,
          )}
        </div>
      ) : (
        <Panel
          title={tab === "Delegation" ? "Delegated tasks" : tab + " register"}
          action={<small>{selection.length} records</small>}
        >
          <div className="bizTools">
            <input
              type="search"
              className="grow"
              placeholder="Filter by name, owner, team or notes"
              aria-label="Filter register"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Filter by status"
              value={stage}
              onChange={(e) => filter(e.target.value)}
            >
              {[
                "Active records",
                "Finished",
                "All",
                ...(stages[tab] || []),
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          {tab === "Deal" && (
            <p>
              Weighted pipeline uses open deals in {unit} multiplied by win
              probability. The register lists all currencies.
            </p>
          )}
          {tab === "Delegation" && <Capacity />}
          {tab === "Delegation" && (
            <p>
              Set Assigned to on a task to include it here. Open a task to
              update the deadline or owner.
            </p>
          )}
          {tab === "Risk" && (
            <p>
              Risk score = likelihood × impact. Scores of 15 or higher are
              flagged.
            </p>
          )}
          {selection.length ? (
            selection.map(row)
          ) : (
            <p>No matching records. Use the button above to create one.</p>
          )}
        </Panel>
      )}
    </div>
  );
}
import { ChartNoAxesCombined as ChartIcon } from "lucide-react";
