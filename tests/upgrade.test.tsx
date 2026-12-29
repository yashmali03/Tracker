// @vitest-environment jsdom
import { it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, screen, cleanup } from "@testing-library/react";
import { decode, encode } from "../src/transfer";
import {
  eventTime,
  occurrence,
  make,
  streak,
  Item,
  Session,
  occurs,
} from "../src/model";
import {
  entries,
  paused,
  recordReadings,
  readings,
  rollovers,
  splitTask,
  goalValue,
} from "../src/planning";
import { get, set, write, complete, init } from "../src/store";
import { LongList } from "../src/LongList";
import { ClockCard, Planner, SessionCard } from "../src/Overview";
import Editor from "../src/Editor";
afterEach(() => {
  cleanup();
  localStorage.clear();
  set({ items: [], editing: undefined, timer: undefined });
  vi.useRealTimers();
});
const weekly = {
  ...make("Event", "2026-03-01", "Planning"),
  at: "23:30",
  minutes: 60,
  zone: "America/New_York",
  repeat: "Weekly",
  skip: "2026-03-15",
};
it("converts a previous-day event into local time across DST", () => {
  expect(eventTime(weekly, "2026-03-01", "Asia/Kolkata")).toEqual({
    day: "2026-03-02",
    at: "10:00",
  });
  expect(eventTime(weekly, "2026-03-08", "Asia/Kolkata")).toEqual({
    day: "2026-03-09",
    at: "09:00",
  });
  expect(occurrence(weekly, "2026-03-09", "Asia/Kolkata")).toBe("2026-03-08");
  expect(occurrence(weekly, "2026-03-16", "Asia/Kolkata")).toBe("");
});
it("round trips TZID, EXDATE, duration and midnight in ICS", () => {
  const result = decode(encode("ICS", [weekly]), true)[0];
  expect(result).toMatchObject({
    zone: weekly.zone,
    day: weekly.day,
    at: weekly.at,
    skip: weekly.skip,
    minutes: 60,
    end: "",
  });
});
it("keeps all-day end dates inclusive", () => {
  const e = { ...make("Event", "2026-12-31", "Trip"), end: "2027-01-02" };
  expect(decode(encode("ICS", [e]), true)[0]).toMatchObject({
    day: e.day,
    end: e.end,
    at: "",
  });
});
it("rejects unrecognized IANA zones", () =>
  expect(() =>
    decode(JSON.stringify([{ ...weekly, zone: "Mars/Unknown" }]), false),
  ).toThrow());
it("rejects malformed tracker readings and invalid note structures", () => {
  for (const patch of [{ readings: "null" }, { rich: '{"type":"text"}' }])
    expect(() =>
      decode(JSON.stringify([{ ...weekly, ...patch }]), false),
    ).toThrow();
});
it("keeps deadlines and high priority tasks fixed when rolling forward", () => {
  const task = {
    ...make("Task", "2026-08-18", "Plan"),
    scheduled: "2026-08-12",
  };
  const result = rollovers(
    [task, { ...task, priority: "High" }, { ...task, repeat: "Weekly" }],
    "2026-08-13",
  );
  expect(result).toEqual([{ ...task, scheduled: "2026-08-13" }]);
  expect(rollovers([...result, task], "2026-08-13", 1)).toHaveLength(0);
});
it("links each subtask and blocks early completion", async () => {
  const task = { ...make("Task", "2026-01-02", "Parent"), project: "p" };
  const children = splitTask(task, "One\n\nTwo");
  expect(children).toHaveLength(2);
  expect(children[0].project).toBe("p");
  await write(task, ...children);
  await complete(task);
  expect(get().items.find((x) => x.id === task.id)?.done).toBeFalsy();
  for (const r of children) await complete(r);
  await complete(task);
  expect(get().items.find((x) => x.id === task.id)?.done).toBeTruthy();
});
it("aggregates goals using only linked active records", () => {
  const goal = { ...make("Goal"), aggregate: "Tasks" };
  const task = { ...make("Task"), done: "2025-12-03", goal: goal.id };
  expect(
    goalValue(goal, [
      task,
      { ...task, archived: true },
      { ...task, goal: "x" },
    ]),
  ).toEqual(1);
  expect(
    goalValue(
      { ...goal, aggregate: "Milestones", check: "[x] start\nfinish" },
      [],
    ),
  ).toBe(1);
});
it("respects configured grace without counting missed days", () => {
  const i = {
    ...make("Habit", "2025-01-01"),
    grace: 1,
    logs: { "2025-01-01": "1", "2025-01-03": "1" },
  };
  expect(streak(i, "2025-01-03").current).toBe(2);
  expect(streak(i, "2025-01-06").current).toBe(0);
});
it("splits a session at midnight and excludes pauses", () => {
  const s: Session = {
    mode: "Stopwatch",
    title: "Research",
    start: +new Date(2026, 0, 3, 23, 55),
    duration: 0,
    elapsed: 0,
    notes: "",
    interruptions: 0,
  };
  const pausedSession = paused(s, s.start + 600000);
  expect(
    entries(
      { ...pausedSession, start: s.start + 900000 },
      s.start + 960000,
    ).map((x) => [x.day, x.minutes]),
  ).toEqual([
    ["2026-01-03", 5],
    ["2026-01-04", 6],
  ]);
});
it("preserves historic data while supporting multiple readings", async () => {
  const i = {
    ...make("Tracker", "", "Expense"),
    logs: { "2026-01-01": "1.2" },
  };
  const day = "2026-01-01";
  const r = recordReadings(i, day, [
    ...readings(i, day),
    { time: "14:21", value: "2.3" },
  ]);
  await write(r);
  await init();
  expect(get().items[0].logs?.[day]).toBe("3.5");
  expect(readings(get().items[0], day)).toHaveLength(2);
});
it("offers keyboard paging on large collections", () => {
  const items = Array.from({ length: 200 }, (_, j) =>
    make("Note", "", String(j)),
  );
  render(
    <LongList items={items} render={(i) => <div key={i.id}>{i.title}</div>} />,
  );
  fireEvent.click(screen.getByText("Use pages"));
  fireEvent.click(screen.getByText("Next"));
  expect(screen.getByText("60")).toBeTruthy();
});
it("opens the selected schedule slot directly", () => {
  render(<Planner />);
  fireEvent.click(screen.getByText("Add time block"));
  expect(get().editing).toMatchObject({ kind: "Event", at: "13:00" });
});
it("starts a linked session from the dashboard in one click", () => {
  const i = make("Task", "", "Review");
  render(<SessionCard focus={i} spent={0} />);
  fireEvent.click(screen.getByLabelText("Start focus"));
  expect(get().timer?.task).toEqual(i.id);
});

import { applyRules, Rule } from "../src/Rules";
import { money } from "../src/Ledger";
import { Capture } from "../src/Capture";
import { waitFor } from "@testing-library/react";
it("runs only enabled and matching rules in order", () => {
  const task = make("Task", "", "Write code");
  const rule: Rule = {
    match: "CODE",
    field: "title",
    action: "priority",
    value: "High",
    enabled: true,
    id: "r",
  };
  expect(
    applyRules(task, [rule, { ...rule, value: "Low", enabled: false }])
      .priority,
  ).toBe("High");
  expect(
    applyRules({ ...task, archived: true }, [rule]).priority,
  ).toBeUndefined();
  expect(
    applyRules({ ...task, done: "2026-01-01" }, [rule]).priority,
  ).toBeUndefined();
});
it("keeps expense signs separate from income", () => {
  const expense = { ...make("Transaction"), type: "Expense", value: 4 };
  expect(money(expense)).toBe(-4);
  expect(money({ ...expense, type: "Income" })).toBe(4);
});
it("rejects malformed nested note nodes", () => {
  expect(() =>
    decode(
      JSON.stringify([
        {
          ...make("Note", "", "Bad"),
          rich: JSON.stringify({
            type: "doc",
            content: [{ type: "text", text: [1] }],
          }),
        },
      ]),
      false,
    ),
  ).toThrow();
});
it("round trips weekly BYDAY and COUNT in calendar interchange", () => {
  const r = {
    ...weekly,
    zone: "UTC",
    day: "2026-03-02",
    days: "13",
    skip: "",
    count: 3,
    at: "09:00",
  };
  const decoded = decode(encode("ICS", [r]), true)[0];
  expect(decoded.days).toBe("13");
  expect(occurrence(decoded, "2026-03-04", "UTC")).toBe("2026-03-04");
  expect(occurrence(decoded, "2026-03-09", "UTC")).toBe("2026-03-09");
  expect(occurrence(decoded, "2026-03-11", "UTC")).toBe("");
});
it("saves quick notes without opening the full editor", async () => {
  render(<Capture />);
  fireEvent.click(screen.getByText("Note"));
  fireEvent.change(screen.getByLabelText("Quick entry"), {
    target: { value: "Today’s insight" },
  });
  fireEvent.click(screen.getByText("Save note"));
  await waitFor(() => expect(get().items[0]?.body).toBe("Today’s insight"));
});
it("can create, restore and edit a genuinely empty day", () => {
  const i = make("Tracker");
  const day = "2026-03-11";
  expect(recordReadings(i, day, []).logs?.[day]).toBeUndefined();
  expect(
    recordReadings(i, day, [{ time: "06:00", value: "0" }]).logs?.[day],
  ).toBe("0");
});
