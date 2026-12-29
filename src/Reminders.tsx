import { useEffect, useState } from "react";
import { format } from "date-fns";
import { active, elapsed, now } from "./model";
import { Bell } from "lucide-react";
import { edit, go, useApp, write } from "./store";
export function Reminders() {
  const { items, p, page, editing, modal, timer } = useApp(),
    [tick, clock] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => clock(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  if (
    useApp.getState().locked ||
    p.quiet ||
    editing ||
    modal ||
    page === "Focus"
  )
    return null;
  const hm = format(tick, "HH:mm"),
    a = p.muteFrom,
    b = p.muteTo;
  if (a && b && (a < b ? hm >= a && hm < b : hm >= a || hm < b)) return null;
  if (timer?.duration && elapsed(timer, tick) >= timer.duration)
    return (
      <div className="alert" role="status">
        <Bell aria-hidden />
        Session finished
        <button onClick={() => go("Focus")}>Review session</button>
      </div>
    );
  const row = items.find(
    (i) =>
      active(i) &&
      !i.done &&
      i.remind &&
      !i.dismissed &&
      +new Date(i.remind) <= tick,
  );
  if (!row) return null;
  return (
    <div className="alert" role="status">
      <Bell aria-hidden />
      <strong>{row.title}</strong>
      <div className="actions">
        <button onClick={() => edit(row)}>Open</button>
        <button
          onClick={() =>
            write({
              ...row,
              remind: format(Date.now() + 600000, "yyyy-MM-dd'T'HH:mm"),
            })
          }
        >
          Snooze 10 min
        </button>
        <button onClick={() => write({ ...row, dismissed: now() })}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
