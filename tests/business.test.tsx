// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Feedback } from "../src/Feedback";
import { Item, make } from "../src/model";
import {
  budget,
  weighted,
  score,
  copyPlans,
  shift,
  boardReport,
  closed,
  onTarget,
  officeTypes,
  stages,
} from "../src/business";
import { decode, encode } from "../src/transfer";
import { set, get, init, write } from "../src/store";
import Budget from "../src/Budget";
import Office from "../src/Office";
import BusinessEditor from "../src/BusinessEditor";
const day = "2028-02-12";
const row = (
  type: string,
  value: number,
  title = "Rent",
  extra: Partial<Item> = {},
): Item => ({
  ...make(
    ["Income", "Expense"].includes(type) ? "Transaction" : "Budget",
    day,
    title,
  ),
  type,
  value,
  category: title,
  unit: "INR",
  ...extra,
});
const summary = (items: Item[]) => budget(items, "2028-02", "Personal", "INR");
const exec = (type: string, extra: Partial<Item> = {}): Item => ({
  ...make("Executive", day, type + " example"),
  type,
  status: stages[type][0],
  ...extra,
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  set({ items: [], editing: undefined, notice: "", locked: false });
});
describe("Budget", () => {
  it("counts integer cents, separates ledgers and currencies and ignores inactive rows", () => {
    expect(
      summary([
        row("Expense", 0.1),
        row("Expense", 0.2),
        row("Opening balance", -1),
        row("Income", 7),
        row("Expense", 80, "x", { book: "Company" }),
        row("Income", 40, "x", { unit: "USD" }),
        row("Expense", 7, "x", { archived: true }),
        row("Income", 9, "x", { template: true }),
        row("Expense", 9, "x", { day: "2028-03-01" }),
      ]),
    ).toMatchObject({ income: 700, spent: 30, net: 670, closing: 570 });
  });
  it("matches expense limits without case sensitivity and keeps unplanned spend visible", () => {
    const data = summary([
      row("Expense limit", 45),
      row("Expense", 49, " rent "),
      row("Expense", 12, "Food"),
      row("Income plan", 90),
    ]);
    expect(data.categories.map((c) => [c.cap, c.used])).toEqual([
      [0, 1200],
      [4500, 4900],
    ]);
    expect(data.remaining).toBe(-1600);
    expect(data.expected).toBe(9000);
  });
  it("schedules bills on the last available day and counts payment only once", () => {
    const bill = row("Monthly bill", 100, "Hosting", {
      day: "2028-01-31",
      until: "2028-02-29",
    });
    expect(summary([bill]).bills[0].due).toBe("2028-02-29");
    expect(summary([bill]).unpaid).toBe(10000);
    expect(
      summary([bill, row("Expense", 100, "Hosting", { bill: bill.id })]),
    ).toMatchObject({ spent: 10000, unpaid: 0 });
    expect(budget([bill], "2028-03", "Personal", "INR").bills).toHaveLength(0);
  });
  it("copies only missing plan lines, with new ids across year boundaries", () => {
    const next = shift("2027-12", 1);
    expect(next).toBe("2028-01");
    const income = row("Income plan", 100);
    const copy = copyPlans(
      [row("Opening balance", 200), income, row("Expense limit", 50)],
      [row("Expense limit", 20, "RENT")],
      next,
    );
    expect(copy).toHaveLength(1);
    expect(copy[0].id).not.toBe(income.id);
    expect(copy[0].day).toBe("2028-01-01");
  });
  it("separates company activity in the interface", () => {
    set({
      today: day,
      items: [row("Expense", 20, "Office", { book: "Company" })],
    });
    render(<Budget />);
    expect(screen.queryByText("Office")).toBeNull();
    fireEvent.click(screen.getByText("Company"));
    expect(screen.getAllByText("Office").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText("Year & forecast"));
    expect(screen.getByText("INR -20.00 net")).toBeTruthy();
  });
  it("stores and reopens a new category plan", async () => {
    set({ items: [] });
    render(
      <BusinessEditor
        initial={{ ...make("Budget", day), type: "Expense limit" }}
      />,
    );
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Hosting" },
    });
    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "95.50" },
    });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(() => expect(get().items).toHaveLength(1));
    await init();
    expect(summary(get().items).limit).toBe(9550);
  });
});
it("confirms a bill, links its payment and reopens it without double posting", async () => {
  const bill = row("Monthly bill", 60, "Hosting");
  set({ items: [bill], today: day });
  render(
    <>
      <Budget />
      <Feedback />
    </>,
  );
  fireEvent.click(screen.getByText("Bills & savings"));
  fireEvent.click(screen.getByText("Record payment"));
  fireEvent.click(screen.getByText("Cancel"));
  expect(get().items).toHaveLength(1);
  fireEvent.click(screen.getByText("Record payment"));
  fireEvent.click(screen.getAllByText("Record payment").at(-1)!);
  await waitFor(() => expect(screen.getByText("Paid")).toBeTruthy());
  fireEvent.click(screen.getByText("Paid"));
  expect(get().editing?.bill).toBe(bill.id);
  expect(summary(get().items).spent).toBe(6000);
});
it("creates an editable calendar draft from a meeting", () => {
  set({ today: day, items: [exec("Meeting", { at: "12:30" })] });
  render(<Office />);
  fireEvent.click(screen.getByText("Meeting"));
  fireEvent.click(screen.getByLabelText("Schedule Meeting example"));
  expect(get().editing).toMatchObject({ kind: "Event", at: "12:30", day });
});
describe("CEO Office", () => {
  it("scores risks and supports lower-is-better goals", () => {
    expect(score(exec("Risk", { value: 4, target: 5 }))).toBe(20);
    expect(
      onTarget(exec("KPI", { value: 2, target: 3, direction: "Lower" })),
    ).toBe(true);
    expect(onTarget(exec("Objective", { value: 2, target: 3 }))).toBe(false);
  });
  it("excludes finished deals and rounds at the deal level", () => {
    expect(
      weighted([
        exec("Deal", { value: 99.99, target: 50 }),
        exec("Deal", { value: 100, target: 100, status: "Won" }),
        exec("Deal", { value: 100, target: 100, status: "Lost" }),
      ]),
    ).toBe(5000);
    expect(closed(exec("Meeting", { status: "Held" }))).toBe(true);
  });
  it("round trips all registers plus budgets and transaction metadata", () => {
    const rows = [
      ...officeTypes.map((t) => exec(t)),
      row("Expense limit", 20),
      row("Expense", 3, "Transit", { book: "Company", account: "Card" }),
    ];
    expect(decode(encode("JSON", rows), false)).toEqual(rows);
    expect(encode("CSV", rows)).toContain('"Company"');
  });
  it("turns a decision into a task draft with owner and date", () => {
    set({
      today: day,
      items: [
        exec("Decision", { assignee: "Sam", nextStep: "Inspect proposal" }),
      ],
    });
    render(<Office />);
    fireEvent.click(screen.getByText("Decision"));
    fireEvent.click(
      screen.getByLabelText("Create follow-up for Decision example"),
    );
    expect(get().editing).toMatchObject({
      kind: "Task",
      assignee: "Sam",
      title: "Inspect proposal",
      day,
    });
  });
  it("saves a dated brief with no private ledger entries", async () => {
    const items = [
      exec("Decision"),
      exec("Risk", { archived: true }),
      row("Expense", 10, "Private expense"),
    ];
    expect(boardReport(items, day)).not.toContain("Risk example");
    set({ today: day, items });
    render(<Office />);
    fireEvent.click(screen.getByText("Save board brief"));
    await waitFor(() => expect(get().editing?.kind).toBe("Review"));
    expect(get().editing?.body).toContain("Decision example");
    expect(get().editing?.body).not.toContain("Private expense");
  });
});
