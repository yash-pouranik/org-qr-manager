import { useNavigate } from '@tanstack/react-router'
import { QrCode, ClipboardCheck, ArrowRight, Building2, Users, Sparkles, FileSpreadsheet } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { SystemHealthBadge } from '@/components/system-health-badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useAuthUser } from '@/context/auth-context'
import { useToolScope } from '@/stores/tool-scope'

export function ToolsHubPage() {
  const navigate = useNavigate()
  const { user, canManageDepartments, canManageUsers, canCreateQr } = useAuthUser()
  const { setActiveTool } = useToolScope()

  const openQrTool = (path: '/qr' | '/qr-codes/create' = '/qr') => {
    setActiveTool('qr')
    navigate({ to: path })
  }

  const openAssessmentTool = (path: '/assessments' | '/assessments/create' = '/assessments') => {
    setActiveTool('assessment')
    navigate({ to: path })
  }

  const openFormTool = (path: '/forms' | '/forms/create' = '/forms') => {
    setActiveTool('form')
    navigate({ to: path })
  }

  return (
    <>
      <Header fixed>
        <div className='flex items-center gap-2 px-2 text-sm font-medium text-muted-foreground'>
          <span>Organization</span>
          <span>/</span>
          <span className='font-semibold text-foreground'>Tools Hub</span>
        </div>
        <div className='ms-auto flex items-center space-x-2'>
          <SystemHealthBadge />
          <Search />
          <ThemeSwitch />
          <ProfileDropdown />
        </div>
      </Header>

      <Main className='max-w-5xl space-y-8 py-8'>
        <div className='space-y-1.5'>
          <div className='inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary'>
            <Sparkles className='size-3.5 text-amber-500' />
            <span>Enterprise Tools Portal</span>
          </div>
          <h1 className='text-2xl sm:text-3xl font-bold tracking-tight text-foreground'>
            Welcome{user?.full_name ? `, ${user.full_name}` : ''}
          </h1>
          <p className='text-sm text-muted-foreground'>
            Select a tool workspace below to manage QR codes or create and monitor assessments.
          </p>
        </div>

        {/* Primary Tool Launchers */}
        <div className='grid gap-6 md:grid-cols-3'>
          {/* Tool 1: QR Management */}
          <Card
            onClick={() => openQrTool('/qr')}
            className='group cursor-pointer border-border/70 transition-all hover:border-primary/60 hover:shadow-md'
          >
            <CardHeader className='space-y-3'>
              <div className='flex items-center justify-between'>
                <div className='flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors'>
                  <QrCode className='size-6' />
                </div>
                <ArrowRight className='size-5 text-muted-foreground group-hover:translate-x-1 group-hover:text-primary transition-all' />
              </div>
              <div>
                <CardTitle className='text-xl'>Create QR &amp; Manage Links</CardTitle>
                <CardDescription className='mt-1.5 text-xs leading-relaxed'>
                  Generate Static &amp; Dynamic QR codes, manage 302 redirects, Smart Donation Portals, and track live scan analytics.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className='flex flex-wrap gap-2 pt-0'>
              {canCreateQr && (
                <Button
                  size='sm'
                  onClick={(e) => {
                    e.stopPropagation()
                    openQrTool('/qr-codes/create')
                  }}
                  className='gap-1.5 text-xs'
                >
                  Create QR
                </Button>
              )}
              <Button
                size='sm'
                variant='outline'
                onClick={(e) => {
                  e.stopPropagation()
                  openQrTool('/qr')
                }}
                className='text-xs'
              >
                Open QR Workspace
              </Button>
            </CardContent>
          </Card>

          {/* Tool 2: Assessment Portal */}
          <Card
            onClick={() => openAssessmentTool('/assessments')}
            className='group cursor-pointer border-border/70 transition-all hover:border-amber-500/60 hover:shadow-md'
          >
            <CardHeader className='space-y-3'>
              <div className='flex items-center justify-between'>
                <div className='flex size-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 group-hover:bg-amber-500 group-hover:text-white transition-colors'>
                  <ClipboardCheck className='size-6' />
                </div>
                <ArrowRight className='size-5 text-muted-foreground group-hover:translate-x-1 group-hover:text-amber-500 transition-all' />
              </div>
              <div>
                <CardTitle className='text-xl'>Create Assessment &amp; Tests</CardTitle>
                <CardDescription className='mt-1.5 text-xs leading-relaxed'>
                  Build per-question timed quizzes &amp; tests, import 800+ participants via CSV, track live attempts, and export results.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className='flex flex-wrap gap-2 pt-0'>
              {canCreateQr && (
                <Button
                  size='sm'
                  onClick={(e) => {
                    e.stopPropagation()
                    openAssessmentTool('/assessments/create')
                  }}
                  className='gap-1.5 text-xs bg-amber-600 hover:bg-amber-700 text-white'
                >
                  Create Assessment
                </Button>
              )}
              <Button
                size='sm'
                variant='outline'
                onClick={(e) => {
                  e.stopPropagation()
                  openAssessmentTool('/assessments')
                }}
                className='text-xs'
              >
                Open Assessment Workspace
              </Button>
            </CardContent>
          </Card>

          {/* Tool 3: Custom Form Builder */}
          <Card
            onClick={() => openFormTool('/forms')}
            className='group cursor-pointer border-border/70 transition-all hover:border-emerald-600/60 hover:shadow-md'
          >
            <CardHeader className='space-y-3'>
              <div className='flex items-center justify-between'>
                <div className='flex size-12 items-center justify-center rounded-xl bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 group-hover:bg-emerald-700 group-hover:text-white transition-colors'>
                  <FileSpreadsheet className='size-6' />
                </div>
                <ArrowRight className='size-5 text-muted-foreground group-hover:translate-x-1 group-hover:text-emerald-600 transition-all' />
              </div>
              <div>
                <CardTitle className='text-xl'>Custom Form Builder</CardTitle>
                <CardDescription className='mt-1.5 text-xs leading-relaxed'>
                  Create bilingual EN/HI registration &amp; feedback forms with AI, generate QR codes, and export responses.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className='flex flex-wrap gap-2 pt-0'>
              {canCreateQr && (
                <Button
                  size='sm'
                  onClick={(e) => {
                    e.stopPropagation()
                    openFormTool('/forms/create')
                  }}
                  className='gap-1.5 text-xs bg-emerald-700 hover:bg-emerald-800 text-white'
                >
                  Create Form
                </Button>
              )}
              <Button
                size='sm'
                variant='outline'
                onClick={(e) => {
                  e.stopPropagation()
                  openFormTool('/forms')
                }}
                className='text-xs'
              >
                Open Forms
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Shared Organization Quick Links */}
        {(canManageDepartments || canManageUsers) && (
          <div className='space-y-3 pt-2'>
            <h2 className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
              Shared Governance
            </h2>
            <div className='flex flex-wrap gap-3'>
              {canManageDepartments && (
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => navigate({ to: '/departments' })}
                  className='gap-2 text-xs'
                >
                  <Building2 className='size-4 text-primary' />
                  Department Governance
                </Button>
              )}
              {canManageUsers && (
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => navigate({ to: '/users' })}
                  className='gap-2 text-xs'
                >
                  <Users className='size-4 text-primary' />
                  User Management
                </Button>
              )}
            </div>
          </div>
        )}
      </Main>
    </>
  )
}
