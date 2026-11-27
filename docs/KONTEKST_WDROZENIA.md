# ARS Polska: implementation context (single source of truth)

Updated 2026-11-27. Read this file instead of the conversation history.

## 0. Hard rules
- **Confidentiality:** the UI, DB seeds, the presentation and artifacts may show only **ARS Polska** and its logo. Clients are shown as codes (`KTR-A`, `KTR-B`, `KTR-C`). People are shown as codes (`OP-01`, `TECH-01`). Contractor names and logos on the real drawings must be **redacted** before display (logo block, company name, disclaimer paragraph, "Drawn" name).
- **Cloudflare:** the repo has `wrangler.jsonc`, so use `npx wrangler` (not the `cf` CLI).
- **Honesty:**
  - No invented values shown as read.
  - Every field carries a source: `odczyt` (read from the drawing) · `obliczenie` (computed) · `zapytanie` (from the RFQ) · `założenie` (assumed, needs checking) · `ręcznie` (entered by hand).
  - Missing values stay empty with an action.
- **UI:**
  - Polish only (remove the PL/EN toggle).
  - Comma decimals (`1059,4`).
  - No parenthetical helper labels, no "demo/symulacja" wording.
  - The 20 motion/hover bans from the earlier summary still apply: no `transition-all`, no scale hovers, focus ring with 0 ms delay, state never shown by colour alone, toasts are fixed overlays, undo instead of confirm dialogs.
  - Files under 400 lines.

## 1. User decisions (2026-11-27)
1. **Extractor = Python service in a Cloudflare Container** (OCR `pol+eng` multi-angle + OpenCascade STEP + `ezdxf` + PyMuPDF with positions + `openpyxl`). Locally it runs as a daemon on `127.0.0.1:8799`. The Worker calls `EXTRACTOR_URL`.
2. **Real data:** the real drawings (PDF/PNG) become knowledge-base records and are displayed in the app. The dashboard also lets the user upload their own files and shows the correct readings and calculations.
3. **Pricing convention unknown, so make it variable:**
   - Toggle **narzut** (on cost) vs **marża** (on price).
   - Toggle programming charged **once per drawing** vs **per batch**.
   - Machines, rates, shifts and operations are fully editable (add/remove machines, work centres, rates). Two presets are shown side by side.

## 2. Client description (original PL, from the brief) and coverage

**Features:** agents send emails to the world about recent projects and production capabilities, a short reminder about ARS to existing clients and new ones.

**Main order flow (verbatim):**
1. Dostajemy zapytanie o termin realizacji etc. wraz z rysunkami.
2. Rysunki i zapytanie ląduje w dziale handlowym i przygotowuje kartę materiałową kosztorys: materiał, ceny z naszego systemu, magazynu, Excel-a, faktur etc., kooperacja jak z materiałem tj. cynkowanie, spawanie, malowanie, hartowanie etc.
3. Dział handlowy idzie do technologa i on określa, w jakim czasie przezbrojenie maszyny, wykona program i będzie się produkowało, i w ilu krokach (czasem detal jest robiony na kilku maszynach, kilka procesów).
4. Na podstawie pkt 2 i 3 przygotowujemy ofertę i na podstawie planu (którego nie ma jeszcze) określamy koszt produkcji i cenę + dodatkowo wpisujemy z ręki koszty dostawy, ale nie zawsze i nie do wszystkich (cennik DHL).
5. Dział handlowy wysyła ofertę i po kilku dniach zbiera informację od klienta, czy cena OK, czy termin dobry i czy możemy liczyć na zamówienie.
6. Notatka np. „cena OK”, „za długi termin”, „za późno złożona oferta”.
7. Dostajemy zamówienie.
8. Planowanie w Excelu (nie działa).
9. Planowanie po maszynach/ludziach/zasobach: 2 tokarki × 2 zmiany × 7,5 h × 60 = **1800 min/dzień**; 7 frezarek × 2 × 7,5 × 60 = **6300 min/dzień**.
10. Zmienne: absencja, urlopy, awarie, konserwacja. Bez serii operator nie obsłuży kilku stanowisk: detal **> 5 min → 2 maszyny**, **≥ 10 min na każdej → do 3 maszyn**.
11. Kontrola jakości / prosty interfejs na telefonach: **start, stop, programowanie, uzbrajanie, przerwa, awaria, sprzątanie**.
12. Po produkcji analiza karty pracownika vs szacunek z karty materiałowej: czy sprzedane OK / nie OK (dziś nierobione).
13. Wynik analizy i baza wiedzy.
14. Powrót do pkt 2: system sprawdza po rysunkach PDF, STEP, materiale, kooperacji (nazwie to zbyt łatwe), czy podobne detale były robione, i **wypluwa rysunek i wynik/koszt po produkcji**.
15. Technolog tylko sprawdza i zatwierdza sugestie ceny lub koryguje. Oferta idzie automatycznie do klienta, a system po czasie automatycznie zbiera feedback.

**Additional requirements:**
- Monthly/weekly productivity report per employee (time spent programming, downtime).
- Production plan with an automatic material-order alert **1 week before** production.
- Courier booking and **WZ** issued from the order + QC report (OK/NOK).
- Reactivation and acquisition emails.

| # | Requirement | Screen / tool | Phase |
|---|---|---|---|
| R1 | Inquiry intake + drawings | `/zapytania` inbox, AI segmentation, GHL Conversations sync | 1 |
| R2 | Karta materiałowa: material from price list/stock, co-operation services | `/wycena/:id` Karta + editable material & co-op price list (`/ustawienia`) | 1 |
| R3 | Technologist: setup, programming, operations on multiple machines | Operation routing editor (Op 10…n, work centre, Tp-z, Tj) | 1 |
| R4 | Price from cost + plan + optional DHL | Price engine + tiers + DHL toggle per client + rough-cut lead-time check | 1 |
| R5–6 | Send + follow-up + result note | Pipeline stages + follow-up date + reason (cena OK / za długi termin / za późno / za drogo / inne) | 1 |
| R7 | Order | "Wygrane" → work order | 1 |
| R8–10 | Finite capacity planning + variables + 1:1/1:2/1:3 tending | `/planowanie` | 2 |
| R11 | Operator phones | `/apk` standalone | 2 |
| R12–13 | Quoted vs real analysis + knowledge base | `/raporty` + knowledge-base records updated from the APK | 1 (import) / 2 (auto) |
| R14 | Similar-part search over PDF/STEP/material/co-op → drawing + post-production result | `/wycena` "Podobne realizacje" + `/realizacje` | 1 |
| R15 | Technologist approval → auto send → auto feedback | Approval gate, GHL workflow | 1 |
| R16 | Employee productivity report | `/raporty` | 2 |
| R17 | Material order −7 days, courier, WZ OK/NOK | `/planowanie` alerts + WZ export (Comarch XML/CSV, before KSeF) | 2 |
| R18 | Reactivation/acquisition | `/zapytania` → Reaktywacja tab (GHL campaigns, recent projects from `/realizacje`) | 1 |

## 3. Real data (verified)

### 3.1 Inquiry A: pipe part (client code KTR-A), email "Zapytanie FSP_2026_6_SL", 19.11.2026
Files: `1218947d.pdf`, `1218947.STEP`, `1218947.DXF`, `FSP_2026_6_SL.xlsx` (all in `scratch/ars_samples/`).

**RFQ xlsx row:**
- Art. **1218947**, "ROHR 1 RO 12x1.5x1070,5LG", material **1.4541**.
- "KOOPERACJA – OBRÓBKA MECHANICZNA, wykonanie na gotowo wg rysunku na **materiale powierzonym**".
- Quantity tiers **1/5/10/15/20/50/100**, unit pcs. Price columns per tier are empty (to fill).

**PDF title block** (vector text, pdftotext works):
- Art. Nr 1218947, "Pneumatikrohr", **Ro 12x1,5 – 1.4571**, **gestreckte Länge = 1059,4 mm**, **0.423 kg**.
- ISO 2768-mk, ISO 13715, **Ra 12,5**, DIN 2391, Maßstab 1:2, A2. Drawing no. 2DSA250.63.01.0.01.

**STEP (OpenCascade):**
- Volume **52 968 mm³** → **0,4227 kg** @ 7,98.
- Cylinders R6 / R4,5 → **Ro 12×1,5**. Bend tori major radius **R26**.
- Bounding box 112,2 × 59,7 × 923,8 mm. 6 straight-segment pairs → count the bends (likely 5).

**DXF:**
- Layers: `0` (102), `AM_5` (65), **`AM_BOR` = frame (exclude)**, `AM_0`, `SLD-0`.
- 11 `DIMENSION` entities: 457,58 · 460,58 · 13 · Ø6 · 214,97 · 41,38 · 47,45 · 53,45 · 269,64 · Ø6 · Ø4,5.
- MTEXT "gestreckte Länge= 1059,4mm". Read DIMENSION measurements and MTEXT, never the bounding box of all entities.

**Conflicts to show in the demo:**
- **Material:** RFQ 1.4541 vs drawing 1.4571 → "do wyjaśnienia z klientem".
- **Length:** RFQ 1070,5 vs rozwinięcie 1059,4 → the blank is +11,1 mm (cut/allowance). This is przygotówka, not an error.
- **Customer-supplied material:** material cost = 0, but handling/cutting is still charged.

### 3.2 Inquiry B: Friction Stand (client code KTR-B), RFQ_E0098LP
- 5 pcs, painted **RAL 5018**, standards PN-EN 15512, 15620, 15635, PN-M 78320/1/2.
- Quote must contain: unit + total cost for 5 pcs, delivery term, warranty/service, payment terms.

| File | Title | Real values |
|---|---|---|
| image2.png | Stojak – złożenie spawane | 17-item parts list: 1) 50x50x3x1415 ×5; 2) 50x50x3x750 ×4; 3) 50x50x3x1150 ×4; 4) Mocowanie pod widły róg ×4; 5) 50x50x3x327 ×4; 6) 50x50x3x396 ×2; 7) Mocowanie pod widły ×4; 8) Profil 50x50 45st ×4; 9) Blaszka trapez ×8; 10) Bloczek 50x50 25st ×12; 11) Profil 50x50 25st ×4; 12) Blaszka ×4; 13) Blaszka trójkąt ×4; 14) Ogranicznik prawy ×2; 15) Ogranicznik lewy ×2; 16) Śruba M6x70 + podkładka ×8; 17) Nakrętka M6 ×8. Overall ≈ 1250 × 1515, scale 1:10 A2 |
| image4.png | Blaszka ogranicznik lewa | S355, #5, outline 134 × 118 (51,5 + 66,5), 2× Ø7 through, 2× bend up 110°, also 116,5 / 51,5 / 84 / 75 / 20 / 26, 1:1 A4 |
| image5.png | Blaszka trójkąt | S355, 130 × 130 × #5, 45° |
| image6.png | Blaszka | S355, width 50, legs 150 + 55, #5, bend 145°, 2 holes (spacing 75, from edge 20, centred 25) |
| image7.png | Mocowanie pod widły róg | S355, profile 150 × 100 × 3, L = 360, cut-out 154, 1:2 |
| image8.png | Blaszka L | S355, 115 × (50 + 25) × #5, R5, 1 bend 90° |
| image9.png | Bloczek 50×50 25st | S355, 50 × 50, L = 44, cuts 65° |
| image10.png | Mocowanie pod widły | S355, 195 × 95 × 100 × #8, 2× bend 90°, 1:2 |

All of these use the same SolidWorks A4/A3 template. The title block is at the bottom right (Material, Date, Drawn, Title, Scale). Logo, company name and disclaimer sit at the bottom: **redact these**.

Multi-angle OCR test on image4 (Tesseract `pol+eng`, psm 11):
- 0°: `51,5 66,5 84 "Grubość blachy - 5 mm" "W górę 110°" "Blaszka ogranicznik lewa"`
- 90° rotated + 2× upscale: `134 75 20 51,5 116,5`
- The material (small text) needs a cropped, 3× upscaled pass on the title block.

### 3.3 Real quoted vs actual (Porównanie czasów, client code KTR-C)
Only **4 rows** exist:

| Index | Qty | Quote price [zł/pc] | Quoted CNC [min/pc] | Quoted PROG [min] | Real CNC | Real PROG |
|---|---|---|---|---|---|---|
| 25-850-4062-301 | 3 | 6,88 | 3 | 90 | 4 | 40 |
| 25-373-2059-301 | 48 | 18,31 | – | – | 5 | 3 |
| 25-362-0622-301 | 3 | 15,48 | 5 | 120 | 7 | 180 |
| 5610-02-0-55-320 | 3 | 1,46 | 0,4 | 60 | 0,25 | 30 |

There are no drawings for these rows, and the stand drawings have no real times. **Knowledge-base records for the stand parts get times marked `założenie – technolog`** until real APK data replaces them. Never present those times as real.

### 3.4 Owner's forms (structure to mirror 1:1)
- **Karta materiałowa:**
  - Header: PN, data.
  - Columns: Pozycja | Opis | Czas [h] | Stawka [zł/h] | Ilość | Cena jedn. [zł] | Koszt całk. [zł] | Uwagi.
  - Rows: Tokarka, Frezarka, Programowanie, (Gatunek, Dostawca), **Materiał – przygotówka** (rodzaj i wymiary), Materiał – koszt [kg/szt.], Cięcie (piła/laser/woda), Usługi zewnętrzne (co/gdzie/cena, koszt szacunkowy), Montaż, Narzędzia, Inne, suma.
- **Karta pracy:**
  - Columns: Data, Numer rysunku detalu; Działanie: Uzbrojenie | Programowanie | Produkcja (OPERACJA 1–4) | Cięcie | Sprzątanie | Awaria | Maszyna | Inne.
  - Rows: Czas od / Czas do [min], Ilość szt., Suma czas.

### 3.5 Company
ARS Polska Sp. z o.o., ul. Wiśniowa 16, 59-222 Rzeszotary. Inbox `oferty@arspolska.com`.

Capabilities:
- Turning up to Ø500 × 1000.
- Milling up to 600 × 700 × 1200.
- TIG/MAG welding, sand/shot blasting, wet and powder coating RAL, assembly.

Logo: black ARS monogram + copper "POLSKA" (`#D95B26`). Vector version in `src/components/ArsLogo.tsx`, raster in `scratch/ars_logo.png`.

## 4. Technical context

**Repo:** `/home/antigravity/michrozi/cnc-flow-v2` (github `michrozi/cnc-flow-v2`). Branch `feat/ars-polska-ghl-oee-mrp` @ `4030a9e`. Create a new branch `feat/ars-rebuild`.

**Stack:**
- TanStack Start 1.169 + React 19 + Tailwind 4 + Vite 8 + `@cloudflare/vite-plugin`.
- Entry `src/server.ts`: `/mcp` and `/api/*` go to `src/server/mcp.ts`, everything else goes to `createStartHandler`.
- File routes are in `src/routes/`; `routeTree.gen.ts` is auto-generated.
- UI kit `src/components/ui/{badge,button,dialog,feedback,slider,switch}.tsx`. Alias `#/*` → `./src/*`.

**`wrangler.jsonc`:** name `cnc-flow-v2`, `main ./src/server.ts`, `nodejs_compat`, D1 binding `DB` → `cnc-flow-v2-d1`, `migrations_dir: migrations`.

To add:
- `containers` + Durable Object binding `EXTRACTOR` (class `ExtractorContainer`, image `./extractor/Dockerfile`).
- Var `EXTRACTOR_URL` for local dev.
- Optional `AI` binding for a vision second opinion.

**CI:** `.github/workflows/deploy.yml` runs on push to main: `npm ci`, the esbuild/workerd install fix, build, `wrangler deploy` (needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`).

**Existing code to replace:**

| File | Lines | Notes |
|---|---|---|
| `src/routes/index.tsx` | 1685 | Quote calculator |
| `src/routes/production.tsx` | 1086 | |
| `src/routes/mobile.tsx` | 1167 | Operator + OEE mixed |
| `src/server/engine.ts` | 3153 | 25 `createServerFn`s, regex parser, cosine 8D, seeds |
| `src/server/mcp.ts` | 552 | `/api/doc-pdf`, `/api/comarch/export.xml`, `/api/crm/intake`, `/mcp` JSON-RPC (`ars-polska-mcp`) |

Keep and refactor: `mcp.ts`, the Comarch export, the GHL webhook (`notifyCrmWebhook`). Delete `public/samples/DWG-*` and `scripts/generate_samples.py`.

**Local environment:**
- Python 3.12 with `pymupdf`, `pytesseract`, `tesseract` 5 (`pol`, `eng`, `osd`), `poppler-utils`, `openpyxl`, `reportlab`, `ezdxf` 1.4.5, `cadquery-ocp` 8.0.1 (import from `OCP.*`, use `TopoDS.Face(...)` and `Bnd_Box.CornerMin()/CornerMax()`).
- Node 22.
- Dev server: `npx vite dev --port 3000 --host 0.0.0.0` (run as a daemon). Preview URL artifact: `http://localhost:3000`.

**Audit harness:** `scratch/parse_audit.ts` + `scratch/stubs/` (stubs for `@tanstack/react-start` and `cloudflare:workers`), bundled with esbuild into `scratch/audit.mjs`.

## 5. Target architecture
```
Email/GHL ─▶ Worker /api/inquiries ─▶ D1
Upload ─▶ Worker /api/extract ─▶ EXTRACTOR container (Python) ─▶ JSON fields + provenance + conflicts
                                     └▶ redacted preview PNG/PDF ─▶ D1 chunks or R2 (later)
Quote screen ─▶ match (filters + weighted distance + explanation) ─▶ price engine (pure TS, shared client/server)
Approve ─▶ GHL webhook (send offer, follow-up task) ─▶ outcome note
Won ─▶ work order ─▶ planner (Phase 2) ─▶ /apk time events ─▶ actual vs quoted ─▶ knowledge base
```

**Extractor API:** `POST /extract`, JSON `{files: [{name, b64}]}`. Returns:
```
{part: {fields: {name: {value, unit, source, confidence, evidence}}},
 class, finished: {...}, features: {...}, bom: [...],
 conflicts: [{field, a, b, note}], previews: [{name, png_b64}], raw_text}
```
- Files with the same article/drawing number are merged.
- Priority by field:
  - Geometry and mass: STEP > DXF DIMENSION > PDF vector > OCR.
  - Material, tolerance, Ra: title block.
  - Quantities and the customer-supplied flag: RFQ.

## 6. Data model (D1, new migration)
- `settings` (JSON: pricing convention, rates, shifts, DHL table, defaults)
- `work_centers` (id, name, type lathe/mill/saw/bend/weld/paint/assembly, count, shifts, hours_per_shift, rate_pln_h, active)
- `materials` (code, family, density, pln_kg, supplier, stock_note)
- `coop_services` (name, unit kg/m²/pc/batch, price, lead_days, supplier_code)
- `clients` (code, segment, dhl_default, last_order_at, reactivation_status)
- `inquiries` (id, client_code, subject, received_at, category zapytanie/domówienie/reklamacja/administracja, stage, due_quote_at, followup_at, outcome, outcome_note)
- `documents` (id, inquiry_id, part_id, name, kind pdf/png/step/dxf/xlsx, preview_png chunks, extracted_json)
- `parts` (id, article, title, client_code, class, material, finished_json, blank_json, features_json, net_kg, gross_kg, source_flags_json)
- `quotes` (id, inquiry_id, part_id, routing_json, karta_json, tiers_json, convention_json, status draft/do_akceptacji/zaakceptowana/wysłana, approved_by, sent_at)
- `jobs` (knowledge base: id, part_id, qty, quoted_price, quoted_cnc_min, quoted_prog_min, real_cnc_min, real_prog_min, real_setup_min, times_source rzeczywiste/założenie, finished_at)
- Phase 2: `work_orders`, `time_events`, `absences`, `breakdowns`, `qc`, `wz`.

## 7. Price model (variable)

Przygotówka:
- Blank dimensions = finished dimensions + allowance (Ø/width +a, length +b, kerf).
- Gross mass = blank volume × ρ.
- Material = gross mass × zł/kg (0 if customer-supplied).
- Swarf = gross − net.

Times:
- `Tp-z = Programowanie (once per drawing | per batch) + Uzbrojenie per operation per batch`
- `Tj = Σ operations min/pc` (lathe, mill, saw, bend, weld…), with each operation priced at its work centre's rate.

Cost and price:
```
Koszt/szt = Tp-z·rate/qty + Tj·rate·(1+braki) + materiał·(1+braki) + kooperacja/szt + narzędzia + inne
Cena      = narzut: koszt·(1+n)  |  marża: koszt/(1−m)
            + DHL/szt (optional per client; weight-band table)
```
- Show both conventions side by side, plus the equivalent percentage (e.g. marża 28% = narzut 38,9%).
- Time suggestions come from the matched jobs (real > assumed), scaled by explicit factors, with a range. The norm formula is used only as a labelled fallback.

## 8. Screens (one file per screen plus components)
| Route | Screen |
|---|---|
| `/` | Pulpit: to approve, follow-ups due today, inquiries without a quote, hall load, −7 day material, faults, quoted vs real |
| `/zapytania` | Inbox + segmentation, pipeline Kanban (Nowe → Wycena → Do akceptacji → Wysłane → Wygrane / Przegrane + reason), Reaktywacja |
| `/wycena/$id` | Drawing preview, read parameters with source badges, conflicts, finished part vs przygotówka, operation routing, Karta materiałowa, tiers, convention toggle, similar jobs with drawing + post-production result, "Wyślij do akceptacji" / "Zatwierdź i wyślij" |
| `/realizacje` | Knowledge base: drawing gallery + quoted vs real + upload |
| `/ustawienia` | Work centres (editable, add/remove), materials, co-op, DHL table, pricing convention |
| `/planowanie` | Phase 2 |
| `/raporty` | Phase 2: quoted vs real, productivity, OEE, WZ |
| `/apk` | Standalone operator screen, no header |

## 9. Golden tests (`extractor/tests/test_golden.py`)
Expected values: see §3.1 and §3.2.

Pass criteria:
- ≥ 90% of fields correct.
- 0 silent defaults.
- STEP mass within ±3% of 0,423.
- DXF must not report 594 × 420.
- Conflicts must include the material and length conflicts from §3.1.

## 10. Build order
1. `extractor/` (`server.py`, modules per format, merge, redaction, Dockerfile) + golden tests until they pass.
2. Seed builder: redact the real drawings into `public/rysunki/`, build seed SQL (parts, jobs, inquiries A/B, clients KTR-A/B/C, work centres 2 lathes + 7 mills + saw + bending + welding + painting).
3. Worker API + D1 migration + price engine (`src/lib/pricing.ts`, pure TS, unit-tested).
4. Screens: `/wycena`, `/realizacje`, `/zapytania`, `/`, `/ustawienia`.
5. Phase 2 screens: `/planowanie`, `/apk`, `/raporty`.
6. Wrangler container config, build, end-to-end check on port 3000, anti-slop/confidentiality grep, commit, push branch.
7. Presentation rebuilt from screenshots of the working app, covering R1–R18.
