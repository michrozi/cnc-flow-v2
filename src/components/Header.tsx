import { Link, useRouterState } from '@tanstack/react-router'
import { Moon, Sun } from 'lucide-react'
import { useAppPrefs } from '#/lib/i18n'
import { cn } from '#/lib/utils'

export default function Header() {
  const { lang, setLang, theme, toggleTheme, t } = useAppPrefs()
  const pathname = useRouterState({ select: (s) => s.location.pathname })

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
