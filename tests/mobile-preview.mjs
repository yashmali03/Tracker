import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await browser.newPage({
    viewport: { width: 412, height: 915 },
    isMobile: true,
    hasTouch: true,
  });
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(String(e));
    console.log(String(e));
  });
  await p.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const path = resolve("dist", "." + url.pathname);
    if (
      url.host === "ark.invalid" &&
      path.startsWith(resolve("dist")) &&
      existsSync(path)
    )
      await route.fulfill({ path });
    else await route.abort();
  });
  await p.addInitScript(() => {
    const rows = new Map();
    let pin = "";
    let paired = false,
      baseline = [];
    window.ArkNative = {
      send: (s) => {
        const { op, data, id } = JSON.parse(s);
        let value = true;
        if (op === "configured") value = !!pin;
        if (op === "setupPin") pin = data;
        if (op === "all" || op === "export")
          value = Array.from(rows.values()).map((x) => JSON.stringify(x));
        if (op === "save") for (const r of data) rows.set(r.id, r);
        if (op === "syncPair") paired = true;
        if (op === "syncInfo" || op === "syncPair")
          value = paired
            ? { host: "192.168.1.20", device: "Test PC" }
            : { host: "", device: "" };
        if (op === "syncBase") value = baseline.map((x) => JSON.stringify(x));
        if (op === "syncSend") {
          window.transferred = data.changes.map((x) => x.row.title);
          value = {
            rows: [
              ...data.changes.map((x) => x.row),
              {
                id: "sample",
                kind: "Task",
                title: "Desktop test",
                created: "2026-10-01T10:00:00.000Z",
                updated: "2026-10-01T10:00:00.000Z",
              },
            ],
            conflicts: [],
          };
        }
        if (op === "syncApply") {
          baseline = data.base;
          for (const r of data.rows) rows.set(r.id, r);
        }
        if (op === "history" || op === "logins") value = [];
        setTimeout(() => window.arkReceive({ id, value }), 5);
      },
    };
  });
  await p.goto("https://ark.invalid/index.html");
  const click = async (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.getByText("Create your PIN").waitFor();
  await p.screenshot({ path: ".tools/android-pin.png" });
  for (let j = 0; j < 2; j++) {
    for (const n of "7150") await click(n);
    await click(j ? "Save PIN" : "Continue");
  }
  await p.locator(".hero").waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: "mobile-preview.png" });
  async function measure(name) {
    const overflow = await p.evaluate(() => {
      const m = document.querySelector("main");
      return [
        m.scrollWidth - m.clientWidth,
        document.documentElement.scrollWidth - innerWidth,
      ];
    });
    console.log(name, overflow);
    assert.ok(
      overflow.every((x) => x <= 1),
      "Horizontal overflow on " + name,
    );
  }
  for (const width of [320, 360, 393, 412, 432]) {
    await p.setViewportSize({ width, height: 850 });
    await measure("Home " + width);
  }
  await p.setViewportSize({ width: 835, height: 350 });
  await measure("Landscape");
  await p.setViewportSize({ width: 393, height: 800 });
  await p
    .getByRole("button", { name: /Daily brief/i })
    .first()
    .click();
  await p.locator(".rhythm").waitFor();
  await click("Home");
  await click("More");
  await p.evaluate(() => window.arkReceive({ id: -5 }));
  await p.locator("[role=dialog]").waitFor({ state: "hidden" });
  await p.locator(".phoneProgress button").nth(1).click();
  await p
    .getByRole("heading", { name: "Habits", exact: true })
    .first()
    .waitFor();
  await click("Home");
  await click("Add");
  await p.getByLabel("Quick entry").fill("Phone test tomorrow");
  await click("Save task");
  await click("Plan");
  await p.getByText("Phone test", { exact: true }).first().waitFor();
  await measure("Tasks");
  await click("Money");
  await p.getByText("Outlook", { exact: true }).waitFor();
  await measure("Budget");
  await click("More");
  await click("Settings");
  await click("Devices");
  await p.getByLabel("Desktop IPv4 address").fill("192.168.1.20");
  await p.getByLabel("Code displayed on desktop").fill("CAFE");
  await measure("Pairing");
  await p.screenshot({ path: ".tools/android-pair.png" });
  await click("Pair & sync");
  await p.getByText("Sync complete").waitFor();
  assert.deepEqual(await p.evaluate(() => window.transferred), ["Phone test"]);
  await click("Plan");
  await p.getByText("Desktop test", { exact: true }).first().waitFor();
  console.log("Mobile bridge mock push and pull passed");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
