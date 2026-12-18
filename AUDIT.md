# MediShip second-pass audit

18 December 2026 · Local production copy at `/MediShip/` · Fictional data only

The following verdicts cover the original acceptance criteria in order. A pass describes the tested behavior and scope. It does not certify clinical safety, legal validity, accessibility conformance or the deployed site.

| # | Criterion | Verdict | Evidence |
|---|---|---|---|
| 1 | GitHub Pages compatibility | Pass locally | Relative static paths, direct links and reloads under the project directory. No deployment files or settings changed. |
| 2 | Production build | Pass | Clean npm installation and allowlisted copy to dist/MediShip. |
| 3 | Assets under base path | Pass | Checked links and 20 shell cache entries, including JSON, SVG symbols, fonts and PDF scripts. |
| 4 | Existing useful functionality | Pass | About, Contact and home remain accessible. Prescription creation runs locally. The original tunnel, simulated login, empty blog link and missing PHP handler were not functional services. |
| 5 | Generic and brand search | Pass | Generic, brand, spelling, alias, concentration and combined queries. Every local name finds its record. |
| 6 | Filters | Pass | Combined oral route and capsule filter, strength filters, clearing and favorites. |
| 7 | API failures | Pass | Live response and rendering, HTTP 429, malformed payload, timeout, cancellation, retry and cooldown. |
| 8 | Local fallback | Pass | Offline reload after cache installation, search, editing and PDF. Damaged local JSON retried successfully. |
| 9 | Structured medicines | Pass | Multiple selections with unique line identities, including repeated products. |
| 10 | Strength and dose | Pass | Changing the selected capsule strength cleared the old dose. The new product strength and decimal dose remained distinct on export. |
| 11 | Frequency, route, duration | Pass | Tested daily, interval, timing code, as-needed, custom, single administration and invalid states. |
| 12 | Edit, reorder, remove | Pass | Both move directions, dose edit, deletion and undo. |
| 13 | Patient and doctor | Pass | Registration, dates, calculated age, known allergies, optional details, patient reset, letterhead, unsupported logo rejection. |
| 14 | Duplicate ingredient warnings | Pass | Same product, different brand, combination ingredient and direct allergy text examples. |
| 15 | Required information | Pass | Empty patient or medicine, invalid dates, phone, unit, quantity, refill validation by source inspection, incomplete directions. |
| 16 | Review gate | Pass | Disabled confirmation before acknowledgment, renewed review and cleared printable content after edit. |
| 17 | Preview fidelity | Pass | Extracted PDF and print body text matched saved preview text after excluding whitespace and page furniture. |
| 18 | Readable PDFs | Pass | Rendered A4 samples inspected. Letter dimensions and text verified. Unsupported glyph check tested. |
| 19 | Multipage completeness | Pass | 20 lines over four pages in both PDF and browser print, 250 repetitions in the long instruction and its last marker, reference and page numbers on each page. |
| 20 | Print exclusions | Pass | Printed body matched preview while the review dialog was open. Verified print request and headless print output. |
| 21 | Responsive layout | Pass | Screenshots and overflow checks at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 CSS pixels, plus a 375-pixel workflow. |
| 22 | Keyboard interaction | Pass | Focus shortcut, arrows, Escape, Enter for details, review shortcut and native controls. Automated accessibility scans on 12 views per engine. |
| 23 | Loading, empty, error, offline | Pass | Pending and empty results, offline reload, application storage failure, unavailable catalog and failed export followed by successful retry. |
| 24 | Patient privacy safeguards | Pass in tested flows | Inspected URLs, browser storage, templates and service-worker cache. Matched fictional identifiers were blocked in live search and template naming. Start new cleared patient and private fields. |
| 25 | Private credentials | Pass by inspection | Public lookup uses no key. Inspected client source and static file list. |
| 26 | Tests | Pass | ESLint, 13 Node tests, Chromium suite, additional Firefox mobile and accessibility checks, six PDF checks. |
| 27 | Browser errors | Pass | No uncaught page exceptions in tested flows or unexpected console errors in the Chromium workflow. Fault tests deliberately trigger request failures. |
| 28 | Documentation | Pass | README includes local setup, data sources, update and deployment instructions. |
| 29 | Limitations documented | Pass | See below and README. |

## Findings and fixes

- Numeric search previously matched fragments of other strengths. Search now compares whole decimal values and checks which ingredient carries the amount. A fresh RxNav retrieval matched all 40 selected product names and RxCUIs. Unknown clinical details stay unspecified.
- The original results list placed several controls inside each selectable option. It now uses an accessible grid with secondary actions, separate empty-state controls and keyboard focus restoration. The mobile action bar has reserved space. Consultation date input is visible during keyboard entry.
- Added validation for incomplete dates, punctuation-only directions and allergies, warnings for selected count units that conflict with the product form, and confirmation before removing recorded allergies. Templates show omitted instruction fields and revalidate on append.
- Added local checks for recognized patient data in queries and template names. Restoring the page through the back/forward cache clears the draft. User-controlled export remains separate.
- Fixed singular measures and age, continued prescription references in print, oversized instruction pagination and duplicate export clicks. Long print sections can flow across pages.
- Patient typing no longer reconstructs every medicine row. A local headless Chromium run of 150 search updates including synchronous layout on the 40-product sample measured 1.5 ms median and 4.5 ms at the 95th percentile. These figures exclude network latency and are specific to this environment.

## Outstanding verification and limits

No unresolved failures in the tested acceptance scope. The live Pages site and its publishing source were not inspected or changed. Physical printers, native share destinations, real touch keyboards, Safari, screen-reader operation and full WCAG 2.2 conformance remain unverified. Automated checks do not establish safe dosing, allergy coverage, regional product approval, privacy compliance or prescribing authority. Never enter patient details in search, template names or profile fields. Identifier matching cannot detect every disclosure. Browser storage is unencrypted. Review the two deprecated indirect pdfmake dependencies, jpeg-exif and crypto-js, during the next library update.
