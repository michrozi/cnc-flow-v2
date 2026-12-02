import { Link, useLocation } from '@tanstack/react-router'
import {
  BarChart3,
  Boxes,
  Calculator,
  CalendarRange,
  FolderArchive,
  Inbox,
  LayoutDashboard,
  Menu,
  Moon,
  Settings,
  Smartphone,
  Sun,
  X,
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
  { to: '/cloudnc', label: 'CloudNC', icon: Boxes },
  { to: '/ustawienia', label: 'Ustawienia', icon: Settings },
] as const

export default function Header() {
  const loc = useLocation()
  const [dark, setDark] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])

  useEffect(() => {
    setMenuOpen(false)
  }, [loc.pathname])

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
      {/* Desktop Sidebar (lg+) */}
      <aside
        aria-label="Nawigacja"
        className="hidden lg:flex lg:w-[232px] lg:shrink-0 lg:flex-col lg:justify-between border-r border-border bg-card px-3 py-4 sticky top-0 h-screen"
      >
        <div className="space-y-5">
          <Link to="/" className="flex items-center px-2.5 py-1 rounded-md focus-visible:outline-2 focus-visible:outline-ring">
            <ArsLogo className="h-7 w-auto text-foreground" />
          </Link>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isExact = 'exact' in item && item.exact === true
              const active = isExact
                ? loc.pathname === item.to
                : loc.pathname === item.to || loc.pathname.startsWith(`${item.to}/`)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={
                    active
                      ? 'flex h-9 items-center gap-3 rounded-md bg-primary-soft px-3 text-sm font-semibold text-primary-soft-ink'
                      : 'flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground'
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="space-y-1 border-t border-border pt-3">
          <Link
            to="/apk"
            className="flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
          >
            <Smartphone className="h-4 w-4 shrink-0" />
            <span>Hala</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9 w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
          >
            {dark ? <Sun className="h-4 w-4 shrink-0" /> : <Moon className="h-4 w-4 shrink-0" />}
            <span>{dark ? 'Jasny' : 'Ciemny'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Header (< lg) with clean Drawer Menu */}
      <header className="sticky top-0 z-40 border-b border-border bg-card lg:hidden">
        <div className="flex h-14 items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center">
            <ArsLogo className="h-6 w-auto text-foreground" />
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/apk" className="ui-btn ui-btn-secondary px-3">
              <Smartphone className="h-4 w-4 shrink-0" />
              <span>Hala</span>
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? 'Jasny' : 'Ciemny'}
              className="ui-icon-btn"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Menu"
              className="ui-icon-btn"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav className="border-t border-border bg-card px-4 py-3 grid gap-1 sm:grid-cols-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isExact = 'exact' in item && item.exact === true
              const active = isExact
                ? loc.pathname === item.to
                : loc.pathname === item.to || loc.pathname.startsWith(`${item.to}/`)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={
                    active
                      ? 'flex h-10 items-center gap-3 rounded-md bg-primary-soft px-3 text-sm font-semibold text-primary-soft-ink'
                      : 'flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-foreground hover:bg-surface'
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>
        )}
      </header>
    </>
  )
}
