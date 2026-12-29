// @vitest-environment jsdom
import { it, expect, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { useState } from "react";
import axe from "axe-core";
import { digits } from "../src/Startup";
import { make, segments, occurs, localZone } from "../src/model";
import { EditorTabs, Section, Steps } from "../src/EditorTabs";
import { encode, decode } from "../src/transfer";
afterEach(cleanup);
it("accepts four ASCII digits including a leading zero", () => {
  expect(digits("a0-1 234")).toBe("0123");
  expect(digits("१२३४")).toBe("");
});
const overnight = {
  ...make("Event", "2027-01-31", "Maintenance"),
  at: "23:30",
  minutes: 90,
  zone: localZone,
};
it("splits midnight without mutating the source", () => {
  expect(segments(overnight, "2027-01-31")[0].minutes).toBe(30);
  expect(segments(overnight, "2027-02-01")[0]).toMatchObject({
    at: "00:00",
    minutes: 60,
  });
  expect(occurs({ ...overnight, minutes: 30 }, "2027-02-01")).toBe(false);
  expect(overnight.minutes).toBe(90);
});
it("shows both parts on a recurring overnight day", () => {
  expect(
    segments({ ...overnight, repeat: "Daily" }, "2027-02-01").map(
      (i) => i.minutes,
    ),
  ).toEqual([60, 30]);
});
const parse = (lines: string[]) =>
  decode(
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "UID:example",
      "DTSTART;VALUE=DATE:20270129",
      ...lines,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n"),
    true,
  );
it("preserves UID, additional dates, alarms and vendor metadata", () => {
  const input = parse([
    "X-ARK-COLOR:Mint",
    "RDATE;VALUE=DATE:20270301",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:Time",
    "TRIGGER:-PT5M",
    "END:VALARM",
  ]);
  expect(occurs(input[0], "2027-03-01")).toBe(true);
  const output = encode("ICS", input);
  for (const text of [
    "UID:example",
    "X-ARK-COLOR:Mint",
    "RDATE",
    "TRIGGER:-PT5M",
  ])
    expect(output).toContain(text);
});
it("uses detached overrides in place of the original occurrence", () => {
  const [master, moved] = parse([
    "RRULE:FREQ=DAILY;COUNT=2",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:example",
    "RECURRENCE-ID;VALUE=DATE:20270130",
    "DTSTART;VALUE=DATE:20270202",
  ]);
  expect(occurs(master, "2027-01-30")).toBe(false);
  expect(occurs(moved, "2027-02-02")).toBe(true);
  expect(encode("ICS", [master, moved])).toContain("RECURRENCE-ID");
});
it("reads last weekday of month with count limit", () => {
  const [row] = parse([
    "RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=2",
  ]);
  expect(occurs(row, "2027-02-26")).toBe(true);
  expect(occurs(row, "2027-02-28")).toBe(false);
  expect(occurs(row, "2027-03-31")).toBe(false);
  expect(encode("ICS", [row])).toContain("BYSETPOS=-1");
});
function Harness() {
  const [section, choose] = useState<Section>("Details");
  const [item, update] = useState(make("Task"));
  return (
    <main>
      <EditorTabs
        section={section}
        choose={choose}
        item={item}
        existing
        count={0}
      />
      {["Details", "Schedule", "Steps", "Links", "History"].map((s) => (
        <div
          key={s}
          id={"panel-" + s}
          role="tabpanel"
          aria-labelledby={"tab-" + s}
          hidden={section !== s}
        >
          {s === "Steps" && (
            <Steps item={item} update={(p) => update({ ...item, ...p })} />
          )}
        </div>
      ))}
    </main>
  );
}
it("navigates tabs, edits steps and checks accessible controls", async () => {
  const { container } = render(<Harness />);
  fireEvent.keyDown(screen.getByRole("tab", { name: "Details" }), {
    key: "ArrowRight",
  });
  expect(document.activeElement?.id).toBe("tab-Schedule");
  fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
  const input = screen.getByLabelText("New step");
  for (const value of ["A", "B"]) {
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key: "Enter" });
  }
  fireEvent.click(screen.getByLabelText("Move up"));
  expect((screen.getByLabelText("Step 1") as HTMLInputElement).value).toBe("B");
  fireEvent.click(screen.getByLabelText("Complete B"));
  expect(screen.getByText("1 of 2 complete")).toBeTruthy();
  const results = await axe.run(container, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
    rules: { "color-contrast": { enabled: false } },
  });
  expect(results.violations.map((v) => v.id)).toEqual([]);
  fireEvent.click(screen.getByLabelText("Remove step 1"));
  expect(screen.queryByLabelText("Complete B")).toBeNull();
});
