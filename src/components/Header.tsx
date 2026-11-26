import { Link, useRouterState } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Check, Copy, Moon, Settings2, Sun, Trash2, RotateCcw } from 'lucide-react'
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
    { to: '/', label: t('Kalkulator wycen', 'Quotes') },
    { to: '/production', label: t('Harmonogram hali', 'Production') },
    { to: '/mobile', label: t('Terminal operatora', 'Operator App') },
  ] as const

  return (
    <header className="sticky top-0 z-40 h-13 border-b border-border bg-card/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-[1380px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-7">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-6 w-6 items-center justify-center rounded bg-foreground text-background font-mono text-[10px] font-bold">
              CF
            </div>
            <span className="text-sm font-semibold tracking-tight">CNC Flow</span>
          </Link>

          <nav className="flex items-center gap-1">
            {navItems.map((item) => {
              const active = pathname === item.to
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'bg-secondary text-foreground font-semibold'
                      : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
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
                <span className="hidden sm:inline">CRM &amp; MCP</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg space-y-4 text-xs">
              <DialogTitle className="text-sm font-semibold">
                {t('Integracja CRM, Serwer MCP i Zarządzanie Danymi', 'CRM Integration, MCP Server & Data Control')}
              </DialogTitle>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <span className="text-muted-foreground font-medium">
                    {t('Adres serwera MCP (Streamable HTTP JSON-RPC 2.0)', 'MCP Server Endpoint (Streamable HTTP)')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      readOnly
                      value={`${originUrl}/mcp`}
                      className="flex-1 rounded border border-border bg-background px-2.5 py-1.5 font-mono text-xs"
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
                  <span className="text-muted-foreground font-medium">
                    {t('Webhook przychodzący z systemu CRM (POST JSON)', 'Inbound CRM Webhook (POST JSON)')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      readOnly
                      value={`${originUrl}/api/crm/intake`}
                      className="flex-1 rounded border border-border bg-background px-2.5 py-1.5 font-mono text-xs"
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
                  <span className="text-muted-foreground font-medium">
                    {t('Webhook wychodzący do systemu CRM (Wycena / Zlecenie / WZ)', 'Outbound CRM Webhook URL (Quote / Order / WZ)')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      placeholder="https://your-crm-webhook-endpoint..."
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      className="flex-1 rounded border border-border bg-background px-2.5 py-1.5 font-mono text-xs"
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
                              ? t(`Zapisano i wysłano test (HTTP ${res.status})`, `Saved & pinged (HTTP ${res.status})`)
                              : t('Zapisano adres URL', 'Saved webhook URL'),
                          )
                        } finally {
                          setBusy(false)
                        }
                      }}
                    >
                      {t('Zapisz i testuj', 'Save & Test')}
                    </Button>
                  </div>
                  {webhookStatus && <div className="text-[11px] text-emerald-500">{webhookStatus}</div>}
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
                  className="text-rose-500 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('Usuń wszystkie przykłady i dane', 'Clear All Demo Data')}</span>
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      await resetDemoDatabase({ data: { mode: 'restore_demo' } })
                      window.location.reload()
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t('Przywróć dane demo', 'Restore Demo Data')}</span>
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
                  'rounded px-2 py-0.5 text-xs font-medium uppercase transition-colors cursor-pointer',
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
            aria-label="Toggle theme"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </header>
  )
}
