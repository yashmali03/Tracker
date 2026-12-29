import { wallTime } from "./clock";
import { date } from "./model";

const minutes = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0"),
);
export function ClockField({
  label,
  value,
  change,
  withDate = false,
  clearable = true,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  withDate?: boolean;
  clearable?: boolean;
}) {
  const [day, time] = withDate ? value.split("T") : ["", value];
  const hour = Number(time?.slice(0, 2) || 0);
  const displayed = hour % 12 || 12;
  const minute = time?.slice(3, 5) || "00";
  const period = hour >= 12 ? "PM" : "AM";
  const set = (h = displayed, m = minute, p = period) =>
    change((withDate ? (day || date()) + "T" : "") + wallTime(h, m, p));
  return (
    <div role="group" aria-label={label} className="clockField">
      <span>{label}</span>
      {withDate && (
        <input
          type="date"
          aria-label={label + " date"}
          value={day}
          onChange={(e) =>
            change(
              e.target.value ? e.target.value + "T" + (time || "09:00") : "",
            )
          }
        />
      )}
      <div>
        <select
          aria-label={label + " hour"}
          value={time ? displayed : ""}
          onChange={(e) => set(+e.target.value)}
        >
          {!time && (
            <option value="" disabled>
              —
            </option>
          )}
          {Array.from({ length: 12 }, (_, j) => (
            <option key={j}>{j + 1}</option>
          ))}
        </select>
        <span>:</span>
        <select
          aria-label={label + " minute"}
          value={time ? minute : ""}
          onChange={(e) => set(undefined, e.target.value)}
        >
          {!time && (
            <option value="" disabled>
              —
            </option>
          )}
          {minutes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select
          aria-label={label + " AM or PM"}
          value={time ? period : ""}
          onChange={(e) => set(undefined, undefined, e.target.value)}
        >
          {!time && (
            <option value="" disabled>
              —
            </option>
          )}
          <option>AM</option>
          <option>PM</option>
        </select>
        {clearable && time && (
          <button
            type="button"
            aria-label={"Clear " + label}
            className="icon"
            onClick={() => change("")}
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
