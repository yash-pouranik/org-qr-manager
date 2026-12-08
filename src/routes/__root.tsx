import { useEffect } from 'react'
import { type QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet, useRouterState } from '@tanstack/react-router'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import { Toaster } from '@/components/ui/sonner'
import { NavigationProgress } from '@/components/navigation-progress'
import { GeneralError } from '@/features/errors/general-error'
import { NotFoundError } from '@/features/errors/not-found-error'

const APP_SUFFIX = 'Enterprise Portal'

function resolvePageTitle(pathname: string): string {
  if (pathname === '/' || pathname === '') return `Dashboard | ${APP_SUFFIX}`
  if (pathname.startsWith('/assessments/create')) return `Create Assessment | ${APP_SUFFIX}`
  if (pathname.startsWith('/assessments/questions')) return `Question Bank | ${APP_SUFFIX}`
  if (pathname.startsWith('/assessments/participants')) return `Participants | ${APP_SUFFIX}`
  if (pathname.startsWith('/assessments/results')) return `Assessment Results | ${APP_SUFFIX}`
  if (pathname.includes('/assessments/') && pathname.endsWith('/manage')) return `Manage Assessment | ${APP_SUFFIX}`
  if (pathname.startsWith('/assessments')) return `Assessments | ${APP_SUFFIX}`
  if (pathname.startsWith('/a/')) return `Online Assessment | ${APP_SUFFIX}`
  if (pathname.startsWith('/forms/create')) return `Create Form | ${APP_SUFFIX}`
  if (pathname.includes('/forms/') && pathname.endsWith('/manage')) return `Manage Form | ${APP_SUFFIX}`
  if (pathname.startsWith('/forms')) return `Form Builder | ${APP_SUFFIX}`
  if (pathname.startsWith('/f/')) return `Form | ${APP_SUFFIX}`
  if (pathname.startsWith('/qr-codes/create') || pathname.startsWith('/qr/')) return `Create QR Code | ${APP_SUFFIX}`
  if (pathname.startsWith('/qr-codes')) return `QR Codes | ${APP_SUFFIX}`
  if (pathname.startsWith('/pay/')) return `Smart Donation Portal | ${APP_SUFFIX}`
  if (pathname.startsWith('/analytics')) return `Scan Analytics | ${APP_SUFFIX}`
  if (pathname.startsWith('/departments')) return `Departments | ${APP_SUFFIX}`
  if (pathname.startsWith('/users')) return `Users & Roles | ${APP_SUFFIX}`
  if (pathname.startsWith('/settings')) return `Settings | ${APP_SUFFIX}`
  if (pathname.startsWith('/help')) return `Help Center | ${APP_SUFFIX}`
  if (pathname.startsWith('/sign-in')) return `Sign In | ${APP_SUFFIX}`
  if (pathname.startsWith('/forgot-password')) return `Forgot Password | ${APP_SUFFIX}`
  return `Organization QR & Assessment Portal`
}

function RouteTitleSync() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  useEffect(() => {
    document.title = resolvePageTitle(pathname)
  }, [pathname])
  return null
}

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
  component: () => {
    return (
      <>
        <RouteTitleSync />
        <NavigationProgress />
        <Outlet />
        <Toaster duration={5000} />
        {import.meta.env.MODE === 'development' && (
          <>
            <ReactQueryDevtools buttonPosition='bottom-left' />
            <TanStackRouterDevtools position='bottom-right' />
          </>
        )}
      </>
    )
  },
  notFoundComponent: NotFoundError,
  errorComponent: GeneralError,
})
