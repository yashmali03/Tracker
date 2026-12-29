import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { call, notify, useApp } from "./store";
import { ask } from "./Feedback";
import { Modal } from "./ui";
export function ProtectedBackup({
  file,
  close,
  refresh,
}: {
  file: string;
  close: () => void;
  refresh: () => void;
}) {
  const [password, enter] = useState(""),
    [again, repeat] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const locked = useApp((s) => s.locked);
  useEffect(() => {
    if (locked) {
      enter("");
      repeat("");
      close();
    }
  }, [locked]);
  if (locked) return null;
  return (
    <Modal
      title={file ? "Restore protected backup" : "Create protected backup"}
      close={() => {
        if (!busy) close();
      }}
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          if (!file && password !== again)
            return warn("Passwords do not match.");
          if (
            file &&
            !(await ask(
              "Restore protected backup?",
              "Replace planner data and settings with " +
                file +
                "? A local safety copy will be created first.",
              "Restore",
              true,
            ))
          )
            return;
          wait(true);
          warn("");
          try {
            await call(file ? "restoreProtected" : "protect", {
              file,
              password,
            });
            if (file) location.reload();
            else {
              refresh();
              close();
              notify("Protected backup saved in Backups");
            }
          } catch (e) {
            warn((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <p>
          {file
            ? file
            : "Choose a separate password of at least 12 characters. Store it safely. Lost passwords cannot be recovered."}
        </p>
        <label>
          Backup password
          <input
            type="password"
            required
            minLength={12}
            maxLength={256}
            autoComplete="off"
            value={password}
            onChange={(e) => enter(e.target.value)}
          />
        </label>
        {!file && (
          <label>
            Confirm backup password
            <input
              type="password"
              required
              minLength={12}
              maxLength={256}
              autoComplete="off"
              value={again}
              onChange={(e) => repeat(e.target.value)}
            />
          </label>
        )}
        <small>
          Only the .ark file is encrypted. Your live data and ordinary backups
          remain unencrypted. Maximum database size 128 MiB.
        </small>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          <ShieldCheck />
          {busy ? "Working…" : file ? "Restore backup" : "Create backup"}
        </button>
      </form>
    </Modal>
  );
}
