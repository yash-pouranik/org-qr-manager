import { useEffect } from 'react'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { LayoutGrid, QrCode, ClipboardCheck } from 'lucide-react'
import { useLayout } from '@/context/layout-provider'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from '@/components/ui/sidebar'
import {
  hubNavGroups,
  qrNavGroups,
  assessmentNavGroups,
  formNavGroups,
  sharedNavGroups,
} from './data/sidebar-data'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'
import { TeamSwitcher } from './team-switcher'
import { useAppAuth } from '@/context/auth-context'
import { useToolScope, type ActiveTool } from '@/stores/tool-scope'
import { cn } from '@/lib/utils'

export function AppSidebar() {
  const { collapsible, variant } = useLayout()
  const { user, canManageDepartments, canManageUsers, isMember } = useAppAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { activeTool, setActiveTool } = useToolScope()

  // Sync activeTool automatically from current route
  useEffect(() => {
    if (pathname === '/') {
      setActiveTool('hub')
    } else if (pathname.startsWith('/assessments')) {
      setActiveTool('assessment')
    } else if (pathname.startsWith('/forms')) {
      setActiveTool('form')
    } else if (
      pathname.startsWith('/qr') ||
      pathname.startsWith('/analytics')
    ) {
      setActiveTool('qr')
    }
  }, [pathname, setActiveTool])

  const resolvedTool: ActiveTool =
    pathname === '/'
      ? 'hub'
      : pathname.startsWith('/assessments')
        ? 'assessment'
        : pathname.startsWith('/forms')
          ? 'form'
          : pathname.startsWith('/qr') || pathname.startsWith('/analytics')
            ? 'qr'
            : activeTool

  const toolGroups =
    resolvedTool === 'hub'
      ? hubNavGroups
      : resolvedTool === 'assessment'
        ? assessmentNavGroups
        : resolvedTool === 'form'
          ? formNavGroups
          : qrNavGroups

  const combinedGroups = [...toolGroups, ...sharedNavGroups]

  // Dynamically filter navigation groups based on strict RBAC permissions
  const filteredNavGroups = combinedGroups
    .map((group) => {
      const filteredItems = group.items.filter((item) => {
        if (item.url === '/departments' && !canManageDepartments) {
          return false
        }
        if (item.url === '/users' && !canManageUsers) {
          return false
        }
        if (
          (item.url === '/qr-codes/create' || item.url === '/assessments/create') &&
          isMember
        ) {
          return false
        }
        return true
      })
      return { ...group, items: filteredItems }
    })
    .filter((group) => group.items.length > 0)

  const currentUserData = {
    name: user?.full_name || 'Organization User',
    email: user?.email || '',
    avatar: user?.avatar_url || '/images/favicon.png',
  }

  const handleSwitchTool = (tool: ActiveTool) => {
    setActiveTool(tool)
    if (tool === 'hub') navigate({ to: '/' })
    else if (tool === 'qr') navigate({ to: '/qr' })
    else navigate({ to: '/assessments' })
  }

  return (
    <Sidebar collapsible={collapsible} variant={variant}>
      <SidebarHeader className='gap-2'>
        <TeamSwitcher />
        {/* Contextual Tool Switcher */}
        <div className='grid grid-cols-3 gap-1 rounded-lg bg-muted/60 p-1 group-data-[collapsible=icon]:hidden'>
          <button
            type='button'
            onClick={() => handleSwitchTool('hub')}
            className={cn(
              'flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer',
              resolvedTool === 'hub'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
            title='All Tools Hub'
          >
            <LayoutGrid className='size-3.5 shrink-0' />
            <span>Hub</span>
          </button>
          <button
            type='button'
            onClick={() => handleSwitchTool('qr')}
            className={cn(
              'flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer',
              resolvedTool === 'qr'
                ? 'bg-background text-primary shadow-xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            )}
            title='QR Management'
          >
            <QrCode className='size-3.5 shrink-0' />
            <span>QR</span>
          </button>
          <button
            type='button'
            onClick={() => handleSwitchTool('assessment')}
            className={cn(
              'flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer',
              resolvedTool === 'assessment'
                ? 'bg-background text-amber-600 dark:text-amber-400 shadow-xs font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            )}
            title='Assessment Portal'
          >
            <ClipboardCheck className='size-3.5 shrink-0' />
            <span>Tests</span>
          </button>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {filteredNavGroups.map((props) => (
          <NavGroup key={props.title} {...props} />
        ))}
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={currentUserData} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
