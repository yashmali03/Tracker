import { clockLabel } from "./clock";
import { segments, Item, occurs, plus, mins } from "./model";
import { edit } from "./store";
import { Panel, List } from "./ui";
import { format, parseISO } from "date-fns";
export function Timeline({
  items,
  start,
  projects = false,
}: {
  items: Item[];
  start: string;
  projects?: boolean;
}) {
  const days = Array.from({ length: projects ? 14 : 7 }, (_, i) =>
    plus(start, i),
  );
  const visible = items.filter(
    (i) =>
      !i.done &&
      (projects
        ? i.day && i.day >= start && (i.start || i.day) <= days.at(-1)!
        : i.kind === "Event" && days.some((d) => occurs(i, d))),
  );
  return (
    <Panel
      title={
        projects ? "Project schedule · 14 days" : "Event timeline · 7 days"
      }
    >
      {projects ? (
        <>
          <div className="timeline">
            {days.map((d) => (
              <small key={d}>{format(parseISO(d), "MMM d")}</small>
            ))}
            {visible.slice(0, 80).map((i, j) => {
              const a =
                  Math.max(
                    0,
                    days.findIndex((d) => d >= (i.start || i.day!)),
                  ) + 1,
                b = days.filter((d) => d <= i.day!).length + 1;
              return (
                <button
                  key={i.id}
                  title={i.title}
                  style={{ gridRow: j + 2, gridColumn: a + " / " + b }}
                  onClick={() => edit(items.find((x) => x.id === i.id) || i)}
                >
                  {i.title}
                </button>
              );
            })}
          </div>
          {!visible.length && (
            <p>
              No projects scheduled here. Set a start date and deadline in a
              project.
            </p>
          )}
        </>
      ) : (
        <>
          {days.map((d) => (
            <div className="stack dayline" key={d}>
              <strong>{format(parseISO(d), "EEE d")}</strong>
              <div className="ruler">
                <div className="line">
                  {["00", "04", "08", "12", "16", "20", "24"].map((n) => (
                    <small key={n}>
                      {clockLabel(n + ":00").replace(":00 ", "")}
                    </small>
                  ))}
                </div>
                {visible
                  .flatMap((i) => segments(i, d))
                  .map((i) => {
                    const [h, m] = (i.at || "00:00").split(":").map(Number),
                      a = h * 60 + m,
                      width = i.at ? Math.min(1440 - a, i.minutes || 60) : 1440;
                    return (
                      <button
                        className="blocktime"
                        onClick={() =>
                          edit(items.find((x) => x.id === i.id) || i)
                        }
                        key={i.id + i.at}
                      >
                        <span
                          style={{
                            left: a / 14.4 + "%",
                            width: width / 14.4 + "%",
                          }}
                        />
                        {i.at
                          ? clockLabel(i.at) + " · " + mins(width)
                          : "All day"}{" "}
                        · {i.title}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </>
      )}
    </Panel>
  );
}
