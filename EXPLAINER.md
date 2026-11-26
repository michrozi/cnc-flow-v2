# CNC Flow — Visual System Guide

## 1. Big Picture: What This App Does

This is a **live, working 3-screen factory system** you show a CNC shop owner on a call. All 3 screens share **one live database**, so clicking a button on Screen 1 immediately updates Screen 2 and Screen 3.

```mermaid
flowchart LR
    PDF["Customer Sends PDF + Excel"] --> T1["Tab 1: Quotes"]
    T1 -->|"Click: Create Work Order"| T2["Tab 2: Production Schedule"]
    T2 -->|"Appears on shop phone"| T3["Tab 3: Operator Phone App"]
    T3 -->|"Logs real minutes + WZ"| DB[("Shared Database")]
    T1 <--> DB
    T2 <--> DB
```

| Today in a CNC Factory (The Problem) | What Your App Shows Live (The Solution) |
| :--- | :--- |
| Engineer spends 45 min reading a PDF drawing and typing into Excel. | **Tab 1** reads the PDF + Excel in 1 second, checks past jobs, and builds the price table. |
| Boss guesses delivery dates on a whiteboard and forgets to order steel. | **Tab 2** packs jobs onto CNC machines, handles sick workers, and flags late steel orders in red. |
| Workers write fake hours on paper cards at the end of the shift. | **Tab 3** gives workers a 1-tap phone stopwatch (works even without Wi-Fi) and compares Quoted vs. Real time. |

---

## 2. Tab 1: Quotes (`Kalkulator wycen`)

**Goal:** Turn a customer's technical drawing into an accurate price table in 10 seconds.

```mermaid
flowchart TD
    A["Top-Left: Upload PDF Drawing or Click Sample"] --> B["Middle-Left: Auto-Reads Material, Size and Weight in kg"]
    B --> C["Checks PDF vs Excel and Flags Mismatches in Yellow"]
    B --> D["Bottom-Left: Finds Similar Past Parts in Database"]
    D -->|"Click: Apply"| E["Top-Right: 12 Sliders for Rates, Minutes and Margin %"]
    E --> F["Bottom-Right: Live Price Table for 1 to 100 pcs"]
    F -->|"Click: Create Work Order"| G["Sends Job to Tab 2 Production Queue"]
```

### What each box on Tab 1 does:
1. **Technical Drawing (Top-Left):** Drop any `.pdf` drawing (plus optional `.xlsx` inquiry), or click the 4 sample buttons (`4410-TUBE + XLSX`, `7820-FRAME`, `3090-BLOCK`, `9150-SHAFT`). The small file icon opens the actual PDF drawing.
2. **Part Specification (Middle-Left):** Shows what the Python/PDF parser read automatically: Drawing number, Customer, Material (`1.4571`, `S355`, `6082`), Dimensions, and Weight (`kg`). Yellow/red alerts appear automatically if the Excel file contradicts the PDF drawing or a sub-drawing is missing.
3. **Similar Past Parts (Bottom-Left):** Finds the closest parts made in the past (`99%` match).
   - **`Apply` (`Wczytaj czasy`):** Copies proven Setup and CNC minutes from that past job into the sliders.
   - **`Save to Catalog` (`Zapisz do bazy`):** Saves the current part and price into the database.
4. **Rates & Machining Times (Top-Right):** 12 live sliders (Setup, CAM, Lathe, and Mill hourly rates; Setup, CAM, Turning, and Milling minutes; Raw Material; External Coating; Scrap %; Margin %), plus toggles for **Customer Material** (sets raw steel cost to zero), **VAT 23%**, and **PLN / EUR**.
5. **Price Breaks (Bottom-Right):** Shows why 1 piece is expensive (full Setup+CAM cost on 1 part) and 100 pieces are cheaper per unit.
   - **`Export CSV`:** Downloads the quote to Excel/CSV.
   - **`Create Work Order` (`Utwórz zlecenie`):** Pushes the selected batch straight into **Tab 2**.

---

## 3. Tab 2: Production (`Harmonogram hali`)

**Goal:** Show exact machine load, realistic delivery days, and when to order raw steel.

```mermaid
flowchart LR
    subgraph Inputs["Left Panel: Factory Sliders"]
        S1["Number of Lathes and Mills"]
        S2["Shifts per Day and OEE %"]
        S3["Operators and Sick Leave"]
        S4["1:1, 1:2, 1:3 Machine Tending Rules"]
    end

    Inputs --> Solver["Scheduling Engine"]
    Orders[("Active Work Orders")] --> Solver

    Solver --> Bars["Top-Right: Machine Timeline Bars L1-L2 and M1-M7"]
    Solver --> Table["Bottom-Right: Ship Days (+Xd) and Red Steel Alerts"]
```

### What to click on Tab 2 during a demo:
1. **Power Icon next to any machine (`Top-Right`):** Click the green power button on `M1` or `M2` to put that machine into **Maintenance (`OFF`)** — watch all its jobs automatically move onto the remaining working machines.
2. **Absent Operators slider (`Left Panel`):** Increase sick/absent workers — if short-cycle jobs (`1:1`) don't have enough people, lead time stretches automatically.
3. **Work Order Queue (`Bottom-Right`):**
   - **`↑ / ↓` arrows:** Move a rush job up in priority.
   - **`Qty` & `Cycle` boxes:** Type a new number and press Enter to recalculate the shop schedule.
   - **`Material PO` (`D-5` / `Ordered`):** Red `D-5` means raw steel must be ordered immediately; click it to mark steel as ordered.
   - **`Ship` (`+Xd`):** Exact days until the job ships.

---

## 4. Tab 3: Operator App (`Terminal operatora`)

**Goal:** Replace paper timecards with a 1-tap phone terminal next to the CNC machine.

```mermaid
sequenceDiagram
    participant Op as CNC Operator (Phone)
    participant Local as Phone Offline Memory
    participant DB as Factory Database
    participant Boss as Manager Table (Right Side)

    Op->>Op: Enter 4-digit PIN (1040, 2080, 3120)
    Op->>DB: Tap "Machine Setup" or "Production Run"
    Note over Op,Local: If hall Wi-Fi drops (Toggle ON)
    Op->>Local: Taps save locally on phone
    Local->>DB: Wi-Fi returns (Toggle OFF) -> Auto-syncs all taps
    Op->>DB: QC / WZ Tab -> Enter Good (OK) and Scrap (NOK) -> Issue WZ
    DB->>Boss: Updates Planned vs. Actual Minutes + WZ Status
```

### What each part of Tab 3 does:
1. **Black Phone Screen (`Left`):** What the worker uses on a cheap tablet/phone at the machine:
   - **`Switch PIN`:** Switch worker badge (`OP-01` = `1040`, `OP-02` = `2080`, `OP-03` = `3120`).
   - **4 Big Task Buttons:** Tapping a new task saves the previous task's exact minutes and starts the new timer.
   - **`Orders` tab (bottom of phone):** Switch to another job in the queue.
   - **`QC / WZ` tab (bottom of phone):** Enter **Good (`OK`)** and **Scrap (`NOK`)** pieces and click **`Complete QC & Issue WZ`** to finish the order and generate delivery note `WZ/2026/...`.
2. **`Simulate Wi-Fi Drop` Switch (`Top-Right`):** Turn it **ON**, tap tasks on the phone (they queue as `Offline (1)`), then turn it **OFF** to prove zero data is lost when factory Wi-Fi cuts out.
3. **`Planned vs. Actual Time` (`Right Table`):** Shows the owner **Quoted Minutes vs. Logged Minutes** side-by-side so they see immediately if an order made money.

---

## 5. Your Links & Wrangler Commands

| What | Link / File | Purpose |
| :--- | :--- | :--- |
| **Live Client Demo** | `https://cnc-automation-engine.mire-sort.workers.dev` | Open this on your client call (clean UI, `PL` & `EN`). |
| **Claim Link (60 min)** | `https://dash.cloudflare.com/claim-preview?claimToken=rHCoLqcj-NMcDjyj_tW0WHq0HxuctwK2AfTD1S5ML-c` | Click once while logged into Cloudflare to move the live app + database into your own Cloudflare account. |
| **GitHub Repo** | `https://github.com/michrozi/cnc-flow` | Your full private source code. |

### Run or deploy from your own computer anytime:
```bash
git clone https://github.com/michrozi/cnc-flow.git
cd cnc-flow
npm install
npx wrangler login
npm run deploy
```
