import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function fmtMoney(val: number, currency: 'PLN' | 'EUR' = 'PLN', lang: 'pl' | 'en' = 'pl') {
  const converted = currency === 'EUR' ? val / 4.32 : val
  return `${converted.toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`
}
