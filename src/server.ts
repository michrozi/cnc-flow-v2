import { createServerEntry, createStartHandler, defaultStreamHandler } from '@tanstack/react-start/server'
import { handleMcpAndApiRequest } from './server/mcp'

const startFetch = createStartHandler(defaultStreamHandler)

export default createServerEntry({
  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === '/mcp' || url.pathname.startsWith('/api/')) {
      return handleMcpAndApiRequest(request)
    }
    return startFetch(request)
  },
})
