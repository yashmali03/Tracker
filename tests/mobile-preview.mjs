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
  const serve = async (route) => {
    const url = new URL(route.request().url());
    const path = resolve("dist", "." + url.pathname);
    if (
      url.host === "ark.invalid" &&
      path.startsWith(resolve("dist")) &&
      existsSync(path)
    )
      await route.fulfill({ path });
    else await route.abort();
  };
  await p.route("**/*", serve);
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
        if (op === "syncPair") {
          paired = true;
          window.automatic = true;
          window.pairData = data;
        }
        if (op === "syncCloudJoin") window.internet = true;
        if (op === "syncInfo" || op === "syncPair")
          value = paired
            ? {
                host: "192.168.1.20",
                device: "Test PC",
                cloud: window.automatic,
                relay: window.automatic,
                pending: window.internet,
              }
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
        if (op === "syncSend" && window.internet) value = { pending: true };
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
  assert.match(
    await p.locator(".sceneClock").innerText(),
    /\d{1,2}:\d{2}\s*(AM|PM)/,
  );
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
  for (const width of [320, 393]) {
    await p.setViewportSize({ width, height: 800 });
    await measure("Habits " + width);
    const date = await p
      .locator(".recordFilters input[type=date]")
      .boundingBox();
    assert.ok(date.width >= 132 && date.height >= 38, "Date filter collapsed");
    assert.ok(
      await p
        .locator("main .tabs")
        .first()
        .evaluate((tabs) => tabs.scrollWidth <= tabs.clientWidth + 1),
    );
  }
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
  const code = Buffer.from(Array.from({ length: 80 }, (_, i) => i)).toString(
      "base64",
    ),
    host = "relay";
  // Exercise the desktop UI with no LAN address. Feed its real SVG to the
  // simulated phone camera, including the quiet zone and the rendered size.
  const pc = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  pc.setDefaultTimeout(7000);
  await pc.route("**/*", serve);
  await pc.addInitScript((secret) => {
    let receive,
      invitation = "";
    window.chrome.webview = {
      addEventListener: (_, fn) => {
        receive = fn;
      },
      postMessage: ({ op, id }) => {
        let value = true;
        if (op === "configured") value = false;
        if (["all", "export", "logins", "history"].includes(op)) value = [];
        if (op === "syncInvite") invitation = secret;
        if (op === "syncPause") invitation = "";
        if (op.startsWith("sync"))
          value = {
            invitation,
            host: "",
            device: "",
            addresses: [],
            active: !!invitation,
          };
        setTimeout(() => receive({ data: { id, value } }), 5);
      },
    };
  }, code);
  await pc.goto("https://ark.invalid/index.html");
  const push = (name) =>
    pc.getByRole("button", { name, exact: true }).first().click();
  for (let j = 0; j < 2; j++) {
    await pc.locator(".pinCells input").fill("7150");
    await push(j ? "Save PIN" : "Continue");
  }
  await pc.locator(".hero").waitFor();
  await push("Settings");
  await push("Devices");
  await push("Pair phone");
  const qr = await pc
    .locator(".pairQR svg")
    .evaluate((el) => new XMLSerializer().serializeToString(el));
  assert.equal(await pc.getByText("Wi-Fi address").count(), 0);
  await push("Cancel pairing");
  await pc.locator(".pairQR svg").waitFor({ state: "hidden" });
  await pc.close();
  await p.evaluate(async (svg) => {
    const picture = new Image();
    picture.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 480;
    const ctx = canvas.getContext("2d");
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = canvas.captureStream(15);
      window.track = stream.getVideoTracks()[0];
      const id = setInterval(() => {
        ctx.drawImage(picture, 0, 0);
        if (window.track.readyState === "ended") clearInterval(id);
      }, 60);
      return stream;
    };
  }, qr);
  await measure("Pairing");
  await p.screenshot({ path: ".tools/android-pair.png" });
  await click("Scan desktop QR");
  await p.getByText("Pair with this PC?", { exact: true }).waitFor();
  assert.equal(await p.evaluate(() => window.track.readyState), "ended");
  await click("Pair devices");
  await p.getByText("Sync complete").waitFor();
  assert.deepEqual(await p.evaluate(() => window.pairData), { host, code });
  assert.deepEqual(await p.evaluate(() => window.transferred), ["Phone test"]);
  await p.getByText("Sync anywhere", { exact: true }).waitFor();
  await p.evaluate(() => {
    window.internet = true;
  });
  await click("Sync now");
  await p.getByText("Uploaded · waiting for PC to collect changes").waitFor();
  await measure("Internet sync");
  await p.emulateMedia({ reducedMotion: "reduce" });
  await click("Plan");
  assert.equal(await p.locator("[style*='--ark-rise']").count(), 0);
  await p.getByText("Desktop test", { exact: true }).first().waitFor();
  console.log("Mobile bridge mock push and pull passed");
  await p.setViewportSize({ width: 320, height: 800 });
  await p.getByText("Phone test", { exact: true }).first().click();
  const schedule = p.getByRole("tab", { name: "Schedule" });
  await schedule.click();
  const field = (name) => p.getByLabel(name, { exact: true });
  await field("Start time hour").selectOption("12");
  await field("Start time minute").selectOption("05");
  await field("Start time AM or PM").selectOption("AM");
  await field("Local reminder date").fill("2099-01-31");
  await field("Local reminder hour").selectOption("12");
  await field("Local reminder minute").selectOption("45");
  await field("Local reminder AM or PM").selectOption("PM");
  for (const group of await p.locator(".clockField:visible").all()) {
    assert.ok(
      await group.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  await click("Save");
  await p.locator(".recordForm").waitFor({ state: "hidden" });
  await p.getByText("Phone test", { exact: true }).first().click();
  await schedule.click();
  assert.equal(await field("Start time hour").inputValue(), "12");
  assert.equal(await field("Start time AM or PM").inputValue(), "AM");
  assert.equal(await field("Start time minute").inputValue(), "05");
  assert.equal(await field("Local reminder date").inputValue(), "2099-01-31");
  assert.equal(await field("Local reminder minute").inputValue(), "45");
  assert.equal(await field("Local reminder AM or PM").inputValue(), "PM");
  console.log("Mobile midnight start and noon reminder edit passed");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
