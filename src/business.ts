import { addMonths, endOfMonth, format, parseISO } from "date-fns";
import { active, date, Item, make } from "./model";
import { holdings } from "./holdings";
export const budgetTypes = [
  "Expense limit",
  "Income plan",
  "Opening balance",
  "Monthly bill",
  "Savings goal",
  ...holdings,
];
export const stages: Record<string, string[]> = {
  Objective: ["On track", "At risk", "Blocked", "Achieved"],
  KPI: ["Active", "Retired"],
  Decision: ["Proposed", "Approved", "Declined", "Implemented"],
  Meeting: ["Scheduled", "Held", "Cancelled"],
  Risk: ["Open", "Mitigating", "Accepted", "Resolved"],
  Deal: ["Lead", "Qualified", "Proposal", "Negotiation", "Won", "Lost"],
  Stakeholder: ["Active", "Follow up", "Inactive"],
  Initiative: ["Discovery", "In progress", "Blocked", "Delivered"],
  Employee: ["Active", "On leave", "Inactive"],
  Appraisal: ["Planned", "In progress", "Closed"],
  Opportunity: ["Exploring", "Evaluating", "Won", "Lost"],
  Bottleneck: ["Open", "Blocked", "Resolved"],
  Vendor: ["Active", "Inactive"],
  Hiring: ["Open", "Interview", "Offer", "Hired", "Closed"],
};
export const officeTypes = Object.keys(stages);
export const closed = (i: Item) =>
  !!i.done ||
  [
    "Achieved",
    "Retired",
    "Declined",
    "Implemented",
    "Held",
    "Cancelled",
    "Resolved",
    "Won",
    "Lost",
    "Inactive",
    "Delivered",
    "Hired",
    "Closed",
  ].includes(i.status || "");
export const score = (i: Item) => (i.value || 0) * (i.target || 0);
export const onTarget = (i: Item) =>
  i.direction === "Lower"
    ? (i.value ?? 0) <= (i.target ?? 0)
    : (i.value ?? 0) >= (i.target ?? 0);
export const cents = (x = 0) => Math.round(x * 100);
export const total = (rows: Item[]) =>
  rows.reduce((n, i) => n + cents(i.value), 0);
export const weighted = (deals: Item[]) =>
  deals
    .filter((i) => i.type === "Deal" && !closed(i))
    .reduce(
      (n, i) =>
        n +
        Math.round(
          (cents(i.value) * Math.max(0, Math.min(100, i.target ?? 0))) / 100,
        ),
      0,
    );
export const money = (v: number, unit: string) =>
  unit +
  " " +
  (v / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const key = (s?: string) => s?.trim().toLowerCase() || "uncategorized";
export const shift = (month: string, n: number) =>
  format(addMonths(parseISO(month + "-01"), n), "yyyy-MM");
export const scope = (i: Item, book: string, unit: string) =>
  (i.book || "Personal") === book && i.unit === unit;
export function budget(
  items: Item[],
  month: string,
  book: string,
  unit: string,
) {
  const eligible = items.filter((i) => active(i) && scope(i, book, unit));
  const monthRows = eligible.filter((i) => i.day?.slice(0, 7) === month);
  const entries = monthRows
    .filter((i) => i.kind === "Transaction")
    .sort((a, b) => b.day!.localeCompare(a.day!));
  const expenses = entries.filter((i) => i.type === "Expense");
  const income = total(entries.filter((i) => i.type === "Income")),
    spent = total(expenses);
  const plans = monthRows.filter(
    (i) =>
      i.kind === "Budget" && budgetTypes.slice(0, 3).includes(i.type || ""),
  );
  const limits = plans.filter((i) => i.type === "Expense limit"),
    limit = total(limits);
  const expected = total(plans.filter((i) => i.type === "Income plan")),
    opening = total(plans.filter((i) => i.type === "Opening balance"));
  const categoryMap = new Map<
    string,
    { name: string; cap: number; used: number; plan?: Item }
  >();
  for (const p of limits) {
    const cap = (categoryMap.get(key(p.title))?.cap || 0) + cents(p.value);
    categoryMap.set(key(p.title), { name: p.title, cap, used: 0, plan: p });
  }
  for (const i of expenses) {
    const id = key(i.category);
    const entry = categoryMap.get(id) || {
      name: i.category?.trim() || "Uncategorized",
      cap: 0,
      used: 0,
    };
    entry.used += cents(i.value);
    categoryMap.set(id, entry);
  }
  const categories = [...categoryMap.values()].sort(
    (a, b) => b.used - b.cap - (a.used - a.cap),
  );
  const last = date(endOfMonth(parseISO(month + "-01")));
  const bills = eligible
    .filter(
      (i) =>
        i.kind === "Budget" &&
        i.type === "Monthly bill" &&
        i.day &&
        i.day <= last,
    )
    .map((i) => {
      const scheduled = month + "-" + i.day!.slice(-2);
      const due = scheduled > last ? last : scheduled;
      return {
        i,
        due,
        posted: entries.find((t) => t.bill === i.id && t.type === "Expense"),
      };
    })
    .filter((r) => !r.i.until || r.due <= r.i.until)
    .sort((a, b) => a.due.localeCompare(b.due));
  const unpaid = total(bills.filter((b) => !b.posted).map((b) => b.i));
  const goals = eligible.filter(
    (i) => i.kind === "Budget" && i.type === "Savings goal",
  );
  return {
    plans,
    entries,
    expenses,
    expected,
    opening,
    limit,
    spent,
    income,
    net: income - spent,
    closing: opening + income - spent,
    remaining: limit - spent,
    unpaid,
    categories,
    bills,
    goals,
  };
}
export function copyPlans(previous: Item[], current: Item[], month: string) {
  return previous
    .filter(
      (p) =>
        p.type !== "Opening balance" &&
        !current.some(
          (i) => i.type === p.type && key(i.title) === key(p.title),
        ),
    )
    .map((p) => ({ ...p, ...make("Budget", month + "-01", p.title) }));
}
export function boardReport(items: Item[], day: string) {
  const open = items.filter(active);
  const result = ["Executive review · " + day];
  for (const type of [...officeTypes, "Delegated tasks", "Projects", "Goals"]) {
    const rows = open.filter((i) =>
      type === "Delegated tasks"
        ? i.kind === "Task" && i.assignee && !i.done
        : type === "Projects"
          ? i.kind === "Project" && !i.done
          : type === "Goals"
            ? i.kind === "Goal" && !i.done
            : i.kind === "Executive" && i.type === type,
    );
    if (!rows.length) continue;
    result.push("", type);
    for (const i of rows)
      result.push(
        [
          i.title,
          i.assignee,
          i.status,
          i.day,
          type === "Risk"
            ? "Score " + score(i)
            : type === "Deal"
              ? money(cents(i.value), i.unit || "") + " · " + i.target + "%"
              : i.target !== undefined
                ? (i.value || 0) + " / " + i.target + " " + (i.unit || "")
                : "",
          i.body,
          i.nextStep,
        ]
          .filter(Boolean)
          .join(" · "),
      );
  }
  return result.join("\n");
}
