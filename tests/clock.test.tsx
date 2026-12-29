// @vitest-environment jsdom
import { it, expect, afterEach } from "vitest";
import { useState } from "react";
import { cleanup, render, fireEvent, screen } from "@testing-library/react";
import { clockLabel } from "../src/clock";
import { entry } from "../src/model";
import { ClockField } from "../src/ClockField";
afterEach(cleanup);
it("round trips every minute through 12-hour capture", () => {
  for (let n = 0; n < 1440; n++) {
    const time =
      String(Math.floor(n / 60)).padStart(2, "0") +
      ":" +
      String(n % 60).padStart(2, "0");
    expect(entry("Review at " + clockLabel(time), "2026-03-04").at).toBe(time);
  }
  expect(clockLabel("00:00")).toBe("12:00 AM");
  expect(clockLabel("12:00")).toBe("12:00 PM");
  expect(clockLabel("24:00")).toBe("12:00 AM");
  expect(entry("Lunch at 2pm").at).toBe("14:00");
  expect(entry("Lunch at 14:00").at).toBe("14:00");
  expect(entry("Lunch at 13:00 PM").at).toBeUndefined();
});
it("changes and clears a dated reminder without shifting its local day", () => {
  function Form() {
    const [v, set] = useState("2027-01-01T00:30");
    return (
      <>
        <ClockField label="Reminder" value={v} change={set} withDate />
        <output>{v}</output>
      </>
    );
  }
  render(<Form />);
  const select = (s: string, value: string) =>
    fireEvent.change(screen.getByLabelText("Reminder " + s), {
      target: { value },
    });
  select("AM or PM", "PM");
  expect(screen.getByRole("status").textContent).toBe("2027-01-01T12:30");
  select("hour", "11");
  select("minute", "59");
  expect(screen.getByRole("status").textContent).toBe("2027-01-01T23:59");
  fireEvent.click(screen.getByLabelText("Clear Reminder"));
  expect(screen.getByRole("status").textContent).toBe("");
});
