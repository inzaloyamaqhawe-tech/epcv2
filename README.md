# Bolide Energy Pro — EPC v2 (comparison build)

**Live sample:** https://inzaloyamaqhawe-tech.github.io/epcv2/ · v1 for comparison: https://inzaloyamaqhawe-tech.github.io/epc/

A second, independent front end for the EPC platform, built to compare against v1.
It uses the same sample data and the same calculation engine as v1, the same Bolide
colours, and has light and dark modes. It does **not** change v1: this folder is
excluded from the v1 git repository (`epc/.git/info/exclude`) and lives in its own
repository, so v1 is never touched.

## Run it

```powershell
.\Start-V2.ps1
```

This serves the folder on http://localhost:5180 and opens it. It needs Python 3. Opening
`index.html` directly by double-clicking does not work, because browsers block ES modules
from `file://`.

There is no server and no database, as in v1's showcase build. Everything is stored in this
browser (IndexedDB), including uploaded evidence. **Team & audit → Workspace** has backup,
restore and "reset sample workspace".

Use **Act as** (top-right menu) to switch between the seven sample people and see each role's
view. The organisation switcher shows one person working across two client organisations.

## What is different from v1

| | v1 | v2 |
|---|---|---|
| Layout idea | Dashboard with cards and charts | Operations system: a portfolio overview, case files, a certificate register and printable documents |
| Home screen | Portfolio KPIs | **Overview**: portfolio figures, an A–G energy-label distribution, assessment status and a building register with intensity against reference and certificate expiry. **My tasks** (top bar, with a count) lists what *you* must do next, by urgency |
| Assessment | 5-step wizard | **Case file**: steps on the left, form in the middle, live rating inspector on the right; six gate checks tell you exactly what blocks submission |
| Navigation | Sidebar | Command bar with **Ctrl K** search across properties, assessments and actions; module tabs |
| Energy data entry | Form fields | Spreadsheet-style ledger: paste a block from Excel, arrow keys between cells |
| Review | Status change | Field-level reviewer notes that must be resolved before resubmission |
| Separation of duties | Role-based | Also person-based: anyone who created, edited, imported, uploaded evidence for or submitted an assessment cannot review it or activate its certificate |
| Sharing with clients and auditors | One organisation per user | Several organisations per login; per-property access with an end date (for auditors appointed for a fixed period); invitations |
| Safety | String-built HTML | Every value is escaped by the template function; CSV export guards against formula injection; uploads checked by file signature; edits are version-checked across tabs |
| Text size | Fixed | Scales with the screen: about 10% larger on desktop, unchanged on phones |
| Front-end technique | Conventional | Native CSS nesting, cascade layers, `light-dark()` colour tokens, container queries, `:has()`, the Popover API, `<dialog>`, View Transitions. No framework and no build step |

## Requirements coverage (site requirements document, sections A–J)

| Requirement | Where in v2 |
|---|---|
| Portfolio overview, rating distribution, intensity, activity | Overview (home screen), Reports → Portfolio summary |
| Property management with SA fields (province, municipality, erf, Eskom account, occupancy, ownership, zone, NFA/GFA) | Properties: register, import from CSV/Excel, record view |
| 5-step assessment with autosave | Case file: Property & building, Building systems XA1–XA9, Energy ledger, Evidence, Review & submit. Autosaves as you type |
| Scoring A–G, net-area applicability, vacancy adjustment, fuel conversion | Same engine files as v1 (`shared/engine`), live in the inspector |
| Workflow Draft → Submitted → Under Review → Approved / Revision Required | Case file actions with confirmation dialogs; all logged |
| Certificate lifecycle: Pending SANEDI → Active → Expired, renewal, revocation with reason | EPC register |
| BEP-YYYY-NNNNN numbering, SANEDI number, 5-year validity, QR | Register and Certificate review pack (QR opens the public record check) |
| POPIA sign-off before activation | Register, step 1 before activation is allowed |
| Savings initiatives: impact, ZAR, investment, payback, CO₂, status | Savings, with NPV/IRR scenario panel |
| Compliance centre: POPIA, ISO 50001, SANS 10400-XA, NBR | Compliance, with per-item notes and change history |
| Reports: portfolio, property assessment, compliance, certificate with XA breakdown | Reports (print or save as PDF from the browser) |
| 7 roles, multi-tenant, invitations | Team & audit → People, Property access |
| Audit log | Team & audit → Audit log, filter and CSV export |
| Expiry reminders (90/60/30 days) | Overview (expiring in 90 days), My tasks → Renewals due; register shows days remaining |
| Solar monitoring | Solar (the same example BEAM sites as v1) |

## Limits (stated in the app as well)

- Browser-only: data lives on this device. A shared, multi-user deployment needs the server
  and database work described in the cost document.
- No email is sent; invitations are accepted with a sample "Accept" button.
- No live weather data or automatic reading of uploaded bills.
- Ratings are predictions from the recorded data, not Energy Performance Certificates.
  Official certificates come from an accredited professional and are registered with SANEDI.

## Folder map

```
index.html          entry page
css/app.css         all styles, in cascade layers
js/main.js          app shell, routing, command palette
js/store.js         IndexedDB storage with revision checks and cross-tab sync
js/domain.js        roles, permissions and every EPC rule
js/seed.js          sample workspace (same seven buildings as v1)
js/importer.js      CSV / Excel import with column mapping and preview
js/views/           one file per module
shared/engine/      calculation engine, copied unchanged from v1
vendor/             ExcelJS and qrcode (MIT licences included)
```
