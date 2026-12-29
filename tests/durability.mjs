import { DatabaseSync } from "node:sqlite";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

// Only the parent creates a test directory. The child can open a fresh fixture once.
if (process.argv[2] === "writer") {
  const db = new DatabaseSync("fixture.sqlite");
  db.exec(
    "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA cache_size=8;",
  );
  for (const v of ["001", "002", "003", "004", "005"])
    db.exec(
      readFileSync(new URL("../host/" + v + ".sql", import.meta.url), "utf8"),
    );
  db.exec(
    "INSERT INTO records VALUES('task','Task','Committed','2027-01-01','','{}'); BEGIN IMMEDIATE; UPDATE records SET title='Pending';",
  );
  db.exec(
    "INSERT INTO documents VALUES('task',json_object('rich',hex(zeroblob(1000000))))",
  );
  process.exit(73);
}
const root = mkdtempSync(join(tmpdir(), "Ark-WAL-"));
try {
  const child = spawnSync(
    process.execPath,
    [fileURLToPath(import.meta.url), "writer"],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(child.status, 73, child.stderr);
  const db = new DatabaseSync(join(root, "fixture.sqlite"));
  try {
    assert.equal(
      db.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    assert.equal(
      db.prepare("SELECT title FROM records").get().title,
      "Committed",
    );
    assert.equal(
      db.prepare("SELECT title FROM search").get().title,
      "Committed",
    );
    assert.equal(db.prepare("SELECT * FROM documents").get(), undefined);
  } finally {
    db.close();
  }
  console.log("PASS interrupted SQLite write recovery");
} finally {
  rmSync(root, { recursive: true, force: true });
}
