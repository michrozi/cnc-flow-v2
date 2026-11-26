import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import Header from '../components/Header'
import { AppPrefsProvider } from '../lib/i18n'

import appCss from '../styles.css?url'

const THEME_INIT_SCRIPT = `(function(){try{var stored=window.localStorage.getItem('theme');var resolved=(stored==='light'||stored==='dark')?stored:'dark';var root=document.documentElement;root.classList.remove('light','dark');root.classList.add(resolved);root.setAttribute('data-theme',resolved);root.style.colorScheme=resolved;}catch(e){}})();`

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'CNC Flow — Quote, Finite Capacity & Shop-Floor Engine' },
      { name: 'description', content: 'Automated CAD PDF Quoting, Cloudflare D1 Vector Matching, Finite Capacity & Mobile Terminal' },
    ],
    links: [
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  notFoundComponent: () => (
    <div className="py-16 text-center font-mono text-xs text-muted-foreground">404 · Route Not Found</div>
  ),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="min-h-screen bg-background text-foreground font-sans antialiased">
        <AppPrefsProvider>
          <Header />
          <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">{children}</main>
        </AppPrefsProvider>
        <Scripts />
      </body>
    </html>
  )
}
