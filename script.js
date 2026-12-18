import {
  $,
  icon,
  modal,
  action,
  small,
  field as f,
  values,
  errors,
  toast,
  read,
  write,
} from "./ui.js";
import {
  initCatalog,
  loadCatalog,
  available,
  find,
  resetSearch,
} from "./catalog.js";
import {
  escape as e,
  documentData,
  printRules,
  preview,
  pdf,
  supported,
} from "./document.js";
import {
  today,
  reference,
  age,
  patterns,
  schedules,
  units,
  dispenseUnits,
  containsPatientData,
  routes,
  durations,
  validate,
  validateItem,
  warnings,
  directions,
  template,
} from "./clinical.js";
document
  .querySelectorAll("[data-i]")
  .forEach((el) => (el.outerHTML = icon(el.dataset.i)));
let doctor = read("profile", {}),
  items = [],
  templates = read("templates", []),
  id = reference(),
  dirty = false,
  reviewed = false,
  generated = false,
  removed,
  theme = read("theme", "System"),
  attempted = false;
const pageStyle = document.createElement("style");
document.head.append(pageStyle);
const dialog = $("dialog"),
  close = () => dialog.close();
$("#close").onclick = close;
dialog.addEventListener("close", () => {
  if (!dialog.open) $("#content").replaceChildren();
});
const patient = () => ({
  ...values(".patient"),
  ...values("#extras"),
  date: $("#date").value,
  invalidBirth: $("#birth").validity.badInput,
  invalidFollow: $("#follow").validity.badInput,
});
function setup() {
  $("#date").value = today();
  $("#basic").innerHTML =
    f("patient", "Full name *", "text", "Enter patient name") +
    f("birth", "Date of birth", "date") +
    '<div class="pair">' +
    f("age", "Age", "decimal", "Age") +
    f("ageUnit", "Age unit", ["Years", "Months", "Days"]) +
    "</div>" +
    f("sex", "Sex", ["Female", "Male", "Other", "Unknown"], "Select") +
    f("allergy", "Allergies", [
      "Not assessed",
      "No known allergies",
      "Known allergies",
    ]);
  $("#birth").max = today();
  $("#allergyBox").innerHTML = f(
    "allergens",
    "Known allergies *",
    "text",
    "List ingredients, separated by commas",
  );
  $("#extra").innerHTML =
    f("mrn", "Patient ID / MRN") +
    f("phone", "Phone", "tel") +
    f("email", "Email", "email") +
    f("address", "Address") +
    '<div class="pair">' +
    f("weight", "Weight", "decimal") +
    f("weightUnit", "Unit", ["kg", "lb"]) +
    '</div><div class="pair">' +
    f("height", "Height", "decimal") +
    f("heightUnit", "Unit", ["cm", "in"]) +
    "</div>" +
    f("conditions", "Conditions · private", "textarea") +
    f("clinical", "Clinical notes · private", "textarea");
  $("#extras").innerHTML =
    f("advice", "Patient advice", "textarea") +
    f("follow", "Follow-up date", "date");
  $("#extra").hidden = $("#allergyBox").hidden = true;
  $("#adviceBox").open = false;
  $("#expand").setAttribute("aria-expanded", "false");
  $("#expand").firstChild.textContent = "More details";
  syncAge();
}
function syncAge() {
  const birth = $("#birth").value,
    date = $("#date").value;

  if (birth || $("#age").disabled) {
    const [n, u] = age(birth, date) || ["", "Years"];
    $("#age").value = n;
    $("#ageUnit").value = u;
  }
  $("#age").disabled = $("#ageUnit").disabled = !!birth;
}
$("#expand").onclick = () => {
  $("#extra").hidden = !$("#extra").hidden;
  $("#expand").setAttribute("aria-expanded", String(!$("#extra").hidden));
  $("#expand").firstChild.textContent = $("#extra").hidden
    ? "More details"
    : "Fewer details";
};
const notices = (arr) =>
  arr
    .map(
      (t) => '<div class="warning">' + icon("triangle-alert") + e(t) + "</div>",
    )
    .join("");
function changed(linesChanged = true) {
  dirty = true;
  if (generated) id = reference();
  reviewed = generated = false;
  render(linesChanged);
}
for (const root of [".patient", "#date", "#extras"])
  $(root).oninput = (ev) => {
    if (["date", "birth"].includes(ev.target.id)) syncAge();
    if (
      ev.target.id === "allergy" &&
      $("#allergy").value !== "Known allergies" &&
      $("#allergens").value.trim()
    ) {
      if (
        !confirm("Remove the recorded allergy list and change allergy status?")
      ) {
        $("#allergy").value = "Known allergies";
        return;
      }
      $("#allergens").value = "";
    }
    $("#allergyBox").hidden = $("#allergy").value !== "Known allergies";
    changed(false);
  };
function render(linesChanged = true) {
  const collapsed = new Set(
    [...document.querySelectorAll("#items details:not([open])")].map(
      (el) => el.dataset.item,
    ),
  );
  const p = patient(),
    issues = validate(p, doctor, items);
  $("#profile").title = doctor.doctor || "Doctor profile";
  $("#status").textContent = generated
    ? "Generated"
    : reviewed
      ? "Reviewed"
      : Object.keys(issues).length
        ? "Draft"
        : "Ready for review";
  $("#profileName").textContent = doctor.doctor || "Doctor profile";
  $("#count").textContent = items.length;
  $("#jump").textContent = "Prescription (" + items.length + ")";
  if (linesChanged)
    $("#items").innerHTML = items.length
      ? items
          .map(
            (x, i) =>
              '<details data-item="' +
              x.key +
              '" ' +
              (collapsed.has(x.key) ? "" : "open") +
              "><summary>" +
              e(i + 1 + ". " + x.med.name) +
              icon("chevron-down") +
              '</summary><div class="directions">' +
              directions(x).map(e).join("<br>") +
              '</div><div class="row">' +
              action("edit:" + i, "Edit", "pencil", "link") +
              (i ? small("up:" + i, "Move up", "arrow-up") : "") +
              (i < items.length - 1
                ? small("down:" + i, "Move down", "arrow-down")
                : "") +
              small("delete:" + i, "Remove medicine", "trash-2", "end") +
              "</div></details>",
          )
          .join("") +
        '<div class="row">' +
        action("saveTemplate", "Save as template", "files", "link") +
        action("clear", "Clear all", "", "end") +
        "</div>"
      : '<div class="empty"><img alt="" src="./empty.svg"><h3>No medicines added</h3><p>Search the catalog and add medicines<br>to build your prescription.</p></div>';
  $("#undo").innerHTML = removed
    ? action("undo", "Undo removal", "undo-2", "link")
    : "";
  const w = warnings(p, items);
  const alerts =
    (p.allergy === "Known allergies"
      ? notices(["Known allergies · " + p.allergens])
      : "") +
    (items.length ? notices(w) : "") +
    (attempted
      ? notices(Object.values(issues)) +
        (issues.doctor || issues.registration
          ? action("doctor", "Complete doctor profile", "stethoscope", "link")
          : "")
      : "");
  if ($("#alerts").innerHTML !== alerts) $("#alerts").innerHTML = alerts;
  if (attempted)
    for (const el of document.querySelectorAll(
      "main label input,main label select",
    )) {
      const msg = issues[el.id] || "";
      if (el.nextElementSibling?.classList.contains("error"))
        el.nextElementSibling.textContent = msg;
      el.setAttribute("aria-invalid", String(!!msg));
    }
  const snapshot = reviewed || $("#livePaper") ? doc() : null;
  pageStyle.textContent = reviewed ? printRules(snapshot) : "";
  $("#print").innerHTML = reviewed ? preview(snapshot) : "";
  document.body.classList.toggle("reviewed", reviewed);
  if ($("#livePaper")) $("#livePaper").innerHTML = preview(snapshot);
}
const doc = () => documentData(patient(), doctor, items, id, reviewed);
function edit(m, index = -1, initial = items[index] || {}) {
  const x = initial;
  const alternatives = available().filter(
    (a) => a.generic === m.generic && a.id !== m.id,
  );
  const field = (k, l, t = "text", ph = "", cls = "") =>
    f(k, l, t, ph, x[k], cls);
  const proposed = [...items];
  proposed[index < 0 ? items.length : index] = { med: m };
  modal(
    index < 0 ? "Add medicine" : "Edit medicine",
    "<h3>" +
      e(m.name) +
      "</h3><p>Product strength · " +
      e(m.strength) +
      " · RxCUI " +
      m.id +
      "</p>" +
      notices(
        warnings(patient(), proposed).filter(
          (s) => !s.startsWith("Allergies have"),
        ),
      ) +
      (alternatives.length
        ? f(
            "change",
            "Change formulation · resets directions",
            alternatives.map((a) => a.name),
            "Keep selected product",
          )
        : "") +
      '<div class="grid" id="doseFields">' +
      field("dose", "Prescribed dose *", "decimal", "Amount") +
      field("unit", "Dose unit *", units, "Select unit") +
      field("route", "Route *", m.route ? [m.route] : routes, "Select route") +
      field("frequency", "Frequency *", schedules, "Choose frequency") +
      field(
        "custom",
        "Schedule / as-needed instructions *",
        "text",
        "Specify timing, reason and limits",
        "wide",
      ) +
      field("times", "Administration times", "text", "Optional") +
      field("period", "Duration unit *", durations, "Choose duration") +
      field("duration", "Duration *", "text", "Enter duration") +
      field("quantity", "Dispense quantity *", "decimal") +
      field("quantityUnit", "Quantity unit *", dispenseUnits, "Select unit") +
      field("refills", "Refills", "decimal") +
      field(
        "instructions",
        "Administration instructions",
        "textarea",
        "",
        "wide",
      ) +
      "</div><details><summary>Precautions and notes</summary>" +
      field("precautions", "Special precautions", "textarea") +
      field("notes", "Additional notes", "textarea") +
      '</details><div class="hint" id="timing"></div><div class="row">' +
      action("done", "Cancel") +
      '<button class="primary end" id="commit">' +
      (index < 0 ? "Add to prescription" : "Save changes") +
      "</button></div>",
  );
  if ($("#change"))
    $("#change").onchange = (ev) => {
      if (ev.target.value)
        edit(
          alternatives.find((a) => a.name === ev.target.value),
          index,
          {},
        );
    };
  const refresh = () => {
    const freq = $("#frequency").value;
    $("#custom").parentElement.hidden = !["As needed", "Custom"].includes(freq);
    $("#duration").parentElement.hidden = [
      "Single administration",
      "Ongoing treatment",
    ].includes($("#period").value);
    $("#timing").textContent = patterns[freq] || "";
  };
  $("#frequency").onchange = () => {
    $("#custom").value = "";
    refresh();
  };
  $("#period").onchange = () => {
    $("#duration").value = "";
    refresh();
  };
  refresh();
  $("#commit").onclick = () => {
    const data = {
      ...values("#content"),
      key: x.key || crypto.randomUUID(),
      med: m,
    };
    delete data.change;
    const issues = validateItem(data);
    if (errors("#content", issues) || issues.med) return;
    if ($("#livePaper")) togglePreview();
    if (index < 0) items.push(data);
    else items[index] = data;
    close();
    changed();
    toast(index < 0 ? "Medicine added" : "Directions updated");
  };
  $("#doseFields").oninput = (ev) => {
    const el = ev.target;
    if (el.getAttribute("aria-invalid") === "true") {
      const message =
        validateItem({ ...values("#content"), med: m })[el.id] || "";
      el.nextElementSibling.textContent = message;
      el.setAttribute("aria-invalid", String(!!message));
    }
  };
  if (!$("#content .warning")) $("#dose").focus({ preventScroll: true });
  dialog.scrollTop = 0;
}
const catalogAction = initCatalog(edit, (term) =>
  containsPatientData(patient(), term),
);
function profile() {
  const fields = [
    ["doctor", "Full name *"],
    ["registration", "Registration number *"],
    ["title", "Professional title"],
    ["qualifications", "Qualifications"],
    ["specialty", "Specialization"],
    ["clinic", "Clinic or hospital"],
    ["clinicAddress", "Clinic address"],
    ["hours", "Consultation hours"],
    ["clinicPhone", "Clinic phone", "tel"],
    ["clinicEmail", "Clinic email", "email"],
    ["header", "Letterhead text"],
    ["footer", "Footer"],
    ["format", "Date format", ["Long date", "ISO"]],
    ["paper", "Paper size", ["A4", "LETTER"]],
  ];
  let logo = doctor.logo || "";
  modal(
    "Doctor profile",
    '<div class="grid">' +
      fields.map(([k, l, t]) => f(k, l, t, "", doctor[k])).join("") +
      '</div><label>Clinic logo · PNG or JPEG, up to 500 KB<input type="file" id="logo" accept="image/png,image/jpeg"><span class="error"></span></label>' +
      action("removeLogo", "Remove logo", "", "link") +
      '<details><summary>Preview letterhead</summary><div class="paper" id="letter"></div></details><label><input id="remember" type="checkbox" ' +
      (read("profile", null) ? "checked" : "") +
      '> Remember this profile on this device (unencrypted)</label><button id="saveDoctor" class="primary">Save profile</button>',
  );
  const update = () => {
    $("#letter").innerHTML = preview({
      ...doc(),
      logo,
      sections: documentData(
        {},
        values("#content"),
        [],
        id,
        false,
      ).sections.slice(0, 1),
    });
  };
  $("#content .grid").oninput = update;
  update();
  $("[data-action=removeLogo]").onclick = () => {
    logo = "";
    $("#logo").value = "";
    $("#logo").nextElementSibling.textContent = "";
    update();
  };
  const fileInput = $("#logo"),
    save = $("#saveDoctor");
  fileInput.onchange = async () => {
    fileInput.nextElementSibling.textContent = "";
    const file = fileInput.files[0];
    if (!file) return;
    save.disabled = true;
    try {
      if (
        file.size > 500000 ||
        !["image/jpeg", "image/png"].includes(file.type)
      )
        throw Error();
      const image = await createImageBitmap(file);
      if (image.width * image.height > 12000000) throw Error();
      const c = document.createElement("canvas"),
        ratio = Math.min(1, 500 / image.width, 250 / image.height);
      c.width = Math.max(1, image.width * ratio);
      c.height = Math.max(1, image.height * ratio);
      c.getContext("2d").drawImage(image, 0, 0, c.width, c.height);
      image.close();
      logo = c.toDataURL();
      if ($("#logo") === fileInput) update();
    } catch {
      fileInput.value = "";
      fileInput.nextElementSibling.textContent =
        "Use a valid PNG or JPEG, ≤500 KB and ≤12 megapixels.";
    } finally {
      save.disabled = false;
    }
  };
  save.onclick = () => {
    const d = { ...values("#content"), logo };
    if (errors("#content", validate(patient(), d, items))) return;
    doctor = d;
    const ok = write("profile", $("#remember").checked ? doctor : null);
    close();
    changed();
    if (ok) toast("Profile updated");
  };
}
$("#profile").onclick = profile;
function showReview() {
  const issues = validate(patient(), doctor, items);
  if (Object.keys(issues).length) {
    attempted = true;
    close();
    render();
    if (
      ["phone", "email", "weight", "height"].some((k) => issues[k]) &&
      $("#extra").hidden
    )
      $("#expand").click();
    if (issues.follow) $("#adviceBox").open = true;
    const first = Object.keys(issues)[0];
    if (
      ["doctor", "registration", "clinicEmail", "clinicPhone"].includes(first)
    ) {
      profile();
      errors("#content", issues);
    } else if (first === "items") $("#query").focus();
    else if (items.some((x) => x.key === first))
      edit(
        items.find((x) => x.key === first).med,
        items.findIndex((x) => x.key === first),
      );
    else document.getElementById(first)?.focus();
    toast(Object.values(issues)[0]);
    return;
  }
  const warning = warnings(patient(), items);
  modal(
    reviewed ? "Reviewed prescription" : "Clinical review",
    '<article class="paper">' +
      preview(doc()) +
      "</article>" +
      notices(warning) +
      "<p>Only direct ingredient text checks are available. Independently verify allergies, cross-reactivity, interactions, dosing and local requirements. This reference cannot verify authenticity.</p>" +
      (reviewed
        ? '<div class="row exports">' +
          action("download", "Download PDF", "download", "primary") +
          action("print", "Print", "printer") +
          (navigator.canShare ? action("share", "Share PDF", "share-2") : "") +
          '</div><p id="exportStatus" role="status">Share only through an authorized channel.</p>'
        : '<label><input id="confirm" type="checkbox"> I reviewed this prescription, verified the products and directions, and acknowledge all warnings.</label><button class="primary" id="finalize" disabled>Confirm review</button>'),
  );
  if ($("#confirm")) {
    $("#confirm").onchange = () => {
      $("#finalize").disabled = !$("#confirm").checked;
    };
    $("#finalize").onclick = () => {
      if (!$("#confirm").checked) return;
      reviewed = true;
      render();
      showReview();
    };
  }
}
$("#review").onclick = () => showReview();
function togglePreview() {
  const paper = $("#livePaper");
  if (paper) paper.remove();
  else {
    const article = document.createElement("article");
    article.id = "livePaper";
    article.className = "paper";
    article.innerHTML = preview(doc());
    $("#panel").append(article);
  }
  $("#items").hidden = !paper;
  $("#preview").setAttribute("aria-pressed", String(!paper));
  $("#preview").innerHTML = paper
    ? icon("eye") + "Preview"
    : icon("pencil") + "Edit list";
}
$("#preview").onclick = togglePreview;
async function output(mode) {
  if (!reviewed) return;
  const snapshot = doc(),
    status = $("#exportStatus");
  try {
    status.textContent = "Preparing document…";
    status.setAttribute("aria-busy", "true");
    for (const el of document.querySelectorAll(".exports button"))
      el.disabled = true;
    if (mode === "print") {
      window.print();
    } else {
      if (!supported(snapshot)) {
        status.textContent =
          "Some characters are missing from the PDF font. Print using browser fonts and verify every character.";
        return;
      }
      const file = await pdf(snapshot);
      if (
        !reviewed ||
        !dialog.open ||
        !status.isConnected ||
        id !== snapshot.id
      )
        return;
      if (mode === "share") {
        if (!navigator.canShare?.({ files: [file] })) {
          status.textContent =
            "File sharing unavailable. Download the PDF instead.";
          return;
        }
        await navigator.share({ files: [file] });
      } else {
        const link = document.createElement("a");
        link.download = file.name;
        link.href = URL.createObjectURL(file);
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      }
    }
    if (id !== snapshot.id || !reviewed) return;
    generated = true;
    render();
    status.textContent =
      mode === "print" ? "Print dialog requested." : "Document generated.";
  } catch {
    status.textContent =
      "Export canceled or unavailable. Your entries are intact. Try printing or downloading.";
  } finally {
    if (status.isConnected) {
      status.removeAttribute("aria-busy");
      for (const el of document.querySelectorAll(".exports button"))
        el.disabled = false;
    }
  }
}
function listTemplates() {
  modal(
    "Prescription templates",
    "<p>Saved on this device without patient fields or free-text directions. Check each product and re-enter missing instructions before review.</p>" +
      (templates.length
        ? templates
            .map(
              (t, i) =>
                "<details><summary>" +
                e(t.name) +
                "</summary>" +
                t.rows
                  .map(
                    (r) =>
                      "<p>" +
                      e(r.productName) +
                      " · " +
                      e(
                        [
                          r.dose,
                          r.unit,
                          r.route,
                          r.frequency,
                          r.duration,
                          r.period,
                        ].join(" "),
                      ) +
                      "</p>",
                  )
                  .join("") +
                '<div class="row exports">' +
                action("apply:" + i, "Append", "plus") +
                action("rename:" + i, "Edit") +
                action("duplicate:" + i, "Duplicate") +
                small("discard:" + i, "Delete template", "trash-2") +
                "</div></details>",
            )
            .join("")
        : "<p>No templates saved. Add medicines to create one.</p>") +
      (items.length
        ? action("saveTemplate", "Save current medicines", "files", "primary")
        : ""),
  );
}
function saveTemplate(i) {
  modal(
    "Save template",
    f(
      "templateName",
      "Template name · no patient information",
      "text",
      "Name",
      templates[i]?.name,
    ) +
      "<p>Only product and structured dosing fields are stored. Free-text directions and patient information stay out of templates. Storage is unencrypted.</p>" +
      (templates[i] && items.length
        ? '<label><input id="replace" type="checkbox"> Replace medicines with current prescription</label>'
        : "") +
      '<button id="save" class="primary">Save template</button>',
  );
  $("#save").onclick = () => {
    const name = $("#templateName").value.trim();
    if (
      !name ||
      templates.some((t, j) => j !== i && t.name === name) ||
      containsPatientData(patient(), name)
    ) {
      errors("#content", { templateName: "Enter a unique, non-patient name" });
      return;
    }
    const data = {
      name,
      rows:
        templates[i] && !$("#replace")?.checked
          ? templates[i].rows
          : template(items),
    };
    if (templates[i]) templates[i] = data;
    else templates.push(data);
    close();
    if (write("templates", templates)) toast("Template saved");
  };
}
function applyTemplate(t) {
  const rows = t.rows.map((r) => ({
    ...r,
    key: crypto.randomUUID(),
    med: find(r.id),
    instructions: "",
    notes: "",
    precautions: "",
    times: "",
    custom: "",
  }));
  if (rows.some((x) => !x.med || x.med.name !== x.productName)) {
    modal(
      "Product unavailable",
      "<p>Product missing or changed. Search again or update your favorites before applying this template.</p>",
    );
    return;
  }
  modal(
    "Check template before adding",
    rows
      .map(
        (x) =>
          "<p>" +
          e(x.med.name) +
          " · " +
          e(x.med.updated) +
          "</p>" +
          directions(x)
            .map((text) => "<div>" + e(text) + "</div>")
            .join("") +
          (x.omitted
            ? notices([
                "Omitted from template · " +
                  x.omitted +
                  ". Re-enter relevant details after adding.",
              ])
            : "") +
          notices(Object.values(validateItem(x))),
      )
      .join("") +
      notices(warnings(patient(), [...items, ...rows])) +
      '<p>Verify product currency and restore omitted directions. Existing medicines will be kept.</p><button id="append" class="primary">Append medicines</button>',
  );
  $("#append").onclick = () => {
    if ($("#livePaper")) togglePreview();
    items.push(...rows);
    close();
    attempted = true;
    changed();
    $("#current").scrollIntoView();
  };
}
$("#templates").onclick = listTemplates;
function setTheme() {
  document.documentElement.dataset.theme =
    theme === "System"
      ? matchMedia("(prefers-color-scheme: dark)").matches
        ? "Dark"
        : "Light"
      : theme;
}
$("#settings").onclick = () => {
  modal(
    "Settings & privacy",
    f("theme", "Appearance", ["System", "Light", "Dark"], "", theme) +
      "<p>Patient details and active prescriptions stay in tab memory. Closing or refreshing loses them. Downloads and print jobs can leave copies on your device.</p><p>Favorites, templates, theme and optionally your profile use unencrypted browser storage. Never include patient information in templates or medicine searches. Only enabled live medicine terms go to RxNav.</p>" +
      action("erase", "Clear saved preferences and templates") +
      "<p>Use Start new to erase the current patient and medicines.</p>" +
      action("done", "Done", "", "primary"),
  );
  $("#theme").onchange = (ev) => {
    theme = ev.target.value;
    setTheme();
    write("theme", theme);
  };
};
$("#privacy").onclick = $("#settings").onclick;
$("#help").onclick = $("#shortcuts").onclick = () =>
  modal(
    "Keyboard shortcuts",
    "<p>Ctrl / ⌘ + K — focus medicine search</p><p>↑ ↓ — highlight a result<br>Enter — inspect highlighted product<br>Escape — close dialog or clear highlight</p><p>Ctrl / ⌘ + Enter — review prescription</p><p>Required fields are marked *. Enter a name and registration number in Doctor profile. No automated dose or interaction checks.</p>",
  );
$("#reset").onclick = () => {
  if (dirty && !confirm("Clear this patient, prescription and undo history?"))
    return;
  clearDraft();
};
// A back/forward cache restore must not reopen a previous patient.
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    close();
    clearDraft();
  }
});
function clearDraft() {
  if ($("#livePaper")) togglePreview();
  items = [];
  removed = null;
  id = reference();
  dirty = reviewed = generated = attempted = false;
  $("#dateError").textContent = "";
  $("#date").removeAttribute("aria-invalid");
  setup();
  resetSearch();
  render();
  $("#patient").focus();
}
$("#browse").onclick = () => $("#query").focus();
$("#jump").onclick = () => $("#current").scrollIntoView();
document.addEventListener("click", (ev) => {
  const act = ev.target.closest("[data-action]")?.dataset.action;
  if (!act) return;
  const [a, k, j] = act.split(":"),
    i = Number(k);
  switch (a) {
    case "doctor":
      profile();
      return;
    case "edit":
      edit(items[i].med, i);
      return;
    case "delete":
      removed = { i, x: items.splice(i, 1)[0] };
      break;
    case "undo":
      items.splice(removed.i, 0, removed.x);
      removed = null;
      break;
    case "up":
    case "down": {
      const target = i + (a === "up" ? -1 : 1);
      items.splice(target, 0, items.splice(i, 1)[0]);
      break;
    }
    case "clear":
      if (!confirm("Clear all medicines?")) return;
      items = [];
      removed = null;
      break;
    case "download":
    case "print":
    case "share":
      output(a);
      return;
    case "saveTemplate":
      saveTemplate();
      return;
    case "rename":
      saveTemplate(i);
      return;
    case "apply":
      applyTemplate(templates[i]);
      return;
    case "duplicate":
      {
        const base = templates[i].name.slice(0, 180) + " copy";
        let name = base,
          n = 2;
        while (templates.some((t) => t.name === name)) name = base + " " + n++;
        templates.push({ ...templates[i], name });
      }
      write("templates", templates);
      listTemplates();
      return;
    case "discard":
      if (confirm("Delete this template?")) {
        templates.splice(i, 1);
        write("templates", templates);
        listTemplates();
      }
      return;
    case "erase":
      if (
        confirm(
          "Erase saved profile, favorites, templates and theme? The active prescription and profile stay in memory.",
        )
      ) {
        try {
          for (const key of ["profile", "favorites", "templates", "theme"])
            localStorage.removeItem("mediship." + key);
          templates = [];
          catalogAction("forget");
          theme = "System";
          setTheme();
          close();
          toast("Stored data cleared");
        } catch {
          close();
          toast("Could not clear local storage");
        }
      }
      return;
    default:
      catalogAction(a, k, j);
      return;
  }
  changed();
  // Restore keyboard position after replacing a reordered or deleted row.
  const target =
    a === "up"
      ? i - 1
      : a === "down"
        ? i + 1
        : a === "undo"
          ? i
          : Math.min(i, items.length - 1);
  if (a === "delete") $("[data-action=undo]").focus();
  else if (a === "clear") $("#query").focus();
  else if (a !== "undo")
    $("#items details:nth-child(" + (target + 1) + ") summary")?.focus();
  else $("#items summary")?.focus();
});
document.addEventListener("keydown", (ev) => {
  if (dialog.open || !(ev.ctrlKey || ev.metaKey)) return;
  if (ev.key.toLowerCase() === "k") {
    ev.preventDefault();
    $("#query").focus();
  }
  if (ev.key === "Enter") {
    ev.preventDefault();
    showReview();
  }
});
window.addEventListener("beforeunload", (ev) => {
  if (dirty) {
    ev.preventDefault();
    ev.returnValue = true;
  }
});
setup();
setTheme();
render();
loadCatalog();
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", setTheme);
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js")
    .catch(() => toast("Offline reload unavailable in this browser."));
