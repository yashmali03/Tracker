import { ask } from "./Feedback";
import { useEffect, useState } from "react";
import { call, fail } from "./store";
export default function Attachments({ owner }: { owner: string }) {
  const [list, update] = useState<{ id: number; name: string; size: number }[]>(
    [],
  );
  const refresh = () =>
    call<typeof list>("attachments", owner).then(update).catch(fail);
  useEffect(() => {
    refresh();
  }, [owner]);
  const file = (op: string, id?: number) =>
    call(op, { owner, id }).then(refresh).catch(fail);
  return (
    <section className="stack">
      <h3>Attachments ({list.length})</h3>
      {list.map((x) => (
        <div key={x.id} className="record">
          <span className="grow">
            {x.name} · {Math.ceil(x.size / 1024)} KB
          </span>
          <button type="button" onClick={() => file("extract", x.id)}>
            Save as
          </button>
          <button
            type="button"
            onClick={async () => {
              if (
                await ask(
                  "Remove attachment?",
                  "“" +
                    x.name +
                    "” will be permanently removed from this record.",
                  "Remove file",
                  true,
                )
              )
                await file("detach", x.id);
            }}
          >
            Remove
          </button>
        </div>
      ))}
      <button type="button" onClick={() => file("attach")}>
        Attach local file
      </button>
      <p>Up to 20 MB each. Included in SQLite backups only.</p>
    </section>
  );
}
