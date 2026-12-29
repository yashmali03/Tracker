// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { render, fireEvent, screen, cleanup } from "@testing-library/react";
import {
  entry,
  make,
  plus,
  next,
  occurs,
  available,
  percent,
  elapsed,
  streak,
  defaults,
  date,
} from "../src/model";
import { get, init, complete, write, set, prefs } from "../src/store";
import { encode, decode } from "../src/transfer";
import { Month, Tabs } from "../src/ui";
beforeEach(() => {
  cleanup();
  localStorage.clear();
  set({ items: [], p: defaults });
});
describe("calendar", () => {
  it("preserves month anchors and clips short months", () => {
    const i = { ...make("Event", "2024-01-31"), repeat: "Monthly" };
    expect(next(i)).toBe("2024-02-29");
    expect(occurs(i, "2024-03-31")).toBe(true);
    expect(occurs(i, "2024-03-29")).toBe(false);
    expect(occurs({ ...i, until: "2024-04-15" }, "2024-04-30")).toBe(false);
  });
  it("handles multiple days through the new year", () => {
    const i = {
      ...make("Event", "2025-12-31"),
      repeat: "Weekly",
      end: "2026-01-02",
    };
    expect(occurs(i, "2026-01-09")).toBe(true);
    expect(occurs(i, "2026-01-10")).toBe(false);
  });
  it("keeps local dates across DST boundaries", () => {
    expect(plus("2025-03-09")).toBe("2025-03-10");
    expect(plus("2025-11-02")).toBe("2025-11-03");
  });
  it("counts overlaps once and returns gaps", () => {
    const i = { ...make("Event"), at: "09:00", minutes: 90 };
    expect(available([i, { ...i, at: "10:00" }], 9, 17)).toEqual({
      busy: 150,
      conflicts: 1,
      gaps: ["11:30–17:00"],
    });
  });
  it("round trips a weekly ICS event", () => {
    const i = {
      ...make("Event", "2026-12-31", "Call, Bob"),
      at: "17:30",
      minutes: 45,
      repeat: "Weekly",
      interval: 2,
    };
    expect(decode(encode("ICS", [i]), true)[0]).toMatchObject({
      day: i.day,
      at: i.at,
      title: i.title,
      minutes: 45,
      repeat: "Weekly",
      interval: 2,
    });
  });
  it("changes months and selects dates with accessible controls", () => {
    let chosen = "";
    render(
      <Month mini items={[]} value="2025-12-01" select={(s) => (chosen = s)} />,
    );
    fireEvent.click(screen.getByLabelText("Next month"));
    fireEvent.click(screen.getByLabelText("2026-01-13"));
    expect(chosen).toBe("2026-01-13");
  });
});
describe("workflows", () => {
  it("parses capture dates", () =>
    expect(entry("Review plan tomorrow", "2025-12-31")).toEqual({
      title: "Review plan",
      day: "2026-01-01",
    }));
  it("persists edits, links and preferences", async () => {
    const p = make("Project", "", "Office"),
      t = { ...make("Task", "", "Plan"), project: p.id };
    await write(p, t);
    await write({ ...t, title: "Budget" });
    await prefs({ theme: "Light" });
    set({ items: [], p: defaults });
    await init();
    expect(get().items.find((x) => x.id === t.id)).toMatchObject({
      title: "Budget",
      project: p.id,
    });
    expect(get().p.theme).toBe("Light");
  });
  it("creates only one recurrence for concurrent completions", async () => {
    const i = { ...make("Task", "2025-12-31", "Report"), repeat: "Daily" };
    await write(i);
    await Promise.all([complete(i), complete(i)]);
    expect(
      get()
        .items.filter((i) => !i.done)
        .map((x) => x.day),
    ).toEqual(["2026-01-01"]);
  });
  it("skips rest days", () => {
    expect(
      streak(
        {
          ...make("Habit", "2026-01-02"),
          days: "15",
          logs: { "2026-01-02": "1", "2026-01-05": "1" },
        },
        "2026-01-05",
      ),
    ).toEqual({ current: 2, longest: 2, rate: "100%" });
  });
  it("uses elapsed wall time, respects paused and capped sessions", () => {
    const s = {
      title: "a",
      mode: "Focus",
      start: 1000,
      duration: 60000,
      elapsed: 5000,
      notes: "",
      interruptions: 0,
    };
    expect(elapsed(s, 4000)).toBe(8000);
    expect(elapsed({ ...s, start: 0 }, 4000)).toBe(5000);
    expect(elapsed(s, 90000)).toBe(60000);
  });
  it("handles missing denominators", () => {
    expect(percent(0, 0)).toBe("—");
    expect(percent(2, 3)).toBe("67%");
  });
  it("rejects bad records and preserves valid JSON", () => {
    const i = make("Note", "", "Title");
    expect(decode(encode("JSON", [i]), false)).toEqual([i]);
    expect(() => decode("[{}]", false)).toThrow();
    expect(() => decode(JSON.stringify([i, i]), false)).toThrow();
  });
});
