import { norm, decimal } from "./medicines.js";
export const today = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const reference = () =>
  "RX-" +
  today().slice(0, 4) +
  "-" +
  crypto.randomUUID().replaceAll("-", "").slice(0, 14).toUpperCase();
export const patterns = {
  "1-0-0": "Morning",
  "0-1-0": "Midday",
  "0-0-1": "Evening",
  "1-0-1": "Morning and evening",
  "1-1-1": "Morning, midday and evening",
};
export const schedules = [
  "Once daily",
  "Twice daily",
  "Three times daily",
  "Four times daily",
  "Every 4 hours",
  "Every 6 hours",
  "Every 8 hours",
  "Every 12 hours",
  "At bedtime",
  "Once weekly",
  "As needed",
  "Custom",
  ...Object.keys(patterns),
];
export const units = [
  "mg",
  "micrograms",
  "g",
  "mL",
  "units",
  "tablet(s)",
  "capsule(s)",
  "drop(s)",
  "puff(s)",
  "spray(s)",
  "patch(es)",
  "suppository(ies)",
  "application(s)",
  "packet(s)",
  "vial(s)",
];
export const dispenseUnits = [
  ...units,
  "bottle(s)",
  "tube(s)",
  "inhaler(s)",
  "box(es)",
];
export const durations = [
  "Days",
  "Weeks",
  "Months",
  "Single administration",
  "Ongoing treatment",
  "Custom",
];
export const routes = [
  "Oral",
  "Topical",
  "Intravenous",
  "Intramuscular",
  "Subcutaneous",
  "Inhalation",
  "Ophthalmic",
  "Otic",
  "Nasal",
  "Rectal",
  "Sublingual",
  "Transdermal",
  "Intradermal",
];
export function age(birth, date) {
  if (!validDate(birth) || !validDate(date) || birth > date) return null;
  const b = new Date(birth),
    d = new Date(date);
  const months =
    (d.getUTCFullYear() - b.getUTCFullYear()) * 12 +
    d.getUTCMonth() -
    b.getUTCMonth() -
    Number(d.getUTCDate() < b.getUTCDate());
  return months >= 24
    ? [Math.floor(months / 12), "Years"]
    : months
      ? [months, "Months"]
      : [(d - b) / 86400000, "Days"];
}
const validDate = (s) =>
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().startsWith(s);
export { decimal };
export const positive = (s) => /^(?:\d+|\d*\.\d+)$/.test(s) && /[1-9]/.test(s);
export function validateItem(x) {
  const e = {};
  if (!x.med?.id || !x.med.strength || !x.med.form)
    e.med = "Choose a specific product";
  for (const k of ["dose", "quantity"])
    if (!positive(x[k])) e[k] = "Enter a positive decimal";
  for (const k of ["unit", "quantityUnit", "route", "frequency", "period"])
    if (!x[k]?.trim()) e[k] = "Choose a value";
  if (!units.includes(x.unit)) e.unit = "Choose a dose unit";
  if (!dispenseUnits.includes(x.quantityUnit))
    e.quantityUnit = "Choose a quantity unit";
  if (!schedules.includes(x.frequency)) e.frequency = "Choose frequency";
  if (!durations.includes(x.period)) e.period = "Choose duration";
  if (!routes.includes(x.route) || (x.med?.route && x.med.route !== x.route))
    e.route = "Check product route";
  if (x.refills && !/^\d+$/.test(x.refills))
    e.refills = "Use a whole number ≥ 0";
  if (
    ["Custom", "As needed"].includes(x.frequency) &&
    !/\p{L}/u.test(x.custom || "")
  )
    e.custom = "Enter full schedule or as-needed directions";
  if (durations.slice(0, 3).includes(x.period) && !positive(x.duration))
    e.duration = "Enter a positive duration";
  if (x.period === "Custom" && !/\p{L}/u.test(x.duration || ""))
    e.duration = "Describe duration";
  return e;
}
export function validate(p, d, items) {
  const errors = {};
  if (!p.patient?.trim()) errors.patient = "Enter patient name";
  if (!d.doctor?.trim()) errors.doctor = "Enter prescriber name";
  if (!d.registration?.trim())
    errors.registration = "Enter registration number";
  if (!validDate(p.date)) errors.date = "Enter consultation date";
  if (p.birth && (!age(p.birth, p.date) || p.birth > today()))
    errors.birth = "Check birth date";
  else if (p.birth && p.age) {
    const [n, u] = age(p.birth, p.date);
    if (Number(p.age) !== n || p.ageUnit !== u)
      errors.age = "Check age against birth date";
  }
  if (p.age && !/^\d+$/.test(p.age)) errors.age = "Use whole numbers ≥ 0";
  if (p.follow && (!validDate(p.follow) || p.follow < p.date))
    errors.follow = "Check follow-up date";
  for (const k of ["weight", "height"])
    if (p[k] && !positive(p[k])) errors[k] = "Use a positive number";
  for (const data of [p, d]) {
    for (const k of ["phone", "clinicPhone"])
      if (
        data[k] &&
        (!/^\+?[\d ()-]{6,24}$/.test(data[k]) ||
          data[k].replace(/\D/g, "").length < 6)
      )
        errors[k] = "Check phone number";
    for (const k of ["email", "clinicEmail"])
      if (data[k] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data[k]))
        errors[k] = "Check email";
  }
  if (p.allergy === "Known allergies" && !/\p{L}/u.test(p.allergens || ""))
    errors.allergens = "Enter known allergies";
  if (!items.length) errors.items = "Add a medicine";
  items.forEach((x, i) => {
    if (Object.keys(validateItem(x)).length)
      errors[x.key] = "Complete medicine " + (i + 1);
  });
  if (p.invalidBirth) errors.birth = "Complete the birth date";
  if (p.invalidFollow) errors.follow = "Complete the follow-up date";
  return errors;
}
// Compare explicit identifiers locally, before a lookup or named template save.
export function containsPatientData(p, text) {
  const clean = (s) => norm(s).replace(/[^\p{L}\p{N}]/gu, "");
  const value = clean(text);
  const fields = [
    p.patient,
    p.mrn,
    p.email,
    p.phone,
    p.address,
    p.birth,
    p.clinical,
    p.conditions,
    p.advice,
    ...(p.patient || "").split(/\s+/).filter((x) => x.length >= 3),
  ];
  return fields.some((s) => s && clean(s) && value.includes(clean(s)));
}
export function warnings(p, items) {
  const out = [],
    seen = new Map(),
    ids = new Set();
  if (p.allergy !== "Known allergies" && p.allergy !== "No known allergies")
    out.push("Allergies have not been assessed.");
  const list =
    p.allergy === "Known allergies"
      ? (p.allergens || "")
          .split(/[,;\n]/)
          .map((s) =>
            norm(s)
              .replace(/[.:()–—-]+/g, " ")
              .trim(),
          )
          .filter(Boolean)
      : [];
  items.forEach(({ med: m, unit, quantityUnit }, i) => {
    const n = i + 1;
    if (ids.has(m.id))
      out.push("Duplicate product at line " + n + " · " + m.name);
    ids.add(m.id);
    const names = m.ingredients.map((a) => norm(a.name));
    for (const name of names) {
      if (seen.has(name))
        out.push(
          "Duplicate ingredient · " +
            name +
            " on lines " +
            seen.get(name) +
            " and " +
            n,
        );
      seen.set(name, n);
    }
    if (
      list.some((s) =>
        [
          ...names,
          norm(m.brand),
          ...(m.generic.includes("acetaminophen") ? ["paracetamol"] : []),
        ].some(
          (a) =>
            a && (a === s || a.startsWith(s + " ") || s.startsWith(a + " ")),
        ),
      )
    )
      out.push("Possible allergy match · line " + n + " · " + m.name);
    if (m.updated && Date.now() - Date.parse(m.updated) > 90 * 86400000)
      out.push(
        "Line " +
          n +
          " · reference over 90 days old. Verify current product information.",
      );
    for (const [countUnit, form] of [
      ["tablet(s)", "Tablet"],
      ["capsule(s)", "Capsule"],
      ["patch(es)", "Patch"],
      ["suppository(ies)", "Suppository"],
    ]) {
      if (
        (unit === countUnit || quantityUnit === countUnit) &&
        !m.form.includes(form)
      )
        out.push(
          "Line " +
            n +
            " · verify " +
            countUnit +
            " against product form " +
            m.form +
            ".",
        );
    }
    if (!m.route)
      out.push(
        "Line " +
          n +
          " · route unavailable in source. Verify against product label.",
      );
  });
  return out;
}
export function measured(value, unit) {
  const amount = decimal(value);
  if (amount === "1")
    unit = unit === "units" ? "unit" : unit.replace(/\((?:s|es|ies)\)$/, "");
  else unit = unit.replace("y(ies)", "ies").replace(/\((es|s)\)$/, "$1");
  return amount + " " + unit;
}
export function directions(x) {
  const frequency =
    patterns[x.frequency] ||
    (["As needed", "Custom"].includes(x.frequency)
      ? (x.frequency === "As needed" ? "As needed · " : "") +
        (x.custom || "Directions missing")
      : x.frequency);
  const duration = durations.slice(0, 3).includes(x.period)
    ? decimal(x.duration) +
      " " +
      (decimal(x.duration) === "1"
        ? x.period.slice(0, -1)
        : x.period
      ).toLowerCase()
    : x.period === "Custom"
      ? x.duration || "Duration missing"
      : x.period;
  return [
    "Dose " +
      measured(x.dose, x.unit) +
      " · " +
      x.route +
      " · " +
      frequency +
      (x.times ? " · " + x.times : "") +
      " · " +
      duration,
    "Dispense " +
      measured(x.quantity, x.quantityUnit) +
      (x.refills ? " · Refills " + x.refills : ""),
    x.instructions,
    x.precautions && "Precautions — " + x.precautions,
    x.notes && "Notes — " + x.notes,
  ].filter(Boolean);
}
// Only structured values may enter a reusable template. Free text stays in memory.
export function template(items) {
  return items.map((x) =>
    Object.fromEntries(
      [
        "dose",
        "unit",
        "route",
        "frequency",
        "period",
        "quantity",
        "quantityUnit",
        "refills",
      ]
        .map((k) => [k, x[k]])
        .concat([
          ["id", x.med.id],
          ["duration", x.period === "Custom" ? "" : x.duration],
          ["productName", x.med.name],
          [
            "omitted",
            ["times", "instructions", "precautions", "notes", "custom"]
              .filter((k) => x[k])
              .concat(x.period === "Custom" ? ["duration"] : [])
              .join(", "),
          ],
        ]),
    ),
  );
}
