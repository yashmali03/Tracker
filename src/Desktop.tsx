import { mobile } from "./store";
import { useEffect, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import {
  call,
  desktop,
  fail,
  get,
  notify,
  prefs,
  set,
  useApp,
  timer,
  write,
} from "./store";
import { elapsed } from "./model";
import { paused, rollovers } from "./planning";
import { Icon } from "./ui";
export function WindowButton() {
  const [full, state] = useState(true);
  useEffect(() => {
    if (!desktop || mobile) return;
    const sync = () => call<boolean>("screenStatus").then(state).catch(fail);
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);
  return desktop && !mobile ? (
    <Icon
      label={full ? "Exit full screen (F11)" : "Full screen (F11)"}
      onClick={() => call<boolean>("screen", !full).then(state).catch(fail)}
    >
      {full ? <Minimize2 /> : <Maximize2 />}
    </Icon>
  ) : null;
}
export function Desktop() {
  const { p, today, ready, timer: s } = useApp();
  useEffect(() => {
    if (!ready || !desktop) return;
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented || get().locked) return;
      if (
        e.key === "F11" ||
        (e.key === "Escape" &&
          !get().editing &&
          !get().modal &&
          !get().error &&
          !document.querySelector("[role=dialog],[role=alertdialog]"))
      ) {
        e.preventDefault();
        call(e.key === "F11" ? "toggleScreen" : "screen", false).catch(fail);
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [ready]);
  useEffect(() => {
    if (desktop && ready)
      call("hotkey", p.hotkey ? p.capture : "").catch((e) => {
        prefs({ hotkey: false });
        fail(e);
      });
  }, [ready, p.hotkey, p.capture]);
  useEffect(() => {
    if (desktop && ready) call("background", !!p.background).catch(fail);
  }, [ready, p.background]);
  useEffect(() => {
    if (!ready || !p.rollover || get().locked) return;
    const rows = rollovers(get().items, today, p.limit);
    if (rows.length)
      write(...rows).then((ok) => {
        if (ok) notify(rows.length + " scheduled tasks carried forward");
      });
  }, [today, p.rollover, ready]);
  useEffect(() => {
    if (!desktop || !s?.start || !s.trackApps) return;
    const id = window.setInterval(async () => {
      const before = get();
      if (
        before.locked ||
        !before.timer?.trackApps ||
        !before.timer.start ||
        (before.timer.duration &&
          elapsed(before.timer) >= before.timer.duration)
      )
        return;
      try {
        const app = await call<string>("activeApp");
        if (!app || get().locked || get().timer !== before.timer) return;
        const t = before.timer,
          samples = new Map(t.appSamples);
        samples.set(app, (samples.get(app) || 0) + 1);
        await timer({
          ...t,
          appSamples: Array.from(samples),
          switches:
            (t.switches || 0) + Number(!!t.lastApp && app !== t.lastApp),
          lastApp: app,
        });
      } catch (e) {
        if (!get().locked) fail(e);
      }
    }, 15000);
    return () => clearInterval(id);
  }, [s?.trackApps, s?.start]);
  useEffect(() => {
    if (!desktop || !s?.start || !p.idle) return;
    const id = setInterval(
      () =>
        call<number>("idle")
          .then((seconds) => {
            if (get().locked) return;
            const session = get().timer;
            if (
              session?.start &&
              seconds >= p.idle! * 60 &&
              Date.now() - session.start >= p.idle! * 60000
            ) {
              timer(
                paused(
                  session,
                  Math.max(session.start, Date.now() - seconds * 1000),
                ),
              );
              notify("Paused at the last input. Resume in Focus.");
            }
          })
          .catch(fail),
      15000,
    );
    return () => clearInterval(id);
  }, [p.idle, s?.start]);
  return null;
}
