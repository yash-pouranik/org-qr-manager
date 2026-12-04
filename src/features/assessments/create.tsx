import { useState, useEffect } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ClipboardCheck, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { assessmentService } from '@/services/assessment-service'
import { departmentService } from '@/services/department-service'
import { useAuthUser } from '@/context/auth-context'

function toLocalDatetimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function CreateAssessmentPage() {
  const navigate = useNavigate()
  const { user, isSuperAdmin, assignedDepartmentId } = useAuthUser()

  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [slugEdited, setSlugEdited] = useState(false)
  const [description, setDescription] = useState('')
  const [departmentId, setDepartmentId] = useState(assignedDepartmentId || '')
  const [startAt, setStartAt] = useState(() => toLocalDatetimeInput(new Date()))
  const [endAt, setEndAt] = useState(() =>
    toLocalDatetimeInput(new Date(Date.now() + 7 * 86400 * 1000))
  )
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentService.getAll(),
  })

  useEffect(() => {
    if (departments.length > 0) {
      if (!isSuperAdmin && assignedDepartmentId) {
        setDepartmentId(assignedDepartmentId)
      } else if (!departmentId) {
        setDepartmentId(departments[0].id)
      }
    }
  }, [departments, isSuperAdmin, assignedDepartmentId, departmentId])

  const handleTitleChange = (val: string) => {
    setTitle(val)
    if (!slugEdited) {
      setSlug(
        val
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
      )
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !slug.trim() || !departmentId) {
      toast.error('Please fill in Title, Slug, and Department.')
      return
    }
    if (new Date(endAt) <= new Date(startAt)) {
      toast.error('End time must be after Start time.')
      return
    }

    const dept = departments.find((d) => d.id === departmentId)

    try {
      setIsSaving(true)
      const created = await assessmentService.create({
        title: title.trim(),
        description: description.trim(),
        slug: slug.trim().toLowerCase(),
        departmentId,
        departmentName: dept?.name || 'General',
        createdBy: user?._id || user?.auth_id || user?.email || 'admin',
        settings: {
          start_at: new Date(startAt).toISOString(),
          end_at: new Date(endAt).toISOString(),
          shuffle_questions: shuffleQuestions,
        },
      })
      toast.success('Assessment created! Now add questions & import participants.')
      navigate({ to: '/assessments/$id/manage', params: { id: created.id } })
    } catch (err: any) {
      toast.error(err.message || 'Failed to create assessment')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <>
      <Header fixed>
        <div className='flex items-center gap-2 px-2 text-sm font-medium text-muted-foreground'>
          <Link to='/assessments' className='hover:text-foreground'>
            Assessments
          </Link>
          <span>/</span>
          <span className='font-semibold text-foreground'>Create</span>
        </div>
        <div className='ms-auto flex items-center space-x-2'>
          <ThemeSwitch />
          <ProfileDropdown />
        </div>
      </Header>

      <Main className='max-w-3xl space-y-6'>
        <div>
          <Button asChild variant='ghost' size='sm' className='-ms-2 mb-2 h-7 px-2'>
            <Link to='/assessments'>
              <ArrowLeft className='me-1 size-3.5' /> Back to Assessments
            </Link>
          </Button>
          <h1 className='text-2xl font-bold tracking-tight flex items-center gap-2'>
            <ClipboardCheck className='size-6 text-primary' />
            Create New Assessment
          </h1>
          <p className='text-sm text-muted-foreground'>
            Configure the assessment window, common URL slug, and department ownership.
          </p>
        </div>

        <Card className='border-border/60 shadow-sm'>
          <CardHeader>
            <CardTitle className='text-base'>Assessment Details & Schedule Window</CardTitle>
            <CardDescription className='text-xs'>
              The Start and End window is enforced strictly by the server clock. End time marks the last allowed start time.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className='space-y-5'>
              <div className='space-y-1.5'>
                <Label htmlFor='asmt-title'>Assessment Title *</Label>
                <Input
                  id='asmt-title'
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder='e.g. Annual Knowledge Assessment 2026'
                  required
                />
              </div>

              <div className='grid gap-4 sm:grid-cols-2'>
                <div className='space-y-1.5'>
                  <Label htmlFor='asmt-slug'>Common Public Slug *</Label>
                  <div className='flex items-center rounded-md border border-input bg-background px-3 text-xs'>
                    <span className='text-muted-foreground font-mono select-none'>/a/</span>
                    <input
                      id='asmt-slug'
                      value={slug}
                      onChange={(e) => {
                        setSlugEdited(true)
                        setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, ''))
                      }}
                      placeholder='dec-10-quiz'
                      className='ms-1 flex-1 py-2 bg-transparent font-mono outline-none'
                      required
                    />
                  </div>
                </div>

                <div className='space-y-1.5'>
                  <Label>Assigned Department *</Label>
                  <Select
                    value={departmentId}
                    onValueChange={setDepartmentId}
                    disabled={!isSuperAdmin}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder='Select department' />
                    </SelectTrigger>
                    <SelectContent>
                      {departments.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='asmt-desc'>Instructions / Description</Label>
                <Textarea
                  id='asmt-desc'
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder='Instructions shown to participants before starting...'
                  rows={3}
                />
              </div>

              <div className='grid gap-4 sm:grid-cols-2'>
                <div className='space-y-1.5'>
                  <Label htmlFor='asmt-start'>Start Date & Time (Server Enforced)</Label>
                  <Input
                    id='asmt-start'
                    type='datetime-local'
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                    required
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='asmt-end'>Last Allowed Start Time (end_at)</Label>
                  <Input
                    id='asmt-end'
                    type='datetime-local'
                    value={endAt}
                    onChange={(e) => setEndAt(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className='flex items-center justify-between rounded-lg border border-border/60 bg-muted/20 p-3'>
                <div>
                  <Label htmlFor='shuffle-toggle' className='text-sm font-medium cursor-pointer'>
                    Shuffle Question Order
                  </Label>
                  <p className='text-xs text-muted-foreground'>
                    Randomizes question sequence per participant while preserving order on resume.
                  </p>
                </div>
                <Switch
                  id='shuffle-toggle'
                  checked={shuffleQuestions}
                  onCheckedChange={setShuffleQuestions}
                />
              </div>

              <div className='flex justify-end gap-2 pt-2'>
                <Button asChild variant='outline'>
                  <Link to='/assessments'>Cancel</Link>
                </Button>
                <Button type='submit' disabled={isSaving} className='gap-1.5'>
                  <Save className='size-4' />
                  {isSaving ? 'Creating...' : 'Create & Add Questions'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </Main>
    </>
  )
}
