import { createFileRoute } from '@tanstack/react-router'
import { ExternalLink, RefreshCw, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { fetchCloudncConfig } from '#/server/cloudnc'

export const Route = createFileRoute('/cloudnc')({
  loader: () => fetchCloudncConfig(),
  component: CloudncPage,
})

function CloudncPage() {
  const { embedUrl, targetHost, configured } = Route.useLoaderData()
  const [reloadKey, setReloadKey] = useState(0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">CloudNC</h1>
          <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">{configured ? embedUrl : 'nie skonfigurowano'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {configured && (
            <>
              <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="ui-btn ui-btn-secondary">
                <RefreshCw className="h-4 w-4 shrink-0" />
                <span>Odśwież</span>
              </button>
              <a href={embedUrl} target="_blank" rel="noreferrer noopener" className="ui-btn ui-btn-primary">
                <ExternalLink className="h-4 w-4 shrink-0" />
                <span>Nowa karta</span>
              </a>
            </>
          )}
        </div>
      </div>

      {configured ? (
        <section className="ui-panel overflow-hidden">
          <iframe
            key={reloadKey}
            src={embedUrl}
            title="CloudNC"
            className="block h-[calc(100dvh-13rem)] min-h-[520px] w-full border-0 bg-card"
            allow="clipboard-read; clipboard-write; fullscreen"
            referrerPolicy="no-referrer"
            loading="eager"
          />
        </section>
      ) : (
        <section className="ui-panel space-y-4 p-5">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-foreground">Panel nie jest jeszcze podłączony</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Aby osadzić CloudNC w tej zakładce, uruchom proxy Workera na osobnej subdomenie i wpisz jego adres
                w zmiennej <span className="font-mono">CLOUDNC_EMBED_URL</span>.
              </p>
            </div>
          </div>
          <ol className="space-y-2 text-sm text-muted-foreground">
            <li className="break-words">
              1. DNS: rekord A <span className="break-all font-mono">{targetHost.replace(/^app\./, 'cloudnc.')}</span> →{' '}
              <span className="font-mono">192.0.2.1</span>, proxy (pomarańczowa chmurka) włączone.
            </li>
            <li className="break-words">
              2. <span className="break-all font-mono">npm run deploy:proxy</span> — wdraża{' '}
              <span className="font-mono">cloudnc-proxy/</span> z poprawnym przepisywaniem nagłówków i cookies.
            </li>
            <li className="break-words">
              3. W <span className="font-mono">wrangler.jsonc</span> ustaw{' '}
              <span className="break-all font-mono">CLOUDNC_EMBED_URL=https://cloudnc.twojadomena.pl</span> i wdróż
              aplikację.
            </li>
            <li className="break-words">
              4. Zaloguj się raz w zwykłej karcie — logowanie SSO/Auth0 w iframe nadal może zostać zablokowane przez
              politykę cookies przeglądarki.
            </li>
          </ol>
          <p className="text-xs text-muted-foreground">
            Uwaga: osadzanie interfejsu zewnętrznego SaaS może naruszać regulamin CloudNC — potwierdź zgodę przed
            wdrożeniem produkcyjnym. Szczegóły: <span className="font-mono">docs/CLOUDNC_EMBED.md</span>.
          </p>
        </section>
      )}
    </div>
  )
}
