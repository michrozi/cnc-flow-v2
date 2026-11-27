import { HeadContent, Link, Scripts, createRootRoute, useLocation } from '@tanstack/react-router'
import Header from '../components/Header'
import appCss from '../styles.css?url'

const THEME_INIT_SCRIPT = `(function(){try{var s=window.localStorage.getItem('ars-theme');var r=(s==='light'||s==='dark')?s:'light';var el=document.documentElement;el.classList.remove('light','dark');el.classList.add(r);el.setAttribute('data-theme',r);el.style.colorScheme=r;}catch(e){}})();`

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'ARS Polska — Panel operacyjny, CRM i wyceny CNC' },
      { name: 'description', content: 'System zapytań, odczytu rysunków CAD/PDF/STEP, kosztorysowania i planowania produkcji ARS Polska Sp. z o.o.' },
    ],
    links: [
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  notFoundComponent: () => (
    <div className="mx-auto max-w-md py-20 text-center">
      <p className="text-lg font-semibold">Nie ma takiej strony</p>
      <p className="mt-2 text-sm text-muted-foreground">Sprawdź adres albo wróć na pulpit główny.</p>
      <Link
        to="/"
        className="mt-5 inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Wróć na pulpit
      </Link>
    </div>
  ),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  const loc = useLocation()
  const isStandaloneApk = loc.pathname.startsWith('/apk')

  return (
    <html lang="pl" className="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="min-h-screen bg-background text-foreground font-sans antialiased">
        {isStandaloneApk ? (
          children
        ) : (
          <>
            <Header />
            <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">{children}</main>
          </>
        )}
        <Scripts />
      </body>
    </html>
  )
}
