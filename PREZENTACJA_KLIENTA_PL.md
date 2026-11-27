# ARS Polska — Architektura Wycen, CRM i Planowania Produkcji CNC

## Przepływ od zapytania ofertowego do dokumentu WZ i Comarch ERP

```mermaid
flowchart LR
    A["1. Kampanie reaktywacyjne i skrzynka e-mail (GoHighLevel)"] --> B["2. Odczyt PDF / STEP / DXF / XLSX + Baza Realizacji"]
    B --> C["3. Otwarta Karta Materiałowa + Termin z Hali + Akceptacja"]
    C -->|"Wygrana oferta"| D["4. Planowanie Maszyn i Obsady + Alert Stali (-7 dni)"]
    D --> E["5. Aplikacja Hali (Android APK) + Usterki P-F + WZ"]
    E -->|"Porównanie czasów"| B
    E -->|"Plik XML / CSV"| F["6. Comarch ERP (Faktury i KSeF)"]
```

## Podział na 2 Etapy Wdrożenia

### Etap 1 — Sprzedaż, Reaktywacja i Automatyczne Kosztorysowanie
* **GoHighLevel CRM i Kampanie Reaktywacyjne:** Regularna wysyłka informacji o realizacjach CNC, spawalni i lakierni do obecnych i dawnych kontrahentów, automatyczna segregacja przychodzących zapytań oraz lejek z odnotowaniem powodów wygranej/przegranej (*cena OK / za długi termin / za późno*).
* **Odczyt CAD i Baza Wcześniejszych Realizacji:** Obsługa rysunków `.pdf`, modeli 3D `.step`, konturów `.dxf` i arkuszy `.xlsx`, wykrywanie rozbieżności materiałowych oraz wyszukiwanie zbliżonych detali z przeszłości wraz z ich realnym czasem po obróbce.
* **Otwarta Karta Materiałowa i Wstępny Termin:** Dowolna liczba operacji (tokarki, frezarki, cięcie, gięcie, spawalnia TIG/MAG, lakiernia RAL, kooperacja, materiał powierzony), opcjonalny cennik wagowy DHL oraz orientacyjny czas realizacji z aktualnej kolejki hali. Wysyłka do klienta następuje wyłącznie po zatwierdzeniu przez technologa.

### Etap 2 — Hala CNC, Aplikacja Android APK, OEE i Mostek Comarch
* **Planowanie Zdolności i Materiałów (MPS / MRP):** Rozkład zleceń na tokarki (`1800 min/dobę`), frezarki (`6300 min/dobę`) oraz gniazda spawalniczo-lakiernicze z uwzględnieniem urlopów, awarii, strefy zamrożonej, reguł szeregowania (`EDD`, `TOC`, `SPT`) i obsługi wielowarsztatowej (`≤5 min → 1:1`, `5–10 min → 1:2`, `>10 min → 1:3`). Automatyczne przypomnienia `-7 dni` na zamówienie stali i zgłoszenie kuriera.
* **Natywna Aplikacja Android APK na Hali:** Cyfrowa karta pracy pracownika (*Uzbrojenie, Programowanie, Produkcja, Cięcie, Sprzątanie, Awaria*) działająca również offline, 1-kliknięciowe zgłaszanie wczesnych symptomów usterek P-F przed awarią oraz odbiór jakościowy `OK / NOK` z wystawieniem dokumentu **WZ**.
* **OEE, Raporty Miesięczne i Granica Comarch ERP:** Dekompozycja `OEE = Dostępność × Wydajność × Jakość` na maszynę (z oddzieleniem braku zleceń `TEEP`), Pareto 6 Wielkich Strat, miesięczny raport produktywności operatorów oraz eksport dokumentów **WZ** (XML/CSV) gotowy dla **Comarch ERP** — z pozostawieniem KSeF i księgowości wyłącznie po stronie Comarch.
