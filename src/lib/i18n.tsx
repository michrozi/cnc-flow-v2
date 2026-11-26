import React, { createContext, useContext, useEffect, useState } from 'react'

export type Lang = 'pl' | 'en'

interface AppPrefsContextValue {
  lang: Lang
  setLang: (l: Lang) => void
  theme: 'dark' | 'light'
  toggleTheme: () => void
  t: (pl: string, en: string) => string
}

const AppPrefsContext = createContext<AppPrefsContextValue>({
  lang: 'pl',
  setLang: () => {},
  theme: 'dark',
  toggleTheme: () => {},
  t: (pl) => pl,
})

export function AppPrefsProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('pl')
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')

  useEffect(() => {
    const savedLang = window.localStorage.getItem('cnc_lang') as Lang | null
    if (savedLang === 'pl' || savedLang === 'en') setLangState(savedLang)

    const isLight = document.documentElement.classList.contains('light')
    setTheme(isLight ? 'light' : 'dark')
  }, [])

  const setLang = (l: Lang) => {
    setLangState(l)
    window.localStorage.setItem('cnc_lang', l)
  }

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    const root = document.documentElement
    root.classList.remove('light', 'dark')
    root.classList.add(next)
    root.setAttribute('data-theme', next)
    root.style.colorScheme = next
    window.localStorage.setItem('theme', next)
  }

  const t = (pl: string, en: string) => (lang === 'pl' ? pl : en)

  return (
    <AppPrefsContext.Provider value={{ lang, setLang, theme, toggleTheme, t }}>
      {children}
    </AppPrefsContext.Provider>
  )
}

export function useAppPrefs() {
  return useContext(AppPrefsContext)
}
