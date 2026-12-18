# MediShip

MediShip is a static prescription editor for qualified clinicians. The original site linked to a temporary external tunnel. The editor now runs directly on the home page. About and Contact remain relative pages. Contact links to the project because GitHub Pages cannot execute the original PHP form.

**Use fictional data for evaluation.** Clinical and privacy review is required before real-world use. The app cannot diagnose, recommend treatment, authenticate a prescriber, verify a signature, or establish safety, compliance or legal validity.

## Run and verify

Serve over HTTPS or localhost. Opening the files directly from disk will break module and catalog loading. The root is ready to serve as plain HTML, CSS and JavaScript. No build server, API keys or database are needed.

For development, use Node 24, npm and Python 3. Run from the repository root.

```sh
npm ci
npx playwright install --with-deps chromium
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/ for development. In a separate terminal run

```sh
npm run lint
npm test
npm run build
npm run e2e
python3 -m http.server 8001 --directory dist --bind 127.0.0.1
```

The build copies an allowlist of deployable files into ignored `dist/MediShip/`. Inspect http://127.0.0.1:8001/MediShip/ and refresh each page. The Playwright script serves this production copy on port 8421, uses fictional data, tries one live RxNav lookup, mocks rate limiting and checks editing, templates, review, print CSS, downloads, reset, storage failure and offline reload. It writes screenshots and test PDFs in /tmp. Inspect long.pdf for all 20 dispense lines, repeated patient identification, final instruction marker and signature. The print API is intercepted in headless mode. Verify actual print and device sharing on target hardware. No TypeScript configuration exists.

## Workflow

1. Choose **Doctor profile** to supply a name, registration, optional clinic details, paper size and logo. Preview the letterhead. Remembering it on this device is optional.
2. Enter patient name and consultation date. Birth date calculates age and locks the manual age fields. Record allergies explicitly, separated by commas. **More details** exposes additional fields. Patient phone, email, address, conditions and private notes stay off the document.
3. Search by product, ingredient, brand, form or strength. Use **Local catalog** to opt into live search for this tab. Use only public medicine terms. Select the exact product and confirm strength, dose, unit, route, frequency, duration and quantity. Verify the label when route data is absent. Changing formulation resets directions.
4. Edit, reorder, remove or undo. **Preview** updates as the draft changes. Review warnings and confirm before downloading a searchable PDF, printing or using supported file sharing. Check the recipient and document before sharing. Print settings and headers vary by browser. The reference is random and local. Edits require renewed review and edits after generation create a new reference.
5. Use **Start new** between patients. Confirming clears the active patient, lines, notes, review state, search and undo history. The doctor profile remains available.

Ctrl or Cmd + K focuses search. Arrow keys highlight results, Enter opens details and Escape dismisses the highlight or dialog. Ctrl or Cmd + Enter opens review. Use the help button for shortcuts. Settings supports light, dark and system appearance.

## Architecture and data

- **index.html, style.css, script.js, ui.js** implement the responsive workspace, native dialogs, draft, settings and local storage helpers. The active draft lives in DOM fields and module memory.
- **medicines.js** normalizes the local sample and supported [NLM RxNorm getDrugs](https://lhncbc.nlm.nih.gov/RxNav/APIs/api-RxNorm.getDrugs.html) SCD and SBD records. **catalog.js** manages request state, filters and incremental list rendering. The provider can be replaced by a regional adapter returning normalized products. Preserve original identifiers, names, ingredient strengths, origin and dates.
- **clinical.js** handles dates, formatters, blocking validation, warnings, IDs and template allowlisting. No clinical dose defaults are supplied. Timing codes describe morning, midday and evening slots independently of the dose.
- **document.js** builds common document sections for the preview, print CSS and PDF. pdfmake loads only on export, embeds Roboto, paginates and repeats the patient and reference on continuation pages. Unsupported characters trigger browser-print guidance. Always check glyphs and page breaks. Print page counters depend on browser support.
- **vendor/** holds deployable copies so existing static hosting works without npm. pdfmake supplies PDF generation and fonts, Lucide supplies selected SVGs, and Fontsource supplies Inter. License files accompany the assets. ESLint and globals check JS, Prettier formats source, Playwright runs browser tests and Node runs unit tests. To update vendor assets after dependency review, copy pdfmake's build/pdfmake.min.js and build/vfs_fonts.js, Inter's latin weight-variable woff2 and license files, then run `node icons.js` and `node fonts.js`. The latter derives coverage from the locked pdfmake fontkit dependency.

### Medicine coverage and refresh

**medicines.json** contains 40 selected US RxNorm product concepts retrieved on 2026-12-18. These are reference examples, not a complete formulary or evidence of current authorization, market availability, human use or regional labeling. RxCUI identifies a concept rather than a unique package. Manufacturer, package codes and unknown routes are left unspecified. Displayed forms and parsed strengths come from the normalized names. Verify the full source name before prescribing. Syrup and sachet search aliases are based on DailyMed records for [cetirizine](https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=b47b0c8b-59d5-4e17-95be-a992c6861ee7) and [polyethylene glycol](https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=4d524ace-9de5-4f62-9263-7cd88a36b67c). Aliases do not guarantee a particular package.

Run `python3 refresh.py` with network access. The script requests fixed public names, retains the selected RxCUIs and stops on missing records. Review every changed entry against the source and current labeling, review aliases, update the date above, run tests and rebuild. To add a product, include its query in refresh.py and its verified RxCUI in the JSON, refresh and verify that the parser retains the exact formulation. Check [RxNav terms](https://lhncbc.nlm.nih.gov/RxNav/TermsofService.html) and source licensing before redistribution or expansion. This product uses publicly available data from the US National Library of Medicine, NIH, Department of Health and Human Services. NLM has no responsibility for the product and does not endorse it.

Local matching runs immediately. Exact and prefix names rank above partial matches. Spelling suggestions require explicit action. Filters apply only to the current sample and retrieved records. Live lookup begins at three characters after 300 ms, strips trailing numeric strength for retrieval and filters locally. Some complex terms and formulations will be missed. Unsupported name patterns and ingredient-only records are excluded. Abort signals discard obsolete responses. A 5.5 second timeout, one backed-off retry, 429 cooldown and a versioned 12-hour in-memory cache limit requests. NLM's standard limit is 20 requests per second per IP. Separate tabs or clinics sharing an IP can still exhaust it. Local results remain usable.

## Safety and privacy limits

- Required fields and positive decimal checks block incomplete entries. Product and normalized ingredient overlap, direct allergy text matches, missing route metadata and old records prompt review. The 90-day age flag is a reminder to recheck data. Text matching can miss synonyms, salts, classes and cross-reactivity or flag unrelated entries. There are no interaction, contraindication, dose, interval, unit compatibility, pregnancy, pediatric or renal checks.
- No patient history, persistent drafts, analytics, login, backend or automatic transmission of prescriptions. Enabling live lookup sends the search term and normal network metadata to NLM. Never type patient details into searches, profile fields or template names. Browser extensions, autofill, shared devices, downloaded files, native share targets and print queues require separate controls. Unload warnings are best effort.
- Favorites and public product metadata, templates, theme and optionally the profile use unencrypted origin-local storage. Other scripts on the same origin may access it. Use a dedicated device and origin. Settings can erase saved data. When storage fails, session edits remain usable.
- Templates retain structured fields only. They omit free text including times, instructions, patient notes and custom schedules to limit accidental disclosure. Re-enter these after applying. Edit by renaming or replacing with the current medicines. Products must resolve by identifier and unchanged name in the local sample, live results or favorites. Appending retains existing medicines and triggers revalidation. Independently recheck currency and all directions.

## GitHub Pages and offline use

The original repository has no workflow, package build, CNAME, .nojekyll, rewrite or custom 404 configuration. Preserve the existing Pages publishing source. The production copy mirrors the root site's files. After authorization, use the normal publishing process for that source, including vendor files and JSON. No settings changes or additional deployment job are required. Check Pages settings and deployment logs if the published source differs. Do not publish dist inside the project URL.

Use relative links and exact filename case. For missing assets check the trailing slash on /MediShip/, response status, MIME type and publishing directory. Direct pages are index.html, about.html and contact.html. There is no history router. If an update appears stale, close open tabs, reload online and inspect the service worker and Cache Storage. Clear site data only after handling drafts and saved preferences.

The manifest uses a relative scope. After successful initial cache installation on a supported secure origin, sw.js uses network-first refresh with offline fallback for exact static URLs only, including the local sample and PDF libraries. Bump its cache version when changing the shell or asset list. The next worker activates after old clients close and deletes earlier project caches. No dynamic API responses or patient documents are added. Offline use depends on cache retention. Installation and native file sharing vary by browser.

## Next steps

1. Have clinicians, pharmacists, accessibility specialists and privacy reviewers evaluate the workflow, regional labeling and legal requirements before deployment for patient care. Expand automated coverage across real browsers, scripts and printers.
2. Add reviewed regional catalogs and validated, versioned interaction and clinical decision support services with explicit coverage and monitoring.
3. For multi-clinic use, introduce a separately secured healthcare backend with authenticated doctors, tenant isolation, role permissions, encrypted records, retention controls and auditable changes. Build patient search, history, appointments, follow-ups and synchronization there. Use authenticated FHIR and pharmacy interfaces, verified signatures and expiring access-controlled sharing or QR references. Keep credentials and patient records off the public site.

## Second-pass verification

See [AUDIT.md](./AUDIT.md) for the acceptance checklist, findings and outstanding checks. Run the build and browser tests above before checking the exports. The Chromium suite includes axe-core as a development-only accessibility checker, mobile and tablet tests, malformed catalog recovery, a failed export and retry, and an identifier leakage check. To compare the fictional preview snapshots with downloaded and printed text, install PyMuPDF in a separate Python environment and run `python3 tests/verify_pdf.py`. It reads only the test files in /tmp. This optional check is independent of the deployed site.

Search now compares complete numeric strengths. When a specific ingredient is named in a combination, the amount must match that ingredient. Count-unit mismatches can prompt review, but comprehensive dosing and unit compatibility checks remain unavailable. Stored templates identify omitted free-text fields. Identifier checks can block recognizable patient data in template names and live queries. They cannot reliably identify every private term. Returning from browser history may clear the draft to protect the previous patient. Use the in-app controls to preserve work.
