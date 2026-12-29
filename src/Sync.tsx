import { PairQR, Scanner } from "./Pairing";
import { useState, useEffect } from "react";
import {
  mobile,
  desktop,
  call,
  get,
  set,
  notify,
  write,
  useApp,
} from "./store";
import { Item } from "./model";
import { decode } from "./transfer";
import { Panel } from "./ui";
import { ask } from "./Feedback";
import {
  outgoing,
  reconcile,
  incoming,
  Change,
  Response,
  equal,
} from "./syncEngine";
import { RefreshCw, Smartphone } from "lucide-react";

type Info = {
  host: string;
  device: string;
  active?: boolean;
  background?: boolean;
  syncError?: string;
  addresses?: string[];
  last?: string;
  code?: string;
  error?: string;
};
const records = async (op = "export") =>
  (await call<string[]>(op)).map((x) => JSON.parse(x) as Item);
const free = () =>
  get().ready &&
  !get().locked &&
  !get().editing &&
  !get().busy &&
  !get().modal &&
  !document.body.dataset.dirty &&
  !document.querySelector("[role=alertdialog]");
let running = false,
  problem = "",
  conflicts: { local: Item; remote?: Item }[] = [];
function update() {
  window.dispatchEvent(new Event("link-status"));
}
function validate(rows: Item[]) {
  const json = JSON.stringify(rows);
  if (new TextEncoder().encode(json).length > 11500000)
    throw Error("Workspace too large for this sync preview.");
  decode(json, false);
}
async function receive({ id, changes }: { id: string; changes: Change[] }) {
  try {
    if (!free()) throw Error("Close the editor on your PC and try again.");
    if (!Array.isArray(changes)) throw Error("Invalid change list");
    validate(changes.map((x) => x.row));
    const before = get().items,
      rows = await records();
    if (before !== get().items || !free())
      throw Error("PC busy. Retry shortly.");
    const { updates, conflicts } = reconcile(rows, changes);
    const merged = new Map(rows.map((i) => [i.id, i]));
    updates.forEach((i) => merged.set(i.id, i));
    validate([...merged.values()]);
    if (updates.length && !(await write(...updates)))
      throw Error("Could not save to desktop.");
    if (updates.length) notify("Synced " + updates.length + " phone changes");
    await call("syncReply", {
      id,
      result: { rows: updates.length ? await records() : rows, conflicts },
    });
  } catch (e) {
    if (!get().locked)
      await call("syncReply", { id, result: { error: String(e) } }).catch(
        () => {},
      );
  }
}
async function apply(rows: unknown[], base: Item[]) {
  set((s) => ({ busy: s.busy + 1 }));
  try {
    await call("syncApply", { rows, base });
    const all = await records();
    set({ items: all });
  } finally {
    set((s) => ({ busy: s.busy - 1 }));
  }
}
async function synchronize(manual = false) {
  if (running || !free()) return;
  running = true;
  update();
  try {
    const info = await call<Info>("syncInfo", {});
    if (!info.device) return;
    const before = get().items;
    const [local, base] = await Promise.all([records(), records("syncBase")]);
    if (before !== get().items || !free()) return;
    const response = await call<Response>("syncSend", {
      changes: outgoing(local, base),
    });
    if (before !== get().items || !free())
      throw Error("Changes detected. Sync will retry when idle.");
    validate(response.rows);
    const next = incoming(local, base, response);
    const blocked = new Set(response.conflicts);
    conflicts = local
      .filter((i) => blocked.has(i.id))
      .map((i) => ({
        local: i,
        remote: response.rows.find((r) => r.id === i.id),
      }));
    await apply(next.rows, next.base);
    problem = "";
    if (manual || conflicts.length)
      notify(
        conflicts.length
          ? "Resolve sync conflicts in Settings → Devices"
          : "Sync complete",
      );
  } catch (e) {
    problem = String(e);
  } finally {
    running = false;
    update();
  }
}
async function resolve(i: Item, pc: Item | undefined, usePC: boolean) {
  if (
    running ||
    !(await ask(
      "Resolve " + i.title + "?",
      usePC
        ? "Replace the phone version with the PC version."
        : "Send this phone version on the next sync.",
      "Use " + (usePC ? "PC" : "phone"),
    ))
  )
    return;
  if (running || !free()) return;
  running = true;
  try {
    const current = (await records()).find((x) => x.id === i.id);
    if (!equal(current, i))
      throw Error("Sync again before choosing a version.");
    const base = (await records("syncBase")).filter((x) => x.id !== i.id);
    if (pc) base.push(pc);
    await apply(usePC ? [pc || { kind: "delete", id: i.id }] : [], base);
    conflicts = conflicts.filter((x) => x.local.id !== i.id);
    problem = "";
  } catch (e) {
    problem = String(e);
  } finally {
    running = false;
    update();
  }
  await synchronize(true);
}
export function SyncRuntime() {
  const locked = useApp((s) => s.locked),
    ready = useApp((s) => s.ready);
  useEffect(() => {
    if (!desktop || locked || !ready) return;
    if (mobile) {
      (window as any).arkDraft = () =>
        !!(get().editing || get().busy || get().modal);
      const first = setTimeout(() => synchronize(), 1500),
        timer = setInterval(() => synchronize(), 45000);
      return () => {
        clearTimeout(first);
        clearInterval(timer);
      };
    }
    const handle = (e: Event) => void receive((e as CustomEvent).detail);
    window.addEventListener("ark-sync", handle);
    return () => window.removeEventListener("ark-sync", handle);
  }, [locked, ready]);
  return null;
}
export function SyncPanel() {
  const [scan, scanning] = useState(false),
    [manual, enter] = useState(false);
  const [info, show] = useState<Info>(),
    [address, choose] = useState(""),
    [code, type] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const locked = useApp((s) => s.locked);
  useEffect(() => {
    if (locked) return;
    let live = true;
    const refresh = () =>
      call<Info>("syncInfo", {})
        .then((i) => {
          if (live) {
            show(i);
            choose((x) => x || i.host || i.addresses?.[0] || "");
          }
        })
        .catch((e) => {
          if (live) warn(String(e));
        });
    refresh();
    const h = setInterval(refresh, 4000);
    window.addEventListener("link-status", refresh);
    return () => {
      live = false;
      clearInterval(h);
      window.removeEventListener("link-status", refresh);
    };
  }, [locked]);
  useEffect(() => {
    if (locked) {
      scanning(false);
      type("");
    }
  }, [locked]);
  async function command(
    op: string,
    scanData?: { host: string; code: string },
  ) {
    if (
      op === "syncPair" &&
      mobile &&
      !(await ask(
        "Pair with " + (scanData?.host || address) + "?",
        "Confirm this is your PC. Your planner records and finances will merge with its workspace. Sync will continue in the background.",
        "Pair devices",
      ))
    )
      return;
    if (
      op === "syncRevoke" &&
      !(await ask(
        "Disconnect device?",
        "Local records stay on both devices. Revoke access on the PC too.",
        "Disconnect",
        true,
      ))
    )
      return;
    wait(true);
    warn("");
    try {
      const i = await call<Info>(
        op,
        mobile ? scanData || { host: address, code } : address,
      );
      if (mobile && op === "syncRevoke") await call("syncReset");
      show(i);
      type("");
      problem = "";
      conflicts = [];
      if (mobile && i.device && op !== "syncBackground")
        await synchronize(true);
    } catch (e) {
      warn(String(e));
    } finally {
      wait(false);
    }
  }
  const paired = !!info?.device;
  return (
    <Panel
      title={mobile ? "Desktop connection" : "Android connection"}
      icon={<Smartphone />}
    >
      <div className="stack syncPanel">
        <p>
          Use the same private Wi-Fi. Close the PC window to keep sync running
          in the tray. Locking or quitting ARK OS on the PC pauses sync. Pairing
          merges planner records, including private notes and finances. PINs,
          settings, active timers and attachments stay on each device.
        </p>
        {paired && <h2>{info.device}</h2>}
        {info?.last && (
          <small>Last exchange · {new Date(info.last).toLocaleString()}</small>
        )}
        {mobile ? (
          <>
            {!paired &&
              (scan && !locked ? (
                <Scanner
                  cancel={() => scanning(false)}
                  found={(host, code) => {
                    scanning(false);
                    choose(host);
                    type(code);
                    void command("syncPair", { host, code });
                  }}
                />
              ) : (
                <>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => scanning(true)}
                  >
                    Scan desktop QR
                  </button>
                  <button onClick={() => enter(!manual)}>
                    {manual ? "Hide manual entry" : "Enter code manually"}
                  </button>
                </>
              ))}
            {paired && (
              <label className="inline">
                <input
                  type="checkbox"
                  checked={!!info?.background}
                  disabled={busy}
                  onChange={() => command("syncBackground")}
                />{" "}
                Sync in the background
              </label>
            )}
            {paired && info?.syncError && <small>{info.syncError}</small>}
            {(paired || manual) && !scan && (
              <>
                <label>
                  Desktop IPv4 address
                  <input
                    autoComplete="off"
                    inputMode="decimal"
                    placeholder="192.168.1.20"
                    value={address}
                    onChange={(e) => choose(e.target.value)}
                  />
                </label>
                {!paired && (
                  <label>
                    Code displayed on desktop
                    <input
                      autoCapitalize="characters"
                      autoComplete="off"
                      spellCheck={false}
                      value={code}
                      onChange={(e) => type(e.target.value)}
                      placeholder="Enter the entire pairing code"
                    />
                  </label>
                )}
              </>
            )}
            <p>
              {paired
                ? info?.background
                  ? "Every 45 seconds when open. Android schedules background checks and may delay them to save battery."
                  : "Automatic sync every 45 seconds when open."
                : "On your PC, open Settings → Devices and select Pair phone."}
            </p>
          </>
        ) : (
          <>
            <label>
              Wi-Fi address
              <select value={address} onChange={(e) => choose(e.target.value)}>
                {info?.addresses?.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {!info?.addresses?.length && (
              <p>Connect to a private IPv4 network to start.</p>
            )}
            {info?.code && <PairQR host={info.host} code={info.code} />}
            {paired && (
              <p>
                {info?.active ? "Listening on " + info.host : "Sync paused"}
              </p>
            )}
            <small>
              Only allow ARK OS through the firewall on a trusted private
              network. TCP 48721.
            </small>
          </>
        )}
        <div className="actions">
          {!paired && (!mobile || (manual && !scan)) && (
            <button
              disabled={busy || !address || (mobile && !code)}
              className="primary"
              onClick={() => command("syncPair")}
            >
              {mobile ? "Pair & sync" : info?.code ? "New code" : "Pair phone"}
            </button>
          )}
          {paired && mobile && (
            <button
              disabled={busy || running || address !== info.host}
              className="primary"
              onClick={() => synchronize(true)}
            >
              <RefreshCw />
              {running ? "Syncing…" : "Sync now"}
            </button>
          )}
          {paired && (address !== info?.host || (!mobile && !info?.active)) && (
            <button
              disabled={busy || !address}
              onClick={() => command("syncStart")}
            >
              Connect address
            </button>
          )}
          {!mobile && info?.active && (
            <button onClick={() => command("syncPause")}>
              {paired ? "Pause" : "Cancel pairing"}
            </button>
          )}
          {paired && (
            <button
              disabled={busy || running}
              onClick={() => command("syncRevoke")}
            >
              {mobile ? "Disconnect" : "Revoke phone"}
            </button>
          )}
        </div>
        {(error || problem || info?.error) && (
          <p role="alert">{error || problem || info?.error}</p>
        )}
        {mobile &&
          conflicts.map(({ local, remote }) => (
            <details key={local.id}>
              <summary>Resolve · {local.title}</summary>
              <p>Both devices changed this record. Choose a version to keep.</p>
              <pre>
                {JSON.stringify(
                  { Phone: local, Desktop: remote || "Deleted" },
                  null,
                  2,
                )}
              </pre>
              <div className="actions">
                <button onClick={() => resolve(local, remote, true)}>
                  Use PC
                </button>
                <button onClick={() => resolve(local, remote, false)}>
                  Use phone
                </button>
              </div>
            </details>
          ))}
      </div>
    </Panel>
  );
}
