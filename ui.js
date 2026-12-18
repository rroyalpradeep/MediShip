import { escape as e } from "./document.js";
export const $ = (s) => document.querySelector(s);
export const icon = (id) =>
  '<svg aria-hidden="true"><use href="./vendor/icons.svg#' + id + '"/></svg>';
export const action = (id, label, symbol = "", cls = "outline") =>
  '<button data-action="' +
  e(id) +
  '" class="' +
  cls +
  '">' +
  (symbol ? icon(symbol) : "") +
  e(label) +
  "</button>";
export const small = (id, label, symbol, cls = "") =>
  '<button data-action="' +
  e(id) +
  '" title="' +
  e(label) +
  '" aria-label="' +
  e(label) +
  '" class="' +
  cls +
  '">' +
  icon(symbol) +
  "</button>";
export function field(
  key,
  label,
  type = "text",
  placeholder = "",
  val = "",
  cls = "",
) {
  const common =
    ' id="' +
    key +
    '" aria-describedby="' +
    key +
    '-error" autocomplete="off"' +
    (label.endsWith("*") ? " required" : "");
  const control = Array.isArray(type)
    ? "<select" +
      common +
      ">" +
      (placeholder ? '<option value="">' + e(placeholder) + "</option>" : "") +
      type
        .map(
          (x) =>
            "<option " +
            (x === val ? "selected" : "") +
            ">" +
            e(x) +
            "</option>",
        )
        .join("") +
      "</select>"
    : type === "textarea"
      ? "<textarea " +
        common +
        ' rows="3" maxlength="5000" placeholder="' +
        e(placeholder) +
        '">' +
        e(val) +
        "</textarea>"
      : "<input " +
        common +
        ' type="' +
        (type === "decimal" ? 'text" inputmode="decimal' : type) +
        '" maxlength="' +
        (key === "patient" ? 120 : 200) +
        '" placeholder="' +
        e(placeholder) +
        '" value="' +
        e(val) +
        '">';
  return (
    '<label class="' +
    cls +
    '">' +
    e(label) +
    control +
    '<span class="error" id="' +
    key +
    '-error"></span></label>'
  );
}
export const values = (root) =>
  Object.fromEntries(
    [
      ...$(root).querySelectorAll(
        "input:not([type=file]):not([type=checkbox]),textarea,select",
      ),
    ].map((el) => [el.id, el.value.trim()]),
  );
export function errors(root, issues) {
  let first;
  for (const el of $(root).querySelectorAll("input,textarea,select")) {
    const msg = issues[el.id] || "";
    if (el.nextElementSibling?.classList.contains("error"))
      el.nextElementSibling.textContent = msg;
    el.setAttribute("aria-invalid", String(!!msg));
    if (msg) first ??= el;
  }
  if (first) {
    if (first.closest("details")) first.closest("details").open = true;
    first.focus();
  }
  return first;
}
export function modal(title, html) {
  $("#dialogTitle").textContent = title;
  $("#content").innerHTML = html;
  const d = $("dialog");
  if (!d.open) d.showModal();
  else $("#close").focus({ preventScroll: true });
  d.scrollTop = 0;
}
let timeout;
export function toast(t) {
  $("#toast").textContent = t;
  $("#toast").hidden = false;
  clearTimeout(timeout);
  timeout = setTimeout(() => ($("#toast").hidden = true), 3500);
}
export function read(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem("mediship." + key));
    if (
      Array.isArray(fallback) &&
      (!Array.isArray(value) || value.some((x) => !x || typeof x !== "object"))
    )
      return fallback;
    if (
      key === "templates" &&
      value.some(
        (t) =>
          typeof t.name !== "string" ||
          !Array.isArray(t.rows) ||
          !t.rows.length ||
          t.rows.some(
            (r) =>
              !r ||
              typeof r.id !== "string" ||
              Object.values(r).some((v) => typeof v !== "string"),
          ),
      )
    )
      return fallback;
    if (
      key === "profile" &&
      (!value ||
        typeof value !== "object" ||
        Array.isArray(value) ||
        (value.paper && !["A4", "LETTER"].includes(value.paper)) ||
        Object.values(value).some((v) => typeof v !== "string") ||
        (value.logo && !value.logo.startsWith("data:image/png;base64,")))
    )
      return fallback;
    return value ?? fallback;
  } catch {
    return fallback;
  }
}
export function write(key, data) {
  try {
    if (data === null) localStorage.removeItem("mediship." + key);
    else localStorage.setItem("mediship." + key, JSON.stringify(data));
    return true;
  } catch {
    toast(
      "Storage unavailable. Changes apply only in this tab. Previously saved data may remain.",
    );
    return false;
  }
}
export function art(form) {
  let kind = /Tablet/.test(form)
    ? "tablet"
    : /Capsule/.test(form)
      ? "capsule"
      : /Injection/.test(form)
        ? "injection"
        : /Cream|Gel|Ointment/.test(form)
          ? "tube"
          : /Solution|Suspension|Lotion|Spray/.test(form)
            ? "liquid"
            : "other";
  const shapes = {
    tablet:
      '<ellipse cx="19" cy="21" rx="13" ry="10" fill="#659cf1"/><ellipse cx="19" cy="17" rx="13" ry="10" fill="#a1c8ff" stroke="#5794ed"/><path d="M19 7v20" stroke="#4884e8" stroke-width="2.6"/>',
    capsule:
      '<rect x="10" y="4" width="17" height="31" rx="8.5" fill="#fff" stroke="#eb8356" stroke-width="1.6"/><path d="M10 19v-6a8.5 8.5 0 0 1 17 0v6" fill="#ff8954"/><path d="M14 14v-2q0-3 3-4" stroke="white" stroke-width="2" stroke-linecap="round"/>',
    liquid:
      '<rect x="13" y="3" width="12" height="7" rx="2" fill="#209a89"/><rect x="9" y="10" width="20" height="24" rx="5" fill="#6ad4c0"/><path fill="white" d="M10 17h18v10H10z"/><path stroke="#078276" stroke-width="2" d="M19 19v6m-3-3h6"/>',
    tube: '<path fill="#84b3ff" d="M8 4h22l-6 26H14z"/><path fill="#2667cc" d="M14 30h10v5H14zM10 12h18l-1 5H11z"/>',
  };
  return (
    '<span class="art ' +
    kind +
    '">' +
    (shapes[kind]
      ? '<svg viewBox="0 0 38 38" aria-hidden="true">' + shapes[kind] + "</svg>"
      : icon(kind === "injection" ? "syringe" : "package")) +
    "</span>"
  );
}
