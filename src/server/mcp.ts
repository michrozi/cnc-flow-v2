/** ARS Polska HTTP API & MCP Server (/mcp, /api/preview/:id, /api/comarch/export.xml|csv, /api/crm/intake). */

import { env } from 'cloudflare:workers'
import { addDays, isoDay, isoStamp } from '#/lib/dates'
import { solveShopSchedule } from '#/lib/planner'
import {
  buildComarchWzXml,
  ensureArsDb,
  loadAbsences,
  loadBreakdowns,
  loadHistoricalJobs,
  loadPlannerOrders,
  loadWorkCenters,
  nextDocId,
} from './arsDb'

function getDb(): D1Database {
  return (env as any).DB as D1Database
}

export async function handleMcpAndApiRequest(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const db = getDb()
  await ensureArsDb(db)

  // 1. Serve uploaded redacted drawing previews stored in D1
  if (url.pathname.startsWith('/api/preview/') && request.method === 'GET') {
    const id = url.pathname.replace('/api/preview/', '').trim()
    const row = await db
      .prepare('SELECT mime, b64_data FROM ars_uploaded_previews WHERE id = ?')
      .bind(id)
      .first<{ mime: string; b64_data: string }>()
    if (!row) return new Response('Nie znaleziono podglądu rysunku.', { status: 404 })
    const bin = Uint8Array.from(atob(row.b64_data), (c) => c.charCodeAt(0))
    return new Response(bin, {
      headers: {
        'Content-Type': row.mime || 'image/png',
        'Cache-Control': 'public, max-age=3600',
      },
    })
  }

  // 2. Comarch ERP WZ Export (XML) — stops strictly before KSeF / accounting
  if (url.pathname === '/api/comarch/export.xml' && request.method === 'GET') {
    const orders = await loadPlannerOrders(db)
    const xml = buildComarchWzXml(orders)
    return new Response(xml, {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Disposition': 'attachment; filename="ARS_Polska_Comarch_WZ.xml"',
      },
    })
  }

  // 3. Comarch ERP WZ Export (CSV)
  if (url.pathname === '/api/comarch/export.csv' && request.method === 'GET') {
    const orders = (await loadPlannerOrders(db)).filter((o) => o.qcVerified || o.wzNumber)
    const header = 'Numer_WZ;Zlecenie;Kontrahent;Indeks;Nazwa;Zamowiono;Ilosc_OK;Ilosc_NOK;Cena_Netto_PLN;Kurier_DHL'
    const lines = orders.map(
      (o) =>
        `${o.wzNumber || `WZ/2026/${o.id}`};${o.id};${o.clientCode};${o.article};"${o.title.replace(/"/g, '""')}";${o.qty};${o.qtyOk};${o.qtyNok};${o.unitPricePln.toFixed(2).replace('.', ',')};${o.dhlBooked ? 'TAK' : 'NIE'}`,
    )
    return new Response(`\uFEFF${[header, ...lines].join('\n')}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="ARS_Polska_Comarch_WZ.csv"',
      },
    })
  }

  // 4. GoHighLevel / Email Webhook Intake with automatic Polish AI segmentation
  if (url.pathname === '/api/crm/intake' && request.method === 'POST') {
    const body = (await request.json()) as { clientCode?: string; subject?: string; text?: string }
    const subject = body.subject || 'Nowe zapytanie mailowe'
    const text = body.text || ''
    const low = `${subject} ${text}`.toLowerCase()
    const category = /reklamac|uszkodz|niezgodn/.test(low)
      ? 'reklamacja'
      : /domów|domow|powtórz|powtorz/.test(low)
        ? 'domowienie'
        : /faktur|nip|księg|ksieg/.test(low) && !/wycen|ofert|rysunk/.test(low)
          ? 'administracja'
          : 'zapytanie'

    const id = await nextDocId(db, 'ars_inquiries', 'ZAP', 101)
    const today = isoDay()
    await db
      .prepare(`INSERT INTO ars_inquiries (id, client_code, subject, body_summary, received_at, category, stage, due_quote_at, followup_at, outcome, outcome_note)
        VALUES (?, ?, ?, ?, ?, ?, 'nowe', ?, ?, 'w_toku', ?)`)
      .bind(
        id,
        (body.clientCode || '').trim(),
        subject,
        text.slice(0, 400),
        isoStamp(),
        category,
        addDays(today, 2),
        addDays(today, 5),
        `Webhook GHL · segment: ${category}`,
      )
      .run()

    return Response.json({ ok: true, id, category })
  }

  // 5. MCP JSON-RPC 2.0 endpoint for GoHighLevel Managed Agents
  if (url.pathname === '/mcp' && request.method === 'POST') {
    const rpc = (await request.json()) as { id?: unknown; method: string; params?: any }
    if (rpc.method === 'initialize') {
      return Response.json({
        jsonrpc: '2.0',
        id: rpc.id ?? 1,
        result: {
          protocolVersion: '2025-03-26',
          serverInfo: { name: 'ars-polska-mcp', version: '2.0.0' },
          capabilities: { tools: {} },
        },
      })
    }
    if (rpc.method === 'tools/list') {
      return Response.json({
        jsonrpc: '2.0',
        id: rpc.id ?? 1,
        result: {
          tools: [
            { name: 'list_inquiries', description: 'Lista aktywnych zapytań ofertowych i follow-upów ARS Polska', inputSchema: { type: 'object', properties: {} } },
            { name: 'get_shop_capacity', description: 'Dostępna moc produkcyjna tokarek (1800 min/d) i frezarek (6300 min/d) po absencjach i awariach', inputSchema: { type: 'object', properties: {} } },
            { name: 'search_knowledge_base', description: 'Przeszukaj bazę zrealizowanych detali i czasów powykonawczych ARS Polska', inputSchema: { type: 'object', properties: { material: { type: 'string' } } } },
          ],
        },
      })
    }
    if (rpc.method === 'tools/call') {
      const name = rpc.params?.name
      if (name === 'list_inquiries') {
        const { results } = await db.prepare('SELECT id, client_code, subject, category, stage, followup_at, outcome FROM ars_inquiries ORDER BY received_at DESC').all()
        return Response.json({ jsonrpc: '2.0', id: rpc.id ?? 1, result: { content: [{ type: 'text', text: JSON.stringify(results) }] } })
      }
      if (name === 'get_shop_capacity') {
        const [wc, orders, abs, brk] = await Promise.all([loadWorkCenters(db), loadPlannerOrders(db), loadAbsences(db), loadBreakdowns(db)])
        const solved = solveShopSchedule(orders, wc, abs, brk)
        return Response.json({ jsonrpc: '2.0', id: rpc.id ?? 1, result: { content: [{ type: 'text', text: JSON.stringify({ capacity: solved.capacity, rccpLeadDays: solved.rccpLeadDays }) }] } })
      }
      if (name === 'search_knowledge_base') {
        const jobs = await loadHistoricalJobs(db)
        const mat = rpc.params?.arguments?.material
        const filtered = mat ? jobs.filter((j) => j.material.toLowerCase().includes(String(mat).toLowerCase())) : jobs
        return Response.json({ jsonrpc: '2.0', id: rpc.id ?? 1, result: { content: [{ type: 'text', text: JSON.stringify(filtered.slice(0, 10)) }] } })
      }
    }
    return Response.json({ jsonrpc: '2.0', id: rpc.id ?? 1, error: { code: -32601, message: 'Nieznana metoda MCP' } })
  }

  return new Response('Nie znaleziono zasobu API.', { status: 404 })
}
