# Automatyzacja Wycen, Planowania i Hali CNC — Opis Działania Systemu

System łączy trzy kluczowe obszary zakładu obróbki skrawaniem w jedną spójną bazę danych — od zapytania ofertowego PDF aż po wystawienie dokumentu wydania **WZ**.

```mermaid
flowchart LR
    A["1. Zapytanie klienta (Rysunek PDF + Arkusz XLSX)"] --> B["Moduł 1: Kalkulator Wycen"]
    B -->|"Zatwierdzona oferta"| C["Moduł 2: Harmonogram Hali CNC"]
    C -->|"Zlecenie na maszynie"| D["Moduł 3: Terminal Operatora + WZ"]
    D -->|"Rzeczywisty czas pracy"| B
```

---

## 1. Kalkulator Wycen z Rysunków PDF (`Kalkulator wycen`)
* **Automatyczny odczyt dokumentacji:** Po wgraniu rysunku `.pdf` (oraz opcjonalnego zapytania `.xlsx`), system odczytuje gatunek materiału, gabaryty oraz masę detalu, zapisuje rysunek w bazie wraz z podglądem na żywo i wykrywa ewentualne rozbieżności między rysunkiem a zapytaniem klienta.
* **Baza podobnych realizacji:** System wyszukuje zbliżone detale wykonywane w przeszłości, pozwalając jednym kliknięciem wczytać sprawdzone czasy uzbrojenia i obróbki.
* **Pełna kontrola stawek i progów ilościowych:** Technolog może dowolnie korygować stawki godzinowe maszyn, czasy przygotowawcze (Setup + CAM), koszt surowca, kooperację zewnętrzną oraz marżę — otrzymując gotową tabelę cen dla dowolnych partii (np. `1, 5, 10, 20, 50, 100 szt.`) w `PLN` lub `EUR`.

## 2. Harmonogram Hali i Zdolności Produkcyjnej (`Harmonogram hali`)
* **Realny czas spływu zleceń:** System rozkłada zlecenia na dostępne tokarki i frezarki CNC z uwzględnieniem zmianowości, wskaźnika OEE, urlopów oraz obsługi wielowarsztatowej (`1:1`, `1:2`, `1:3` w zależności od długości cyklu).
* **Reakcja na awarie i braki materiałowe:** Wyłączenie dowolnej maszyny do serwisu automatycznie przenosi zlecenia na pozostałe gniazda, przelicza realny termin wysyłki (`+X dni`) i sygnalizuje na czerwono zlecenia wymagające pilnego zamówienia stali.

## 3. Mobilny Terminal Operatora i Kontrola Jakości (`Terminal operatora`)
* **Koniec z papierowymi kartami pracy:** Operator loguje się kodem PIN na tablecie lub telefonie przy maszynie i jednym przyciskiem rejestruje czas *Uzbrojenia*, *Programowania*, *Produkcji* lub *Kontroli Jakości*.
* **Praca bez zasięgu Wi-Fi i automatyczne WZ:** W przypadku utraty zasięgu na hali meldunki zapisują się w pamięci urządzenia i synchronizują automatycznie po powrocie sieci. Po zakończeniu partii kontroler wpisuje sztuki zgodne (`OK`) oraz braki (`NOK`), wystawia dokument **WZ**, a właściciel widzi zestawienie **czasu założonego w wycenie z rzeczywistym czasem wykonania**.
