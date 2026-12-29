import { SyncRuntime } from "./Sync";
import { mobile } from "./store";
import { Reminders } from "./Reminders";
import React, { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { format, parseISO } from "date-fns";
import {
  PanelsTopLeft,
  LayoutGrid,
  BriefcaseBusiness,
  WalletCards,
  CalendarDays,
  Sun,
  SquareCheckBig,
  Notebook,
  FolderKanban,
  Target,
  Repeat2,
  Scan,
  Timer,
  BookOpen,
  LibraryBig,
  Activity,
  ChartColumn,
  ClipboardCheck,
  Archive,
  Settings,
  PanelLeft,
  Plus,
  Search,
  SlidersHorizontal,
  Pin,
  HardDrive,
  PanelRight,
  Command,
  Layers,
  Bell,
} from "lucide-react";
import "@fontsource-variable/manrope/index.css";
import "./style.css";
import "./mint.css";
import "./polish.css";
import "./pin.css";
import "./layout.css";
import "@fontsource-variable/doto/index.css";
import "./mono.css";
import "./mobile.css";
import "./finish.css";
import "./spacing.css";
import "./motion";
import { Access, lock } from "./Startup";
import { LockKeyhole } from "lucide-react";
import { SearchHit } from "./SearchHit";
import { Capture } from "./Capture";
import { WindowButton, Desktop } from "./Desktop";
import {
  call,
  desktop,
  edit,
  get,
  go,
  init,
  prefs,
  set,
  useApp,
  add,
  fail,
  notify,
} from "./store";
import { active, date, Item, kinds, Kind } from "./model";
import Dashboard, { Customize } from "./Dashboard";
import { Icon, Modal } from "./ui";
const BusinessEditor = lazy(() => import("./BusinessEditor"));
const Editor = lazy(() => import("./Editor"));
const Workspace = lazy(() => import("./Workspace"));
const Focus = lazy(() => import("./Focus"));
const Daily = lazy(() => import("./Daily"));
const nav = {
  "Command Center": PanelsTopLeft,
  "Daily brief": Sun,
  Calendar: CalendarDays,
  Today: Sun,
  Tasks: SquareCheckBig,
  Notes: Notebook,
  Projects: FolderKanban,
  Goals: Target,
  Habits: Repeat2,
  Focus: Scan,
  "Time Tracker": Timer,
  Journal: BookOpen,
  "Knowledge Vault": LibraryBig,
  "Life Tracker": Activity,
  "CEO Office": BriefcaseBusiness,
  Budget: WalletCards,
  Analytics: ChartColumn,
  "Review Center": ClipboardCheck,
  Archive,
  Settings,
};
const pages = Object.keys(nav);
const modules = [
  ["Home", ["Command Center", "Daily brief", "Analytics", "Review Center"]],
  ["Plan", ["Today", "Calendar", "Tasks", "Projects", "Goals"]],
  ["Focus", ["Focus", "Time Tracker"]],
  ["Business", ["CEO Office", "Budget"]],
  ["Life", ["Life Tracker", "Habits", "Journal"]],
  ["Vault", ["Notes", "Knowledge Vault", "Archive"]],
] as const;
const shortcuts = [
  "Command Center",
  "Tasks",
  "Focus",
  "CEO Office",
  "Budget",
  "Life Tracker",
  "Notes",
];
export const types: Record<string, Kind> = {
  Calendar: "Event",
  Today: "Task",
  Tasks: "Task",
  Notes: "Note",
  Projects: "Project",
  Goals: "Goal",
  Habits: "Habit",
  "Time Tracker": "Time",
  Journal: "Journal",
  "Knowledge Vault": "Note",
  "Life Tracker": "Tracker",
  "Review Center": "Review",
};
function Palette() {
  const { items, p, modal } = useApp(),
    [q, query] = useState(""),
    [filter, change] = useState(""),
    [files, include] = useState(false),
    [ids, match] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    match([]);
    const timeout = setTimeout(
      () => {
        if (q && desktop)
          call<string[]>(files ? "fileSearch" : "search", q)
            .then((a) => {
              if (live) match(a);
            })
            .catch(fail);
      },
      files ? 300 : 0,
    );
    return () => {
      clearTimeout(timeout);
      live = false;
    };
  }, [q, files]);
  const lower = q.trim().toLowerCase();
  const commands: [string, () => void][] = [
    ...kinds.map((k) => ["Create " + k, () => add(k)] as [string, () => void]),
    ...pages.map((k) => ["Open " + k, () => go(k)] as [string, () => void]),
    [
      "Toggle theme",
      () => {
        prefs({ theme: p.theme === "Dark" ? "Light" : "Dark" });
        set({ modal: "" });
      },
    ],
    ["Start focus", () => go("Focus")],
  ];
  const matchIds = new Set(ids);
  const matches = items
    .filter(
      (i) =>
        active(i) &&
        (!filter || filter === i.kind) &&
        (matchIds.has(i.id) ||
          (!files &&
            [i.title, i.tags, i.body, i.category].some((t) =>
              t?.toLowerCase().includes(lower),
            ))),
    )
    .slice(0, q || filter ? 80 : 5);
  function open(i: Item) {
    if (q)
      prefs({ recent: [...new Set([q, ...(p.recent || [])])].slice(0, 5) });
    edit(i);
  }
  return (
    <Modal
      title={
        modal === "modules"
          ? "All modules"
          : modal === "capture"
            ? "Quick capture"
            : "Search & commands"
      }
      close={() => set({ modal: "" })}
    >
      {modal === "modules" ? (
        <div className="moduleList">
          {mobile && (
            <div className="captureGrid phoneTools">
              <button onClick={() => go("Settings")}>
                <Settings />
                Settings
              </button>
              <button onClick={() => set({ modal: "layout" })}>
                <SlidersHorizontal />
                Customize
              </button>
            </div>
          )}
          {modules.map(([title, names]) => (
            <section key={title}>
              <h3>{title}</h3>
              <div className="captureGrid">
                {names.map((name) => {
                  const I = nav[name];
                  return (
                    <button key={name} onClick={() => go(name)}>
                      <I />
                      {name}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          {!mobile && (
            <button className="plain" onClick={() => go("Settings")}>
              <Settings /> Settings
            </button>
          )}
        </div>
      ) : modal === "capture" ? (
        <Capture />
      ) : (
        <div
          onKeyDown={(e) => {
            const a = Array.from(
              e.currentTarget.querySelectorAll<HTMLElement>(".result"),
            );
            const j = a.indexOf(document.activeElement as HTMLElement);
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              a[
                (j + (e.key === "ArrowDown" ? 1 : -1) + a.length) % a.length
              ]?.focus();
            }
            if (e.key === "Enter" && e.target instanceof HTMLInputElement)
              a[0]?.click();
          }}
        >
          <div className="actions">
            <input
              className="grow"
              aria-label="Search"
              autoFocus
              placeholder="Search your workspace or type a command…"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
            <select
              aria-label="Filter"
              value={filter}
              onChange={(e) => change(e.target.value)}
            >
              <option value="">All</option>
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            {q && (
              <Icon
                label="Save search"
                onClick={() => {
                  prefs({ saved: [...new Set([q, ...(p.saved || [])])] });
                  notify("Search saved");
                }}
              >
                <Pin />
              </Icon>
            )}
          </div>
          {desktop && !mobile && (
            <label className="inline">
              <input
                type="checkbox"
                checked={files}
                onChange={(e) => include(e.target.checked)}
              />
              Search file names and TXT, MD, CSV contents up to 1 MiB · 3+
              characters
            </label>
          )}
          {!q && (
            <div className="actions">
              {[...new Set([...(p.saved || []), ...(p.recent || [])])].map(
                (x) => (
                  <button key={x} onClick={() => query(x)}>
                    {x}
                  </button>
                ),
              )}
            </div>
          )}
          <div className="results">
            {matches.map((i) => (
              <button className="result" key={i.id} onClick={() => open(i)}>
                <small>{i.kind}</small>
                <SearchHit item={i} q={q} />
              </button>
            ))}
            {!files &&
              !filter &&
              commands
                .filter(([s]) => s.toLowerCase().includes(lower))
                .map(([s, f]) => (
                  <button className="result" key={s} onClick={f}>
                    <Command />
                    {s}
                  </button>
                ))}
            {!matches.length && <p>No matching records</p>}
          </div>
        </div>
      )}
    </Modal>
  );
}
function Shell() {
  const { page, p, busy, day, timer, items } = useApp();
  const [small, resize] = useState(innerWidth < 1000);
  useEffect(() => {
    const fn = () => resize(innerWidth < 1000);
    window.addEventListener("resize", fn);
    return () => window.removeEventListener("resize", fn);
  }, []);
  const compact = (p.rail ?? true) || small,
    dash = page === pages[0];
  function link(name: string) {
    const I = nav[name as keyof typeof nav],
      pinned = p.pins.includes(name);
    return (
      <div key={name} className={"nav " + (name === page ? "chosen" : "")}>
        <button
          title={name}
          aria-label={name}
          aria-current={page === name ? "page" : undefined}
          onClick={() => go(name)}
        >
          <I />
          <span>{name}</span>
        </button>
        {!compact && (
          <Icon
            label={(pinned ? "Unpin " : "Pin ") + name}
            onClick={() =>
              prefs({
                pins: pinned
                  ? p.pins.filter((x) => x !== name)
                  : [...p.pins, name],
              })
            }
          >
            <Pin />
          </Icon>
        )}
      </div>
    );
  }
  return (
    <div className={"shell " + (compact ? "compact" : "")}>
      <aside>
        <button
          className="brand"
          title="All modules"
          aria-label="All modules"
          onClick={() => set({ modal: "modules" })}
        >
          <svg viewBox="0 0 40 36" width="36" height="34" aria-hidden>
            <path d="M1 33 19 2h4l17 31h-8L21 12 9 33Z" fill="var(--accent)" />
            <path d="m14 33 7-13 7 13Z" fill="var(--accent)" />
          </svg>
          <span>
            ARK <b>OS</b>
          </span>
        </button>
        <nav aria-label="Modules">
          {compact ? (
            <>
              <div>
                {Array.from(new Set([...p.pins, ...shortcuts, page]))
                  .filter((name) => name in nav && name !== "Settings")
                  .map(link)}
              </div>
              <div className="nav">
                <button
                  title="More modules"
                  aria-label="More modules"
                  onClick={() => set({ modal: "modules" })}
                >
                  <LayoutGrid />
                  <span>More modules</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {p.pins.length > 0 && (
                <div>
                  <h4>Pinned</h4>
                  {p.pins.map(link)}
                </div>
              )}
              {modules.map(([title, names]) => (
                <div key={title}>
                  <h4>{title}</h4>
                  {names.filter((name) => !p.pins.includes(name)).map(link)}
                </div>
              ))}
            </>
          )}
        </nav>
        {(compact || !p.pins.includes("Settings")) && link("Settings")}
        <div
          className="local"
          title={desktop ? "Local SQLite" : "Browser development storage"}
        >
          <HardDrive />
          <span>
            {busy ? "Saving…" : desktop ? "Local storage" : "Local preview"}
          </span>
          <i />
        </div>
      </aside>
      {mobile && (
        <div className="phoneNav">
          {["Command Center", "Tasks", "Capture", "Budget", "All modules"].map(
            (name, index) => {
              const I = [
                PanelsTopLeft,
                SquareCheckBig,
                Plus,
                WalletCards,
                LayoutGrid,
              ][index];
              return (
                <button
                  key={name}
                  aria-pressed={page === name}
                  onClick={() =>
                    index === 2 || index === 4
                      ? set({ modal: index === 2 ? "capture" : "modules" })
                      : go(name)
                  }
                >
                  <I />
                  {["Home", "Plan", "Add", "Money", "More"][index]}
                </button>
              );
            },
          )}
        </div>
      )}
      <div className="body">
        <div className="top">
          {!mobile && !small && (
            <Icon
              label="Toggle navigation"
              onClick={() => prefs({ rail: !compact })}
            >
              <PanelLeft />
            </Icon>
          )}
          {mobile ? (
            <>
              <button
                className="phoneBrand"
                aria-label="ARK OS home"
                onClick={() => go("Command Center")}
              >
                ARK OS
                <i />
              </button>
              <Icon label="Open calendar" onClick={() => go("Calendar")}>
                <CalendarDays />
              </Icon>
            </>
          ) : (
            <button className="datehead" onClick={() => go("Calendar")}>
              <CalendarDays />
              <span>
                {format(new Date(), "EEEE, d MMM")}
                <small>
                  {busy
                    ? "Saving…"
                    : desktop
                      ? "Local workspace"
                      : "Local preview"}
                </small>
              </span>
            </button>
          )}
          <button
            aria-label="Search"
            className="search"
            onClick={() => set({ modal: "search" })}
          >
            <Search />
            <span>Search ARK</span>
            <kbd>Ctrl K</kbd>
          </button>
          {desktop && (
            <Icon label="Lock workspace" onClick={lock}>
              <LockKeyhole />
            </Icon>
          )}
          <WindowButton />
          {timer && (!mobile || !dash) && (
            <Icon label="Focus mode" onClick={() => go("Focus")}>
              <Scan className="gold" />
            </Icon>
          )}
          <Icon label="Reminders" onClick={() => go("Reminders")}>
            <Bell />
          </Icon>
          <button
            className="identity"
            aria-label="Workspace settings"
            onClick={() => go("Settings")}
          >
            <b>{(p.name || "Personal").slice(0, 1).toUpperCase()}</b>
            <span>
              {p.name || "Personal"}
              <small>ARK OS</small>
            </span>
          </button>
        </div>
        <main key={page} aria-label={page}>
          <div className="content">
            {(!mobile || !dash) && (
              <div className="heading line">
                <div>
                  <h1>{page}</h1>
                </div>
                <div className="actions">
                  {dash ? (
                    <>
                      <button onClick={() => go("Daily brief")}>
                        <Sun />
                        Daily brief
                      </button>
                      <button onClick={() => set({ modal: "layout" })}>
                        <SlidersHorizontal />
                        Customize
                      </button>
                      <button
                        className="primary"
                        onClick={() => set({ modal: "capture" })}
                      >
                        <Plus />
                        Quick capture
                      </button>
                    </>
                  ) : types[page] || page === "Reminders" ? (
                    <button
                      className="primary"
                      onClick={() =>
                        add(
                          types[page] || "Reminder",
                          ["Today", "Calendar"].includes(page) ? day : "",
                        )
                      }
                    >
                      <Plus />
                      New {(types[page] || "Reminder").toLowerCase()}
                    </button>
                  ) : null}
                </div>
              </div>
            )}
            {dash ? (
              <Dashboard />
            ) : page === "Daily brief" ? (
              <Daily />
            ) : (
              <Workspace />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
import { Feedback } from "./Feedback";
function App() {
  const { p, page, modal, editing, ready, error } = useApp();
  useEffect(() => {
    init();
    const interval = setInterval(() => {
      if (get().today !== date()) set({ today: date() });
      const limit = get().p.autoLock;
      if (desktop && !mobile && limit && !get().locked)
        call<number>("idle")
          .then((seconds) => {
            if (seconds >= limit * 60 && !get().locked) return lock();
          })
          .catch(fail);
    }, 30000);
    function keys(e: KeyboardEvent) {
      if (get().locked || document.querySelector("[role=alertdialog]")) return;
      if (!e.ctrlKey || get().editing || get().modal) return;
      if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        set({ modal: "search" });
      }
      if (e.code === "Space" || (e.shiftKey && e.code === get().p.capture)) {
        e.preventDefault();
        set({ modal: "capture" });
      }
    }
    window.addEventListener("keydown", keys);
    return () => {
      clearInterval(interval);
      window.removeEventListener("keydown", keys);
    };
  }, []);
  useEffect(() => {
    const r = document.documentElement;
    r.dataset.theme = p.theme;
    r.style.fontSize = p.scale + "%";
    r.style.setProperty("--accent", "#e32929");
    r.dataset.zoom = p.scale >= 150 ? "large" : "normal";
    r.className = (p.dense ? "dense " : "") + (p.still ? "still" : "");
  }, [p]);
  return (
    <Suspense fallback={<p className="loading">Opening workspace…</p>}>
      {ready ? (
        page === "Focus" ? (
          <Focus />
        ) : (
          <Shell />
        )
      ) : (
        <p className="loading">Opening local database…</p>
      )}
      {!mobile && <Desktop />}
      <SyncRuntime />
      <Reminders />
      {editing &&
        (["Executive", "Budget"].includes(editing.kind) ? (
          <BusinessEditor key={editing.id} initial={editing} />
        ) : (
          <Editor key={editing.id} initial={editing} />
        ))}
      {modal === "layout" ? <Customize /> : modal && <Palette />}
      {error && (
        <Modal title="ARK OS needs attention" close={() => set({ error: "" })}>
          <p role="alert">{error}</p>
          <button onClick={() => location.reload()}>Reload saved data</button>
        </Modal>
      )}
    </Suspense>
  );
}
createRoot(document.getElementById("root")!).render(
  <Access>
    <App />
    <Feedback />
  </Access>,
);
