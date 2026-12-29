import { Item } from "./model";
export function Highlight({ text, query }: { text: string; query: string }) {
  const terms = [query, ...query.trim().split(/\s+/)].filter(Boolean);
  const lower = text.toLowerCase();
  const term = terms.find((t) => lower.includes(t.toLowerCase()));
  if (!term) return <>{text}</>;
  const n = lower.indexOf(term.toLowerCase());
  return (
    <>
      {text.slice(0, n)}
      <mark>{text.slice(n, n + term.length)}</mark>
      {text.slice(n + term.length)}
    </>
  );
}
export function SearchHit({ item, q }: { item: Item; q: string }) {
  const term = q.trim().toLowerCase();
  const words = term.split(/\s+/).filter(Boolean);
  const source =
    term &&
    [item.body, item.tags, item.category].find(
      (t) => t && words.some((w) => t.toLowerCase().includes(w)),
    );
  const index = source
    ? Math.min(
        ...words
          .map((t) => source.toLowerCase().indexOf(t))
          .filter((i) => i >= 0),
      )
    : 0;
  const start = Math.max(0, index - 36);
  return (
    <span className="searchText">
      <Highlight text={item.title} query={term} />
      {source && (
        <small>
          {start > 0 ? "…" : ""}
          <Highlight text={source.slice(start, start + 128)} query={term} />
          {source.length > start + 128 ? "…" : ""}
        </small>
      )}
    </span>
  );
}
