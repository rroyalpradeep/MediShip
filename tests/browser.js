import { writeFile } from "node:fs/promises";
import { audit } from "./audit.js";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
const server = spawn(
  "python3",
  ["-m", "http.server", "8421", "--bind", "127.0.0.1", "--directory", "dist"],
  { stdio: "ignore" },
);
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 980 } });
  p.setDefaultTimeout(3500);
  const errors = [];
  const consoleErrors = [];
  p.on("console", (msg) => {
    if (msg.type() === "error" && !msg.text().includes("429"))
      consoleErrors.push([msg.text(), msg.location().url]);
  });
  p.on("pageerror", (err) => {
    errors.push(err.message);
    console.error(err.message);
  });
  p.on("response", (res) => {
    if (res.status() >= 400 && !res.url().includes("rxnav"))
      errors.push(res.url());
  });
  p.on("dialog", (d) => d.accept());
  await wait(250);
  const url = "http://127.0.0.1:8421/MediShip/";
  await p.goto(url);
  await p.waitForSelector(".medicine");
  assert.match(
    await p.innerText(".demo-notice"),
    /DEMO ONLY\. FICTIONAL DATA\. NOT FOR PATIENT CARE\./,
  );
  await p.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
    null,
    { timeout: 15000 },
  );
  await p.reload();
  await p.waitForSelector(".medicine");
  for (const width of [1440, 320, 375, 390, 768, 1024, 1280, 1920]) {
    await p.setViewportSize({ width, height: 930 });
    await p.screenshot({ path: "/tmp/ui" + width + ".png" });
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector("#workspace").scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
  }
  await p.setViewportSize({ width: 1280, height: 900 });
  const click = (s) => p.locator(s).first().click(),
    fill = (k, v) => p.fill("#" + k, v),
    select = (k, v) => p.selectOption("#" + k, { label: v });
  await click("#source");
  await click("#live");
  await click("[data-action=done]");
  const live = p
    .waitForResponse((r) => r.url().includes("rxnav"), { timeout: 8500 })
    .catch(() => null);
  await fill("query", "amoxicillin");
  const response = await live;
  console.log("RxNav browser status", response?.status() ?? "unreachable");
  if (response?.ok()) {
    await p.waitForFunction(
      () =>
        !document.querySelector(".loading") &&
        document.querySelector("#total").textContent.split(" ")[0] > 3,
    );
    assert.match(await p.innerText("#results"), /RxNav/);
  }
  await p.route("**/REST/drugs.json*", (route) =>
    route.fulfill({
      status: 429,
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
  await fill("query", "aceta");
  await fill("query", "acetaminophen");
  await p.getByText(/RxNav rate limited/).waitFor({ timeout: 8000 });
  assert((await p.locator(".medicine").count()) > 0);
  await click("#source");
  await click("#live");
  await click("[data-action=done]");
  await click("#filters");
  await click('input[value="Oral Tablet"]');
  await click("[data-action=applyFilters]");
  await click('[data-action="favorite:198440"]');
  await click("#favorites");
  assert.equal(await p.locator(".medicine").count(), 1);
  await click("#home");
  await click("#review");
  assert.equal(await p.getAttribute("#patient", "aria-invalid"), "true");
  await fill("patient", "Fictional Test Person");
  await fill("birth", "2000-02-01");
  await select("allergy", "Known allergies");
  await fill("allergens", "Acetaminophen");
  await click("#profile");
  await fill("doctor", "Fictional Clinician");
  await fill("registration", "TEST-ONLY");
  await click("#saveDoctor");
  async function add(id) {
    await click('[data-action="add:' + id + '"]');
    await click("#commit");
    assert.equal(await p.getAttribute("#dose", "aria-invalid"), "true");
    await fill("dose", ".50");
    await select("unit", "mg");
    await select("route", "Oral");
    await select("frequency", "Once daily");
    await select("period", "Days");
    await fill("duration", "2");
    await fill("quantity", "2");
    await select("quantityUnit", "tablet(s)");
    await click("#commit");
  }
  await fill("query", "paracetamol 500");
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  await p.waitForSelector("dialog[open]");
  await p.keyboard.press("Escape");
  await add("198440");
  await add("209459");
  assert.match(await p.innerText("#alerts"), /Duplicate ingredient/);
  assert.match(await p.innerText("#alerts"), /allergy match/);
  await click('[data-action="up:1"]');
  assert.match(
    await p.locator("#items summary").first().innerText(),
    /Tylenol/,
  );
  await click('[data-action="down:0"]');
  assert.doesNotMatch(
    await p.locator("#items summary").first().innerText(),
    /Tylenol/,
  );
  await click('[data-action="up:1"]');
  await click('[data-action="delete:1"]');
  await click("[data-action=undo]");
  await click('[data-action="edit:0"]');
  await fill("dose", "0.75");
  await fill("instructions", "FICTIONAL PRIVATE TEXT");
  await click("#commit");
  await click("[data-action=saveTemplate]");
  await fill("templateName", "Test");
  await click("#save");
  assert.equal(await p.getAttribute("#templateName", "aria-invalid"), "true");
  await fill("templateName", "Structured set");
  await click("#save");
  assert.doesNotMatch(
    await p.evaluate(() => JSON.stringify(localStorage)),
    /Fictional Test Person|PRIVATE TEXT/,
  );
  await click("#templates");
  await click("#content summary");
  await click('[data-action="duplicate:0"]');
  assert.equal(await p.locator("#content details").count(), 2);
  await p.locator("#content summary").last().click();
  await click('[data-action="rename:1"]');
  await fill("templateName", "Revised set");
  await click("#save");
  await click("#templates");
  await p.getByText("Revised set").click();
  await click('[data-action="discard:1"]');
  assert.equal(await p.locator("#content details").count(), 1);
  await click("#content summary");
  await click('[data-action="apply:0"]');
  await click("#append");
  assert.equal(await p.innerText("#count"), "4");
  async function review() {
    await click("#review");
    assert(await p.isDisabled("#finalize"));
    await click("#confirm");
    await click("#finalize");
  }
  async function download(filename) {
    assert.match(
      await p.innerText("#content .paper"),
      /DEMO ONLY\. FICTIONAL DATA\. NOT FOR PATIENT CARE\./,
    );
    await writeFile(
      "/tmp/" + filename + "-preview.txt",
      await p.innerText("#content .paper"),
    );
    const dl = p.waitForEvent("download", { timeout: 24000 });
    await click("[data-action=download]");
    const file = await dl;
    assert.match(file.suggestedFilename(), /^Prescription_RX-/);
    await file.saveAs("/tmp/" + filename + ".pdf");
  }
  await review();
  await download("test");
  await p.evaluate(() => (window.print = () => (window.printRequested = true)));
  await click("[data-action=print]");
  assert(await p.evaluate(() => window.printRequested));
  await p.pdf({ path: "/tmp/print.pdf", preferCSSPageSize: true });
  await click("#close");
  await fill("patient", "Fictional Test Person II");
  assert.equal(await p.locator("#print").innerText(), "");
  for (let i = 0; i < 8; i++) {
    await click("#templates");
    await click("#content summary");
    await click('[data-action="apply:0"]');
    await click("#append");
  }
  await click('[data-action="edit:0"]');
  await fill(
    "instructions",
    "long instruction ".repeat(250) + "LAST-INSTRUCTION",
  );
  await click("#commit");
  await review();
  await download("long");
  const cacheKeys = await p.evaluate(async () =>
    Promise.all(
      (await caches.keys()).map(async (k) =>
        (await (await caches.open(k)).keys()).map((r) => r.url),
      ),
    ),
  );
  assert(cacheKeys.flat().length > 0);
  assert(cacheKeys.flat().every((key) => key.startsWith(url)));
  assert.doesNotMatch(
    JSON.stringify(cacheKeys),
    /Fictional|PRIVATE|[?#]|rxnav|\.pdf/i,
  );
  await p.pdf({ path: "/tmp/long-print.pdf", preferCSSPageSize: true });
  await click("#close");
  await click("#reset");
  assert.equal(await p.inputValue("#patient"), "");
  assert.equal(await p.innerText("#count"), "0");
  await p.emulateMedia({ colorScheme: "dark" });
  await p.reload();
  await p.waitForSelector(".medicine");
  await p.screenshot({ path: "/tmp/dark.png" });
  await p.context().setOffline(true);
  await p.reload();
  await fill("query", "metformin");
  await p.waitForSelector(".medicine");
  await fill("patient", "Offline Example");
  await click("#profile");
  await fill("doctor", "Test");
  await fill("registration", "TEST");
  await click("#saveDoctor");
  await add("861007");
  await click("#preview");
  await fill("patient", "Updated Example");
  assert.match(await p.innerText("#livePaper"), /Updated Example/);
  await review();
  await download("offline");
  await click("#close");
  await click("#reset");
  assert.equal(await p.locator("#livePaper").count(), 0);
  await p.context().setOffline(false);
  for (const path of ["about.html", "contact.html"]) await p.goto(url + path);
  await p.goto(url);
  await p.waitForSelector(".medicine");
  await click("#settings");
  await click('[data-action="erase"]');
  assert.equal(
    await p.evaluate(
      () =>
        Object.keys(localStorage).filter((k) => k.startsWith("mediship."))
          .length,
    ),
    0,
  );
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    };
  });
  await click('[data-action="favorite:198440"]');
  await p.waitForSelector("#toast");
  assert.match(await p.innerText("#toast"), /Storage unavailable/);
  console.log("Console errors excluding deliberate 429:", consoleErrors);
  assert.deepEqual(errors, []);
  assert.deepEqual(consoleErrors, []);
  await audit(browser, url);
  console.log("Browser checks passed");
} finally {
  await browser.close();
  server.kill();
}
