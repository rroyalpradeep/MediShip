import {
  provider,
  product,
  dedup,
  search,
  suggest,
  norm,
} from "./medicines.js";
import { $, small, action, modal, read, write, toast, art } from "./ui.js";
import { escape as e } from "./document.js";
const lookup = provider(),
  q = $("#query");
let local = [],
  remote = [],
  favorites = read("favorites", [])
    .map((m) => product({ name: m.name, rxcui: m.id }, m.updated, m.source))
    .filter(Boolean),
  only = false,
  filters = {},
  limit = 12,
  cursor = -1,
  results = [],
  controller,
  timer,
  live = false,
  loading = false,
  message = "",
  failed = false,
  pending = true,
  privateQuery = () => false;
const categories = {
  All: /.*/,
  Tablets: /Tablet/,
  Capsules: /Capsule/,
  Liquids: /Solution|Suspension|Lotion/,
  Topicals: /Topical/,
  Injections: /Inject/,
};
let category = "All";
const pool = () => (only ? favorites : dedup([...local, ...remote]));
export const available = () => dedup([...favorites, ...local, ...remote]);
export const find = (id) => available().find((m) => m.id === id);
export function label(m, highlight = e) {
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  return (
    '<span class="product"><b>' +
    (m.ingredients.length > 1
      ? highlight(cap(m.name))
      : highlight(cap(m.generic)) +
        ' <span class="strength">' +
        highlight(m.strength.replaceAll("MG", "mg").replaceAll("ML", "mL")) +
        "</span>" +
        (m.brand ? " · " + highlight(m.brand) : "")) +
    '</b><span class="sub">' +
    highlight(
      [
        m.prefix,
        m.route ? m.form.replace(m.route + " ", "") : m.form,
        m.route || "Verify route",
        m.source === "RxNav" ? "RxNav" : "",
      ]
        .filter(Boolean)
        .join("  ·  "),
    ) +
    "</span></span>"
  );
}
function highlight(s) {
  const terms = norm(q.value)
    .split(" ")
    .filter((t) => /^[a-z0-9]+$/.test(t));
  if (!terms.length) return e(s);
  const re = new RegExp("(" + terms.join("|") + ")", "ig");
  return s
    .split(re)
    .map((x, i) => (i % 2 ? "<mark>" + e(x) + "</mark>" : e(x)))
    .join("");
}
function render() {
  cursor = -1;
  q.removeAttribute("aria-activedescendant");
  const ids = favorites.map((x) => x.id);
  const chips = Object.entries(filters).flatMap(([k, v]) =>
    v.map((x, i) => action("removeFilter:" + k + ":" + i, x, "x", "selected")),
  );
  $("#chips").innerHTML =
    (only ? action("all", "Favorites", "x", "selected") : "") +
    (chips.length
      ? chips.join("") + action("clearFilters", "Clear all", "", "link")
      : Object.keys(categories)
          .map((x) =>
            action("category:" + x, x, "", x === category ? "selected" : ""),
          )
          .join(""));
  results = search(
    pool().filter((m) => categories[category].test(m.form)),
    q.value,
    filters,
    ids,
    $("#sort").value,
  );
  $("#total").textContent =
    results.length +
    " medicine" +
    (results.length === 1 ? "" : "s") +
    (only ? " in favorites" : "");
  $("#feedback").innerHTML = pending
    ? '<div class="loading">Loading medicine catalog…</div>'
    : loading
      ? '<div class="loading">Looking up RxNav…</div>'
      : failed
        ? "Local catalog could not load. " + action("reload", "Retry")
        : message
          ? e(message) +
            (message.startsWith("Live search unavailable") ||
            message.startsWith("RxNav rate limited")
              ? " " + action("retry", "Retry")
              : "")
          : "";
  $("#sourceText").textContent =
    live && navigator.onLine && !only ? "Local + RxNav" : "Local catalog";
  $("#results").hidden = !results.length;
  $("#results").setAttribute("aria-busy", String(pending || loading));
  q.setAttribute("aria-expanded", String(!!results.length));
  $("#results").innerHTML = results
    .slice(0, limit)
    .map(
      (m, i) =>
        '<div role="row" id="opt' +
        i +
        '" aria-selected="false" class="row medicine"><div role="gridcell"><button class="info" data-action="details:' +
        m.id +
        '">' +
        art(m.form) +
        label(m, highlight) +
        '</button></div><div role="gridcell">' +
        small(
          "favorite:" + m.id,
          (ids.includes(m.id) ? "Unfavorite " : "Favorite ") + m.name,
          "star",
          ids.includes(m.id) ? "gold" : "star",
        ) +
        '</div><div role="gridcell">' +
        small("add:" + m.id, "Add " + m.name, "plus", "add") +
        "</div></div>",
    )
    .join("");
  $("#resultActions").innerHTML =
    results.length > limit
      ? action("more", "Show more medicines", "", "link")
      : "";
  if (!results.length && !pending && !loading) {
    const guesses = suggest(pool(), q.value);
    $("#resultActions").innerHTML =
      "<p>" +
      (only && !favorites.length
        ? "Star a medicine to keep it here."
        : "No matching medicines. Try a generic name or clear filters.") +
      "</p>" +
      (guesses.length
        ? "Did you mean " +
          guesses.map((x) => action("guess:" + x, x)).join(" ")
        : "") +
      action("all", "Reset search", "", "link");
  }
}
function update() {
  clearTimeout(timer);
  controller?.abort();
  remote = [];
  limit = 12;
  message = "";
  loading = false;
  const term = q.value.trim();
  if (live && !only && term.length >= 3 && navigator.onLine) {
    if (privateQuery(term) || !/^[a-zA-Z][a-zA-Z0-9 .%/()+-]*$/.test(term)) {
      message =
        "Local search only. Enter a medicine name without patient data.";
      render();
      return;
    }
    loading = true;
    controller = new AbortController();
    const { signal } = controller;
    timer = setTimeout(async () => {
      try {
        if (privateQuery(term)) {
          message =
            "Local search only. Enter a medicine name without patient data.";
          return;
        }
        const rows = await lookup(term, signal);
        if (!signal.aborted) {
          remote = rows;
          if (!rows.length)
            message = "No live products returned. Showing local matches.";
        }
      } catch (err) {
        if (!signal.aborted)
          message =
            (err.message === "Rate limited"
              ? "RxNav rate limited."
              : "Live search unavailable.") + " Showing local sample.";
      } finally {
        if (!signal.aborted) {
          loading = false;
          render();
        }
      }
    }, 300);
  }
  render();
}
export async function loadCatalog() {
  pending = true;
  render();
  try {
    const res = await fetch("./medicines.json");
    if (!res.ok) throw Error();
    const data = await res.json();
    if (!data.products?.length) throw Error();
    local = data.products.map((x) => product(x, data.updated));
    failed = local.some((x) => !x);
    local = dedup(local.filter(Boolean));
    favorites = favorites.map((m) => local.find((x) => x.id === m.id) || m);
  } catch {
    failed = true;
  }
  pending = false;
  render();
}
export function resetSearch(favs = false) {
  only = favs;
  q.value = "";
  filters = {};
  category = "All";
  update();
  $("#favorites").classList.toggle("active", only);
  $("#home").classList.toggle("active", !only);
}
export function initCatalog(edit, containsPatientData) {
  privateQuery = containsPatientData;
  $("#home").onclick = () => {
    resetSearch();
    document.querySelector("header").scrollIntoView();
  };
  $("#favorites").onclick = () => {
    resetSearch(true);
    q.focus();
  };
  $("#source").onclick = () => {
    modal(
      "Medicine sources",
      "<p>Local catalog · " +
        local.length +
        ' selected US RxNorm products. Availability and labeling may change. Verify the intended formulation.</p><label><input type="checkbox" id="live" ' +
        (live ? "checked" : "") +
        "> Include live RxNav search</label><p>When enabled, medicine terms of three or more characters go to the US National Library of Medicine. Never enter patient information. Only supported product records are shown.</p>" +
        action("done", "Done", "", "primary"),
    );
    $("#live").onchange = (ev) => {
      live = ev.target.checked;
      update();
    };
  };
  $("#filters").onclick = () => {
    modal(
      "Filter medicines",
      "<p>Filters apply to the local sample and currently retrieved results.</p>" +
        Object.entries({
          form: "Dosage form",
          route: "Route",
          strength: "Strength",
          type: "Product",
          source: "Source",
        })
          .map(
            ([k, title]) =>
              "<details " +
              (["form", "route"].includes(k) ? "open" : "") +
              "><summary>" +
              title +
              '</summary><div class="checks">' +
              [
                ...new Set([
                  ...pool().map((m) =>
                    k === "type"
                      ? m.brand
                        ? "Brand"
                        : "Generic"
                      : m[k] || "Unknown",
                  ),
                  ...(filters[k] || []),
                ]),
              ]
                .sort()
                .map(
                  (x) =>
                    '<label><input type="checkbox" name="' +
                    k +
                    '" value="' +
                    e(x) +
                    '" ' +
                    (filters[k]?.includes(x) ? "checked" : "") +
                    ">" +
                    e(x) +
                    "</label>",
                )
                .join("") +
              "</div></details>",
          )
          .join("") +
        '<div class="row">' +
        action("clearFilters", "Clear all") +
        action("applyFilters", "Apply filters", "", "primary") +
        "</div>",
    );
  };
  q.oninput = update;
  $("#sort").onchange = render;
  q.onkeydown = (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.isComposing) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      cursor = -1;
      q.setAttribute("aria-expanded", "false");
    } else if (ev.key === "Enter" && cursor >= 0) {
      ev.preventDefault();
      $("#opt" + cursor + " button").click();
      return;
    } else if (["ArrowDown", "ArrowUp"].includes(ev.key) && results.length) {
      ev.preventDefault();
      cursor = Math.max(
        0,
        Math.min(
          cursor + (ev.key === "ArrowDown" ? 1 : -1),
          limit - 1,
          results.length - 1,
        ),
      );
      q.setAttribute("aria-expanded", "true");
      $("#opt" + cursor).scrollIntoView({ block: "nearest" });
    } else return;
    document
      .querySelectorAll("#results [role=row]")
      .forEach((el, i) =>
        el.setAttribute("aria-selected", String(cursor === i)),
      );
    if (cursor < 0) q.removeAttribute("aria-activedescendant");
    else q.setAttribute("aria-activedescendant", "opt" + cursor);
  };
  const network = () => {
    $("#offline").textContent = navigator.onLine ? "" : "Offline · local only";
    update();
  };
  window.addEventListener("online", network);
  window.addEventListener("offline", network);
  network();
  return function handle(a, id, index) {
    const m = results.find((x) => x.id === id) || find(id);
    switch (a) {
      case "forget":
        favorites = [];
        break;
      case "reload":
        loadCatalog();
        return;
      case "retry":
        update();
        return;
      case "done":
        $("dialog").close();
        return;
      case "all":
        resetSearch();
        return;
      case "details":
        modal(
          "Medicine details",
          "<h3>" +
            e(m.name) +
            "</h3><p>" +
            m.ingredients
              .map((x) => e(x.name + " · " + x.strength))
              .join("<br>") +
            "</p><p>" +
            e(m.form) +
            " · " +
            e(m.route || "Route unknown") +
            "</p><p>" +
            e(m.source) +
            " · RxCUI " +
            m.id +
            " · " +
            e(m.updated) +
            "</p>" +
            action("add:" + id, "Add to prescription", "plus", "primary"),
        );
        // A live response may change the underlying list while details are open.
        $("#content .primary").onclick = (ev) => {
          ev.stopPropagation();
          edit(m);
        };
        return;
      case "add":
        if (!m) {
          modal(
            "Product unavailable",
            "<p>Please search for the product again.</p>",
          );
          return;
        }
        edit(m);
        return;
      case "favorite": {
        const exists = favorites.some((x) => x.id === id);
        favorites = exists
          ? favorites.filter((x) => x.id !== id)
          : [m, ...favorites];
        if (write("favorites", favorites))
          toast(exists ? "Favorite removed" : "Added to favorites");
        break;
      }
      case "category":
        category = id;
        break;
      case "more": {
        const next = limit;
        limit += 12;
        render();
        $("#opt" + next + " button")?.focus();
        return;
      }
      case "removeFilter":
        filters[id].splice(index, 1);
        break;
      case "applyFilters":
        filters = {};
        category = "All";
        document
          .querySelectorAll("#content input:checked")
          .forEach((x) => (filters[x.name] ??= []).push(x.value));
        $("dialog").close();
        break;
      case "clearFilters":
        filters = {};
        category = "All";
        $("dialog").close();
        break;
      case "guess":
        q.value = id;
        update();
        q.focus();
        return;
      default:
        return;
    }
    render();
    const next = [...document.querySelectorAll("#catalog button")].find(
      (el) => el.dataset.action === a + ":" + id,
    );
    if (next) next.focus({ preventScroll: true });
    else if (
      a === "removeFilter" ||
      a === "clearFilters" ||
      a === "applyFilters"
    )
      $("#filters").focus();
    else if (a === "favorite") q.focus();
  };
}
