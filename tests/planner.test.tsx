// @vitest-environment jsdom
import { afterEach, it, expect } from "vitest";
import {
  render,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { level } from "../src/Capacity";
import { statementRows, Statement, unmatched, net } from "../src/Statement";
import { make, segments, eventTime, localZone, Item } from "../src/model";
import { decode, encode } from "../src/transfer";
import { get, set } from "../src/store";
import { Tabs } from "../src/ui";
import { applyRules } from "../src/Rules";
afterEach(() => {
  cleanup();
  localStorage.clear();
  set({ items: [], notice: "" });
});
const month = "2026-06",
  day = month + "-01";
const csv =
  'Date,Description,Amount,Account\r\n2026-06-01,"Rent, office",-24.39,Company card\n2026-06-02,Refund,1.29,Company card';
const read = (s: string) => statementRows(s, month, "Company", "USD");
it("imports quoted statement rows and calculates a signed net in cents", () => {
  const rows = read(csv);
  expect(rows[0]).toMatchObject({
    type: "Expense",
    title: "Rent, office",
    book: "Company",
    value: 24.39,
  });
  expect(net(rows)).toBe(-2310);
  expect(unmatched(rows, rows)).toHaveLength(0);
  expect(unmatched([...rows, rows[0]], rows)).toHaveLength(1);
  expect(
    unmatched(
      rows,
      rows.map((r) => ({ ...r, book: "Personal" })),
    ),
  ).toHaveLength(2);
});
it("rejects mixed currencies, malformed amounts and invalid dates before posting", () => {
  for (const line of [
    "2026-06-01,shop,10,EUR",
    "2026-06-31,shop,10,USD",
    "2026-06-01,shop,1.003,USD",
    "2026-07-01,shop,1,USD",
    "2026-06-01,shop,0,USD",
  ])
    expect(() => read("Date,Description,Amount,Currency\n" + line)).toThrow();
});
it("re-imports ledger exports without doubling transactions", () => {
  const rows = read(csv);
  expect(unmatched(read(encode("CSV", rows)), rows)).toHaveLength(0);
});
it("saves reconciliation snapshots separately from transactions", async () => {
  const entries = read(csv).map((r) => ({ ...r, cleared: day }));
  set({ items: entries });
  render(
    <Statement entries={entries} month={month} unit="USD" book="Company" />,
  );
  fireEvent.change(screen.getByLabelText(/Statement net/), {
    target: { value: "-23.10" },
  });
  expect(screen.getByText("Balanced")).toBeTruthy();
  fireEvent.click(screen.getByText("Save snapshot"));
  await waitFor(() =>
    expect(
      get().items.some(
        (i) => i.type === "Reconciliation" && i.body?.includes("Rent, office"),
      ),
    ).toBe(true),
  );
});
const cal = { name: "Sam", minutes: 120, days: "12345", away: "2026-06-02" };
const task: Item = {
  ...make("Task", "2026-06-05", "Plan"),
  assignee: "Sam",
  minutes: 90,
  scheduled: day,
};
it("suggests dates around fixed commitments and leave without mutating deadlines", () => {
  const fixed = { ...task, id: "fixed", at: "10:00" };
  const result = level([fixed, task], cal, day);
  expect(result.moves[0]).toMatchObject({
    day: "2026-06-05",
    scheduled: "2026-06-03",
  });
  expect(task.scheduled).toBe(day);
});
it("accounts for colleagues sharing project capacity and never moves timed work", () => {
  const project = { ...make("Project", "", "Ops"), capacity: 90 };
  const other = { ...task, id: "other", assignee: "Pat", project: project.id };
  const result = level(
    [project, other, { ...task, project: project.id, day }],
    cal,
    day,
  );
  expect(result.unplaced.length).toBe(1);
  expect(result.moves).toHaveLength(0);
  expect(
    level([{ ...task, minutes: 300, remind: day }], cal, day).moves,
  ).toHaveLength(0);
});
function schedule(text: string) {
  return decode(
    ["BEGIN:VCALENDAR", "VERSION:2.0", text, "END:VCALENDAR"].join("\r\n"),
    true,
  )[0];
}
it("keeps different times on the same recurrence date and round trips them", () => {
  const e = schedule(
    "BEGIN:VEVENT\nUID:extra\nDTSTART:20260601T090000\nDTEND:20260601T100000\nRDATE:20260601T110000,20260601T130000\nEND:VEVENT",
  );
  for (const item of [e, decode(encode("ICS", [e]), true)[0]])
    expect(segments(item, day).map((i) => i.at)).toEqual([
      "09:00",
      "11:00",
      "13:00",
    ]);
});
it("uses actual elapsed time over the US spring DST gap", () => {
  const e = schedule(
    "BEGIN:VEVENT\nUID:dst\nDTSTART;TZID=America/New_York:20260308T013000\nDTEND;TZID=America/New_York:20260308T033000\nEND:VEVENT",
  );
  expect(e.minutes).toBe(60);
  expect(decode(encode("ICS", [e]), true)[0].minutes).toBe(60);
});
it("resolves an embedded fixed-offset VTIMEZONE and retains it on export", () => {
  const e = schedule(
    "BEGIN:VTIMEZONE\nTZID:Custom/Office\nBEGIN:STANDARD\nDTSTART:19700101T000000\nTZOFFSETFROM:+0330\nTZOFFSETTO:+0330\nEND:STANDARD\nEND:VTIMEZONE\nBEGIN:VEVENT\nUID:local\nDTSTART;TZID=Custom/Office:20260601T090000\nDTEND;TZID=Custom/Office:20260601T100000\nEND:VEVENT",
  );
  expect(eventTime(e, day, "UTC").at).toBe("05:30");
  expect(encode("ICS", [e])).toContain("BEGIN:VTIMEZONE");
});
it("supports exact, prefix and negative text rules", () => {
  for (const [operator, match] of [
    ["equals", "plan"],
    ["starts with", "pl"],
    ["excludes", "finish"],
  ] as const) {
    expect(
      applyRules(task, [
        {
          id: "1",
          enabled: true,
          field: "title",
          operator,
          match,
          action: "priority",
          value: "High",
        },
      ]).priority,
    ).toBe("High");
  }
});
it("reveals extra views on request", () => {
  const values = ["One", "Two", "Three", "Four", "Five", "Six"];
  let active = "";
  render(<Tabs values={values} value="One" change={(v) => (active = v)} />);
  expect(screen.queryByText("Six")).toBeNull();
  fireEvent.click(screen.getByText("More views"));
  fireEvent.click(screen.getByText("Six"));
  expect(active).toBe("Six");
});
