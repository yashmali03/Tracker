import { create } from "zustand";
import {
  active,
  date,
  defaults,
  Item,
  make,
  next,
  now,
  Pref,
  Session,
  uid,
} from "./model";
type Bridge = {
  postMessage: (v: unknown) => void;
  addEventListener: (name: string, fn: (e: MessageEvent) => void) => void;
};
const android = (window as any).ArkNative as
  { send: (msg: string) => void } | undefined;
export const mobile = !!android;
if (mobile) document.documentElement.dataset.mobile = "true";
const bridge: Bridge | undefined = android
  ? {
      postMessage: (msg) => android.send(JSON.stringify(msg)),
      addEventListener: (_, fn) => {
        (window as any).arkReceive = (data: unknown) =>
          fn({ data } as MessageEvent);
      },
    }
  : (window as unknown as { chrome?: { webview?: Bridge } }).chrome?.webview;
export const desktop = !!bridge;
let serial = 0;
const pending = new Map<
  number,
  { ok: (v: unknown) => void; fail: (e: Error) => void }
>();
bridge?.addEventListener("message", ({ data: { id, value, error } }) => {
  if (id === -4) {
    window.dispatchEvent(new CustomEvent("ark-sync", { detail: value }));
    return;
  }
  if (id === -5) {
    if (get().locked) return;
    if (document.querySelector("[role=alertdialog]")) {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
      return;
    }
    const close = document.querySelector<HTMLButtonElement>(
      '[role=dialog] [aria-label="Close"]',
    );
    if (close) {
      close.click();
      return;
    }
    if (get().modal && !get().editing) set({ modal: "" });
    else if (!get().editing && get().page !== "Command Center")
      go("Command Center");
    else if (!get().editing) call("minimize");
    return;
  }
  if (id === -3) {
    window.dispatchEvent(new Event("ark-quit"));
    return;
  }
  if (id === -2) {
    set({ locked: true });
    return;
  }
  if (id === -1) {
    if (get().locked || document.querySelector("[role=alertdialog]")) return;
    if (!get().editing && !get().modal) set({ modal: "capture" });
    return;
  }
  const f = pending.get(id);
  pending.delete(id);
  if (error) f?.fail(Error(error));
  else f?.ok(value);
});
export async function call<T>(op: string, data?: unknown): Promise<T> {
  if (bridge)
    return new Promise((ok, fail) => {
      const id = ++serial;
      pending.set(id, { ok: (v) => ok(v as T), fail });
      bridge.postMessage({ op, data, id });
    });
  if (!import.meta.env.DEV)
    throw Error("Open ARK OS from its desktop executable.");
  const rows = JSON.parse(localStorage.getItem("ark-dev") || "{}");
  if (op === "all")
    return Object.values(rows).map((v) => JSON.stringify(v)) as T;
  if (op === "history")
    return JSON.parse(localStorage.getItem("rev" + data) || "[]");
  if (op === "save") {
    for (const i of data as Item[]) {
      const key = "rev" + i.id;
      if (rows[i.id] && i.id !== "prefs" && i.id !== "timer")
        localStorage.setItem(
          key,
          JSON.stringify(
            [
              JSON.stringify(rows[i.id]),
              ...JSON.parse(localStorage.getItem(key) || "[]"),
            ].slice(0, 10),
          ),
        );
      if (String(i.kind) === "delete") delete rows[i.id];
      else rows[i.id] = i;
    }
    localStorage.setItem("ark-dev", JSON.stringify(rows));
    return true as T;
  }
  throw Error("Desktop feature");
}
type State = {
  locked: boolean;
  items: Item[];
  p: Pref;
  timer?: Session;
  ready: boolean;
  error: string;
  busy: number;
  budgetContext?: { book: string; unit: string };
  page: string;
  day: string;
  editing?: Item;
  modal: string;
  today: string;
  notice: string;
};
export const useApp = create<State>(() => ({
  locked: desktop,
  items: [],
  p: defaults,
  ready: false,
  error: "",
  busy: 0,
  page: "Command Center",
  day: date(),
  today: date(),
  modal: "",
  notice: "",
}));
export const set = useApp.setState,
  get = useApp.getState;
export const fail = (e: unknown) => set({ error: String(e) });
export async function init() {
  try {
    const rows = (await call<string[]>("all")).map((s) => JSON.parse(s));
    set({
      items: rows.filter((x) => !["Settings", "Timer"].includes(x.kind)),
      p: { ...defaults, ...rows.find((x) => x.id === "prefs")?.value },
      timer: rows.find((x) => x.id === "timer")?.value,
      ready: true,
      ...(rows.find((x) => x.id === "prefs")?.value?.briefHome
        ? { page: "Daily brief" }
        : {}),
    });
  } catch (e) {
    fail(e);
  }
}
let message = 0;
export function notify(notice: string) {
  set({ notice });
  clearTimeout(message);
  message = window.setTimeout(() => set({ notice: "" }), 3000);
}
export const go = (page: string, day = date()) =>
  set({ page, day, modal: "", editing: undefined, budgetContext: undefined });
let opening = 0;
export function edit(editing: Item) {
  const token = ++opening;
  if (
    get().items.some((i) => i.id === editing.id) &&
    get().p.lastRecord !== editing.id
  )
    void prefs({ lastRecord: editing.id });
  const before = get();
  if (
    desktop &&
    ["Note", "Journal", "Review"].includes(editing.kind) &&
    editing.rich === undefined &&
    before.items.some((i) => i.id === editing.id)
  ) {
    call<string[]>("document", editing.id)
      .then(([data]) => {
        if (token !== opening || get().page !== before.page || get().locked)
          return;
        const doc = data ? JSON.parse(data) : {};
        set({
          editing: {
            ...editing,
            rich: doc.rich || undefined,
            markdown: doc.markdown || undefined,
          },
          modal: "",
        });
      })
      .catch(fail);
  } else set({ editing, modal: "" });
}
export function add(kind: Item["kind"], day = "") {
  const i = make(kind, day);
  if (["Task", "Project"].includes(kind)) i.priority = get().p.priority;
  if (
    ["Event", "Habit", "Journal", "Tracker", "Time", "Review"].includes(kind) &&
    !day
  )
    i.day = date();
  if (kind === "Transaction") {
    i.day = date();
    i.type = "Expense";
    i.unit = "INR";
  }
  if (kind === "Event") {
    i.at = "09:00";
    i.minutes = 60;
    i.zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  }
  if (kind === "Review")
    i.body = "Wins\n\nChallenges\n\nLessons\n\nNext priorities\n";
  edit(i);
}
type Change =
  | Item
  | { kind: "delete"; id: string }
  | {
      id: string;
      kind: "Settings" | "Timer";
      title: string;
      value?: Pref | Session;
    };
export async function write(...rows: Change[]) {
  const updated = now();
  const batch = rows.map((r) => ({ ...r, updated }));
  const ids = new Set(rows.map((r) => r.id));
  set((s) => ({ busy: s.busy + 1 }));
  try {
    await call("save", batch);
    if (rows.some((r) => r.kind !== "Settings" && r.kind !== "Timer"))
      set((s) => ({
        items: [
          ...(batch.filter(
            (r) => !["Settings", "Timer", "delete"].includes(r.kind),
          ) as Item[]),
          ...s.items.filter((i) => !ids.has(i.id)),
        ],
      }));
    return true;
  } catch (e) {
    fail(e);
    return false;
  } finally {
    set((s) => ({ busy: s.busy - 1 }));
  }
}
export function prefs(p: Partial<Pref>) {
  const value = { ...get().p, ...p };
  set({ p: value });
  return write({ id: "prefs", kind: "Settings", title: "Preferences", value });
}
export function timer(value?: Session, ...rows: Item[]) {
  set({ timer: value });
  return write({ id: "timer", kind: "Timer", title: "Timer", value }, ...rows);
}
const saving = new Set<string>();
export async function complete(i: Item) {
  if (saving.has(i.id)) return;
  const { items, p } = get();
  if (!i.done && items.some((x) => active(x) && x.parent === i.id && !x.done))
    return notify("Finish the subtasks first.");
  if (!i.done && items.some((x) => x.id === i.dependency && !x.done))
    return notify("Complete the dependency first.");
  const done = i.done ? "" : now();
  const rows = [{ ...i, done }];
  const day = next(i);
  if (
    i.kind === "Task" &&
    done &&
    day &&
    !p.noRepeat &&
    (!i.until || day <= i.until) &&
    !items.some(
      (r) =>
        active(r) && r.day === day && r.title === i.title && r.kind === i.kind,
    )
  )
    rows.push({
      ...i,
      id: uid(),
      day,
      scheduled: "",
      remind: "",
      dismissed: "",
      check: i.check?.replace(/^\[x\] /gm, ""),
      done: "",
      created: now(),
    });
  saving.add(i.id);
  await write(...rows);
  saving.delete(i.id);
}
