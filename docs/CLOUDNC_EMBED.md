# CloudNC w aplikacji ARS (iframe przez proxy Worker)

Odpowiada na pytanie: **czy da się osadzić CloudNC jako stronę w aplikacji?** — tak, ale przez
osobny Worker-proxy na własnej subdomenie, z poprawionym skryptem. Poniżej wersja, która faktycznie działa.

## 0. Zastrzeżenia (przeczytaj przed wdrożeniem)

- **Regulamin CloudNC** może zabraniać osadzania interfejsu w iframe. Usuwanie `X-Frame-Options`
  i `frame-ancestors` obchodzi świadomie ustawioną kontrolę bezpieczeństwa — potrzebna jest pisemna zgoda dostawcy.
- **Login SSO/Auth0** potrafi się wysypać w iframe: domena IdP to inna witryna, a Chrome/Safari blokują
  cookies third-party. Najpewniejsze obejście: **zaloguj się raz w zwykłej karcie** (sesja zostanie w cookies
  proxy) albo poproś CloudNC o oficjalny embed / deep link.
- Jeśli UI ładuje dane z osobnego API (`api.cloudnc.com`), przeglądarka odrzuci CORS — trzeba proxy także
  dla tego hosta (kolejna subdomena) albo oficjalnego wsparcia dostawcy.

## 1. DNS

W Cloudflare → DNS → Add record:

| Type | Name | IPv4 | Proxy |
|---|---|---|---|
| A | `cloudnc` | `192.0.2.1` | Proxied (pomarańczowa chmurka) |

Proxy Worker przejmie ruch, zanim trafi na ten adres.

## 2. Worker proxy

```bash
# 1. popraw domenę i hostname CloudNC
#    cloudnc-proxy/wrangler.jsonc → routes[0].pattern, vars.TARGET_HOST
# 2. wdróż
npm run deploy:proxy
```

`cloudnc-proxy/src/index.ts` robi to, czego brakowało w poradniku z sieci:

| Problem w „poradnikowym" skrypcie | Poprawka |
|---|---|
| `TARGET_HOST = "://cloudnc.com"` i przypisanie do `url.hostname` | `TARGET_HOST` to **sam hostname** (`app.cloudnc.com`); `url.hostname` odrzuca schemat |
| `newHeaders.set("Host", …)` | w Workers nie ustawia się `Host` ręcznie — runtime tego pilnuje; wystarczy `url.hostname` |
| `delete("Content-Security-Policy")` w całości | usuwamy **tylko dyrektywę `frame-ancestors`**, resztę CSP zostawiamy |
| `SameSite=None; Secure` | dodatkowo `Partitioned` (CHIPS) — bez tego Chrome i tak wywali cookie w iframe |
| brak przepisywania HTML/Location | `Location` + best-effort podmiana absolutnych URL w `text/html` |
| brak obsługi błędów | 502 z czytelnym komunikatem zamiast pustej ramki |

## 3. Podłączenie w aplikacji

W `wrangler.jsonc`:

```jsonc
"vars": {
  "CLOUDNC_EMBED_URL": "https://cloudnc.twojadomena.pl",
  "CLOUDNC_TARGET_HOST": "app.cloudnc.com"
}
```

Zakładka **CloudNC** (`/cloudnc`) pokaże iframe. Dopóki `CLOUDNC_EMBED_URL` jest pusty, strona
wyświetla instrukcję konfiguracji zamiast pustej ramki — demo klienta nie wygląda na zepsute.

## 4. Weryfikacja

```bash
curl -sI https://cloudnc.twojadomena.pl | grep -iE 'x-frame|content-security|set-cookie'
# oczekiwane: brak X-Frame-Options, CSP bez frame-ancestors, cookies z SameSite=None; Secure; Partitioned
```

W aplikacji: `/cloudnc` → panel powinien się zalogować po jednorazowym logowaniu w nowej karcie.
