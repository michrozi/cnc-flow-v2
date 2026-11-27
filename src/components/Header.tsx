import { Link, useLocation } from '@tanstack/react-router'
import { Moon, Smartphone, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ArsLogo } from './ArsLogo'

const NAV_ITEMS = [
  { to: '/', label: 'Pulpit', exact: true },
  { to: '/zapytania', label: 'Zapytania i CRM' },
  { to: '/wycena', label: 'Wycena' },
  { to: '/realizacje', label: 'Baza realizacji' },
  { to: '/planowanie', label: 'Planowanie' },
  { to: '/raporty', label: 'Raporty' },
  { to: '/ustawienia', label: 'Ustawienia' },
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
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6 overflow-x-auto">
          <Link to="/" className="flex shrink-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <ArsLogo className="h-7 w-auto text-foreground" />
          </Link>

          <nav aria-label="Nawigacja główna" className="flex items-center gap-1">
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
                      ? 'whitespace-nowrap rounded-md bg-primary/12 px-3 py-1.5 text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-ring'
                      : 'whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring'
                  }
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            to="/apk"
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Smartphone className="h-3.5 w-3.5 text-primary" />
            <span>Karta APK</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? 'Włącz jasny motyw' : 'Włącz ciemny motyw'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  )
}
