import { useRef, useState, ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { Item } from "./model";
export function LongList({
  items,
  render,
}: {
  items: Item[];
  render: (i: Item) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [paged, paging] = useState(false),
    [page, select] = useState(0);
  const v = useVirtualizer({
    count: items.length,
    getScrollElement: () => box.current,
    estimateSize: () => 56,
    getItemKey: (index) => items[index].id,
    overscan: 8,
  });
  if (items.length <= 80) return <>{items.map(render)}</>;
  const index = Math.min(page, Math.floor((items.length - 1) / 60));
  return (
    <>
      <div className="line listControls">
        <small>{items.length} records</small>
        <button className="link" onClick={() => paging(!paged)}>
          {paged ? "Scroll list" : "Use pages"}
        </button>
      </div>
      {paged ? (
        <>
          {items.slice(index * 60, index * 60 + 60).map(render)}
          <div className="actions">
            <button disabled={!index} onClick={() => select(index - 1)}>
              Previous
            </button>
            Page {index + 1}
            <button
              disabled={(index + 1) * 60 >= items.length}
              onClick={() => select(index + 1)}
            >
              Next
            </button>
          </div>
        </>
      ) : (
        <div
          tabIndex={0}
          aria-label="Scrollable records"
          ref={box}
          style={{ height: "56vh", overflow: "auto" }}
        >
          <div style={{ position: "relative", height: v.getTotalSize() }}>
            {v.getVirtualItems().map((x) => (
              <div
                key={x.key}
                data-index={x.index}
                ref={v.measureElement}
                style={{
                  position: "absolute",
                  top: 0,
                  width: "100%",
                  transform: "translateY(" + x.start + "px)",
                }}
              >
                {render(items[x.index])}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
