import { createFileRoute } from '@tanstack/react-router'
import { WycenaWorkspace } from '#/components/wycena/WycenaWorkspace'
import { fetchQuoteWorkspace } from '#/server/arsFunctions'

export const Route = createFileRoute('/wycena/')({
  loader: () => fetchQuoteWorkspace({ data: { id: 'OF-2026-001' } }),
  component: () => <WycenaWorkspace data={Route.useLoaderData()} />,
})
