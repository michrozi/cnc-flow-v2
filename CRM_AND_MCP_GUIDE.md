# GoHighLevel, Agent Studio MCP & Comarch ERP Integration Guide

## 1. GoHighLevel ↔ ARS Polska Engine Architecture

* **GoHighLevel (CRM & Automation Layer):** Manages outbound reactivation campaigns, inbound email triage, sales pipeline stages, approval notifications, branded quote documents, and follow-up tasks.
* **GHL Client Portal & Native Android APK:** Provides role-based web access for staff/clients and shop-floor Android APK terminals for CNC operators.
* **ARS Polska Cloudflare Cockpit:** Provides 100% Polish control over shop rates, dynamic multi-item BOM costing, CAD (`.PDF` / `.STEP` / `.DXF` / `.XLSX`) parsing, MPS/MRP finite-capacity scheduling, OEE (`A × P × Q`), P-F maintenance alerts, and Comarch WZ export.

### Webhook Endpoints
1. **Inbound from GoHighLevel Workflow (`POST /api/crm/intake`):**
   Accepts `{ "dealId": "...", "customerCode": "KTR-104", "partNumber": "RYS-500", "material": "1.4571", "qty": 25, "pdfBase64": "...", "fileName": "detal.step" }` and returns calculated unit/total pricing, historical realization match (quoted vs. actual minutes), and pipeline stage `"Do akceptacji technologa"`.
2. **Outbound to GoHighLevel Inbound Webhook Trigger:**
   Configure your LeadConnector webhook URL in **Integracje** in the top bar. Emits structured JSON events on:
   - `ghl.rfq_parsed`
   - `ghl.quote_stage_sync` (`Do akceptacji technologa` / `Oferta zatwierdzona do wysyłki`)
   - `ghl.work_order_scheduled`
   - `ghl.material_po_toggled` / `ghl.dhl_courier_toggled`
   - `ghl.machine_pf_warning`
   - `ghl.shipping_wz_issued`
3. **Comarch ERP Bridge (`GET /api/comarch/export.xml`):**
   Exports verified `WZ` delivery slips (`OK/NOK` quantities, net prices, planned vs. actual minutes) in Comarch Optima/XL XML structure while keeping KSeF & VAT invoicing strictly inside Comarch.

## 2. GoHighLevel Managed Agents MCP Server (`/mcp`)

Connect `<YOUR_WORKER_URL>/mcp` as a Streamable HTTP MCP Connector inside **GoHighLevel Agent Studio → Managed Agents** to unlock **11 live tools**:
* `list_documents` / `delete_document`
* `list_catalog_parts` / `delete_catalog_part`
* `calculate_quote` (includes optional DHL weight-tier calculation)
* `get_production_schedule` (supports `manual`, `edd`, `bottleneck`, and `spt` dispatching)
* `get_oee_and_operator_report` (per-machine `OEE = A × P × Q`, `TEEP`, Six Big Losses Pareto, monthly operator productivity)
* `export_comarch_wz` (generates Comarch ERP XML)
* `manage_work_order` (`create`, `update`, `toggle_po`, `toggle_dhl`, `toggle_frozen`, `delete`)
* `set_machine_status`
* `configure_crm_webhook`
