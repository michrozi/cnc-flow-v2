import { Link, useLocation } from '@tanstack/react-router'
import {
  BarChart3,
  Calculator,
  CalendarRange,
  FolderArchive,
  Inbox,
  LayoutDashboard,
  Moon,
  Settings,
  Smartphone,
  Sun,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { ArsLogo } from './ArsLogo'

const NAV_ITEMS = [
  { to: '/', label: 'Pulpit', icon: LayoutDashboard, exact: true },
  { to: '/zapytania', label: 'Zapytania', icon: Inbox },
  { to: '/wycena', label: 'Wyceny', icon: Calculator },
  { to: '/realizacje', label: 'Realizacje', icon: FolderArchive },
  { to: '/planowanie', label: 'Plan', icon: CalendarRange },
  { to: '/raporty', label: 'Raporty', icon: BarChart3 },
  { to: '/ustawienia', label: 'Ustawienia', icon: Settings },
] as const

export default function Header() {
  const loc = useLocation()
  const [dark, setDark] = useState(false)

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])

  function toggleTheme() {
    const next = !dark
    setDark(next)
    const root = document.documentElement
    root.classList.remove('light', 'dark')
    root.classList.add(next ? 'dark' : 'light')
    root.setAttribute('data-theme', next ? 'dark' : 'light')
    root.style.colorScheme = next ? 'dark' : 'light'
    try {
      window.localStorage.setItem('ars-theme', next ? 'dark' : 'light')
    } catch {
      // ignore
    }
  }

  return (
    <>
      {/* Desktop: Google AI Studio Left Navigation Rail */}
      <aside
        aria-label="Nawigacja"
        className="hidden lg:flex lg:w-[224px] lg:shrink-0 lg:flex-col lg:justify-between bg-surface border-r border-border/70 px-3 py-4 sticky top-0 h-screen"
      >
        <div className="space-y-6">
          <Link
            to="/"
            className="flex items-center px-3 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring rounded-lg"
          >
            <ArsLogo className="h-7 w-auto text-foreground" />
          </Link>

          <nav className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const active = item.exact
                ? loc.pathname === item.to
                : loc.pathname === item.to || loc.pathname.startsWith(`${item.to}/`)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={
                    active
                      ? 'flex h-9 items-center gap-3 rounded-full bg-primary-soft px-3.5 text-[13.5px] font-medium text-primary-soft-ink focus-visible:outline-2 focus-visible:outline-ring'
                      : 'flex h-9 items-center gap-3 rounded-full px-3.5 text-[13.5px] font-normal text-muted-foreground transition-colors hover:bg-surface-high hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring'
                  }
                >
                  <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={active ? 2 : 1.75} />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="space-y-1 border-t border-border/60 pt-3">
          <Link
            to="/apk"
            className="flex h-9 items-center gap-3 rounded-full px-3.5 text-[13.5px] text-muted-foreground transition-colors hover:bg-surface-high hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Smartphone className="h-[17px] w-[17px] shrink-0" strokeWidth={1.75} />
            <span>Hala</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9 w-full items-center gap-3 rounded-full px-3.5 text-[13.5px] text-muted-foreground transition-colors hover:bg-surface-high hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            {dark ? <Sun className="h-[17px] w-[17px]" strokeWidth={1.75} /> : <Moon className="h-[17px] w-[17px]" strokeWidth={1.75} />}
            <span>{dark ? 'Jasny' : 'Ciemny'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Top Bar */}
      <header className="sticky top-0 z-30 flex lg:hidden items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 h-13 backdrop-blur-sm">
        <Link to="/" className="shrink-0">
          <ArsLogo className="h-6 w-auto text-foreground" />
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = item.exact
              ? loc.pathname === item.to
              : loc.pathname === item.to || loc.pathname.startsWith(`${item.to}/`)
            return (
              <Link
                key={item.to}
                to={item.to}
                className={
                  active
                    ? 'whitespace-nowrap rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary-soft-ink'
                    : 'whitespace-nowrap rounded-full px-3 py-1 text-xs text-muted-foreground hover:bg-surface-high'
                }
              >
                {item.label}
              </Link>
            )
          })}
        </nav>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            to="/apk"
            aria-label="Hala"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-high"
          >
            <Smartphone className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? 'Jasny' : 'Ciemny'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-high"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>
    </>
  )
}
