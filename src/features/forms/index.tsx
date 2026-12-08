import { useState, useMemo } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  FileSpreadsheet,
  Plus,
  Search as SearchIcon,
  Copy,
  ExternalLink,
  Trash2,
  Settings2,
  BarChart3,
  CheckCircle2,
  Pause,
  Play,
} from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuthUser } from '@/context/auth-context'
import { departmentService } from '@/services/department-service'
import { FormItem, formService } from '@/services/form-service'

export function FormsDirectoryPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { isSuperAdmin, assignedDepartmentId, isMember } = useAuthUser()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [deptFilter, setDeptFilter] = useState('all')

  const { data: forms = [], isLoading } = useQuery({
    queryKey: ['forms'],
    queryFn: () => formService.getAll(),
  })

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentService.getAll(),
  })

  const filtered = useMemo(() => {
    return forms.filter((f) => {
      if (!isSuperAdmin && assignedDepartmentId && f.department_id !== assignedDepartmentId) {
        return false
      }
      if (deptFilter !== 'all' && f.department_id !== deptFilter) return false
      if (statusFilter !== 'all' && f.status !== statusFilter) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        return (
          f.title.toLowerCase().includes(q) ||
          f.slug.toLowerCase().includes(q) ||
          (f.department_name || '').toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [forms, isSuperAdmin, assignedDepartmentId, deptFilter, statusFilter, search])

  const stats = useMemo(() => {
    const total = filtered.length
    const published = filtered.filter((f) => f.status === 'published').length
    const totalResponses = filtered.reduce((acc, f) => acc + Number(f.total_submissions || 0), 0)
    return { total, published, totalResponses }
  }, [filtered])

  const copyPublicLink = (slug: string) => {
    const url = `${window.location.origin}/f/${slug}`
    navigator.clipboard.writeText(url)
    toast.success(`Copied form link: /f/${slug}`)
  }

  const handleToggleStatus = async (form: FormItem) => {
    const nextStatus = form.status === 'published' ? 'paused' : 'published'
    try {
      await formService.update(form.id, { status: nextStatus })
      toast.success(nextStatus === 'published' ? 'Form published live!' : 'Form paused.')
      queryClient.invalidateQueries({ queryKey: ['forms'] })
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update status')
    }
  }

  const handleDelete = async (form: FormItem) => {
    if (!confirm(`Delete form "${form.title}"?`)) return
    try {
      await formService.remove(form.id)
      toast.success('Form deleted.')
      queryClient.invalidateQueries({ queryKey: ['forms'] })
    } catch (err: any) {
      toast.error(err?.message || 'Delete failed')
    }
  }

  return (
    <>
      <Header fixed>
        <div className='flex items-center gap-2 px-2 text-sm font-medium text-muted-foreground'>
          <span>Organization</span>
          <span>/</span>
          <span className='font-semibold text-foreground'>Form Builder</span>
        </div>
        <div className='ms-auto flex items-center space-x-2'>
          <Search />
          <ThemeSwitch />
          <ProfileDropdown />
        </div>
      </Header>

      <Main className='space-y-6'>
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <div>
            <h1 className='text-2xl font-bold tracking-tight'>Custom Forms &amp; Surveys</h1>
            <p className='text-sm text-muted-foreground'>
              Build bilingual forms with AI, share public links or QR codes, and export responses.
            </p>
          </div>
          {!isMember && (
            <Button onClick={() => navigate({ to: '/forms/create' })} className='gap-1.5'>
              <Plus className='size-4' /> Create Form
            </Button>
          )}
        </div>

        {/* KPI Cards */}
        <div className='grid gap-4 sm:grid-cols-3'>
          <Card className='border-border/60'>
            <CardHeader className='pb-2'>
              <CardDescription className='text-xs flex items-center gap-1.5'>
                <FileSpreadsheet className='size-3.5 text-primary' /> Total Forms
              </CardDescription>
              <CardTitle className='text-2xl font-bold'>{stats.total}</CardTitle>
            </CardHeader>
          </Card>
          <Card className='border-border/60'>
            <CardHeader className='pb-2'>
              <CardDescription className='text-xs flex items-center gap-1.5'>
                <CheckCircle2 className='size-3.5 text-emerald-600' /> Live Published
              </CardDescription>
              <CardTitle className='text-2xl font-bold'>{stats.published}</CardTitle>
            </CardHeader>
          </Card>
          <Card className='border-border/60'>
            <CardHeader className='pb-2'>
              <CardDescription className='text-xs flex items-center gap-1.5'>
                <BarChart3 className='size-3.5 text-amber-600' /> Total Responses
              </CardDescription>
              <CardTitle className='text-2xl font-bold'>{stats.totalResponses}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        {/* Filters */}
        <div className='flex flex-wrap items-center gap-3'>
          <div className='relative flex-1 min-w-[220px] max-w-sm'>
            <SearchIcon className='absolute left-2.5 top-2.5 size-4 text-muted-foreground' />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder='Search forms by title or slug...'
              className='pl-9 h-9 text-xs'
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className='w-[150px] h-9 text-xs'>
              <SelectValue placeholder='Status' />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>All Statuses</SelectItem>
              <SelectItem value='draft'>Draft</SelectItem>
              <SelectItem value='published'>Published</SelectItem>
              <SelectItem value='paused'>Paused</SelectItem>
              <SelectItem value='closed'>Closed</SelectItem>
            </SelectContent>
          </Select>

          {isSuperAdmin && (
            <Select value={deptFilter} onValueChange={setDeptFilter}>
              <SelectTrigger className='w-[180px] h-9 text-xs'>
                <SelectValue placeholder='Department' />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='all'>All Departments</SelectItem>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {/* Forms List */}
        {isLoading ? (
          <Card className='p-8 text-center text-xs text-muted-foreground'>Loading forms...</Card>
        ) : filtered.length === 0 ? (
          <Card className='border-dashed py-12 text-center'>
            <CardContent className='space-y-3'>
              <FileSpreadsheet className='mx-auto size-10 text-muted-foreground/60' />
              <div className='text-sm font-medium'>No forms found</div>
              <p className='text-xs text-muted-foreground'>
                Create your first custom form or adjust your filters.
              </p>
              {!isMember && (
                <Button size='sm' onClick={() => navigate({ to: '/forms/create' })} className='gap-1.5'>
                  <Plus className='size-4' /> Create First Form
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className='grid gap-4 md:grid-cols-2 lg:grid-cols-3'>
            {filtered.map((form) => (
              <Card key={form.id} className='border-border/60 flex flex-col justify-between'>
                <CardHeader className='pb-3'>
                  <div className='flex items-start justify-between gap-2'>
                    <div className='space-y-1 min-w-0'>
                      <CardTitle className='text-base truncate'>{form.title}</CardTitle>
                      <CardDescription className='text-xs font-mono truncate'>
                        /f/{form.slug}
                      </CardDescription>
                    </div>
                    <Badge
                      variant={
                        form.status === 'published'
                          ? 'default'
                          : form.status === 'paused'
                            ? 'secondary'
                            : 'outline'
                      }
                      className='text-[10px] uppercase shrink-0'
                    >
                      {form.status}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className='space-y-4 pt-0'>
                  <div className='flex items-center justify-between text-xs text-muted-foreground border-y py-2'>
                    <span>{form.fields?.length || 0} fields</span>
                    <span>{form.total_submissions || 0} responses</span>
                    <span className='truncate max-w-[110px]'>{form.department_name}</span>
                  </div>

                  <div className='flex flex-wrap items-center gap-1.5'>
                    <Button asChild size='sm' variant='default' className='h-8 gap-1 text-xs flex-1'>
                      <Link to='/forms/$id/manage' params={{ id: form.id }}>
                        <Settings2 className='size-3.5' /> Manage
                      </Link>
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      variant='outline'
                      onClick={() => copyPublicLink(form.slug)}
                      className='h-8 px-2.5'
                      title='Copy Public Link'
                    >
                      <Copy className='size-3.5' />
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      variant='outline'
                      onClick={() => window.open(`/f/${form.slug}`, '_blank')}
                      className='h-8 px-2.5'
                      title='Open Public Form'
                    >
                      <ExternalLink className='size-3.5' />
                    </Button>
                    {!isMember && (
                      <>
                        <Button
                          type='button'
                          size='sm'
                          variant='outline'
                          onClick={() => handleToggleStatus(form)}
                          className='h-8 px-2.5'
                          title={form.status === 'published' ? 'Pause Form' : 'Publish Form'}
                        >
                          {form.status === 'published' ? (
                            <Pause className='size-3.5 text-amber-600' />
                          ) : (
                            <Play className='size-3.5 text-emerald-600' />
                          )}
                        </Button>
                        <Button
                          type='button'
                          size='sm'
                          variant='ghost'
                          onClick={() => handleDelete(form)}
                          className='h-8 px-2.5 text-destructive hover:text-destructive'
                          title='Delete Form'
                        >
                          <Trash2 className='size-3.5' />
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </Main>
    </>
  )
}
