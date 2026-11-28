import { HeadContent, Link, Scripts, createRootRoute, useLocation } from '@tanstack/react-router'
import Header from '../components/Header'
import appCss from '../styles.css?url'

const THEME_INIT_SCRIPT = `(function(){try{var s=window.localStorage.getItem('ars-theme');var r=(s==='light'||s==='dark')?s:'light';var el=document.documentElement;el.classList.remove('light','dark');el.classList.add(r);el.setAttribute('data-theme',r);el.style.colorScheme=r;}catch(e){}})();`

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'ARS Polska' },
      { name: 'description', content: 'ARS Polska — wyceny, realizacje, planowanie produkcji.' },
    ],
    links: [
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  notFoundComponent: () => (
    <div className="mx-auto max-w-md py-24 text-center">
      <p className="text-base font-medium text-foreground">Nie ma takiej strony</p>
      <Link
        to="/"
        className="mt-4 inline-flex items-center rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Pulpit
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
          <div className="min-h-screen lg:flex">
            <Header />
            <main className="min-w-0 flex-1 px-5 py-6 sm:px-8 lg:px-10 lg:py-7">
              <div className="mx-auto max-w-[1280px]">{children}</div>
            </main>
          </div>
        )}
        <Scripts />
      </body>
    </html>
  )
}
