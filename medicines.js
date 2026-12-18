export const norm = (s) =>
  s
    .toLowerCase()
    .trim()
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/\s+/g, " ");
const unique = (a) => [...new Set(a)];
export function product(row, updated, source = "Local") {
  if (
    typeof row?.rxcui !== "string" ||
    !/^\d+$/.test(row.rxcui) ||
    typeof row.name !== "string" ||
    row.name.length > 600 ||
    /[<>\n\r]/.test(row.name)
  )
    return;
  const name = row.name,
    brand = name.match(/ \[([^\]]+)\]$/)?.[1] || "";
  const base = name.replace(/ \[[^\]]+\]$/, "");
  const parts = base
    .split(" / ")
    .map((s) =>
      s.match(
        /^(?:(\d+(?:\.\d+)? (?:HR|ML|ACTUAT)) )?(.+?) (\d+(?:\.\d+)? (?:MG|MCG|UNT|GM|MEQ)(?:\/(?:ML|MG|ACTUAT|HR|GM))?)(?: (.+))?$/,
      ),
    );
  if (
    parts.some((p, i) => !p || (i < parts.length - 1 && p[4])) ||
    !parts.at(-1)[4]
  )
    return;
  const form = parts.at(-1)[4];
  if (
    !/^[a-z][a-z ,()-]*$/i.test(form) ||
    parts.some((p) => !/[1-9]/.test(p[3]))
  )
    return;
  const route =
    form.match(
      /\b(Oral|Topical|Inhalation|Ophthalmic|Otic|Rectal|Nasal|Transdermal|Sublingual)\b/,
    )?.[1] || (form.endsWith("Inhaler") ? "Inhalation" : "");
  const ingredients = parts.map((p) => ({ name: p[2], strength: p[3] }));
  const generic = ingredients.map((i) => i.name).join(" / ");
  const aliases = [
    row.rxcui === "1014673"
      ? "syrup"
      : row.rxcui === "876193"
        ? "sachet packet"
        : "",
    generic.includes("acetaminophen") ? "paracetamol" : "",
    route === "Ophthalmic" ? "eye drops" : route === "Otic" ? "ear drops" : "",
    form === "Inhalation Solution" ? "nebulizer" : "",
    form === "Oral Solution" ? "liquid" : "",
  ].join(" ");
  return {
    id: row.rxcui,
    name,
    brand,
    form,
    route,
    ingredients,
    generic,
    aliases,
    source,
    updated,
    strength: ingredients.map((i) => i.strength).join(" / "),
    prefix: parts[0][1] || "",
  };
}
export function parseRx(data) {
  const groups = data?.drugGroup?.conceptGroup;
  if (groups === undefined && data?.drugGroup && "name" in data.drugGroup)
    return [];
  if (!Array.isArray(groups)) throw Error("Invalid response");
  const rows = groups
    .filter((g) => ["SCD", "SBD"].includes(g.tty))
    .flatMap((g) => g.conceptProperties ?? []);
  const products = dedup(
    rows
      .map((r) => product(r, new Date().toISOString().slice(0, 10), "RxNav"))
      .filter(Boolean),
  );
  if (rows.length && !products.length)
    throw Error("No supported product records");
  return products;
}
export const dedup = (rows) => [
  ...new Map(rows.map((m) => [m.id, m])).values(),
];
// Match amounts as whole decimals. For a named ingredient in a combination,
// require the strength to belong to that ingredient, not a different one.
export const decimal = (value) =>
  String(value)
    .replace(/^0+(?=\d)/, "")
    .replace(/^\./, "0.")
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
function matchStrength(m, query, amounts) {
  if (!amounts.length) return true;
  const generic = norm(m.generic);
  return amounts.every(([, value, unit], idx) => {
    const before = query.slice(
      idx ? amounts[idx - 1].index + amounts[idx - 1][0].length : 0,
      amounts[idx].index,
    );
    const named = m.ingredients.filter((i) =>
      before
        .split(/\s+/)
        .some((t) => t.length >= 3 && norm(i.name).includes(t)),
    );
    if (
      !unit &&
      (generic.split(" ").includes(value) ||
        (norm(m.prefix).startsWith(value + " ") &&
          query.includes(norm(m.prefix))))
    )
      return true;
    return (named.length ? named : m.ingredients).some((i) => {
      const [strength, u] = norm(i.strength).split(" ");
      return (
        decimal(strength) === decimal(value) &&
        (!unit || unit === u || u.startsWith(unit + "/"))
      );
    });
  });
}
export function search(
  rows,
  query,
  filters = {},
  favorites = [],
  sort = "Relevance",
) {
  const q = norm(query),
    amounts = [
      ...q.matchAll(
        /(?:^|(?<=\s))(\d*\.\d+|\d+)(?:\s*(mg|mcg|gm|meq|unt|g|ml)(?:\/(?:ml|mg|actuat|hr|gm))?)?(?=\s|$)/g,
      ),
    ],
    terms = q.split(" ").filter((t) => !/^\d*\.?\d+$/.test(t));
  function rank(m) {
    if (!matchStrength(m, q, amounts)) return 4;
    const names = [m.generic, m.brand].filter(Boolean).map(norm);
    if (!q || names.includes(q)) return 0;
    if (names.some((n) => n.startsWith(q))) return 1;
    if (m.ingredients.some((i) => norm(i.name) === q)) return 2;
    const all = norm(m.name + " " + m.aliases);
    return terms.every((t) => all.includes(t)) ? 3 : 4;
  }
  return rows
    .filter((m) =>
      Object.entries(filters).every(
        ([k, v]) =>
          !v.length ||
          v.includes(
            k === "type" ? (m.brand ? "Brand" : "Generic") : m[k] || "Unknown",
          ),
      ),
    )
    .map((m) => ({ m, r: rank(m) }))
    .filter((x) => x.r < 4)
    .sort((a, b) =>
      sort === "A–Z"
        ? a.m.name.localeCompare(b.m.name)
        : (sort === "Favorites first"
            ? Number(favorites.includes(b.m.id)) -
              Number(favorites.includes(a.m.id))
            : 0) || a.r - b.r,
    )
    .map((x) => x.m);
}
export function suggest(rows, q) {
  q = norm(q);
  if (q.length < 4 || q.length > 50) return [];
  return unique(
    rows.flatMap((m) => [
      m.brand,
      ...m.ingredients.map((i) => i.name.split(" ")[0]),
    ]),
  )
    .filter((n) => {
      let prev = Array.from({ length: q.length + 1 }, (_, i) => i);
      for (const c of norm(n)) {
        const next = [prev[0] + 1];
        for (let i = 0; i < q.length; i++)
          next.push(
            Math.min(
              next[i] + 1,
              prev[i + 1] + 1,
              prev[i] + Number(c !== q[i]),
            ),
          );
        prev = next;
      }
      return prev.at(-1) <= 2;
    })
    .slice(0, 3);
}
export const fresh = (entry, now = Date.now()) =>
  entry?.version === 1 && now - entry.time < 43200000;
export function provider(
  endpoint = "https://rxnav.nlm.nih.gov/REST/drugs.json",
  timeout = 5500,
) {
  const cache = new Map();
  let cooldown = 0;
  return async function lookup(query, signal) {
    const term = norm(query)
      .replace(/\s+\d.*$/, "")
      .replace(/^paracetamol$/, "acetaminophen");
    const entry = cache.get(term);
    if (fresh(entry)) return entry.rows;
    if (Date.now() < cooldown) throw Error("Rate limited");
    for (let i = 0; i < 2; i++) {
      const controller = new AbortController(),
        abort = () => controller.abort();
      signal.throwIfAborted();
      signal.addEventListener("abort", abort);
      const timer = setTimeout(abort, timeout);
      try {
        const res = await fetch(
          endpoint + "?name=" + encodeURIComponent(term),
          {
            signal: controller.signal,
            credentials: "omit",
            referrerPolicy: "no-referrer",
          },
        );
        if (res.status === 429) {
          const retry = res.headers.get("retry-after");
          const delay = Number.isFinite(Number(retry))
            ? Number(retry) * 1000
            : Date.parse(retry) - Date.now();
          cooldown = Date.now() + Math.max(60000, delay || 0);
        }
        if (!res.ok) throw Error();
        const rows = parseRx(await res.json());
        if (cache.size >= 40) cache.delete(cache.keys().next().value);
        cache.set(term, { time: Date.now(), version: 1, rows });
        return rows;
      } catch (e) {
        if (cooldown > Date.now()) throw Error("Rate limited");
        if (i || signal.aborted) throw e;
        await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** i));
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
      }
    }
  };
}
