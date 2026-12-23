import coverage from "./vendor/coverage.js";
import { directions } from "./clinical.js";
export const DEMO_NOTICE = "DEMO ONLY. FICTIONAL DATA. NOT FOR PATIENT CARE.";
export const escape = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const join = (...parts) => parts.filter(Boolean).join("  ·  ");
export function documentData(p, d, items, id, reviewed) {
  const date = (s) =>
    !s
      ? ""
      : d.format === "ISO"
        ? s
        : new Date(s).toLocaleDateString("en-GB", {
            timeZone: "UTC",
            dateStyle: "long",
          });
  const doctor = join(
    [d.title, d.doctor].filter(Boolean).join(" "),
    d.qualifications,
    d.specialty,
  );
  const registration = "Registration " + (d.registration || "—");
  return {
    id,
    patient: p.patient || "Patient name missing",
    paper: d.paper || "A4",
    logo: d.logo,
    sections: [
      [
        d.clinic || "Prescription",
        d.header,
        doctor,
        registration,
        d.clinicAddress,
        join(d.clinicPhone, d.clinicEmail, d.hours),
      ],
      [
        join(reviewed ? "Reviewed" : "DRAFT", id, date(p.date)),
        join(p.patient || "Patient name missing", p.mrn && "ID " + p.mrn),
        join(
          p.birth && "Born " + date(p.birth),
          p.age &&
            p.age.replace(/^0+(?=\d)/, "") +
              " " +
              (Number(p.age) === 1
                ? p.ageUnit.slice(0, -1)
                : p.ageUnit
              ).toLowerCase(),
          p.sex,
          p.weight && p.weight + " " + p.weightUnit,
          p.height && p.height + " " + p.heightUnit,
        ),
        p.allergy === "Known allergies"
          ? "Known allergies — " + p.allergens
          : p.allergy,
      ],
      ["Rx"],
      ...items.map((x, i) => [i + 1 + ". " + x.med.name, ...directions(x)]),
      ...(p.advice || p.follow
        ? [["Advice", p.advice, p.follow && "Follow-up " + date(p.follow)]]
        : []),
      ["Prescriber signature", doctor, registration, d.footer],
    ].map((s) => s.filter(Boolean)),
  };
}
// Use the same paper setting for Ctrl+P and the Print button. Only the
// generated reference enters CSS. The name stays in the document body.
export function printRules(doc) {
  const paper = doc.paper === "LETTER" ? "letter" : "A4";
  return (
    "@page {size:" +
    paper +
    ';margin:16mm;@top-left{content:"' +
    doc.id +
    '";font:9pt sans-serif}@bottom-left{content:"' +
    DEMO_NOTICE +
    '";font:bold 8pt sans-serif}} @page:first{@top-left{content:none}}'
  );
}
function compact([title, ...body]) {
  const text = title + body.join("");
  return text.length < 600 && text.split("\n").length < 12;
}
export function preview(doc) {
  return (
    '<p class="document-demo-notice">' +
    DEMO_NOTICE +
    "</p>" +
    (doc.logo ? '<img alt="Clinic logo" src="' + escape(doc.logo) + '">' : "") +
    doc.sections
      .map(
        ([title, ...body]) =>
          (compact([title, ...body])
            ? "<section><strong>"
            : '<section class="long"><strong>') +
          escape(title) +
          "</strong>" +
          body.map((t) => "<div>" + escape(t) + "</div>").join("") +
          "</section>",
      )
      .join("")
  );
}
const scripts = {};
function load(name) {
  return (scripts[name] ??= new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.onload = resolve;
    el.onerror = () => {
      delete scripts[name];
      el.remove();
      reject(Error("PDF library unavailable"));
    };
    el.src = "./vendor/" + name + ".js";
    document.head.append(el);
  }));
}
export function supported(doc) {
  return [...new Set(doc.sections.flat().join(""))].every((char) => {
    const code = char.codePointAt(0);
    return (
      char === "\n" || coverage.some(([lo, hi]) => code >= lo && code <= hi)
    );
  });
}
export async function pdf(doc) {
  if (!supported(doc)) throw Error("Unsupported font");
  await load("pdfmake.min");
  await load("vfs_fonts");
  const content = doc.sections.map(([title, ...body], index) => ({
    unbreakable: compact([title, ...body]),
    margin: [0, index === doc.sections.length - 1 ? 48 : 6, 0, 7],
    stack: [
      {
        text: title,
        bold: true,
        fontSize: index === 0 ? 18 : 12,
        margin: [0, 0, 0, 4],
      },
      ...body.map((text) => ({ text, margin: [0, 1, 0, 1] })),
    ],
  }));
  if (doc.logo) content.unshift({ image: doc.logo, fit: [100, 50] });
  content.unshift({
    text: DEMO_NOTICE,
    fontSize: 11,
    bold: true,
    margin: [0, 0, 0, 8],
  });
  const file = window.pdfMake.createPdf({
    pageSize: doc.paper,
    pageMargins: [46, 60, 46, 55],
    defaultStyle: { fontSize: 11, lineHeight: 1.22, color: "#162332" },
    header: (n) =>
      n === 1
        ? null
        : {
            text: doc.id + "   ·   " + doc.patient,
            margin: [46, 12],
            fontSize: 9,
          },
    footer: (n, total) => ({
      columns: [
        { text: DEMO_NOTICE, bold: true, fontSize: 8, width: "*" },
        {
          text: doc.id + "     |     " + n + " / " + total,
          alignment: "right",
          fontSize: 9,
          width: "auto",
        },
      ],
      margin: [46, 16, 46, 0],
    }),
    content,
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("PDF timeout")), 20000);
    file.getBlob((blob) => {
      clearTimeout(timer);
      resolve(
        new File([blob], "Prescription_" + doc.id + ".pdf", {
          type: "application/pdf",
        }),
      );
    });
  });
}
