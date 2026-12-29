// @vitest-environment jsdom
import { it, expect } from "vitest";
import { make, Item } from "../src/model";
import { outgoing, reconcile, incoming, equal } from "../src/syncEngine";
const a = { ...make("Task", "2027-01-01", "Plan"), priority: "Normal" };
it("transfers new records in both directions without duplicating retries", () => {
  const b = make("Task", "", "Local");
  const changes = outgoing([a], []);
  expect(reconcile([b], changes).updates).toEqual([a]);
  expect(reconcile([a, b], changes).updates).toEqual([]);
  expect(incoming([a], [], { rows: [a, b], conflicts: [] })).toEqual({
    rows: [b],
    base: [a, b],
  });
});
it("ignores timestamp-only writes and JSON property order", () => {
  expect(outgoing([{ ...a, updated: "2027-01-02" }], [a])).toHaveLength(0);
  expect(equal({ b: 1, a: 2 }, { a: 2, b: 1 })).toBe(true);
});
it("combines separate fields on a task", () => {
  const pc = { ...a, priority: "High" },
    phone = { ...a, day: "2027-01-02" };
  expect(reconcile([pc], outgoing([phone], [a])).updates).toEqual([
    { ...phone, priority: "High" },
  ]);
});
it("keeps both sides on the same-field conflict and retries it", () => {
  const pc = { ...a, title: "PC" },
    phone = { ...a, title: "Phone" };
  const { conflicts, updates } = reconcile([pc], outgoing([phone], [a]));
  expect(conflicts).toEqual([a.id]);
  expect(updates).toHaveLength(0);
  expect(incoming([phone], [a], { rows: [pc], conflicts })).toEqual({
    rows: [],
    base: [a],
  });
});
it.each([
  "Transaction",
  "Budget",
  "Executive",
  "Note",
  "Journal",
  "Review",
] as const)("requires explicit choice for concurrent %s edits", (kind) => {
  const base: Item = { ...a, kind };
  const result = reconcile(
    [{ ...base, title: "PC" }],
    outgoing([{ ...base, body: "Phone" }], [base]),
  );
  expect(result.conflicts).toEqual([base.id]);
});
it("syncs a desktop deletion only to an unchanged copy", () => {
  expect(incoming([a], [a], { rows: [], conflicts: [] }).rows).toEqual([
    { id: a.id, kind: "delete" },
  ]);
  const phone = { ...a, title: "Local edit" };
  const { conflicts } = reconcile([], outgoing([phone], [a]));
  expect(incoming([phone], [a], { rows: [], conflicts })).toEqual({
    rows: [],
    base: [a],
  });
});
it("does not silently discard a local edit on recycle", () => {
  const pc = { ...a, archived: true, trashed: "2027-01-01" };
  expect(
    reconcile([pc], outgoing([{ ...a, title: "Edited" }], [a])).conflicts,
  ).toEqual([a.id]);
});
it("rejects record type substitution", () => {
  expect(() =>
    reconcile([a], [{ row: { ...a, kind: "Note" }, base: a }]),
  ).toThrow("identity");
});
it("keeps rich note revisions intact across a one-way update", () => {
  const note: Item = {
    ...a,
    kind: "Note",
    rich: '{"type":"doc"}',
    body: "Hello",
  };
  expect(
    reconcile([note], outgoing([{ ...note, body: "World" }], [note])).updates[0]
      .rich,
  ).toBe(note.rich);
});
