import { active, available, date, Item, plus, rank, segments } from "./model";
import { closed, budget, cents, scope, total } from "./business";
import { addMonths, parseISO, startOfWeek, startOfQuarter } from "date-fns";

export function briefing(
  items: Item[],
  day: string,
  start: number,
  end: number,
) {
  const rows = items.filter(active);
  const tasks = rows.filter((i) => i.kind === "Task" && !i.done).sort(rank);
  const pending = rows.filter((i) => i.kind === "Executive" && !closed(i));
  const meetings = pending.filter((i) => i.type === "Meeting" && i.day === day);
  const events = rows
    .filter((i) => i.kind === "Event")
    .flatMap((i) => segments(i, day));
  const agenda = [
    ...events,
    ...meetings.filter(
      (m) => !events.some((e) => e.links?.split(",").includes(m.id)),
    ),
  ].sort((a, b) => (a.at || "").localeCompare(b.at || ""));
  const waiting = tasks.filter((i) => i.assignee);
  const blocked = new Set(tasks.map((i) => i.parent).filter(Boolean)),
    open = new Set(tasks.map((i) => i.id));
  const blockers = tasks.filter(
    (i) => blocked.has(i.id) || (!!i.dependency && open.has(i.dependency)),
  );
  const decisions = pending.filter((i) => i.type === "Decision");
  const late = [...tasks, ...pending].filter((i) => i.day && i.day < day);
  const ready = tasks.filter(
    (i) =>
      !i.assignee &&
      !blocked.has(i.id) &&
      !(i.dependency && open.has(i.dependency)) &&
      (!i.scheduled || i.scheduled <= day),
  );
  const { gaps, conflicts } = available(
    agenda.map((i) =>
      i.kind === "Executive" && i.at ? { ...i, minutes: i.minutes || 30 } : i,
    ),
    start,
    end,
  );
  return {
    tasks,
    waiting,
    blockers,
    decisions,
    late,
    ready,
    agenda,
    gaps,
    conflicts,
    pending,
  };
}
export function history(items: Item[], from: string, to: string) {
  const map = new Map<string, Item[]>();
  function put(d: string | undefined, i: Item) {
    if (!d || d < from || d > to) return;
    const list = map.get(d) || [];
    list.push(i);
    map.set(d, list);
  }
  for (const i of items.filter(active)) {
    if (i.kind === "Task" || i.kind === "Goal" || i.kind === "Project") {
      if (i.done && Number.isFinite(Date.parse(i.done)))
        put(date(new Date(i.done)), i);
    } else if (i.kind === "Tracker" || i.kind === "Habit") {
      for (const [d, v] of Object.entries(i.logs || {}))
        if (v && (i.kind !== "Habit" || Number(v) > 0)) put(d, i);
    } else if (i.kind === "Note" && Number.isFinite(Date.parse(i.created)))
      put(date(new Date(i.created)), i);
    else if (
      [
        "Time",
        "Journal",
        "Review",
        "Transaction",
        "Event",
        "Executive",
      ].includes(i.kind)
    )
      put(i.day, i);
  }
  return map;
}
export function period(day: string, span: string) {
  const d = parseISO(day);
  return span === "Week"
    ? date(startOfWeek(d, { weekStartsOn: 1 }))
    : span === "Month"
      ? day.slice(0, 7) + "-01"
      : span === "Quarter"
        ? date(startOfQuarter(d))
        : span === "Year"
          ? day.slice(0, 4) + "-01-01"
          : day;
}
import { holdings } from "./holdings";
export function projection(
  items: Item[],
  book: string,
  unit: string,
  day: string,
  purchase = 0,
) {
  const month = day.slice(0, 7);
  const records = items.filter(
    (i) =>
      active(i) &&
      i.kind === "Budget" &&
      scope(i, book, unit) &&
      holdings.includes(i.type || ""),
  );
  const sum = (...types: string[]) =>
    total(records.filter((i) => types.includes(i.type!)));
  const cash = budget(
    items.filter((i) => !i.day || i.day <= day),
    month,
    book,
    unit,
  );
  const debts = sum("Loan", "Credit card", "Payable");
  const assets = sum(
    "Asset",
    "Investment",
    "Receivable",
    "Emergency fund",
    "Sinking fund",
    "Tax reserve",
  );
  const flows: { day: string; value: number; row: Item }[] = [];
  const stop = plus(day, 91);
  for (const i of records) {
    if (
      !i.day ||
      !["Receivable", "Payable", "Payroll", "Subscription", "Loan"].includes(
        i.type!,
      )
    )
      continue;
    const amount =
      cents(i.type === "Loan" ? i.target : i.value) *
      (i.type === "Receivable" ? 1 : -1);
    if (!amount) continue;
    const recurring = ["Payroll", "Subscription", "Loan"].includes(i.type!);
    const first = parseISO(i.day);
    let n = recurring
      ? Math.max(
          0,
          (+day.slice(0, 4) - first.getFullYear()) * 12 +
            (+day.slice(5, 7) - first.getMonth() - 1),
        )
      : 0;
    for (let j = 0; j < 5; j++) {
      const due = date(addMonths(first, n + j));
      if (due >= stop || (i.until && due > i.until)) break;
      if (due >= day || !recurring)
        flows.push({ day: due < day ? day : due, value: amount, row: i });
      if (!recurring) break;
    }
  }
  let balance = cash.closing - cents(purchase);
  const weeks = Array.from({ length: 13 }, (_, j) => {
    const start = plus(day, j * 7),
      end = plus(start, 7);
    const rows = flows.filter((f) => f.day >= start && f.day < end);
    const change = rows.reduce((s, f) => s + f.value, 0);
    balance += change;
    return { start, rows, change, balance };
  });
  return {
    records,
    cash,
    debts,
    assets,
    worth: assets - debts + cash.closing,
    weeks,
    reserve: sum("Emergency fund"),
    subscriptions: sum("Subscription"),
  };
}
export function related(i: Item, items: Item[]) {
  const ids = (x: Item) => [
    x.task,
    x.goal,
    x.project,
    x.parent,
    x.dependency,
    x.note,
    x.bill,
    ...(x.links || "").split(","),
  ];
  const names = [i.title, i.contact, i.assignee].flatMap(
    (x) =>
      x
        ?.toLowerCase()
        .split(/[,;]/)
        .map((s) => s.trim())
        .filter(Boolean) || [],
  );
  const links = ids(i);
  return items.filter(
    (x) =>
      active(x) &&
      x.id !== i.id &&
      (links.includes(x.id) ||
        ids(x).includes(i.id) ||
        !!(i.project && x.project === i.project) ||
        [x.assignee, x.contact, x.title].some((v) =>
          v
            ?.toLowerCase()
            .split(/[,;]/)
            .some((s) => names.includes(s.trim())),
        )),
  );
}
