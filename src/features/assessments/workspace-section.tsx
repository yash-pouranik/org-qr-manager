import { useState, useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardCheck, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { SystemHealthBadge } from '@/components/system-health-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { assessmentService } from '@/services/assessment-service'
import { useAuthUser } from '@/context/auth-context'
import { useDepartmentScope } from '@/stores/department-scope'
import { QuestionsBuilderTab } from './components/questions-builder-tab'
import { ParticipantsOpsTab } from './components/participants-ops-tab'
import { ResultsLeaderboardTab } from './components/results-leaderboard-tab'

interface AssessmentWorkspaceSectionProps {
  section: 'questions' | 'participants' | 'results'
}

const SECTION_META = {
  questions: {
    title: 'Questions & Timers',
    subtitle: 'Configure MCQ & text questions, points, and per-question server timers.',
  },
  participants: {
    title: 'Participants & Test-Day Ops',
    subtitle: 'Import 800+ participants via CSV, reset attempts, and extend entry windows.',
  },
  results: {
    title: 'Results & Leaderboard',
    subtitle: 'View ranked auto-scores, time taken, and export CSV for sheet review.',
  },
}

export function AssessmentWorkspaceSection({ section }: AssessmentWorkspaceSectionProps) {
  const queryClient = useQueryClient()
  const { isSuperAdmin, canCreateQr, assignedDepartmentId } = useAuthUser()
  const { selectedDepartmentId: globalScopeDeptId } = useDepartmentScope()

  const effectiveDeptId = isSuperAdmin
    ? globalScopeDeptId
    : assignedDepartmentId || 'all'

  const { data: assessments = [], isLoading: loadingList } = useQuery({
    queryKey: ['assessments', effectiveDeptId],
    queryFn: () => assessmentService.getAll({ departmentId: effectiveDeptId }),
  })

  const [selectedId, setSelectedId] = useState<string>('')

  useEffect(() => {
    if (assessments.length > 0 && !assessments.some((a) => a.id === selectedId)) {
      setSelectedId(assessments[0].id)
    }
  }, [assessments, selectedId])

  const selectedAssessment = assessments.find((a) => a.id === selectedId) || null

  const { data: questions = [] } = useQuery({
    queryKey: ['assessment-questions', selectedId],
    queryFn: () => assessmentService.getQuestions(selectedId),
    enabled: Boolean(selectedId) && (section === 'questions' || section === 'results'),
  })

  const { data: participants = [] } = useQuery({
    queryKey: ['assessment-participants', selectedId],
    queryFn: () => assessmentService.getParticipants(selectedId),
    enabled: Boolean(selectedId) && section === 'participants',
  })

  const { data: submissions = [] } = useQuery({
    queryKey: ['assessment-submissions', selectedId],
    queryFn: () => assessmentService.getSubmissions(selectedId),
    enabled: Boolean(selectedId) && section === 'results',
  })

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['assessments'] })
    queryClient.invalidateQueries({ queryKey: ['assessment-questions', selectedId] })
    queryClient.invalidateQueries({ queryKey: ['assessment-participants', selectedId] })
    queryClient.invalidateQueries({ queryKey: ['assessment-submissions', selectedId] })
  }

  const meta = SECTION_META[section]

  return (
    <>
      <Header fixed>
        <div className='flex items-center gap-2 px-2 text-sm font-medium text-muted-foreground'>
          <Link to='/assessments' className='hover:text-foreground'>
            Assessments
          </Link>
          <span>/</span>
          <span className='font-semibold text-foreground'>{meta.title}</span>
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
            <h1 className='text-2xl font-bold tracking-tight'>{meta.title}</h1>
            <p className='text-sm text-muted-foreground'>{meta.subtitle}</p>
          </div>

          {assessments.length > 0 && (
            <div className='flex flex-wrap items-center gap-2'>
              <Select value={selectedId} onValueChange={setSelectedId}>
                <SelectTrigger className='w-[240px] text-xs'>
                  <SelectValue placeholder='Select an assessment...' />
                </SelectTrigger>
                <SelectContent>
                  {assessments.map((a) => (
                    <SelectItem key={a.id} value={a.id} className='text-xs'>
                      {a.title} ({a.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {selectedAssessment && canCreateQr && (
                <>
                  {selectedAssessment.status === 'published' ? (
                    <Button
                      size='sm'
                      variant='secondary'
                      className='text-xs'
                      onClick={async () => {
                        try {
                          await assessmentService.update(selectedAssessment.id, { status: 'paused' })
                          toast.success('Assessment paused')
                          refreshAll()
                        } catch (err: any) {
                          toast.error(err.message || 'Failed to pause')
                        }
                      }}
                    >
                      Pause
                    </Button>
                  ) : (
                    <Button
                      size='sm'
                      variant='default'
                      className='text-xs'
                      onClick={async () => {
                        try {
                          await assessmentService.update(selectedAssessment.id, { status: 'published' })
                          toast.success('Assessment published!')
                          refreshAll()
                        } catch (err: any) {
                          toast.error(err.message || 'Failed to publish')
                        }
                      }}
                    >
                      {selectedAssessment.status === 'paused' ? 'Resume' : 'Publish'}
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {loadingList ? (
          <Skeleton className='h-64 w-full rounded-xl' />
        ) : !selectedAssessment ? (
          <Card className='border-dashed py-12 text-center'>
            <CardContent className='space-y-3'>
              <ClipboardCheck className='mx-auto size-10 text-muted-foreground/50' />
              <div className='text-sm font-semibold'>No assessments found</div>
              <p className='text-xs text-muted-foreground'>
                Create an assessment first to manage its {section}.
              </p>
              {canCreateQr && (
                <Button asChild size='sm' className='gap-1.5'>
                  <Link to='/assessments/create'>
                    <Plus className='size-4' /> Create Assessment
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            {section === 'questions' && (
              <QuestionsBuilderTab
                assessment={selectedAssessment}
                initialQuestions={questions}
                onSaved={refreshAll}
              />
            )}
            {section === 'participants' && (
              <ParticipantsOpsTab
                assessment={selectedAssessment}
                participants={participants}
                onRefresh={refreshAll}
              />
            )}
            {section === 'results' && (
              <ResultsLeaderboardTab
                assessmentId={selectedAssessment.id}
                assessment={selectedAssessment}
                submissions={submissions}
                questions={questions}
                onRefresh={refreshAll}
              />
            )}
          </>
        )}
      </Main>
    </>
  )
}
