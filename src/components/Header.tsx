import { Link, useRouterState } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Check, Copy, FileCode2, Moon, RotateCcw, Settings2, Sun, Trash2 } from 'lucide-react'
import { ArsLogo } from './ArsLogo'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from './ui/dialog'
import { useAppPrefs } from '#/lib/i18n'
import { cn } from '#/lib/utils'
import { getQuoteWorkspace, resetDemoDatabase, testCrmWebhookPing } from '#/server/engine'

export default function Header() {
  const { lang, setLang, theme, toggleTheme, t } = useAppPrefs()
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [originUrl, setOriginUrl] = useState('')
  const [webhookUrl, setWebhookUrl] = useState('')
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setOriginUrl(window.location.origin)
  }, [])

  useEffect(() => {
    if (!settingsOpen) return
    void (async () => {
      const ws = await getQuoteWorkspace()
      setWebhookUrl(ws.shopConfig.crmWebhookUrl || '')
    })()
  }, [settingsOpen])

  const copyText = (key: string, val: string) => {
    void navigator.clipboard.writeText(val)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 1500)
  }

  const navItems = [
    { to: '/', label: t('Kosztorysy', 'Quoting') },
    { to: '/production', label: t('Planowanie', 'Scheduling') },
    { to: '/mobile', label: t('Hala i OEE', 'Shop Floor & OEE') },
  ] as const

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-border bg-card/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArsLogo className="h-7 text-foreground" />
          </Link>

          <nav className="flex items-center gap-1" aria-label={t('Nawigacja główna', 'Main navigation')}>
            {navItems.map((item) => {
              const active = pathname === item.to
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'bg-secondary text-foreground font-semibold border border-border'
                      : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground',
                  )}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs">
                <Settings2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('Integracje', 'Integrations')}</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg space-y-4 text-xs">
              <DialogTitle className="text-sm font-semibold">
                {t('Połączenia systemowe: GoHighLevel, Agent MCP i Comarch ERP', 'System Connections: GoHighLevel, MCP & Comarch ERP')}
              </DialogTitle>

              <div className="space-y-3">
                <div className="space-y-1">
                  <span className="text-muted-foreground font-medium block">
                    {t('Serwer narzędzi MCP dla Managed Agents w GoHighLevel', 'MCP Endpoint for GoHighLevel Managed Agents')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      readOnly
                      value={`${originUrl}/mcp`}
                      className="flex-1 rounded border border-border bg-background px-2.5 py-1.5 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyText('mcp', `${originUrl}/mcp`)}
                    >
                      {copiedKey === 'mcp' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-muted-foreground font-medium block">
                    {t('Webhook przychodzący zapytań z GoHighLevel (PDF / STEP / DXF / XLSX)', 'Inbound GoHighLevel Inquiry Webhook')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      readOnly
                      value={`${originUrl}/api/crm/intake`}
                      className="flex-1 rounded border border-border bg-background px-2.5 py-1.5 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyText('crm_in', `${originUrl}/api/crm/intake`)}
                    >
                      {copiedKey === 'crm_in' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-muted-foreground font-medium block">
                    {t('Webhook wychodzący do lejka GoHighLevel (akceptacje, alerty -7 dni, WZ)', 'Outbound GoHighLevel Pipeline Webhook')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      placeholder="https://services.leadconnectorhq.com/hooks/..."
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      className="flex-1 rounded border border-border bg-background px-2.5 py-1.5 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <Button
                      variant="default"
                      size="sm"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true)
                        try {
                          const res = await testCrmWebhookPing({ data: { webhookUrl } })
                          setWebhookStatus(
                            res.sent
                              ? t(`Połączenie aktywne (HTTP ${res.status})`, `Connection verified (HTTP ${res.status})`)
                              : t('Zapisano adres webhooka', 'Saved webhook endpoint'),
                          )
                        } finally {
                          setBusy(false)
                        }
                      }}
                    >
                      {t('Zapisz', 'Save')}
                    </Button>
                  </div>
                  {webhookStatus && (
                    <div className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                      <Check className="h-3.5 w-3.5" />
                      <span>{webhookStatus}</span>
                    </div>
                  )}
                </div>

                <div className="rounded-md border border-border bg-background px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-foreground">
                      {t('Mostek dokumentów WZ dla Comarch ERP (Optima / XL)', 'Comarch ERP WZ Document Bridge')}
                    </div>
                    <div className="text-muted-foreground truncate">
                      {t('Eksport zatwierdzonych ilości OK/NOK i czasów bez fakturowania KSeF', 'Verified WZ & cost cards export ready for Comarch accounting')}
                    </div>
                  </div>
                  <a
                    href="/api/comarch/export.xml"
                    download="ARS_Polska_Comarch_WZ.xml"
                    className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded border border-border bg-card px-2.5 text-xs font-medium transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <FileCode2 className="h-3.5 w-3.5" />
                    <span>XML</span>
                  </a>
                </div>
              </div>

              <div className="border-t border-border pt-3 flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      await resetDemoDatabase({ data: { mode: 'wipe_all' } })
                      window.location.reload()
                    } finally {
                      setBusy(false)
                    }
                  }}
                  className="text-destructive border-destructive/40 hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('Wyczyść wszystkie rejestry', 'Clear All Records')}</span>
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      await resetDemoDatabase({ data: { mode: 'restore_defaults' } })
                      window.location.reload()
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t('Wczytaj zestaw bazowy hali', 'Load Baseline Plant Data')}</span>
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <div className="inline-flex rounded-md border border-border bg-background p-0.5">
            {(['pl', 'en'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={cn(
                  'rounded px-2 py-0.5 text-xs font-medium uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  lang === code ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {code}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={t('Przełącz motyw', 'Toggle theme')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </header>
  )
}
