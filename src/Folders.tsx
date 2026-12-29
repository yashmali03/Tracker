import { ask } from "./Feedback";
import { useState } from "react";
import { Item } from "./model";
import { write } from "./store";
export default function Folders({
  rows,
  path,
  select,
}: {
  rows: Item[];
  path: string;
  select: (s: string) => void;
}) {
  const [name, change] = useState("");
  const folders = new Set<string>();
  for (const r of rows) {
    const parts = (r.category || "").split("/").filter(Boolean);
    parts.forEach((_, j) => folders.add(parts.slice(0, j + 1).join("/")));
  }
  async function move() {
    const target = name.trim().replace(/^\/+|\/+$/g, "");
    if (target.startsWith(path + "/") || target === path) return;
    const group = rows.filter(
      (i) => i.category === path || i.category?.startsWith(path + "/"),
    );
    if (
      (await ask(
        "Move notes?",
        "Move " + group.length + " notes to " + (target || "the root") + "?",
        "Move notes",
      )) &&
      (await write(
        ...group.map((i) => ({
          ...i,
          category: (target + i.category!.slice(path.length)).replace(
            /^\//,
            "",
          ),
        })),
      ))
    ) {
      select(target);
      change("");
    }
  }
  return (
    <div className="actions">
      <select
        aria-label="Notebook folder"
        value={path}
        onChange={(e) => select(e.target.value)}
      >
        <option value="">All notebooks</option>
        {[...folders].sort().map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      {path && (
        <>
          <input
            className="grow"
            aria-label="Destination folder"
            placeholder="Destination, e.g. Work/Design"
            value={name}
            onChange={(e) => change(e.target.value)}
          />
          <button onClick={move}>Move folder</button>
        </>
      )}
    </div>
  );
}
