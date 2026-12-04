import { useState, useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ClipboardCheck,
  Plus,
  Copy,
  Check,
  ExternalLink,
  Settings2,
  Trash2,
  Clock,
  Users,
  FileQuestion,
} from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { SystemHealthBadge } from '@/components/system-health-badge'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { assessmentService, AssessmentItem } from '@/services/assessment-service'
import { useAuthUser } from '@/context/auth-context'
import { useDepartmentScope } from '@/stores/department-scope'

export function AssessmentsPage() {
  const queryClient = useQueryClient()
  const { isSuperAdmin, canCreateQr, assignedDepartmentId } = useAuthUser()
  const { selectedDepartmentId: globalScopeDeptId } = useDepartmentScope()
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null)

  const effectiveDeptId = isSuperAdmin
    ? globalScopeDeptId
    : assignedDepartmentId || 'all'

  const { data: assessments = [], isLoading } = useQuery({
    queryKey: ['assessments', effectiveDeptId],
    queryFn: () =>
      assessmentService.getAll({
        departmentId: effectiveDeptId,
      }),
  })

  const getPublicUrl = (slug: string) => {
    const origin =
      typeof window !== 'undefined' && window.location.hostname !== 'localhost'
        ? 'https://tools.gitaforlife.net'
        : typeof window !== 'undefined'
          ? window.location.origin
          : 'https://tools.gitaforlife.net'
    return `${origin}/a/${slug}`
  }

  const handleCopyLink = (slug: string) => {
    navigator.clipboard.writeText(getPublicUrl(slug))
    setCopiedSlug(slug)
    toast.success('Common participant link copied!')
    setTimeout(() => setCopiedSlug(null), 2000)
  }

  const handleStatusChange = async (
    item: AssessmentItem,
    nextStatus: 'published' | 'paused' | 'closed'
  ) => {
    try {
      await assessmentService.update(item.id, { status: nextStatus })
      toast.success(`Assessment marked as ${nextStatus}`)
      queryClient.invalidateQueries({ queryKey: ['assessments'] })
    } catch (err: any) {
      toast.error(err.message || 'Failed to update status')
    }
  }

  const handleDelete = async (item: AssessmentItem) => {
    if (!confirm(`Archive "${item.title}"?`)) return
    try {
      await assessmentService.remove(item.id)
      toast.success('Assessment archived')
      queryClient.invalidateQueries({ queryKey: ['assessments'] })
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete')
    }
  }

  const publishedCount = useMemo(
    () => assessments.filter((a) => a.status === 'published').length,
    [assessments]
  )

  return (
    <>
      <Header fixed>
        <div className='flex items-center gap-2 px-2 text-sm font-medium text-muted-foreground'>
          <span>Organization</span>
          <span>/</span>
          <span className='text-foreground font-semibold'>Assessments</span>
        </div>
        <div className='ms-auto flex items-center space-x-2'>
          <SystemHealthBadge />
          <Search />
          <ThemeSwitch />
          <ProfileDropdown />
        </div>
      </Header>

      <Main className='space-y-6'>
        <div className='flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'>
          <div>
            <h1 className='text-2xl font-bold tracking-tight text-foreground'>
              Assessment Management
            </h1>
            <p className='text-sm text-muted-foreground'>
              Create timed assessments, import participant rosters, and export graded results.
            </p>
          </div>
          {canCreateQr && (
            <Button asChild className='gap-1.5 shadow-sm'>
              <Link to='/assessments/create'>
                <Plus className='size-4' />
                <span>Create Assessment</span>
              </Link>
            </Button>
          )}
        </div>

        {/* Summary Cards */}
        <div className='grid gap-4 sm:grid-cols-3'>
          <Card className='border-border/60'>
            <CardHeader className='pb-2'>
              <CardTitle className='text-xs font-medium text-muted-foreground'>
                Total Assessments
              </CardTitle>
            </CardHeader>
            <CardContent className='text-2xl font-bold'>{assessments.length}</CardContent>
          </Card>
          <Card className='border-border/60'>
            <CardHeader className='pb-2'>
              <CardTitle className='text-xs font-medium text-muted-foreground'>
                Published / Live
              </CardTitle>
            </CardHeader>
            <CardContent className='text-2xl font-bold text-emerald-600'>
              {publishedCount}
            </CardContent>
          </Card>
          <Card className='border-border/60'>
            <CardHeader className='pb-2'>
              <CardTitle className='text-xs font-medium text-muted-foreground'>
                Total Submissions
              </CardTitle>
            </CardHeader>
            <CardContent className='text-2xl font-bold'>
              {assessments.reduce((acc, a) => acc + (a.total_submissions || 0), 0)}
            </CardContent>
          </Card>
        </div>

        {/* List */}
        {isLoading ? (
          <div className='space-y-3'>
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className='h-28 w-full rounded-xl' />
            ))}
          </div>
        ) : assessments.length === 0 ? (
          <Card className='border-dashed py-12 text-center'>
            <CardContent className='space-y-3'>
              <ClipboardCheck className='mx-auto size-10 text-muted-foreground/50' />
              <div className='text-sm font-semibold'>No assessments found</div>
              <p className='text-xs text-muted-foreground'>
                Create your first assessment to configure questions and import participants.
              </p>
              {canCreateQr && (
                <Button asChild size='sm'>
                  <Link to='/assessments/create'>Create Assessment</Link>
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className='space-y-3'>
            {assessments.map((item) => {
              const publicUrl = getPublicUrl(item.slug)
              return (
                <Card key={item.id} className='border-border/60 hover:border-primary/40 transition-colors'>
                  <CardContent className='flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between'>
                    <div className='space-y-1.5 min-w-0'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <Link
                          to='/assessments/$id/manage'
                          params={{ id: item.id }}
                          className='font-semibold text-base text-foreground hover:text-primary truncate'
                        >
                          {item.title}
                        </Link>
                        <Badge
                          variant={
                            item.status === 'published'
                              ? 'default'
                              : item.status === 'closed'
                                ? 'destructive'
                                : 'secondary'
                          }
                          className='text-[10px] uppercase'
                        >
                          {item.status}
                        </Badge>
                        <Badge variant='outline' className='text-[10px]'>
                          {item.department_name || 'General'}
                        </Badge>
                      </div>

                      <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'>
                        <span className='flex items-center gap-1'>
                          <FileQuestion className='size-3.5' />
                          {item.total_questions || 0} Questions ({item.total_points || 0} pts)
                        </span>
                        <span className='flex items-center gap-1'>
                          <Users className='size-3.5' />
                          {item.total_submissions || 0} Submissions
                        </span>
                        <span className='flex items-center gap-1'>
                          <Clock className='size-3.5' />
                          {item.settings?.start_at
                            ? new Date(item.settings.start_at).toLocaleString()
                            : 'Immediate'}{' '}
                          →{' '}
                          {item.settings?.end_at
                            ? new Date(item.settings.end_at).toLocaleString()
                            : 'Open'}
                        </span>
                      </div>

                      <div className='flex items-center gap-2 text-xs font-mono text-primary'>
                        <span className='truncate max-w-xs'>{publicUrl}</span>
                        <button
                          type='button'
                          onClick={() => handleCopyLink(item.slug)}
                          className='p-0.5 hover:text-foreground cursor-pointer'
                          title='Copy Common Participant Link'
                        >
                          {copiedSlug === item.slug ? (
                            <Check className='size-3.5 text-emerald-600' />
                          ) : (
                            <Copy className='size-3.5' />
                          )}
                        </button>
                        <a
                          href={publicUrl}
                          target='_blank'
                          rel='noreferrer'
                          className='p-0.5 hover:text-foreground'
                          title='Open Public Link'
                        >
                          <ExternalLink className='size-3.5' />
                        </a>
                      </div>
                    </div>

                    <div className='flex flex-wrap items-center gap-2 shrink-0'>
                      <Button asChild size='sm' variant='outline' className='gap-1.5 text-xs'>
                        <Link to='/assessments/$id/manage' params={{ id: item.id }}>
                          <Settings2 className='size-3.5' /> Manage
                        </Link>
                      </Button>

                      {canCreateQr && (
                        <>
                          {item.status === 'published' ? (
                            <Button
                              size='sm'
                              variant='secondary'
                              onClick={() => handleStatusChange(item, 'paused')}
                              className='text-xs'
                            >
                              Pause
                            </Button>
                          ) : (
                            <Button
                              size='sm'
                              variant='default'
                              onClick={() => handleStatusChange(item, 'published')}
                              className='text-xs'
                            >
                              {item.status === 'paused' ? 'Resume' : 'Publish'}
                            </Button>
                          )}
                          {item.status !== 'closed' && (
                            <Button
                              size='sm'
                              variant='outline'
                              onClick={() => handleStatusChange(item, 'closed')}
                              className='text-xs'
                            >
                              Close
                            </Button>
                          )}
                        </>
                      )}

                      {canCreateQr && (
                        <Button
                          size='icon'
                          variant='ghost'
                          onClick={() => handleDelete(item)}
                          className='size-8 text-destructive hover:text-destructive'
                          title='Archive Assessment'
                        >
                          <Trash2 className='size-4' />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </Main>
    </>
  )
}
