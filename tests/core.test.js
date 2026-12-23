import test from "node:test";
import assert from "node:assert/strict";
import data from "../medicines.json" with { type: "json" };
import {
  norm,
  product,
  search,
  parseRx,
  suggest,
  fresh,
  provider,
} from "../medicines.js";
import {
  age,
  decimal,
  positive,
  validate,
  validateItem,
  reference,
  warnings,
  directions,
  template,
} from "../clinical.js";
import { DEMO_NOTICE, documentData, preview, printRules } from "../document.js";
const rows = data.products.map((r) => product(r, data.updated));
const med = rows[0],
  line = {
    med,
    dose: ".20",
    unit: "mg",
    route: "Oral",
    frequency: "1-0-1",
    period: "Days",
    duration: "2",
    quantity: "3",
    quantityUnit: "tablet(s)",
  };
test("catalog records retain exact strength and separate ingredients", () => {
  assert.equal(rows.length, new Set(rows.map((x) => x.id)).size);
  assert.equal(norm(" 500MG  "), "500 mg");
  assert.deepEqual(
    rows.find((x) => x.id === "562508").ingredients.map((i) => i.strength),
    ["875 MG", "125 MG"],
  );
  assert.equal(product({ name: "aspirin", rxcui: "1" }), undefined);
  assert.equal(rows.find((x) => x.id === "1668238").route, "");
});
test("search, filters, spelling and ranking", () => {
  for (const q of [
    "acetaminophen",
    "paracetamol",
    "metformin 500mg",
    "cetirizine syrup",
    "eye drops",
    "amoxicillin 500",
    "tylenol",
    "sachet",
  ])
    assert(search(rows, q).length, q);
  assert.equal(
    search(rows, "amoxicillin", {
      form: ["Oral Capsule"],
      route: ["Oral"],
      strength: ["500 MG"],
    })[0].id,
    "308191",
  );
  assert.equal(search(rows, "amoxicillin")[0].generic, "amoxicillin");
  assert.equal(search(rows, "tylenol")[0].brand, "Tylenol");
  assert(suggest(rows, "amoxcillin").includes("amoxicillin"));
  assert.equal(search(rows, "amoxcillin").length, 0);
});
test("RxNav excludes ingredients, duplicates and missing properties", () => {
  const conceptProperties = [data.products[0], data.products[0], {}];
  assert.equal(
    parseRx({
      drugGroup: {
        conceptGroup: [
          { tty: "IN", conceptProperties },
          { tty: "SCD", conceptProperties },
        ],
      },
    }).length,
    1,
  );
  assert.throws(() => parseRx({}));
  assert(fresh({ version: 1, time: 10 }, 11));
  assert(!fresh({ version: 1, time: 0 }, 43200000));
  assert(!fresh({ version: 2, time: 10 }, 11));
});
test("rate limit prevents additional calls", async (t) => {
  const calls = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("", { status: 429 }),
  );
  const lookup = provider();
  for (const q of ["abc", "xyz"])
    await assert.rejects(
      lookup(q, new AbortController().signal),
      /Rate limited/,
    );
  assert.equal(calls.mock.callCount(), 1);
});
test("dates and units", () => {
  assert.deepEqual(age("2024-02-29", "2024-03-01"), [1, "Days"]);
  assert.deepEqual(age("2024-02-29", "2025-03-01"), [12, "Months"]);
  assert.deepEqual(age("2000-12-31", "2025-01-01"), [24, "Years"]);
  assert.equal(age("2025-02-29", "2026-01-01"), null);
  assert.equal(age("2028-01-01", "2026-01-01"), null);
});
test("precision, schedule and required entries", () => {
  assert.equal(decimal(".00000000000000000012300"), "0.000000000000000000123");
  for (const x of ["0", "0.00", "-1", "2e4", "3.", "1..2"])
    assert(!positive(x));
  assert.match(directions(line)[0], /0.2 mg · Oral · Morning and evening/);
  assert.deepEqual(validateItem(line), {});
  assert(validateItem({ ...line, frequency: "As needed" }).custom);
  assert(validateItem({ ...line, quantity: "-1" }).quantity);
  assert(validateItem({ ...line, period: "Custom", duration: "" }).duration);
  assert(validate({}, {}, []).doctor);
  assert.deepEqual(
    validate(
      { patient: "Test", date: "2026-01-01" },
      { doctor: "Test", registration: "TEST" },
      [line],
    ),
    {},
  );
});
test("brand and combination overlap, allergy matching", () => {
  const w = warnings(
    { allergy: "Known allergies", allergens: "paracetamol, amoxicillin" },
    ["198440", "209459", "308191", "562508"].map((id) => ({
      med: rows.find((m) => m.id === id),
    })),
  );
  assert.equal(w.filter((s) => s.includes("Duplicate ingredient")).length, 2);
  assert.equal(w.filter((s) => s.includes("allergy match")).length, 4);
});
test("references, escaping and template privacy", () => {
  assert.notEqual(reference(), reference());
  assert(
    !JSON.stringify(
      template([
        {
          ...line,
          notes: "PRIVATE",
          instructions: "PRIVATE",
          times: "PRIVATE",
          period: "Custom",
          duration: "PRIVATE",
        },
      ]),
    ).includes("PRIVATE"),
  );
  const html = preview(
    documentData(
      { patient: "<img onerror=x>", clinical: "PRIVATE" },
      {},
      [line],
      reference(),
      false,
    ),
  );
  assert(!html.includes("<img"));
  assert(!html.includes("PRIVATE"));
  assert(html.includes("DRAFT"));
});
test("draft and reviewed document previews and all printed pages carry a demo notice", () => {
  for (const reviewed of [false, true]) {
    const doc = documentData(
      { patient: "Fictional Test" },
      {},
      [],
      reference(),
      reviewed,
    );
    assert(
      preview(doc).startsWith('<p class="document-demo-notice">' + DEMO_NOTICE),
    );
    assert(
      printRules(doc).includes('@bottom-left{content:"' + DEMO_NOTICE + '"'),
    );
  }
});
test("age inconsistency and unknown units block review", () => {
  assert(
    validate(
      {
        patient: "Test",
        birth: "2000-01-01",
        date: "2025-01-01",
        age: "24",
        ageUnit: "Years",
      },
      {},
      [],
    ).age,
  );
  assert(validateItem({ ...line, unit: "arbitrary" }).unit);
});
test("unsupported PDF glyphs are detected before file generation", async () => {
  const { supported } = await import("../document.js");
  assert(supported({ sections: [["Müller · prescription"]] }));
  assert(!supported({ sections: [["测试"]] }));
});
test("strength search rejects misleading substrings and unrelated ingredients", () => {
  for (const q of [
    "acetaminophen 5 mg",
    "metformin 50",
    "amlodipine .5mg",
    "amoxicillin 125",
    "clavulanate 875 mg",
    "albuterol 0.09 mg/ml",
    "ibuprofen 200 g",
  ])
    assert.equal(search(rows, q).length, 0, q);
  for (const q of [
    "amlodipine 2.50mg",
    "clavulanate 125mg",
    "acetaminophen 500.0",
    "albuterol .09 mg/actuat",
    "polyethylene glycol 3350",
  ])
    assert(search(rows, q).length > 0, q);
});
test("required patient and prescription fields cannot consist of punctuation", () => {
  const errors = validate(
    {
      patient: "  ",
      date: "2026-02-29",
      weight: "0",
      height: "-1",
      phone: "555",
      email: "x@y",
      allergy: "Known allergies",
      allergens: ", ;",
    },
    {},
    [],
  );
  for (const field of [
    "patient",
    "date",
    "weight",
    "height",
    "phone",
    "email",
    "allergens",
    "items",
    "doctor",
    "registration",
  ])
    assert(errors[field], field);
  for (const freq of ["Custom", "As needed"])
    assert(validateItem({ ...line, frequency: freq, custom: "..." }).custom);
  assert(validateItem({ ...line, period: "Custom", duration: "-1" }).duration);
  assert.match(directions({ ...line, duration: "1.0" })[0], /1 day$/);
  assert.match(
    directions({ ...line, frequency: "Every 12 hours" })[0],
    /Every 12 hours/,
  );
  assert.equal(
    warnings(
      { allergy: "Known allergies", allergens: "Acetaminophen: reaction" },
      [line, line],
    ).filter((w) => w.includes("allergy match")).length,
    2,
  );
  assert(
    warnings({ allergy: "Not assessed" }, [line, line]).some((w) =>
      w.includes("Duplicate product"),
    ),
  );
  assert(
    warnings({ allergy: "No known allergies" }, [
      { ...line, unit: "capsule(s)" },
    ]).some((w) => w.includes("verify capsule")),
  );
});
test("public cache reuse, malformed response, timeout and cancellation", async (t) => {
  const reply = () =>
    Response.json({
      drugGroup: {
        conceptGroup: [{ tty: "SCD", conceptProperties: [data.products[0]] }],
      },
    });
  const fetch = t.mock.method(globalThis, "fetch", async () => reply());
  const controller = new AbortController(),
    lookup = provider(undefined, 10);
  await lookup("acetaminophen", controller.signal);
  await lookup("acetaminophen 500", controller.signal);
  assert.equal(fetch.mock.callCount(), 1);
  fetch.mock.mockImplementation(async () =>
    Response.json({ unexpected: true }),
  );
  await assert.rejects(lookup("unrecognized", controller.signal));
  assert.equal(fetch.mock.callCount(), 3);
  fetch.mock.mockImplementation(
    (url, { signal }) =>
      new Promise((resolve, reject) =>
        signal.addEventListener("abort", () => reject(Error("aborted"))),
      ),
  );
  await assert.rejects(lookup("timeout", controller.signal));
  assert.equal(fetch.mock.callCount(), 5);
  const pending = lookup("canceled", controller.signal);
  controller.abort();
  await assert.rejects(pending);
  assert.equal(fetch.mock.callCount(), 6);
});
