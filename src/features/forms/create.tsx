import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CheckCircle2, AlertCircle, Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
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
import { formService } from '@/services/form-service'

function toSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64)
}

export function CreateFormPage() {
  const navigate = useNavigate()
  const { isSuperAdmin, assignedDepartmentId, assignedDepartmentName } = useAuthUser()

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentService.getAll(),
  })

  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [slugEdited, setSlugEdited] = useState(false)
  const [description, setDescription] = useState('')
  const [departmentId, setDepartmentId] = useState(assignedDepartmentId || '')
  const [oneResponsePerContact, setOneResponsePerContact] = useState(false)
  const [isQuiz, setIsQuiz] = useState(false)
  const [showScoreToRespondent, setShowScoreToRespondent] = useState(true)
  const [thankYouMessage, setThankYouMessage] = useState(
    'Thank you! Your response has been recorded.'
  )
  const [isCreating, setIsCreating] = useState(false)

  const [slugStatus, setSlugStatus] = useState<{
    checking: boolean
    available?: boolean
    reason?: string
  }>({ checking: false })

  useEffect(() => {
    if (!departmentId && departments.length > 0) {
      setDepartmentId(assignedDepartmentId || departments[0].id)
    }
  }, [departments, departmentId, assignedDepartmentId])

  useEffect(() => {
    if (!slugEdited) {
      setSlug(toSlug(title))
    }
  }, [title, slugEdited])

  useEffect(() => {
    const clean = toSlug(slug)
    if (clean.length < 3) {
      setSlugStatus({
        checking: false,
        available: false,
        reason: clean.length > 0 ? 'Minimum 3 characters required' : undefined,
      })
      return
    }
    let active = true
    setSlugStatus({ checking: true })
    const timer = setTimeout(async () => {
      try {
        const res = await formService.checkSlug(clean)
        if (active) {
          setSlugStatus({
            checking: false,
            available: res.available,
            reason: res.reason,
          })
        }
      } catch {
        if (active) setSlugStatus({ checking: false })
      }
    }, 350)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [slug])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.error('Form title is required.')
      return
    }
    const cleanSlug = toSlug(slug)
    if (cleanSlug.length < 3) {
      toast.error('Please enter a valid slug (at least 3 characters).')
      return
    }
    if (slugStatus.available === false) {
      toast.error(slugStatus.reason || 'This slug is already taken.')
      return
    }

    const deptObj = departments.find((d) => d.id === departmentId)
    try {
      setIsCreating(true)
      const created = await formService.create({
        title: title.trim(),
        description: description.trim(),
        slug: cleanSlug,
        departmentId: departmentId || assignedDepartmentId || 'general',
        departmentName: deptObj?.name || assignedDepartmentName || 'General',
        settings: {
          one_response_per_contact: oneResponsePerContact,
          thank_you_message: thankYouMessage.trim(),
          is_quiz: isQuiz,
          show_score_to_respondent: isQuiz ? showScoreToRespondent : false,
        },
      })
      toast.success('Form created! Now add fields or generate them with AI.')
      navigate({ to: '/forms/$id/manage', params: { id: created.id } })
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create form')
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <>
      <Header fixed>
        <div className='flex items-center gap-2 px-2 text-sm font-medium text-muted-foreground'>
          <span>Form Builder</span>
          <span>/</span>
          <span className='font-semibold text-foreground'>Create Form</span>
        </div>
        <div className='ms-auto flex items-center space-x-2'>
          <ThemeSwitch />
          <ProfileDropdown />
        </div>
      </Header>

      <Main className='max-w-2xl space-y-6'>
        <Button
          variant='ghost'
          size='sm'
          onClick={() => navigate({ to: '/forms' })}
          className='gap-1.5 text-xs'
        >
          <ArrowLeft className='size-3.5' /> Back to Forms
        </Button>

        <Card className='border-border/60'>
          <CardHeader>
            <CardTitle className='flex items-center gap-2'>
              <Sparkles className='size-4 text-primary' /> Create New Custom Form
            </CardTitle>
            <CardDescription className='text-xs'>
              Configure basic details and reserve a unique public link (/f/:slug). You can design fields with AI in the next step.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className='space-y-4 text-xs'>
              <div className='space-y-1.5'>
                <Label htmlFor='form-title'>Form Title *</Label>
                <Input
                  id='form-title'
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder='e.g. Volunteer Registration & Seva Preferences'
                  required
                />
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='form-slug'>Unique Public URL Slug *</Label>
                <div className='flex items-center gap-2'>
                  <span className='text-muted-foreground font-mono text-xs shrink-0'>/f/</span>
                  <Input
                    id='form-slug'
                    value={slug}
                    onChange={(e) => {
                      setSlugEdited(true)
                      setSlug(toSlug(e.target.value))
                    }}
                    placeholder='volunteer-registration'
                    className='font-mono'
                    required
                  />
                </div>
                {slugStatus.checking && (
                  <p className='text-[11px] text-muted-foreground flex items-center gap-1'>
                    <Loader2 className='size-3 animate-spin' /> Checking slug availability...
                  </p>
                )}
                {!slugStatus.checking && slugStatus.available === true && (
                  <p className='text-[11px] text-emerald-600 flex items-center gap-1'>
                    <CheckCircle2 className='size-3' /> Slug `/f/{toSlug(slug)}` is available!
                  </p>
                )}
                {!slugStatus.checking && slugStatus.available === false && slugStatus.reason && (
                  <p className='text-[11px] text-destructive flex items-center gap-1'>
                    <AlertCircle className='size-3' /> {slugStatus.reason}
                  </p>
                )}
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='form-desc'>Description (Optional)</Label>
                <Textarea
                  id='form-desc'
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder='Brief instructions or purpose shown at the top of the form...'
                  rows={3}
                />
              </div>

              {isSuperAdmin && departments.length > 0 && (
                <div className='space-y-1.5'>
                  <Label>Department</Label>
                  <Select value={departmentId} onValueChange={setDepartmentId}>
                    <SelectTrigger className='h-9 text-xs'>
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
              )}

              <div className='flex items-center justify-between rounded-lg border p-3'>
                <div>
                  <div className='font-medium'>Limit 1 Response per Phone / Email</div>
                  <div className='text-[11px] text-muted-foreground'>
                    Prevents duplicate submissions when the form collects a phone or email field.
                  </div>
                </div>
                <Switch
                  checked={oneResponsePerContact}
                  onCheckedChange={setOneResponsePerContact}
                />
              </div>

              <div className='space-y-3 rounded-lg border p-3'>
                <div className='flex items-center justify-between'>
                  <div>
                    <div className='font-medium'>Quiz / Point-Based Scoring</div>
                    <div className='text-[11px] text-muted-foreground'>
                      Assign points directly to choice options (no right/wrong answer key). Selected option points add up automatically.
                    </div>
                  </div>
                  <Switch checked={isQuiz} onCheckedChange={setIsQuiz} />
                </div>

                {isQuiz && (
                  <div className='flex items-center justify-between border-t pt-2.5'>
                    <div>
                      <div className='font-medium'>Show Score After Submission</div>
                      <div className='text-[11px] text-muted-foreground'>
                        Display total points earned to the respondent on the Thank You screen.
                      </div>
                    </div>
                    <Switch
                      checked={showScoreToRespondent}
                      onCheckedChange={setShowScoreToRespondent}
                    />
                  </div>
                )}
              </div>

              <div className='space-y-1.5'>
                <Label htmlFor='form-thanks'>Thank You Message</Label>
                <Input
                  id='form-thanks'
                  value={thankYouMessage}
                  onChange={(e) => setThankYouMessage(e.target.value)}
                />
              </div>

              <div className='flex justify-end gap-2 pt-2'>
                <Button
                  type='button'
                  variant='outline'
                  onClick={() => navigate({ to: '/forms' })}
                >
                  Cancel
                </Button>
                <Button type='submit' disabled={isCreating || slugStatus.available === false}>
                  {isCreating ? 'Creating...' : 'Create & Open Builder'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </Main>
    </>
  )
}
