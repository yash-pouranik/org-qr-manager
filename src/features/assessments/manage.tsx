import { useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Copy, Check, ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { assessmentService } from '@/services/assessment-service'
import { QuestionsBuilderTab } from './components/questions-builder-tab'
import { ParticipantsOpsTab } from './components/participants-ops-tab'
import { ResultsLeaderboardTab } from './components/results-leaderboard-tab'

export function ManageAssessmentPage() {
  const { id } = useParams({ strict: false }) as { id: string }
  const queryClient = useQueryClient()
  const [copied, setCopied] = useState(false)

  const { data: assessment, isLoading: loadingAsmt } = useQuery({
    queryKey: ['assessment', id],
    queryFn: () => assessmentService.getById(id),
  })

  const { data: questions = [] } = useQuery({
    queryKey: ['assessment-questions', id],
    queryFn: () => assessmentService.getQuestions(id),
  })

  const { data: participants = [] } = useQuery({
    queryKey: ['assessment-participants', id],
    queryFn: () => assessmentService.getParticipants(id),
  })

  const { data: submissions = [] } = useQuery({
    queryKey: ['assessment-submissions', id],
    queryFn: () => assessmentService.getSubmissions(id),
  })

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['assessment', id] })
    queryClient.invalidateQueries({ queryKey: ['assessment-questions', id] })
    queryClient.invalidateQueries({ queryKey: ['assessment-participants', id] })
    queryClient.invalidateQueries({ queryKey: ['assessment-submissions', id] })
  }

  const handleStatusChange = async (next: 'published' | 'paused' | 'closed') => {
    if (!assessment) return
    try {
      await assessmentService.update(assessment.id, { status: next })
      toast.success(`Assessment ${next}!`)
      refreshAll()
    } catch (err: any) {
      toast.error(err.message || 'Status update failed')
    }
  }

  if (loadingAsmt || !assessment) {
    return (
      <Main className='space-y-4'>
        <Skeleton className='h-12 w-64' />
        <Skeleton className='h-96 w-full' />
      </Main>
    )
  }

  const origin =
    typeof window !== 'undefined' && window.location.hostname !== 'localhost'
      ? 'https://tools.gitaforlife.net'
      : typeof window !== 'undefined'
        ? window.location.origin
        : 'https://tools.gitaforlife.net'
  const publicUrl = `${origin}/a/${assessment.slug}`

  return (
    <>
      <Header fixed>
        <div className='flex items-center gap-2 px-2 text-sm font-medium text-muted-foreground'>
          <Link to='/assessments' className='hover:text-foreground'>
            Assessments
          </Link>
          <span>/</span>
          <span className='font-semibold text-foreground truncate max-w-[200px]'>
            {assessment.title}
          </span>
        </div>
        <div className='ms-auto flex items-center space-x-2'>
          <ThemeSwitch />
          <ProfileDropdown />
        </div>
      </Header>

      <Main className='space-y-6'>
        <div className='flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'>
          <div>
            <Button asChild variant='ghost' size='sm' className='-ms-2 mb-1 h-7 px-2'>
              <Link to='/assessments'>
                <ArrowLeft className='me-1 size-3.5' /> Back
              </Link>
            </Button>
            <div className='flex flex-wrap items-center gap-2'>
              <h1 className='text-2xl font-bold tracking-tight'>{assessment.title}</h1>
              <Badge
                variant={assessment.status === 'published' ? 'default' : 'secondary'}
                className='uppercase text-[10px]'
              >
                {assessment.status}
              </Badge>
            </div>
            <div className='mt-1 flex items-center gap-2 text-xs font-mono text-primary'>
              <span>{publicUrl}</span>
              <button
                type='button'
                onClick={() => {
                  navigator.clipboard.writeText(publicUrl)
                  setCopied(true)
                  toast.success('Common link copied!')
                  setTimeout(() => setCopied(false), 2000)
                }}
                className='cursor-pointer'
              >
                {copied ? <Check className='size-3.5 text-emerald-600' /> : <Copy className='size-3.5' />}
              </button>
              <a href={publicUrl} target='_blank' rel='noreferrer'>
                <ExternalLink className='size-3.5' />
              </a>
            </div>
          </div>

          <div className='flex items-center gap-2'>
            {assessment.status === 'published' ? (
              <Button
                onClick={() => handleStatusChange('paused')}
                variant='secondary'
                size='sm'
              >
                Pause
              </Button>
            ) : (
              <Button
                onClick={() => handleStatusChange('published')}
                variant='default'
                size='sm'
              >
                {assessment.status === 'paused' ? 'Resume' : 'Publish'}
              </Button>
            )}
            {assessment.status !== 'closed' && (
              <Button
                onClick={() => handleStatusChange('closed')}
                variant='destructive'
                size='sm'
              >
                Close
              </Button>
            )}
          </div>
        </div>

        <Tabs defaultValue='questions' className='w-full'>
          <TabsList className='grid w-full max-w-lg grid-cols-3'>
            <TabsTrigger value='questions' className='text-xs'>
              1. Questions ({questions.length})
            </TabsTrigger>
            <TabsTrigger value='participants' className='text-xs'>
              2. Participants ({participants.length})
            </TabsTrigger>
            <TabsTrigger value='results' className='text-xs'>
              3. Results ({submissions.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value='questions' className='pt-4'>
            <QuestionsBuilderTab
              assessment={assessment}
              initialQuestions={questions}
              onSaved={refreshAll}
            />
          </TabsContent>

          <TabsContent value='participants' className='pt-4'>
            <ParticipantsOpsTab
              assessment={assessment}
              participants={participants}
              onRefresh={refreshAll}
            />
          </TabsContent>

          <TabsContent value='results' className='pt-4'>
            <ResultsLeaderboardTab
              assessmentId={assessment.id}
              assessment={assessment}
              submissions={submissions}
              questions={questions}
              onRefresh={refreshAll}
            />
          </TabsContent>
        </Tabs>
      </Main>
    </>
  )
}
