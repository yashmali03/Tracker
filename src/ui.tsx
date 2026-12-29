import { clockLabel } from "./clock";
import * as D from "@radix-ui/react-dialog";
import { useState, ReactNode } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  Flag,
  CalendarDays,
  Pin,
  Star,
  Square,
  ArrowUpRight,
} from "lucide-react";
import {
  format,
  addMonths,
  startOfMonth,
  startOfWeek,
  parseISO,
  addDays,
  isSameMonth,
  endOfMonth,
  endOfWeek,
  eachDayOfInterval,
} from "date-fns";
import { LongList } from "./LongList";
import { localized, date, hit, Item, mins, occurs, percent } from "./model";
import { edit, complete, go, write, useApp, get, prefs } from "./store";
export function Icon({
  label,
  children,
  onClick,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      className="icon"
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function Modal({
  title,
  children,
  close,
  large = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  large?: boolean;
}) {
  return (
    <D.Root open onOpenChange={(v) => !v && close()}>
      <D.Portal>
        <D.Overlay className="overlay" />
        <D.Content
          onOpenAutoFocus={(e) => {
            const el = (e.target as HTMLElement).querySelector<HTMLElement>(
              "[data-focus],input:not([type=checkbox]):not([type=file])",
            );
            if (el) {
              e.preventDefault();
              el.focus();
            }
          }}
          aria-describedby={undefined}
          className={"modal " + (large ? "large" : "")}
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          <div className="line">
            <D.Title>{title}</D.Title>
            <D.Close aria-label="Close" className="icon">
              <X />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
export function Panel({
  title,
  children,
  icon,
  action,
  cls = "",
}: {
  title: string;
  children: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  cls?: string;
}) {
  return (
    <section className={"panel " + cls}>
      <header className="line">
        <h3>
          {icon}
          {title}
        </h3>
        {action}
      </header>
      {children}
    </section>
  );
}
export function Empty({
  title,
  label,
  onClick,
}: {
  title: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <div className="empty">
      {title}
      <button className="link" onClick={onClick}>
        <Plus />
        {label}
      </button>
    </div>
  );
}
export function Bar({ a, b }: { a: number; b: number }) {
  return (
    <div className="bar" title={percent(a, b)}>
      <div style={{ width: b ? Math.min(100, (100 * a) / b) + "%" : "0" }} />
    </div>
  );
}
export function Row({
  i,
  detail,
  grouped = false,
}: {
  i: Item;
  detail?: string;
  grouped?: boolean;
}) {
  const today = useApp((s) => s.today),
    p = useApp((s) => s.p);
  const task = i.kind === "Task",
    habit = i.kind === "Habit",
    checked = habit ? hit(i, today) : !!i.done;
  return (
    <div
      className="record"
      draggable
      onDragStart={(e) => e.dataTransfer.setData("application/ark", i.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        edit(
          i.kind === "Event" ? get().items.find((x) => x.id === i.id) || i : i,
        );
      }}
    >
      {(task || habit) && !i.archived && (
        <Icon
          label={checked ? "Reopen" : "Complete"}
          onClick={() =>
            habit
              ? write({
                  ...i,
                  logs: {
                    ...i.logs,
                    [today]: checked ? "0" : String(i.target || 1),
                  },
                })
              : complete(i)
          }
        >
          {checked ? <Check className="green" /> : <Square />}
        </Icon>
      )}
      {i.kind === "Event" && <time>{clockLabel(i.at) || "All day"}</time>}
      <button
        className={"name " + (checked ? "done" : "")}
        onClick={() =>
          edit(
            i.kind === "Event"
              ? get().items.find((x) => x.id === i.id) || i
              : i,
          )
        }
      >
        {i.favorite && <Star />}
        <span>{i.title}</span>
        {i.scheduled && i.scheduled !== i.day && (
          <small>Planned {format(parseISO(i.scheduled), "MMM d, yy")}</small>
        )}
        {task && i.day && (
          <small className={!checked && i.day < today ? "gold" : ""}>
            {i.day === today
              ? "Due today"
              : "Due " + format(parseISO(i.day), "MMM d, yy")}
          </small>
        )}
        {i.parent && <small>Subtask</small>}
        {detail && <small>{detail}</small>}
      </button>
      {i.priority === "High" && (
        <Flag aria-label="High priority" className="gold" />
      )}
      {i.kind === "Goal" && (
        <small>
          {i.value || 0} / {i.target || 1} {i.unit}
        </small>
      )}
      {i.kind === "Time" && <small>{mins(i.minutes || 0)}</small>}
      {!task && !grouped && i.day && (
        <small>
          {i.day === today ? "Today" : format(parseISO(i.day), "MMM d, yy")}
        </small>
      )}
      {task && !checked && !i.archived && (
        <Icon
          label={p.focus === i.id ? "Unpin focus" : "Set primary focus"}
          onClick={() => prefs({ focus: p.focus === i.id ? "" : i.id })}
        >
          <Pin className={p.focus === i.id ? "gold" : ""} />
        </Icon>
      )}
    </div>
  );
}
export function List({
  items,
  limit = 60,
  grouped = false,
}: {
  items: Item[];
  limit?: number;
  grouped?: boolean;
}) {
  const [n, more] = useState(limit);
  if (items.length > 80 && limit >= 60)
    return (
      <LongList
        items={items}
        render={(i) => (
          <Row
            grouped={grouped}
            i={i}
            key={i.id + (i.kind === "Event" ? i.at || "" : "")}
          />
        )}
      />
    );
  return (
    <>
      {items.slice(0, n).map((i) => (
        <Row
          grouped={grouped}
          i={i}
          key={i.id + (i.kind === "Event" ? i.at || "" : "")}
        />
      ))}
      {items.length > n && (
        <button onClick={() => more(n + limit)}>
          Show more ({items.length - n})
        </button>
      )}
    </>
  );
}
export function Month({
  value,
  select,
  items,
  mini = false,
}: {
  value: string;
  select: (d: string) => void;
  items: Item[];
  mini?: boolean;
}) {
  const [cursor, move] = useState(value),
    d = parseISO(mini ? cursor : value),
    week = useApp((s) => s.p.week),
    today = useApp((s) => s.today);
  const opts = { weekStartsOn: week },
    start = startOfWeek(startOfMonth(d), opts);
  const days = eachDayOfInterval({
    start,
    end: endOfWeek(endOfMonth(d), opts),
  });
  function shift(n: number) {
    (mini ? move : select)(date(addMonths(d, n)));
  }
  return (
    <section className={"panel month " + (mini ? "mini" : "")}>
      <header className="line">
        <h3>
          {mini && <CalendarDays />}
          {format(d, "MMMM yyyy")}
        </h3>
        <div className="flex">
          <Icon label="Previous month" onClick={() => shift(-1)}>
            <ChevronLeft />
          </Icon>
          <Icon label="Next month" onClick={() => shift(1)}>
            <ChevronRight />
          </Icon>
        </div>
      </header>
      <div className="grid7">
        {days.slice(0, 7).map((x) => (
          <small key={+x}>{format(x, "EEE").slice(0, 2)}</small>
        ))}
        {days.map((x) => {
          const s = date(x),
            entries = items.filter((i) =>
              i.kind === "Event" ? occurs(i, s) : (i.scheduled || i.day) === s,
            );
          return (
            <button
              key={s}
              aria-label={s}
              aria-pressed={!mini && s === value}
              title={`${s} · ${entries.length} entries`}
              className={
                (!isSameMonth(d, x) ? "other " : "") +
                (today === s ? "current " : "") +
                (!mini && s === value ? "selected " : "") +
                (entries.length ? "has" : "")
              }
              onClick={() => select(s)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const item = get().items.find(
                  (i) => i.id === e.dataTransfer.getData("application/ark"),
                );
                if (
                  item &&
                  ["Event", "Task"].includes(item.kind) &&
                  !item.repeat &&
                  !item.end
                )
                  write(
                    item.kind === "Task"
                      ? { ...item, scheduled: s }
                      : { ...item, day: s },
                  );
              }}
            >
              <span>{x.getDate()}</span>
              {!mini && entries.length > 0 && (
                <b className="dayCount">{entries.length}</b>
              )}
              {!mini &&
                entries.slice(0, 3).map((i) => (
                  <em key={i.id}>
                    {clockLabel(localized(i, s).at)} {i.title}
                  </em>
                ))}
              {!mini && entries.length > 3 && (
                <small>+{entries.length - 3}</small>
              )}
            </button>
          );
        })}
      </div>
      {mini && (
        <button
          className="link calendarLink"
          onClick={() => go("Calendar", cursor)}
        >
          Open calendar <ArrowUpRight />
        </button>
      )}
    </section>
  );
}
export function Tabs({
  values,
  value,
  change,
}: {
  values: string[];
  value: string;
  change: (s: string) => void;
}) {
  const [expanded, expand] = useState(false);
  const primary =
    values[0] === "Briefing"
      ? ["Briefing", "Objective", "KPI", "Decision", "Meeting"]
      : values.slice(0, 4);
  const max = values[0] === "Overview" && values.includes("Outlook") ? 6 : 5;
  const visible =
    values.length <= max || expanded
      ? values
      : values.filter((v) => v === value || primary.includes(v));
  if (!values.length) return null;
  return (
    <div className="tabs">
      {visible.map((v) => (
        <button
          key={v}
          aria-pressed={v === value}
          onClick={() => {
            change(v);
            expand(false);
          }}
        >
          {v}
        </button>
      ))}
      {values.length > max && (
        <button
          className="viewToggle"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          {expanded ? "Fewer views" : "More views"}
          <ChevronRight />
        </button>
      )}
    </div>
  );
}
