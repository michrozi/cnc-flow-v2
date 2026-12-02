/**
 * CloudNC iframe reverse proxy (separate Worker, e.g. cnc.twojadomena.pl).
 *
 * Why a separate Worker: cookies are host-scoped, so the proxy must live on its own
 * subdomain — the main app Worker already owns the apex hostname.
 *
 * Deploy: `npm run deploy:proxy`
 *
 * ⚠️ Legal/ToS: proxying a third-party SaaS UI may violate CloudNC's terms of service.
 *    Get written approval first. This Worker only exists to make an *authorised* embed work.
 */

interface Env {
  TARGET_HOST: string
}

const DEFAULT_TARGET = 'app.cloudnc.com'

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const targetHost = (env.TARGET_HOST || DEFAULT_TARGET).replace(/^https?:\/\//, '').replace(/\/$/, '')
    const incoming = new URL(request.url)

    // Loop guard: never proxy the proxy.
    if (incoming.hostname === targetHost) return new Response('Misconfigured proxy target', { status: 500 })

    const proxyOrigin = incoming.origin
    const upstreamUrl = new URL(request.url)
    upstreamUrl.protocol = 'https:'
    upstreamUrl.hostname = targetHost
    upstreamUrl.port = ''

    // Forward headers, but never set Host manually (the runtime manages it) and drop
    // headers that describe the original hop.
    const upstreamHeaders = new Headers(request.headers)
    for (const h of ['host', 'cf-connecting-ip', 'cf-ipcountry', 'cf-ray', 'cf-visitor', 'accept-encoding']) {
      upstreamHeaders.delete(h)
    }
    upstreamHeaders.set('origin', `https://${targetHost}`)
    upstreamHeaders.set('referer', `https://${targetHost}/`)

    const upstreamRequest = new Request(upstreamUrl.toString(), {
      method: request.method,
      headers: upstreamHeaders,
      // GET/HEAD must not carry a body; everything else streams through untouched.
      body: request.method === 'GET' || request.method === 'HEAD' ? null : request.body,
      redirect: 'manual',
    })

    let upstream: Response
    try {
      upstream = await fetch(upstreamRequest)
    } catch (err) {
      return new Response(`Proxy nie może połączyć się z ${targetHost}: ${(err as Error).message}`, { status: 502 })
    }

    const headers = new Headers(upstream.headers)

    // 1. Allow framing. Keep the rest of the vendor CSP — only remove frame-ancestors.
    headers.delete('x-frame-options')
    const csp = headers.get('content-security-policy')
    if (csp) {
      const kept = csp
        .split(';')
        .map((d) => d.trim())
        .filter((d) => d.length > 0 && !/^frame-ancestors\b/i.test(d))
        .join('; ')
      if (kept) headers.set('content-security-policy', kept)
      else headers.delete('content-security-policy')
    }
    headers.delete('content-security-policy-report-only')

    // 2. Keep redirects on our proxy subdomain.
    const location = headers.get('location')
    if (location) headers.set('location', rewriteUrl(location, targetHost, proxyOrigin, upstream.url))

    // 3. Cookies: host-only, SameSite=None; Secure, Partitioned (CHIPS) so Chrome keeps them
    //    inside a cross-site iframe.
    const setCookies = readSetCookies(headers)
    if (setCookies.length > 0) {
      headers.delete('set-cookie')
      for (const cookie of setCookies) headers.append('set-cookie', rewriteCookie(cookie))
    }

    // 4. CORS: mirror the proxy origin when the vendor answers with a fixed origin.
    const acao = headers.get('access-control-allow-origin')
    if (acao && acao !== '*') headers.set('access-control-allow-origin', proxyOrigin)
    headers.set('access-control-allow-credentials', 'true')

    return new Response(await maybeRewriteBody(upstream, headers, request, targetHost, proxyOrigin), {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    })
  },
}

/** HTML bodies often contain absolute links to the vendor host — rewrite them best-effort. */
async function maybeRewriteBody(
  upstream: Response,
  headers: Headers,
  request: Request,
  targetHost: string,
  proxyOrigin: string,
): Promise<BodyInit | null> {
  const isHtml = (headers.get('content-type') || '').includes('text/html')
  const isReadMethod = request.method === 'GET' || request.method === 'HEAD'
  if (!isHtml || !isReadMethod) return upstream.body

  const html = await upstream.text()
  const rewritten = html.split(`https://${targetHost}`).join(proxyOrigin).split(`//${targetHost}`).join(`//${new URL(proxyOrigin).host}`)
  headers.delete('content-length')
  headers.delete('content-encoding')
  headers.delete('etag')
  return rewritten
}

function rewriteUrl(location: string, targetHost: string, proxyOrigin: string, upstreamUrl: string): string {
  const proxyHost = new URL(proxyOrigin).host
  if (location.startsWith(`https://${targetHost}`)) return location.replace(`https://${targetHost}`, proxyOrigin)
  if (location.startsWith(`//${targetHost}`)) return `//${proxyHost}${location.slice(targetHost.length + 2)}`
  if (location.startsWith('http://') || location.startsWith('https://')) return location // external IdP — leave alone
  return new URL(location, upstreamUrl).toString().replace(`https://${targetHost}`, proxyOrigin)
}

/** getSetCookie() exists in workerd; fall back to a single header for older compat dates. */
function readSetCookies(headers: Headers): string[] {
  const anyHeaders = headers as Headers & { getSetCookie?: () => string[] }
  if (typeof anyHeaders.getSetCookie === 'function') return anyHeaders.getSetCookie()
  const single = headers.get('set-cookie')
  return single ? [single] : []
}

function rewriteCookie(cookie: string): string {
  const out = cookie
    .replace(/;\s*domain=[^;]*/gi, '') // host-only cookie on the proxy subdomain
    .replace(/;\s*samesite=[^;]*/gi, '')
    .replace(/;\s*partitioned/gi, '')
  // __Host- prefixed cookies require no Domain — we already removed it, so the name stays valid.
  return `${out}; SameSite=None; Secure; Partitioned`
}
