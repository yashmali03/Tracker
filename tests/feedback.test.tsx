// @vitest-environment jsdom
import { it, expect, afterEach } from "vitest";
import {
  act,
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { ask, Feedback } from "../src/Feedback";
import { set, notify, get } from "../src/store";
afterEach(() => {
  cleanup();
  set({ locked: false, notice: "" });
});
function open() {
  let response!: Promise<boolean>;
  act(() => {
    response = ask(
      "Delete task?",
      "This cannot be undone.",
      "Delete permanently",
      true,
    );
  });
  return { response };
}
it("focuses Cancel, cancels with Escape and restores focus", async () => {
  render(
    <>
      <button>Delete task</button>
      <Feedback />
    </>,
  );
  const target = screen.getByText("Delete task");
  target.focus();
  const { response } = open();
  expect(
    screen.getByRole("alertdialog").getAttribute("aria-describedby"),
  ).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByText("Cancel"));
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(await response).toBe(false);
  await waitFor(() => expect(document.activeElement).toBe(target));
});
it("requires explicit approval and refuses overlapping requests", async () => {
  render(<Feedback />);
  const { response } = open();
  expect(await ask("Other", "Second", "OK")).toBe(false);
  fireEvent.click(screen.getByText("Delete permanently"));
  expect(await response).toBe(true);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});
it("cancels pending actions when the workspace locks", async () => {
  render(<Feedback />);
  const { response } = open();
  act(() => set({ locked: true }));
  expect(await response).toBe(false);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});
it("displays dismissible app messages and suppresses browser validation bubbles", () => {
  render(
    <>
      <form>
        <input aria-label="Title" required />
      </form>
      <Feedback />
    </>,
  );
  act(() => notify("Saved"));
  expect(screen.getByRole("status").textContent).toContain("Saved");
  fireEvent.click(screen.getByLabelText("Dismiss message"));
  expect(get().notice).toBe("");
  const invalid = new Event("invalid", { cancelable: true });
  fireEvent(screen.getByLabelText("Title"), invalid);
  expect(invalid.defaultPrevented).toBe(true);
  expect(screen.getByRole("status").textContent).toContain("Title");
});
