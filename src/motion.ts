import { gsap } from "gsap";

// Keep layout, existing centering transforms and focus management independent.
const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
function install() {
  if (preference.matches) return () => {};
  const observer = new MutationObserver((records) => {
    if (document.hidden) return;
    const entries = new Set<HTMLElement>();
    for (const change of records)
      for (const el of change.addedNodes) {
        if (!(el instanceof HTMLElement) || !el.isConnected) continue;
        if (el.matches("main,.shell,.pinWall")) {
          const cards = el.querySelectorAll<HTMLElement>(
            ".panel,.scene,.pinCard,.pagehead",
          );
          if (!cards.length && el.matches("main")) entries.add(el);
          for (const card of cards) {
            if (entries.size >= 8) break;
            entries.add(card);
          }
        } else if (el.matches(".modal,.arkQuestion,.arkToast,.panel,.phoneNav"))
          entries.add(el);
      }
    if (!entries.size) return;
    const targets = [...entries].slice(0, 8);
    gsap.fromTo(
      targets,
      { "--ark-rise": "9px", opacity: 0.35 },
      {
        "--ark-rise": "0px",
        opacity: 1,
        duration: 0.32,
        ease: "power3.out",
        stagger: 0.026,
        overwrite: "auto",
        clearProps: "--ark-rise,opacity",
      },
    );
  });
  observer.observe(document.body, { childList: true, subtree: true });
  const tap = (e: Event) => {
    if (!(e.target instanceof Element)) return;
    const el = e.target.closest<HTMLElement>("button:enabled");
    if (
      !el ||
      !el.matches(
        ".primary,.icon,.nav button,.tabs button,.phoneNav button,.brand,.capture",
      )
    )
      return;
    gsap.fromTo(
      el,
      { "--ark-press": 0.94 },
      {
        "--ark-press": 1,
        duration: 0.28,
        ease: "back.out(1.8)",
        overwrite: "auto",
        clearProps: "--ark-press",
      },
    );
  };
  document.addEventListener("pointerdown", tap, { passive: true });
  return () => {
    observer.disconnect();
    document.removeEventListener("pointerdown", tap);
  };
}
let dispose = install();
preference.addEventListener("change", () => {
  dispose();
  dispose = install();
});
