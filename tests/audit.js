// Run against the actual static copy, without a service worker for fault injection.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
export async function audit(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 375, height: 780 },
    serviceWorkers: "block",
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(5000);
  try {
    const errors = [],
      requests = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (req) => requests.push(req.url()));
    page.on("dialog", (d) => d.accept());
    let damaged = true,
      failExport = true;
    await page.route("**/medicines.json", (route) =>
      damaged ? route.fulfill({ json: { products: [] } }) : route.continue(),
    );
    await page.route("**/vendor/pdfmake.min.js", (route) =>
      failExport ? route.abort() : route.continue(),
    );
    await page.goto(url);
    await page.addScriptTag({ path: axePath });
    const click = (selector) => page.locator(selector).first().click();
    const select = (key, label) => page.selectOption("#" + key, { label });
    const fill = (id, value) => page.fill("#" + id, value);
    let scans = 0;
    async function check(name) {
      const issues = await page.evaluate(async () => {
        const config = {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
          },
        };
        const report = await window.axe.run(document, config);
        return report.violations.map((v) => [v.id, v.nodes[0].target]);
      });
      assert.deepEqual(issues, [], name + " " + JSON.stringify(issues));
      assert(
        await page.evaluate(() =>
          ["#workspace", "dialog[open]"].every((s) => {
            const el = document.querySelector(s);
            return !el || el.scrollWidth <= el.clientWidth + 1;
          }),
        ),
        name + " width",
      );
      scans++;
    }
    await page.waitForSelector("[data-action=reload]");
    damaged = false;
    await click("[data-action=reload]");
    await page.waitForSelector(".medicine");
    await check("Mobile workspace");
    await click("#settings");
    await check("Settings");
    await select("theme", "Dark");
    await click("#close");
    await check("Dark workspace");
    await click("#profile");
    await check("Profile");
    await fill("doctor", "Example Clinician");
    await fill("registration", "QA-ONLY");
    await fill("clinic", "Fictional Clinic");
    await select("paper", "LETTER");
    await page.setInputFiles("#logo", {
      name: "fake.png",
      mimeType: "image/png",
      buffer: Buffer.from("invalid"),
    });
    await page.waitForSelector("#logo + .error:not(:empty)");
    await click("#saveDoctor");
    await fill("patient", "Sample-Identifier");
    await fill("date", "2026-01-01");
    await fill("birth", "2026-02-01");
    await click("#review");
    assert.equal(await page.getAttribute("#birth", "aria-invalid"), "true");
    await fill("birth", "2025-12-31");
    assert.equal(await page.inputValue("#age"), "1");
    assert.equal(await page.inputValue("#ageUnit"), "Days");
    await click("#expand");
    await fill("mrn", "FIXTURE-784");
    await fill("clinical", "Private note QA");
    await fill("phone", "12");
    await click("#review");
    assert.equal(await page.getAttribute("#phone", "aria-invalid"), "true");
    await fill("phone", "");
    await select("allergy", "Known allergies");
    await fill("allergens", "amoxicillin");
    let lookups = 0;
    await page.route("**/REST/drugs.json*", (route) => {
      lookups++;
      return route.fulfill({
        headers: { "Access-Control-Allow-Origin": "*" },
        json: { drugGroup: { name: null } },
      });
    });
    await click("#source");
    await click("#live");
    await click("[data-action=done]");
    await page.keyboard.press("Control+k");
    assert.equal(await page.evaluate(() => document.activeElement.id), "query");
    for (const value of [
      "Sample-Identifier",
      "FIXTURE-784",
      "Private note QA",
    ]) {
      await fill("query", value);
      await page.waitForTimeout(340);
      assert.match(await page.innerText("#feedback"), /Local search only/);
    }
    assert.equal(lookups, 0);
    await fill("query", "zzzz");
    await page.waitForSelector('[data-action="all"]');
    await check("No results");
    await fill("query", "amoxicillin");
    await page.getByText(/No live products/).waitFor();
    await click("#filters");
    await check("Filters");
    await click('input[value="Oral"]');
    await click('input[value="Oral Capsule"]');
    await click('[data-action="applyFilters"]');
    assert.equal(await page.locator(".medicine").count(), 2);
    await click('[data-action="clearFilters"]');
    await page.focus("#query");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    assert.equal(
      await page.getAttribute("#query", "aria-activedescendant"),
      null,
    );
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await click('#content [data-action="add:308191"]');
    await check("Medicine");
    await fill("dose", "1.00");
    await select("change", "amoxicillin 250 MG Oral Capsule");
    assert.equal(await page.inputValue("#dose"), "");
    await fill("dose", ".2500");
    await select("unit", "mg");
    await select("frequency", "As needed");
    await select("route", "Oral");
    await select("period", "Single administration");
    await fill("quantity", "2");
    await select("quantityUnit", "capsule(s)");
    await click("#commit");
    assert.equal(await page.getAttribute("#custom", "aria-invalid"), "true");
    await fill("custom", "Fictional directions");
    await fill("instructions", "Audit instructions");
    await click("#commit");
    await click("#jump");
    await click("#preview");
    const preview = await page.innerText("#livePaper");
    for (const phrase of [
      "DRAFT",
      "250 MG Oral Capsule",
      "Dose 0.25 mg",
      "As needed",
      "Fictional directions",
      "Audit instructions",
      "Known allergies",
      "FIXTURE-784",
    ])
      assert(preview.includes(phrase), phrase);
    assert(!preview.includes("Private note QA"));
    assert(preview.includes("1 day") && !preview.includes("1 days"));
    await page.keyboard.press("Control+Enter");
    await check("Clinical review");
    assert.match(await page.innerText("#content"), /Possible allergy match/);
    await click("#confirm");
    await click("#finalize");
    await check("Final document");
    await click('[data-action="download"]');
    await page.getByText(/Export canceled/).waitFor();
    failExport = false;
    const pending = page.waitForEvent("download");
    await click('[data-action="download"]');
    const download = await pending;
    await download.saveAs("/tmp/letter.pdf");
    const ref = download.suggestedFilename().slice(13, -4);
    assert((await page.innerText("#content")).includes(ref));
    await click("#close");
    await fill("patient", "Updated Example");
    assert.equal(await page.innerText("#status"), "Ready for review");
    assert(!(await page.innerText("#livePaper")).includes(ref));
    assert.equal(await page.innerHTML("#print"), "");
    const stored = await page.evaluate(() =>
      JSON.stringify([localStorage, sessionStorage, location.href]),
    );
    assert.doesNotMatch(
      stored + decodeURIComponent(requests.join(" ")),
      /Sample-Identifier|FIXTURE-784|Private note QA|Updated Example|Fictional directions/i,
    );
    await click("#reset");
    assert.equal(await page.inputValue("#mrn"), "");
    assert.equal(await page.inputValue("#clinical"), "");
    await page.setViewportSize({ width: 768, height: 1024 });
    await check("Tablet");
    await click("#templates");
    await check("Templates");
    await click("#close");
    await page.setViewportSize({ width: 1280, height: 900 });
    await check("Desktop");
    assert.deepEqual(errors, []);
    console.log(
      scans,
      "accessibility and layout checks passed, mobile workflow and fault recovery passed",
    );
  } finally {
    await page.close();
  }
}
