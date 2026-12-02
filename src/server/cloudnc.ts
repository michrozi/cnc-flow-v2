/** Konfiguracja osadzenia panelu CloudNC (iframe przez proxy Worker).
 *  Ustawiane przez `vars` w wrangler.jsonc:
 *    CLOUDNC_EMBED_URL   – adres proxy, np. https://cloudnc.twojadomena.pl
 *    CLOUDNC_TARGET_HOST – hostname CloudNC, np. app.cloudnc.com (tylko do instrukcji) */

import { createServerFn } from '@tanstack/react-start'
import { env } from 'cloudflare:workers'

export const fetchCloudncConfig = createServerFn({ method: 'GET' }).handler(async () => {
  const cfEnv = env as unknown as Record<string, unknown>
  const embedUrl = String(cfEnv.CLOUDNC_EMBED_URL || '').trim()
  const targetHost = String(cfEnv.CLOUDNC_TARGET_HOST || 'app.cloudnc.com').trim()
  return {
    embedUrl,
    targetHost,
    configured: embedUrl.startsWith('https://'),
  }
})
