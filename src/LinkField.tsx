import { useState } from "react";
import { Item, Kind, active } from "./model";
import { useApp } from "./store";
export function LinkField({
  kind,
  label,
  item,
  value,
  choose,
}: {
  kind: Kind;
  label: string;
  item: Item;
  value?: string;
  choose: (id: string) => void;
}) {
  const [q, search] = useState("");
  const list = useApp((s) => s.items).filter(
    (x) => active(x) && x.id !== item.id && x.kind === kind,
  );
  const matches = list
    .filter((x) => x.title.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 80);
  const selected = list.find((i) => i.id === value);
  if (selected && !matches.includes(selected)) matches.unshift(selected);
  return (
    <div>
      {list.length > 80 && (
        <input
          aria-label={"Find " + label}
          placeholder={"Find " + label.toLowerCase() + "…"}
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <label>
        {label}
        <select value={value || ""} onChange={(e) => choose(e.target.value)}>
          <option value="">None</option>
          {matches.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
