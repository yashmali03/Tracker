import { mobile } from "./store";
import { entries, paused } from "./planning";
import { WindowButton } from "./Desktop";
import { useMemo, useEffect, useState } from "react";
import { Play, Pause, Check, ArrowLeft } from "lucide-react";
import { active, elapsed, make, Session, rank, date, Item } from "./model";
import { desktop, complete, go, prefs, timer, useApp, get } from "./store";
import { Bar, Tabs } from "./ui";
export default function Focus() {
  const { items, p, busy, timer: s } = useApp();
  const tasks = useMemo(
    () =>
      items.filter((i) => active(i) && i.kind === "Task" && !i.done).sort(rank),
    [items],
  );
  const [task, pick] = useState(
      s
        ? s.task || ""
        : tasks.find((i) => i.id === p.focus)?.id || tasks[0]?.id || "",
    ),
    [mode, choose] = useState(s?.mode || "Focus"),
    [minutes, duration] = useState(p.minutes),
    [t, tick] = useState(Date.now());
  const [track, opt] = useState(false);
  const row = tasks.find((i) => i.id === task);
  const span = s ? s.duration : mode === "Stopwatch" ? 0 : minutes * 60000;
  const used = s ? elapsed(s, t) : 0,
    seconds = Math.max(0, Math.ceil((span ? span - used : used) / 1000));
  const ended = !!span && used >= span;
  useEffect(() => {
    if (!s?.start || ended) return;
    const id = setInterval(() => tick(Date.now()), 250);
    return () => clearInterval(id);
  }, [s?.start, ended]);
  function start() {
    const start = Date.now();
    tick(start);
    timer(
      s
        ? { ...s, start }
        : {
            mode,
            start,
            elapsed: 0,
            duration: span,
            title: row?.title || mode,
            task: row?.id,
            project: row?.project,
            notes: "",
            interruptions: 0,
            trackApps: track,
          },
    );
  }
  async function finish(done = false) {
    if (!s) return;
    if (await timer(undefined, ...entries(s))) {
      if (done && row) await complete(row);
      go("Time Tracker");
    }
  }
  return (
    <div className="focusPage">
      <div style={{ position: "fixed", top: 12, right: 15 }}>
        <WindowButton />
      </div>
      <div className="stack">
        <button className="link" onClick={() => go("Command Center")}>
          <ArrowLeft />
          {s ? "Exit · keep session" : "Command Center"}
        </button>
        {!s ? (
          <>
            <Tabs
              values={["Focus", "Short break", "Long break", "Stopwatch"]}
              value={mode}
              change={(m) => {
                choose(m);
                duration(
                  m === "Short break" ? 5 : m === "Long break" ? 15 : p.minutes,
                );
              }}
            />
            <select
              aria-label="Focus task"
              value={task}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">No task</option>
              {tasks.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title}
                </option>
              ))}
            </select>
            {desktop && !mobile && (
              <label className="inline">
                <input
                  type="checkbox"
                  checked={track}
                  onChange={(e) => opt(e.target.checked)}
                />{" "}
                Log active app names every 15 seconds for this session only
              </label>
            )}
            {mode !== "Stopwatch" && (
              <label>
                Minutes
                <input
                  type="number"
                  min="1"
                  max="1440"
                  value={minutes}
                  onChange={(e) => duration(+e.target.value)}
                />
              </label>
            )}
          </>
        ) : (
          <>
            <h1>{s.title}</h1>
            {s.trackApps && (
              <div className="actions">
                <span>{s.switches || 0} sampled switches</span>
                <button
                  onClick={() =>
                    timer({
                      ...s,
                      trackApps: false,
                      lastApp: undefined,
                      appSamples: undefined,
                      switches: undefined,
                    })
                  }
                >
                  Stop & clear app log
                </button>
              </div>
            )}
          </>
        )}
        <div className="clock">
          {String(Math.floor(seconds / 60)).padStart(2, "0")}:
          {String(seconds % 60).padStart(2, "0")}
        </div>
        {span > 0 && <Bar a={used} b={span} />}
        <div className="actions">
          {!ended &&
            (s?.start ? (
              <button onClick={() => timer(paused(s))}>
                <Pause />
                Pause
              </button>
            ) : (
              <button
                disabled={
                  mode !== "Stopwatch" && !s && (minutes < 1 || minutes > 1440)
                }
                className="primary"
                onClick={start}
              >
                <Play />
                {s ? "Resume" : "Start"}
              </button>
            ))}
          {s && (
            <>
              <button
                disabled={!!busy}
                className="primary"
                onClick={() => finish()}
              >
                Save session
              </button>
              {row && (
                <button disabled={!!busy} onClick={() => finish(true)}>
                  <Check />
                  Complete task
                </button>
              )}
              <button
                onClick={() =>
                  timer({ ...s, interruptions: s.interruptions + 1 })
                }
              >
                Interruption · {s.interruptions}
              </button>
            </>
          )}
        </div>
        {s && (
          <textarea
            placeholder="Scratchpad"
            aria-label="Scratchpad"
            value={s.notes}
            onChange={(e) => timer({ ...s, notes: e.target.value })}
          />
        )}
      </div>
    </div>
  );
}
