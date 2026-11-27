import { createFileRoute } from '@tanstack/react-router'
import { WycenaWorkspace } from '#/components/wycena/WycenaWorkspace'
import { fetchQuoteWorkspace } from '#/server/arsFunctions'

export const Route = createFileRoute('/wycena/$id')({
  loader: ({ params }) => fetchQuoteWorkspace({ data: { id: params.id } }),
  component: () => <WycenaWorkspace data={Route.useLoaderData()} />,
})
