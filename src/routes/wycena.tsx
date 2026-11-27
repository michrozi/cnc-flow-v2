import { Outlet, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/wycena')({
  component: () => <Outlet />,
})
