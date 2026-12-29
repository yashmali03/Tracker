import { clockLabel } from "./clock";
import { useState, useEffect, useRef, ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  LockKeyhole,
  ArrowRight,
  Delete,
  KeyRound,
  ShieldCheck,
  CalendarCheck2,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { call, desktop, useApp, set, get, notify } from "./store";
import { Panel } from "./ui";
import { mobile } from "./store";
import { WindowButton } from "./Desktop";
export const digits = (s: string) => s.replace(/[^0-9]/g, "").slice(0, 4);
type Login = { day: string; first: string; last: string; count: number };
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
export async function lock() {
  if (!desktop || get().busy) return;
  await call("lock");
  set({ locked: true });
}
export function Access({ children }: { children: ReactNode }) {
  const [started, start] = useState(!desktop);
  const locked = useApp((s) => s.locked);
  return (
    <>
      {started && children}
      {locked && (
        <PinScreen
          onEnter={() => {
            start(true);
            set({ locked: false });
          }}
        />
      )}
    </>
  );
}
function PinScreen({ onEnter }: { onEnter: () => void }) {
  const [setup, configure] = useState<boolean>(),
    [pin, change] = useState(""),
    [first, setConfirmation] = useState(""),
    [error, show] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "F11" || e.key === "Escape") {
        e.preventDefault();
        call(e.key === "F11" ? "toggleScreen" : "screen", false).catch((e) =>
          show(message(e)),
        );
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);
  const input = useRef<HTMLInputElement>(null);
  const [clock, tick] = useState(new Date());
  useEffect(() => {
    call<boolean>("configured")
      .then((enabled) => configure(!enabled))
      .catch((e) => show(message(e)));
    const t = setInterval(() => tick(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!busy) input.current?.focus();
  }, [setup, busy, first]);
  function reset() {
    change("");
    show("");
    setConfirmation("");
  }
  async function submit() {
    if (pin.length !== 4 || busy || setup === undefined) return;
    if (setup && !first) {
      setConfirmation(pin);
      change("");
      show("");
      return;
    }
    if (setup && pin !== first) {
      reset();
      show("PINs did not match. Choose your PIN again.");
      return;
    }
    wait(true);
    show("");
    try {
      await call(setup ? "setupPin" : "unlock", pin);
      onEnter();
    } catch (e) {
      show(message(e));
      change("");
      setConfirmation("");
      wait(false);
    }
  }
  const heading = setup
    ? first
      ? "Confirm your PIN"
      : "Create your PIN"
    : "Welcome back";
  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Content
          className="pinWall"
          onEscapeKeyDown={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            input.current?.focus();
          }}
        >
          <div className="pinBar">
            <span>
              <svg aria-hidden width="33" height="32" viewBox="0 0 40 36">
                <path
                  fill="currentColor"
                  d="M1 33 19 2h4l17 31h-8L21 12 9 33Zm13 0 7-13 7 13Z"
                />
              </svg>
              ARK OS
            </span>
            <WindowButton />
          </div>
          <form
            className="unlock"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="pinDate">{format(clock, "EEEE, MMMM d")}</div>
            <div className="pinEmblem">
              <LockKeyhole />
            </div>
            <Dialog.Title>
              {setup === undefined ? "Opening ARK OS" : heading}
            </Dialog.Title>
            <Dialog.Description>
              {setup
                ? first
                  ? "Enter the same four digits again."
                  : "Choose four digits to unlock this workspace."
                : "Enter your four-digit PIN to log in."}
            </Dialog.Description>
            <label className="pinCells">
              <input
                ref={input}
                aria-label="Four-digit PIN"
                autoComplete="off"
                type="password"
                inputMode={mobile ? "none" : "numeric"}
                maxLength={4}
                value={pin}
                readOnly={busy}
                onChange={(e) => {
                  show("");
                  change(digits(e.target.value));
                }}
              />
              {[0, 1, 2, 3].map((n) => (
                <span
                  key={n}
                  aria-hidden
                  className={n === pin.length ? "cursor" : ""}
                >
                  {pin.length > n ? "●" : ""}
                </span>
              ))}
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="keypad">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <button
                  type="button"
                  tabIndex={-1}
                  key={n}
                  disabled={busy}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    change(digits(pin + n));
                    show("");
                    input.current?.focus();
                  }}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                disabled={busy}
                aria-label="Remove last digit"
                onClick={() => {
                  change(pin.slice(0, -1));
                  input.current?.focus();
                }}
              >
                <Delete />
              </button>
              <button
                type="button"
                tabIndex={-1}
                disabled={busy}
                onClick={() => {
                  change(digits(pin + "0"));
                  input.current?.focus();
                }}
              >
                0
              </button>
              <button
                type="submit"
                className="primary"
                aria-label={
                  busy
                    ? "Checking"
                    : setup
                      ? first
                        ? "Save PIN"
                        : "Continue"
                      : "Unlock"
                }
                disabled={busy || pin.length !== 4}
              >
                <ArrowRight />
              </button>
            </div>
            {first && (
              <button type="button" className="link" onClick={reset}>
                Start over
              </button>
            )}
            <small>
              {busy
                ? "Checking…"
                : setup
                  ? "You can change this PIN in Settings."
                  : "Press Enter or select the arrow to unlock."}
            </small>
          </form>
          <div className="pinBase">
            <ShieldCheck />
            Local login · One entry per day
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Startup() {
  const [old, current] = useState(""),
    [pin, update] = useState(""),
    [again, setConfirmation] = useState(""),
    [error, show] = useState(""),
    [busy, wait] = useState(false);
  const [days, list] = useState<Login[]>([]),
    [n, more] = useState(7);
  const locked = useApp((s) => s.locked);
  useEffect(() => {
    if (locked) {
      current("");
      update("");
      setConfirmation("");
      return;
    }
    call<Login[]>("logins")
      .then(list)
      .catch((e) => show(message(e)));
  }, [locked]);
  const field = (label: string, value: string, change: (v: string) => void) => (
    <label>
      {label}
      <input
        required
        type="password"
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9]{4}"
        minLength={4}
        maxLength={4}
        value={value}
        onChange={(e) => change(digits(e.target.value))}
      />
    </label>
  );
  return (
    <div className="columns">
      <Panel
        title="Daily PIN"
        icon={<KeyRound />}
        action={<button onClick={lock}>Lock now</button>}
      >
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (pin !== again) return show("New PINs do not match.");
            if (pin === old) return show("Choose a different PIN.");
            wait(true);
            show("");
            try {
              await call("changePin", { old, pin });
              current("");
              update("");
              setConfirmation("");
              notify("PIN changed");
            } catch (e) {
              show(message(e));
            } finally {
              wait(false);
            }
          }}
        >
          {field("Current PIN", old, current)}
          {field("New four-digit PIN", pin, update)}
          {field("Confirm new PIN", again, setConfirmation)}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            Change PIN
          </button>
          <small>
            The PIN locks the app on launch and when the local date changes. It
            does not encrypt your files. Login history and PIN settings stay on
            this PC outside planner backups.
          </small>
        </form>
      </Panel>
      <Panel title="Login history" icon={<CalendarCheck2 />}>
        <p>
          First login each day · {days.length} recorded{" "}
          {days.length === 1 ? "day" : "days"}
        </p>
        {days.slice(0, n).map((r) => (
          <div className="record" key={r.day}>
            <b className="grow">
              {format(parseISO(r.day), "EEE, MMM d, yyyy")}
            </b>
            <time>{clockLabel(r.first.slice(11, 16))}</time>
            <small>
              {r.count} {r.count === 1 ? "unlock" : "unlocks"}
            </small>
          </div>
        ))}
        {n < days.length && (
          <button onClick={() => more(n + 30)}>Show earlier logins</button>
        )}
      </Panel>
    </div>
  );
}
