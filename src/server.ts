import { createServerEntry, createStartHandler, defaultStreamHandler } from '@tanstack/react-start/server'
import { DurableObject } from 'cloudflare:workers'
import { handleMcpAndApiRequest } from './server/mcp'

const startFetch = createStartHandler(defaultStreamHandler)

/**
 * Cloudflare Container Durable Object for the Python CAD/STEP/DXF/OCR extractor (./extractor/Dockerfile).
 * In production on Cloudflare Containers, `env.EXTRACTOR` proxies requests directly to port 8799
 * inside the container; in local dev, `callPythonExtractor` falls back to `env.EXTRACTOR_URL`.
 */
export class ExtractorContainer extends DurableObject {
  defaultPort = 8799
  sleepAfter = '10m'

  async fetch(request: Request): Promise<Response> {
    const container = (this.ctx as any).container
    if (container && typeof container.getTcpPort === 'function') {
      if (!container.running) {
        container.start()
      }
      return container.getTcpPort(this.defaultPort).fetch(request)
    }
    // Local dev proxy fallback when Durable Object runs without Docker container runtime
    const url = new URL(request.url)
    const target = `http://127.0.0.1:8799${url.pathname}${url.search}`
    return fetch(target, {
      method: request.method,
      headers: request.headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
    })
  }
}

export default createServerEntry({
  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === '/mcp' || url.pathname.startsWith('/api/')) {
      return handleMcpAndApiRequest(request)
    }
    return startFetch(request)
  },
})
