import { clockLabel } from "./clock";
import { ClockField } from "./ClockField";
import { SyncPanel } from "./Sync";
import { mobile } from "./store";
import { ask } from "./Feedback";
import { useEffect, useState } from "react";
import {
  call,
  desktop,
  fail,
  get,
  prefs,
  useApp,
  write,
  notify,
} from "./store";
import { defaults, Item, order, Pref } from "./model";
import { Tabs, Panel } from "./ui";
import { Rules } from "./Rules";
import { ProtectedBackup } from "./ProtectedBackup";
import { Startup } from "./Startup";
import { download, readFile } from "./transfer";
export default function Settings() {
  const [protectedFile, protect] = useState<string>();
  const [tab, choose] = useState("General");
  const { p, items } = useApp(),
    [files, list] = useState<string[]>([]);
  const refresh = () => call<string[]>("list").then(list).catch(fail);
  useEffect(() => {
    if (desktop && !mobile) refresh();
  }, []);
  function field(
    key: keyof Pref,
    name: string,
    values?: string[],
    min = 1,
    max = 120,
  ) {
    const value = String(p[key] ?? "");
    if (key.startsWith("mute"))
      return (
        <ClockField
          label={name}
          value={value}
          clearable={false}
          change={(v) => prefs({ [key]: v })}
        />
      );
    if (key === "workStart" || key === "workEnd")
      return (
        <label>
          {name}
          <select
            value={value}
            onChange={(e) => prefs({ [key]: +e.target.value })}
          >
            {Array.from({ length: max - min + 1 }, (_, j) => (
              <option key={j} value={min + j}>
                {clockLabel(min + j + ":00")}
                {min + j === 24 ? " (next day)" : ""}
              </option>
            ))}
          </select>
        </label>
      );
    return (
      <label>
        {name}
        {values ? (
          <select
            value={value}
            onChange={(e) =>
              prefs({
                [key]:
                  typeof p[key] === "number"
                    ? Number(e.target.value)
                    : e.target.value,
              })
            }
          >
            {values.map((s) => (
              <option key={s} value={s}>
                {(
                  {
                    KeyJ: "J",
                    KeyY: "Y",
                    "0": "Sunday",
                    "1": "Monday",
                  } as Record<string, string>
                )[s] || s}
              </option>
            ))}
          </select>
        ) : (
          <input
            defaultValue={value}
            type="number"
            min={min}
            max={max}
            onBlur={(e) => {
              if (e.target.validity.valid && e.target.value)
                prefs({
                  [key]: +e.target.value,
                });
              else e.target.value = value;
            }}
          />
        )}
      </label>
    );
  }
  function toggle(key: keyof Pref, name: string) {
    return (
      <label className="inline">
        <input
          type="checkbox"
          checked={!!p[key]}
          onChange={(e) => prefs({ [key]: e.target.checked })}
        />
        {name}
      </label>
    );
  }
  return (
    <div className="stack">
      <Tabs
        values={[
          "General",
          ...(desktop ? ["Devices"] : []),
          "Alerts & shortcuts",
          "Automation",
          "Privacy & data",
        ]}
        value={tab}
        change={choose}
      />
      <div className="columns">
        {tab === "General" && (
          <>
            <Panel title="Appearance" cls="appearance">
              <label>
                Workspace name
                <input
                  maxLength={30}
                  placeholder="Personal"
                  value={p.name || ""}
                  onChange={(e) => prefs({ name: e.target.value })}
                />
              </label>
              <div className="fields">
                {field("theme", "Theme", ["Dark", "Light", "System"])}
                {field("scale", "Text scale (%)", [
                  "90",
                  "100",
                  "110",
                  "125",
                  "150",
                  "200",
                ])}
                {toggle("briefHome", "Open Daily brief on startup")}
                {toggle("dense", "Compact rows")}
                {toggle("still", "Reduce motion")}
              </div>
            </Panel>
            <Panel title="Planning">
              <div className="fields">
                {field("week", "Week begins on", ["0", "1"])}
                {field("priority", "Task priority", order)}
                {field("minutes", "Focus minutes", undefined, 1, 1440)}
                {field("workStart", "Start hour", undefined, 0, p.workEnd - 1)}
                {field("workEnd", "End hour", undefined, p.workStart + 1, 24)}
                {field(
                  "limit",
                  "Daily task warning (0 disables)",
                  undefined,
                  0,
                  1000,
                )}
                {toggle(
                  "rollover",
                  "Carry unfinished scheduled tasks forward daily, excluding repeats and high priority. Due dates stay fixed.",
                )}
                {desktop &&
                  !mobile &&
                  field(
                    "idle",
                    "Pause timer after idle minutes (0 off). Uses time since last Windows input only.",
                    undefined,
                    0,
                    240,
                  )}
                {desktop &&
                  !mobile &&
                  field(
                    "autoLock",
                    "Lock after Windows inactivity (minutes, 0 off)",
                    undefined,
                    0,
                    240,
                  )}
                {toggle("noRepeat", "Disable task recurrence")}
              </div>
            </Panel>
          </>
        )}
        {tab === "Alerts & shortcuts" && (
          <>
            <Panel title="Reminders">
              <div className="stack">
                {toggle("quiet", "Do not disturb")}
                {desktop &&
                  !mobile &&
                  toggle(
                    "background",
                    "Keep ARK OS in the tray when closed. Reopen to see reminders. Right-click the tray icon to quit.",
                  )}

                {field("muteFrom", "Quiet from")}
                {field("muteTo", "Quiet until")}
                <p>
                  In-app reminders run while ARK OS is open and outside the
                  focus screen. Missed alerts surface on return.
                </p>
              </div>
            </Panel>
            <Panel title="Keyboard">
              <div className="stack">
                <p>
                  Ctrl K · Search and commands
                  <br />
                  Ctrl Enter · Save editor
                  <br />
                  F11 · Toggle full screen
                  <br />
                  Escape · Close dialog or exit full screen
                  <br />
                  Ctrl Shift + chosen key · Quick capture
                </p>
                {desktop &&
                  !mobile &&
                  toggle("hotkey", "Enable capture while using other apps")}
                {field("capture", "Capture key", ["Space", "KeyJ", "KeyY"])}
                <button onClick={() => prefs({ capture: defaults.capture })}>
                  Reset shortcut
                </button>
              </div>
            </Panel>
          </>
        )}
      </div>
      {tab === "Devices" && <SyncPanel />}
      {tab === "Automation" && <Rules />}
      {tab === "Privacy & data" && (
        <>
          {desktop && <Startup />}
          <Panel title="Local data">
            <div className="stack">
              <p>
                {items.length} records ·{" "}
                {desktop
                  ? mobile
                    ? "SQLite on this phone"
                    : "SQLite in %LOCALAPPDATA%\\ArkOS"
                  : "Browser preview only"}
                . Live data, exports and ordinary backups are unencrypted. Use a
                private device account.
              </p>
              {!mobile && (
                <>
                  <div className="actions">
                    {["JSON", "CSV", "Markdown", "ICS"].map((v) => (
                      <button
                        key={v}
                        onClick={() => {
                          if (desktop && ["Markdown", "JSON"].includes(v))
                            call<string[]>("export")
                              .then((rows) =>
                                download(
                                  v,
                                  rows.map((r) => JSON.parse(r)),
                                ),
                              )
                              .catch(fail);
                          else download(v, items);
                        }}
                      >
                        Export {v}
                      </button>
                    ))}
                  </div>
                  <label>
                    Import ARK JSON or ICS
                    <input
                      type="file"
                      accept=".json,.ics"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) readFile(f).catch(fail);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </>
              )}
              {desktop && !mobile && (
                <>
                  <div className="actions">
                    <button onClick={() => call("folder").catch(fail)}>
                      Open data folder
                    </button>
                    <button
                      onClick={() =>
                        call("backup")
                          .then(() => {
                            refresh();
                            notify("Backup verified");
                          })
                          .catch(fail)
                      }
                    >
                      Back up now
                    </button>
                    <button onClick={() => protect("")}>
                      Protected backup
                    </button>
                    {protectedFile !== undefined && (
                      <ProtectedBackup
                        file={protectedFile}
                        close={() => protect(undefined)}
                        refresh={refresh}
                      />
                    )}
                  </div>
                  <p>
                    Daily backups on launch up to 128 MiB use this Windows
                    account (.winbak). Larger snapshots, manual SQLite copies
                    and safety copies are unencrypted. Use a password-protected
                    copy for transfer. Restore replaces the current database
                    after making a safety backup.
                  </p>
                  <details>
                    <summary>Restore from backups · {files.length}</summary>
                    <div className="snapshots">
                      {files.map((f) => (
                        <div className="line" key={f}>
                          {f}
                          {f.endsWith(".winbak") && (
                            <button
                              onClick={() =>
                                call("verifyWindows", f)
                                  .then(() =>
                                    notify("Backup integrity verified"),
                                  )
                                  .catch(fail)
                              }
                            >
                              Verify
                            </button>
                          )}
                          <button
                            onClick={async () => {
                              if (f.endsWith(".ark")) return protect(f);
                              if (
                                await ask(
                                  "Restore backup?",
                                  "Replace all current records and settings from " +
                                    f +
                                    "? A safety backup will be created first.",
                                  "Restore backup",
                                  true,
                                )
                              )
                                call(
                                  f.endsWith(".winbak")
                                    ? "restoreWindows"
                                    : "restore",
                                  f,
                                )
                                  .then(() => location.reload())
                                  .catch(fail);
                            }}
                          >
                            Restore
                          </button>
                        </div>
                      ))}
                    </div>
                  </details>
                </>
              )}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
