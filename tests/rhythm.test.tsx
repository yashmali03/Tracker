// @vitest-environment jsdom
import { it, expect, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { complete, write } from "../src/store";
import BusinessEditor from "../src/BusinessEditor";
import { waitFor } from "@testing-library/react";
import { defaults, make, Item, entry } from "../src/model";
import { get, set } from "../src/store";
import { briefing, period, history, related, projection } from "../src/rhythm";
import Daily from "../src/Daily";
import { Outlook } from "../src/Outlook";
const today = "2028-01-31";
const task = (title: string) => make("Task", today, title);
const amount = (type: string, value: number, day = today): Item => ({
  ...make("Budget", day, type),
  value,
  type,
  book: "Personal",
  unit: "INR",
});
const forecast = (...rows: Item[]) =>
  projection(rows, "Personal", "INR", today);
afterEach(() => {
  cleanup();
  localStorage.clear();
  set({ p: defaults, items: [], editing: undefined });
});
it("separates debt, assets, cash, books and currencies", () => {
  const a = amount("Asset", 100);
  const p = forecast(
    a,
    amount("Payable", 20),
    amount("Investment", 2),
    amount("Opening balance", 23),
    { ...a, unit: "USD" },
    { ...a, book: "Company" },
    { ...a, archived: true },
  );
  expect(p.worth).toBe(10500);
});
it("uses original day after leap February and stops at contract end", () => {
  const f = forecast({
    ...amount("Loan", 200),
    target: 12,
    until: "2028-03-31",
  });
  expect(f.weeks.flatMap((w) => w.rows.map((r) => r.day))).toEqual([
    today,
    "2028-02-29",
    "2028-03-31",
  ]);
  expect(f.weeks.at(-1)?.balance).toBe(-3600);
});
it("includes overdue invoices once and excludes day 92", () => {
  const f = forecast(
    amount("Receivable", 100, "2027-06-12"),
    amount("Payable", 25, "2028-05-01"),
  );
  expect(f.weeks).toHaveLength(13);
  expect(f.weeks[0].balance).toBe(10000);
  expect(f.weeks.at(-1)?.balance).toBe(10000);
});
it("simulates purchases without changing the ledger", () => {
  const f = projection(
    [amount("Opening balance", 100)],
    "Personal",
    "INR",
    today,
    29.99,
  );
  expect(f.weeks[0].balance).toBe(7001);
  expect(f.cash.closing).toBe(10000);
});
it("separates blocked work, waiting and independent work", () => {
  const a = task("own"),
    b = { ...task("child"), parent: a.id },
    c = { ...task("delegated"), assignee: "Jo" };
  const d = briefing(
    [a, b, c, { ...task("blocked"), dependency: c.id }],
    today,
    9,
    17,
  );
  expect(d.ready).toEqual([b]);
  expect(d.waiting).toEqual([c]);
  expect(d.blockers).toHaveLength(2);
});
it("deduplicates linked meetings in the calendar", () => {
  const m = {
    ...make("Executive", today, "Board"),
    type: "Meeting",
    at: "10:00",
  };
  const d = briefing(
    [
      m,
      {
        ...make("Event", today, "Board"),
        at: "10:00",
        minutes: 45,
        links: m.id,
      },
    ],
    today,
    9,
    17,
  );
  expect(d.gaps).toEqual(["09:00–10:00", "10:45–17:00"]);
  expect(d.agenda).toHaveLength(1);
});
it("links multiple attendees and omits archived work", () => {
  const m = { ...make("Executive"), contact: "Lee, Tia" };
  const task1 = { ...task("Report"), assignee: "tia" };
  expect(related(m, [task1, { ...task1, archived: true }])).toEqual([task1]);
});
it("records completed habits only and counts numeric zero tracker data", () => {
  const logs = { [today]: "0" },
    a = { ...make("Tracker"), logs };
  expect(
    history([a, { ...make("Habit"), logs }], today, today).get(today),
  ).toEqual([a]);
});
it("reviews weeks across year boundaries", () => {
  expect(period("2028-01-01", "Week")).toBe("2027-12-27");
  expect(period("2028-07-14", "Quarter")).toBe("2028-07-01");
});
it("pins priorities and hides work on vacation", () => {
  const a = task("Plan sprint");
  set({ today, items: [a] });
  render(<Daily />);
  fireEvent.click(screen.getByText("+ Plan sprint"));
  expect(get().p.routine?.ids).toEqual([a.id]);
  fireEvent.change(screen.getByLabelText("Day mode"), {
    target: { value: "Vacation" },
  });
  expect(screen.queryByText("Plan sprint")).toBeNull();
});
it("opens a review with actual activity on a leap year", () => {
  set({ today, items: [{ ...make("Time", today), minutes: 75 }] });
  const { container } = render(<Daily />);
  fireEvent.click(screen.getByText("Rewind"));
  expect(container.querySelectorAll(".reel button")).toHaveLength(366);
  fireEvent.click(screen.getByText("Write review"));
  expect(get().editing?.body).toContain("1h 15m");
});
it("provides ledger drill-downs and all thirteen cash periods", () => {
  set({ today, items: [amount("Subscription", 20)] });
  const { container } = render(
    <Outlook book="Personal" unit="INR" add={() => {}} />,
  );
  expect(container.querySelectorAll("summary strong")).toHaveLength(13);
  fireEvent.change(screen.getByLabelText("Simulate a purchase today"), {
    target: { value: "10" },
  });
  expect(container.querySelector("summary strong")?.textContent).toContain(
    "-30.00",
  );
});
it("understands weekday times and relative dates", () => {
  expect(entry("Send report Friday at 9:10", today)).toEqual({
    title: "Send report",
    day: "2028-02-04",
    at: "09:10",
    remind: "2028-02-04T09:10",
  });
  expect(entry("Review in 5 days", today).day).toBe("2028-02-05");
});
it("resets recurring checklist completion on the next task only", async () => {
  const a = { ...task("Routine"), repeat: "Daily", check: "[x] Pack\nSend" };
  await write(a);
  await complete(a);
  expect(get().items.find((i) => i.id !== a.id)?.check).toBe("Pack\nSend");
  expect(get().items.find((i) => i.id === a.id)?.check).toBe(a.check);
});
it("creates one linked successor when a weekly meeting is held", async () => {
  const a = {
    ...make("Executive", today, "Leadership"),
    type: "Meeting",
    status: "Scheduled",
    repeat: "Weekly",
  };
  await write(a);
  render(<BusinessEditor initial={a} />);
  fireEvent.change(screen.getByLabelText("Stage"), {
    target: { value: "Held" },
  });
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() => expect(get().items).toHaveLength(2));
  expect(get().items.find((i) => i.links === a.id)?.day).toBe("2028-02-07");
});
it("follows record links in the graph", () => {
  const a = task("Project brief"),
    b = { ...task("Research"), links: a.id };
  set({ today, items: [a, b] });
  const { container } = render(<Daily />);
  fireEvent.click(screen.getByText("Connections"));
  fireEvent.click(screen.getByText("Project brief"));
  fireEvent.click(screen.getByTitle("Research"));
  expect(container.querySelector(".recordGraph .primary")?.textContent).toBe(
    "Research",
  );
});
