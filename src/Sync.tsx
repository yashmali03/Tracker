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
  invitation?: string;
  remotePair?: boolean;
  relay?: boolean;
  cloud?: boolean;
  cloudLast?: string;
  cloudError?: string;
  pending?: boolean;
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
async function apply(
  rows: unknown[],
  base: Item[],
  receipt?: { cloud: boolean; etag?: string; conflicts: boolean },
) {
  set((s) => ({ busy: s.busy + 1 }));
  try {
    await call("syncApply", { rows, base, ...receipt });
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
    const response = await call<
      Response & { pending?: boolean; unchanged?: boolean; etag?: string }
    >("syncSend", {
      changes: outgoing(local, base),
    });
    if (before !== get().items || !free())
      throw Error("Changes detected. Sync will retry when idle.");
    if (response.pending || response.unchanged) {
      problem = "";
      if (manual)
        notify(
          response.pending ? "Uploaded · waiting for PC" : "Already up to date",
        );
      return;
    }
    validate(response.rows);
    const next = incoming(local, base, response);
    const blocked = new Set(response.conflicts);
    conflicts = local
      .filter((i) => blocked.has(i.id))
      .map((i) => ({
        local: i,
        remote: response.rows.find((r) => r.id === i.id),
      }));
    await apply(
      next.rows,
      next.base,
      info.cloud
        ? { cloud: true, etag: response.etag, conflicts: !!conflicts.length }
        : undefined,
    );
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
    const tick = () => {
      if (free()) void call("syncCloudTick", {}).catch(() => {});
    };
    const first = setTimeout(tick, 1800),
      timer = setInterval(tick, 45000);
    return () => {
      clearInterval(timer);
      clearTimeout(first);
      window.removeEventListener("ark-sync", handle);
    };
  }, [locked, ready]);
  return null;
}
export function SyncPanel() {
  const [anywhere, allowRelay] = useState(true);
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
        scanData?.host === "relay"
          ? "Pair with this PC?"
          : "Pair with " + (scanData?.host || address) + "?",
        "Your records and finances will merge. With Sync anywhere enabled on the PC, encrypted data will sync through ARK OS Sync over Wi-Fi or mobile data.",
        "Pair devices",
      ))
    )
      return;
    if (
      op === "syncRevoke" &&
      !(await ask(
        "Disconnect device?",
        info?.remotePair && !mobile
          ? "This clears both encrypted relay files. Saved records remain on each device."
          : "Local records stay on both devices. Revoke access on the PC too.",
        "Disconnect",
        true,
      ))
    )
      return;
    wait(true);
    warn("");
    try {
      const i = await call<Info>(
        !mobile && op === "syncPair" && anywhere ? "syncInvite" : op,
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
  async function internet(op: string, data: Record<string, string> = {}) {
    if (
      op === "syncCloudOff" &&
      !(await ask(
        "Stop internet sync?",
        info?.relay
          ? mobile
            ? "Stop sync on the PC too to clear the relay. Your records stay on this phone."
            : "Stop sync on the phone first. This clears both encrypted relay files. Local records stay saved."
          : "Disconnect both devices, revoke the storage app password and remove the encrypted files from the folder. Local records stay saved.",
        "Disconnect",
      ))
    )
      return;
    wait(true);
    warn("");
    problem = "";
    try {
      const ok = await call(op, data);
      if (!ok) throw Error("Sync is paused or busy. Resume and try again.");
      update();
      if (mobile && op === "syncCloudJoin") await synchronize(true);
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
        {!paired && (
          <p>
            Scan once using mobile data or Wi-Fi. Your records, notes and
            finances will merge. Attachments, settings, timers and PINs stay
            local.
          </p>
        )}
        {!paired && !mobile && (
          <>
            <label className="inline">
              <input
                type="checkbox"
                checked={anywhere}
                disabled={busy || !!info?.code || !!info?.invitation}
                onChange={(e) => allowRelay(e.target.checked)}
              />{" "}
              Sync anywhere
            </label>
            <small>
              {anywhere
                ? "Scan once to sync encrypted records through ARK OS Sync on ChatGPT Sites. Your phone can use mobile data even when the PC is off."
                : "Use only your private Wi-Fi network."}
            </small>
          </>
        )}
        {paired && (
          <>
            <div className="syncStatus">
              <strong>{info.device}</strong>
              <span>
                {info.relay
                  ? "Sync anywhere"
                  : info.cloud
                    ? "Internet · encrypted"
                    : "Private Wi-Fi"}
              </span>
            </div>
            {info.pending ? (
              <small role="status">
                Uploaded · waiting for PC to collect changes
              </small>
            ) : (
              (info.cloudLast || info.last) && (
                <small>
                  Last exchange ·{" "}
                  {new Date(info.cloudLast || info.last!).toLocaleString(
                    undefined,
                    { hour12: true },
                  )}
                </small>
              )
            )}
            {info.cloud ? (
              <>
                <p>
                  {info.relay
                    ? "Your devices encrypt records before sending them to ARK OS Sync."
                    : "Changes travel through your encrypted folder."}{" "}
                  The PC catches up when ARK OS is running and unlocked.
                </p>
                {!mobile && !info.relay && (
                  <small>
                    On your paired phone, choose Connect internet sync while on
                    the same Wi-Fi.
                  </small>
                )}
                {info.cloudError && <p role="alert">{info.cloudError}</p>}
                <div className="actions">
                  {!mobile && info.active && (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => internet("syncCloudTick")}
                    >
                      <RefreshCw />
                      Sync now
                    </button>
                  )}
                  {!info.remotePair && (
                    <button
                      disabled={busy || running}
                      onClick={() => internet("syncCloudOff")}
                    >
                      Stop internet sync
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                {!mobile && (
                  <>
                    <button
                      disabled={busy || !info.active}
                      className="primary"
                      onClick={() => internet("syncRelay")}
                    >
                      Enable Sync anywhere
                    </button>
                    <small>
                      Keep your updated phone on this Wi-Fi for one sync. Future
                      changes use the encrypted ARK OS relay, including on
                      mobile data.
                    </small>
                  </>
                )}
                <details className="internetSetup">
                  <summary>
                    {mobile ? "Connect manually" : "Advanced · WebDAV"}
                  </summary>
                  {mobile ? (
                    <>
                      <p>
                        Set up internet sync on your PC first. Connect once over
                        Wi-Fi to save the folder credentials securely on this
                        phone. Background sync can use mobile data.
                      </p>
                      <button
                        className="primary"
                        disabled={busy || running}
                        onClick={() => internet("syncCloudJoin")}
                      >
                        Connect internet sync
                      </button>
                    </>
                  ) : (
                    <form
                      className="stack"
                      autoComplete="off"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const data = Object.fromEntries(
                          new FormData(form),
                        ) as Record<string, string>;
                        form.reset();
                        void internet("syncCloudSetup", data);
                      }}
                    >
                      <p>
                        Use a dedicated HTTPS WebDAV folder with a separate app
                        password. Your paired phone can retrieve these
                        credentials. Records are encrypted before upload.
                      </p>
                      <label>
                        WebDAV folder URL
                        <input
                          type="url"
                          name="url"
                          required
                          placeholder="https://…/ARK/"
                        />
                      </label>
                      <label>
                        Username
                        <input name="user" required />
                      </label>
                      <label>
                        App password
                        <input
                          type="password"
                          name="password"
                          autoComplete="new-password"
                          required
                        />
                      </label>
                      <button
                        className="primary"
                        disabled={busy || !info.active}
                      >
                        {busy ? "Checking folder…" : "Enable internet sync"}
                      </button>
                    </form>
                  )}
                </details>
              </>
            )}
          </>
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
                    if (host !== "relay") type(code);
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
                    {busy ? "Connecting…" : "Scan desktop QR"}
                  </button>
                  <button onClick={() => enter(!manual)}>
                    {manual ? "Hide manual entry" : "Enter local Wi-Fi code"}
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
            {!info?.cloud && (paired || manual) && !scan && (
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
            {info?.invitation && <PairQR host="relay" code={info.invitation} />}
            {info?.remotePair && !info.active && <p>Sync paused</p>}
            {(!paired
              ? !anywhere
              : !info?.remotePair && (!info?.relay || !info.active)) && (
              <>
                <label>
                  Wi-Fi address
                  <select
                    value={address}
                    onChange={(e) => choose(e.target.value)}
                  >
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
                    {info?.active
                      ? info.cloud
                        ? "Internet sync enabled"
                        : "Listening on " + info.host
                      : "Sync paused"}
                  </p>
                )}
                <small>
                  Only allow ARK OS through the firewall on a trusted private
                  network. TCP 48721.
                </small>
              </>
            )}
          </>
        )}
        <div className="actions">
          {!paired && (!mobile || (manual && !scan)) && (
            <button
              disabled={
                busy || ((!anywhere || mobile) && !address) || (mobile && !code)
              }
              className="primary"
              onClick={() => command("syncPair")}
            >
              {busy
                ? "Connecting…"
                : mobile
                  ? "Pair & sync"
                  : info?.code || info?.invitation
                    ? "New code"
                    : "Pair phone"}
            </button>
          )}
          {paired && mobile && (
            <button
              disabled={
                busy || running || (!info.cloud && address !== info.host)
              }
              className="primary"
              onClick={() => synchronize(true)}
            >
              <RefreshCw />
              {running ? "Syncing…" : "Sync now"}
            </button>
          )}
          {paired &&
            (!mobile || !info.cloud) &&
            ((!info?.remotePair && address !== info?.host) ||
              (!mobile && !info?.active)) && (
              <button
                disabled={busy || !address}
                onClick={() => command("syncStart")}
              >
                {info?.remotePair ? "Resume sync" : "Connect address"}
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
