import { useEffect, useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { create } from "zustand";
import { CircleHelp, Info, Trash2, TriangleAlert, X } from "lucide-react";
import { call, fail, get, notify, set, useApp } from "./store";
import "./feedback.css";

type Question = {
  title: string;
  message: string;
  action: string;
  danger: boolean;
  resolve: (answer: boolean) => void;
  previous: HTMLElement | null;
};
const useQuestion = create<{ current?: Question }>(() => ({}));
export function ask(
  title: string,
  message: string,
  action: string,
  danger = false,
) {
  if (useQuestion.getState().current || get().locked)
    return Promise.resolve(false);
  const previous = document.activeElement as HTMLElement | null;
  return new Promise<boolean>((resolve) =>
    useQuestion.setState({
      current: { title, message, action, danger, resolve, previous },
    }),
  );
}
function answer(ok: boolean) {
  const q = useQuestion.getState().current;
  if (!q) return;
  useQuestion.setState({ current: undefined });
  q.resolve(ok && !get().locked);
}
export function Feedback() {
  const q = useQuestion((s) => s.current);
  const { locked, notice } = useApp();
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (locked) answer(false);
  }, [locked]);
  useEffect(() => {
    const quit = async () => {
      if (
        await ask(
          "Quit ARK OS?",
          "Your unsaved changes will be lost.",
          "Discard and quit",
          true,
        )
      )
        call("quitApproved").catch(fail);
    };
    function invalid(e: Event) {
      const el = e.target;
      if (!(
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement
      ))
        return;
      e.preventDefault();
      if (
        el.form &&
        Array.from(el.form.elements).find(
          (field) =>
            "willValidate" in field &&
            field.willValidate &&
            "validity" in field &&
            !(field.validity as ValidityState).valid,
        ) !== el
      )
        return;
      const label =
        el.getAttribute("aria-label") ||
        el.labels?.[0]?.firstChild?.textContent?.trim();
      notify((label ? label + " · " : "") + el.validationMessage);
      requestAnimationFrame(() => el.focus());
    }
    window.addEventListener("ark-quit", quit);
    document.addEventListener("invalid", invalid, true);
    return () => {
      window.removeEventListener("ark-quit", quit);
      document.removeEventListener("invalid", invalid, true);
    };
  }, []);
  if (locked) return null;
  return (
    <>
      {notice && !q && (
        <div role="status" className="toast arkToast">
          <Info aria-hidden />
          <span>{notice}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => set({ notice: "" })}
          >
            <X />
          </button>
        </div>
      )}
      {q && (
        <Dialog.Root
          open
          onOpenChange={(open) => {
            if (!open) answer(false);
          }}
        >
          <Dialog.Portal>
            <Dialog.Overlay className="arkShade" />
            <Dialog.Content
              role="alertdialog"
              className={"arkQuestion" + (q.danger ? " danger" : "")}
              onOpenAutoFocus={(e) => {
                e.preventDefault();
                cancel.current?.focus();
              }}
              onCloseAutoFocus={(e) => {
                e.preventDefault();
                if (!get().locked && q.previous?.isConnected)
                  q.previous.focus();
              }}
              onPointerDownOutside={(e) => e.preventDefault()}
            >
              <div className="arkSymbol">
                {q.action.startsWith("Delete") ||
                q.action.startsWith("Remove") ? (
                  <Trash2 />
                ) : q.danger ? (
                  <TriangleAlert />
                ) : (
                  <CircleHelp />
                )}
              </div>
              <Dialog.Title>{q.title}</Dialog.Title>
              <Dialog.Description>{q.message}</Dialog.Description>
              <div className="arkDecisions">
                <button
                  ref={cancel}
                  type="button"
                  onClick={() => answer(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="primary"
                  onClick={() => answer(true)}
                >
                  {q.action}
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  );
}
