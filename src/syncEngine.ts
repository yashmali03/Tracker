import { Item } from "./model";
export type Change = { row: Item; base?: Item };
export type Response = { rows: Item[]; conflicts: string[] };
function stable(value: unknown): string {
  if (value === undefined) return "undefined";
  if (Array.isArray(value)) return JSON.stringify(value);
  if (value && typeof value === "object")
    return JSON.stringify(
      Object.entries(value)
        .filter(([k, v]) => k !== "updated" && v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, stable(v)]),
    );
  return JSON.stringify(value);
}
export const equal = (a: unknown, b: unknown) => stable(a) === stable(b);
const byId = (rows: Item[]) => new Map(rows.map((i) => [i.id, i]));
export function outgoing(local: Item[], base: Item[]): Change[] {
  const before = byId(base);
  return local
    .filter((i) => !equal(before.get(i.id), i))
    .map((row) => ({ row, base: before.get(row.id) }));
}
export function reconcile(desktop: Item[], changes: Change[]) {
  const db = byId(desktop),
    updates: Item[] = [],
    conflicts: string[] = [];
  for (const { row, base } of changes) {
    const old = db.get(row.id);
    if (equal(old, row)) continue;
    if (
      ["__proto__", "constructor", "prototype", "prefs", "timer"].includes(
        row.id,
      )
    )
      throw Error("Reserved identifier");
    if (
      (base && (base.id !== row.id || base.kind !== row.kind)) ||
      (old && old.kind !== row.kind)
    )
      throw Error("Record identity mismatch");
    if (equal(old, base)) {
      updates.push(row);
      continue;
    }
    if (
      !base ||
      !old ||
      [
        "Transaction",
        "Budget",
        "Executive",
        "Journal",
        "Note",
        "Review",
      ].includes(row.kind) ||
      old.trashed ||
      row.trashed
    ) {
      conflicts.push(row.id);
      continue;
    }
    const next = { ...old } as Record<string, unknown>;
    let conflict = false;
    for (const key of new Set([...Object.keys(row), ...Object.keys(base)])) {
      if (key === "updated" || key === "__proto__" || key === "constructor")
        continue;
      const k = key as keyof Item;
      if (equal(row[k], base[k])) continue;
      if (!equal(old[k], base[k]) && !equal(old[k], row[k])) {
        conflict = true;
        break;
      }
      if (row[k] === undefined) delete next[k];
      else next[k] = row[k];
    }
    if (conflict) conflicts.push(row.id);
    else if (!equal(old, next)) updates.push(next as Item);
  }
  return { updates, conflicts };
}
export function incoming(local: Item[], base: Item[], response: Response) {
  const conflicts = new Set(response.conflicts),
    remote = byId(response.rows),
    prior = byId(base),
    here = byId(local);
  const rows: (Item | { kind: "delete"; id: string })[] = [],
    next: Item[] = [];
  for (const id of new Set([
    ...remote.keys(),
    ...prior.keys(),
    ...here.keys(),
  ])) {
    const pc = remote.get(id),
      phone = here.get(id),
      old = prior.get(id);
    if (conflicts.has(id)) {
      if (old) next.push(old);
      continue;
    }
    if (pc) {
      next.push(pc);
      if (!equal(pc, phone)) rows.push(pc);
    } else if (old && phone && equal(old, phone))
      rows.push({ kind: "delete", id });
  }
  return { rows, base: next };
}
