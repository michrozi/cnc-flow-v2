# CRM & MCP Integration Guide (Owner Reference)

## 1. How the CRM Connects to CNC Flow

Your **CRM** handles emails, client communication, pipeline stages, and follow-ups. **CNC Flow** acts as the engineering & shop-floor brain plugged into that CRM via two webhooks:

```mermaid
sequenceDiagram
    participant Client as Factory Customer
    participant CRM as CRM Pipeline
    participant CNC as CNC Flow Engine
    participant Shop as Shop-Floor Phone

    Client->>CRM: Sends Inquiry Email (PDF + Qty)
    CRM->>CNC: 1. Inbound Webhook POST /api/crm/intake
    CNC-->>CRM: Returns Unit Price, Total Price & Lead Days
    CRM->>Client: Sends Branded Quote & Automated Follow-Up
    Client->>CRM: Approves Quote (Stage -> Won)
    CRM->>CNC: Creates Work Order in Production Schedule
    CNC->>Shop: Job appears on CNC Operator Phone
    Shop->>CNC: Operator finishes batch -> Clicks Issue WZ
    CNC->>CRM: 2. Outbound Webhook (event: shipping.wz_issued)
    CRM->>Client: Moves Deal to "Ready to Invoice" & Sends Delivery Notice
```

### How to Set Up the 2 Webhooks (Click `CRM & MCP` in the Top Bar of the App):
1. **CRM → CNC Flow (`POST /api/crm/intake`):**
   When a new inquiry lands in your CRM, trigger an HTTP POST action to `<YOUR_APP_URL>/api/crm/intake` with JSON `{ "dealId": "104", "customerCode": "ACCT-104", "partNumber": "DWG-500", "material": "1.4571", "qty": 25 }`. It immediately returns `{ "unitNetPln": ..., "totalNetPln": ... }` to populate CRM custom fields.
2. **CNC Flow → CRM (Outbound Webhook):**
   Paste your CRM's inbound webhook URL into **`CRM & MCP` → Outbound CRM Webhook URL** in the app header and click **Save & Test**. CNC Flow automatically sends live JSON events whenever:
   - A new PDF drawing is uploaded (`quote.document_uploaded`)
   - A quote is pushed into production (`production.work_order_created`)
   - Shop-floor QC signs off and issues a `WZ` delivery slip (`shipping.wz_issued`)

---

## 2. Full Control via MCP (`/mcp`)

The app includes a built-in **Model Context Protocol (Streamable HTTP JSON-RPC 2.0)** server at:
`<YOUR_APP_URL>/mcp`

Any MCP client or AI agent connected to `<YOUR_APP_URL>/mcp` has **9 live tools** controlling every part of the app:
* `list_documents` / `delete_document` (delete individual PDFs, `"SAMPLES"`, or `"*"` for all)
* `list_catalog_parts` / `delete_catalog_part`
* `calculate_quote` (calculates tier pricing using current shop rates)
* `get_production_schedule` (solves machine bars, shifts, OEE, and absent workers)
* `manage_work_order` (`create`, `update`, `toggle_po`, `delete`)
* `set_machine_status` (put `L1..L2` or `M1..M7` online or into maintenance)
* `configure_crm_webhook` (update hourly rates, margin %, or CRM webhook URL)
