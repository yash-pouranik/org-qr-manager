import { ChevronsUpDown, ShieldCheck, Building2, Building } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { useAuthUser } from '@/context/auth-context'
import { departmentService } from '@/services/department-service'
import { qrService } from '@/services/qr-service'
import { useDepartmentScope } from '@/stores/department-scope'

export function TeamSwitcher() {
  const { isMobile } = useSidebar()
  const { isSuperAdmin, assignedDepartmentName, role } = useAuthUser()
  const { selectedDepartmentId, setSelectedDepartmentId } = useDepartmentScope()

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentService.getAll(),
    enabled: isSuperAdmin,
  })

  const { data: qrs = [] } = useQuery({
    queryKey: ['qr-codes', 'active'],
    queryFn: () => qrService.getAll({ trash: false }),
    enabled: isSuperAdmin,
  })

  const activeDepartment = departments.find((d) => d.id === selectedDepartmentId)

  const displayName = isSuperAdmin
    ? activeDepartment
      ? activeDepartment.name
      : 'All Departments'
    : assignedDepartmentName || 'Department Workspace'

  const getDeptQrCount = (deptId: string, deptName: string) =>
    qrs.filter((q) => q.departmentId === deptId || q.departmentName === deptName).length

  const displayPlan = isSuperAdmin
    ? activeDepartment
      ? `${getDeptQrCount(activeDepartment.id, activeDepartment.name)} QR Codes`
      : `${qrs.length} Total QR Codes`
    : `${role.toUpperCase().replace('_', ' ')} Scope`

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size='lg'
              className='data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground'
              disabled={!isSuperAdmin}
            >
              <div className='flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm'>
                {isSuperAdmin && !activeDepartment ? (
                  <Building className='size-4' />
                ) : (
                  <Building2 className='size-4' />
                )}
              </div>
              <div className='grid flex-1 text-start text-sm leading-tight'>
                <span className='truncate font-semibold text-foreground'>
                  {displayName}
                </span>
                <span className='truncate text-xs text-muted-foreground'>{displayPlan}</span>
              </div>
              {isSuperAdmin ? (
                <ChevronsUpDown className='ms-auto text-muted-foreground' />
              ) : (
                <ShieldCheck className='ms-auto size-4 text-emerald-600' />
              )}
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          {isSuperAdmin && (
            <DropdownMenuContent
              className='w-(--radix-dropdown-menu-trigger-width) min-w-60 rounded-lg'
              align='start'
              side={isMobile ? 'bottom' : 'right'}
              sideOffset={4}
            >
              <DropdownMenuLabel className='text-xs text-muted-foreground'>
                Select Department Scope
              </DropdownMenuLabel>
              <DropdownMenuItem
                onClick={() => setSelectedDepartmentId('all')}
                className='gap-2 p-2 cursor-pointer'
              >
                <div className='flex size-6 items-center justify-center rounded-sm border border-border bg-background'>
                  <Building className='size-3.5 shrink-0 text-primary' />
                </div>
                <div className='flex flex-1 items-center justify-between'>
                  <span className='text-sm font-medium'>All Departments</span>
                  <span className='text-[11px] text-muted-foreground'>{qrs.length} QRs</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {departments.map((dept) => (
                <DropdownMenuItem
                  key={dept.id}
                  onClick={() => setSelectedDepartmentId(dept.id)}
                  className='gap-2 p-2 cursor-pointer'
                >
                  <div className='flex size-6 items-center justify-center rounded-sm border border-border bg-background'>
                    <Building2 className='size-3.5 shrink-0 text-primary' />
                  </div>
                  <div className='flex flex-1 items-center justify-between gap-2'>
                    <span className='text-sm font-medium truncate'>{dept.name}</span>
                    <span className='text-[11px] text-muted-foreground shrink-0'>
                      {getDeptQrCount(dept.id, dept.name)} QRs
                    </span>
                  </div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          )}
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
