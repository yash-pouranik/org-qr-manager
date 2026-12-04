import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Download,
  Trophy,
  Eye,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  BarChart3,
  Users,
  TrendingUp,
  Sparkles,
  Loader2,
  SlidersHorizontal,
  Save,
  Plus,
  Trash2,
  RefreshCw,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AiGradingCriterion,
  AssessmentItem,
  AssessmentQuestionItem,
  SubmissionItem,
  assessmentService,
} from '@/services/assessment-service'

const DEFAULT_CRITERIA: AiGradingCriterion[] = [
  {
    name: 'Relevance & Clarity',
    weight: 30,
    description: 'Directly addresses the question with clear, coherent expression.',
  },
  {
    name: 'Conceptual Accuracy & Depth',
    weight: 45,
    description: 'Demonstrates accurate understanding of core principles and key concepts.',
  },
  {
    name: 'Reasoning & Completeness',
    weight: 25,
    description: 'Provides thoughtful justification, examples, or complete coverage of the prompt.',
  },
]

interface ResultsLeaderboardTabProps {
  assessmentId: string
  assessment?: AssessmentItem
  submissions: SubmissionItem[]
  questions?: AssessmentQuestionItem[]
  onRefresh?: () => void
}

export function ResultsLeaderboardTab({
  assessmentId,
  assessment,
  submissions,
  questions = [],
  onRefresh,
}: ResultsLeaderboardTabProps) {
  const [selectedSub, setSelectedSub] = useState<SubmissionItem | null>(null)
  const [isTriggeringAi, setIsTriggeringAi] = useState(false)

  // Manual grade overrides state keyed by question_id
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, number>>({})
  const [isSavingGrades, setIsSavingGrades] = useState(false)

  // AI Rubric & Prompt settings modal
  const [rubricOpen, setRubricOpen] = useState(false)
  const [isSavingRubric, setIsSavingRubric] = useState(false)
  const [aiEnabled, setAiEnabled] = useState<boolean>(
    assessment?.settings?.ai_grading?.enabled ?? true
  )
  const [aiPrompt, setAiPrompt] = useState<string>(
    assessment?.settings?.ai_grading?.system_prompt ?? ''
  )
  const [aiCriteria, setAiCriteria] = useState<AiGradingCriterion[]>(
    assessment?.settings?.ai_grading?.criteria?.length
      ? assessment.settings.ai_grading.criteria
      : DEFAULT_CRITERIA
  )

  useEffect(() => {
    setAiEnabled(assessment?.settings?.ai_grading?.enabled ?? true)
    setAiPrompt(assessment?.settings?.ai_grading?.system_prompt ?? '')
    setAiCriteria(
      assessment?.settings?.ai_grading?.criteria?.length
        ? assessment.settings.ai_grading.criteria
        : DEFAULT_CRITERIA
    )
  }, [assessment])

  const { data: aiStatus, refetch: refetchAiStatus } = useQuery({
    queryKey: ['assessment-ai-grading-status', assessmentId],
    queryFn: () => assessmentService.getAiGradingStatus(assessmentId),
    refetchInterval: (query) => (query.state.data?.isProcessing ? 3000 : false),
  })

  const prevProcessingRef = useRef(false)
  useEffect(() => {
    const isProc = Boolean(aiStatus?.isProcessing)
    if (prevProcessingRef.current && !isProc) {
      onRefresh?.()
    }
    prevProcessingRef.current = isProc
  }, [aiStatus?.isProcessing, onRefresh])

  const openInspector = (sub: SubmissionItem) => {
    setSelectedSub(sub)
    const drafts: Record<string, number> = {}
    for (const ans of sub.raw_answers || []) {
      if (ans.question_type === 'short_text' || ans.question_type === 'long_text') {
        drafts[ans.question_id] = Number(ans.points_awarded || 0)
      }
    }
    setGradeDrafts(drafts)
  }

  const handleRunAiGrading = async (forceRegrade: boolean) => {
    try {
      setIsTriggeringAi(true)
      const res = await assessmentService.triggerAiGrading(assessmentId, forceRegrade)
      if (res.queuedCount === 0) {
        toast.info('No pending text submissions found to grade.')
      } else {
        toast.success(`Queued ${res.queuedCount} submission(s) for AI evaluation.`)
      }
      refetchAiStatus()
    } catch (err: any) {
      toast.error(err.message || 'Failed to start AI grading')
    } finally {
      setIsTriggeringAi(false)
    }
  }

  const handleSaveRubricSettings = async () => {
    if (!assessment) return
    try {
      setIsSavingRubric(true)
      await assessmentService.update(assessmentId, {
        settings: {
          ...assessment.settings,
          ai_grading: {
            enabled: aiEnabled,
            system_prompt: aiPrompt.trim(),
            criteria: aiCriteria.filter((c) => c.name.trim().length > 0),
          },
        },
      })
      toast.success('AI evaluation rubric & prompt saved!')
      setRubricOpen(false)
      onRefresh?.()
    } catch (err: any) {
      toast.error(err.message || 'Failed to save AI rubric settings')
    } finally {
      setIsSavingRubric(false)
    }
  }

  const handleSaveManualOverrides = async () => {
    if (!selectedSub) return
    try {
      setIsSavingGrades(true)
      const grades = Object.entries(gradeDrafts).map(([question_id, points_awarded]) => ({
        question_id,
        points_awarded,
      }))
      const updated = await assessmentService.overrideSubmissionGrade(
        assessmentId,
        selectedSub.id,
        grades
      )
      setSelectedSub(updated)
      toast.success('Manual score overrides saved!')
      onRefresh?.()
    } catch (err: any) {
      toast.error(err.message || 'Failed to save score overrides')
    } finally {
      setIsSavingGrades(false)
    }
  }

  const pendingTextCount = useMemo(
    () => submissions.filter((s) => s.status === 'needs_sheet_review').length,
    [submissions]
  )

  const questionMap = new Map<string, AssessmentQuestionItem>(
    questions.map((q) => [q.id, q])
  )

  const analytics = useMemo(() => {
    const count = submissions.length
    if (count === 0) {
      return {
        avgPercent: 0,
        highestPercent: 0,
        avgTimeSec: 0,
        flaggedCount: 0,
        totalSwitches: 0,
        distribution: [
          { band: '0-25%', count: 0 },
          { band: '26-50%', count: 0 },
          { band: '51-75%', count: 0 },
          { band: '76-100%', count: 0 },
        ],
      }
    }

    let sumPct = 0
    let maxPct = 0
    let sumTime = 0
    let flaggedCount = 0
    let totalSwitches = 0
    const bands = [0, 0, 0, 0]

    for (const s of submissions) {
      const pct = Number(s.percentage || 0)
      sumPct += pct
      if (pct > maxPct) maxPct = pct
      sumTime += Number(s.total_time_seconds || 0)
      const switches = Number(s.tab_switch_count || 0)
      if (switches > 0) flaggedCount++
      totalSwitches += switches

      if (pct <= 25) bands[0]++
      else if (pct <= 50) bands[1]++
      else if (pct <= 75) bands[2]++
      else bands[3]++
    }

    return {
      avgPercent: Math.round((sumPct / count) * 10) / 10,
      highestPercent: Math.round(maxPct * 10) / 10,
      avgTimeSec: Math.round(sumTime / count),
      flaggedCount,
      totalSwitches,
      distribution: [
        { band: '0-25%', count: bands[0] },
        { band: '26-50%', count: bands[1] },
        { band: '51-75%', count: bands[2] },
        { band: '76-100%', count: bands[3] },
      ],
    }
  }, [submissions])

  return (
    <div className='space-y-6'>
      {/* Assessment Analytics Summary */}
      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <Card className='border-border/60'>
          <CardHeader className='flex flex-row items-center justify-between pb-1'>
            <CardTitle className='text-xs font-medium text-muted-foreground'>
              Submissions
            </CardTitle>
            <Users className='size-4 text-primary' />
          </CardHeader>
          <CardContent>
            <div className='text-2xl font-bold'>{submissions.length}</div>
            <p className='text-[11px] text-muted-foreground'>Completed attempts</p>
          </CardContent>
        </Card>

        <Card className='border-border/60'>
          <CardHeader className='flex flex-row items-center justify-between pb-1'>
            <CardTitle className='text-xs font-medium text-muted-foreground'>
              Avg / Highest Score
            </CardTitle>
            <TrendingUp className='size-4 text-emerald-500' />
          </CardHeader>
          <CardContent>
            <div className='text-2xl font-bold'>{analytics.avgPercent}%</div>
            <p className='text-[11px] text-muted-foreground'>
              Top score: <strong>{analytics.highestPercent}%</strong>
            </p>
          </CardContent>
        </Card>

        <Card className='border-border/60'>
          <CardHeader className='flex flex-row items-center justify-between pb-1'>
            <CardTitle className='text-xs font-medium text-muted-foreground'>
              Avg Completion Time
            </CardTitle>
            <Clock className='size-4 text-amber-500' />
          </CardHeader>
          <CardContent>
            <div className='text-2xl font-bold'>{analytics.avgTimeSec}s</div>
            <p className='text-[11px] text-muted-foreground'>Across all questions</p>
          </CardContent>
        </Card>

        <Card className='border-border/60'>
          <CardHeader className='flex flex-row items-center justify-between pb-1'>
            <CardTitle className='text-xs font-medium text-muted-foreground'>
              App / Tab Switches
            </CardTitle>
            <ShieldAlert className='size-4 text-destructive' />
          </CardHeader>
          <CardContent>
            <div className='text-2xl font-bold text-destructive'>{analytics.flaggedCount}</div>
            <p className='text-[11px] text-muted-foreground'>
              {analytics.totalSwitches} total switch events
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Score Distribution Chart */}
      {submissions.length > 0 && (
        <Card className='border-border/60'>
          <CardHeader className='pb-2'>
            <CardTitle className='text-sm font-semibold flex items-center gap-2'>
              <BarChart3 className='size-4 text-primary' />
              Score Distribution
            </CardTitle>
            <CardDescription className='text-xs'>
              Number of participants across percentage score bands
            </CardDescription>
          </CardHeader>
          <CardContent className='h-52'>
            <ResponsiveContainer width='100%' height='100%'>
              <BarChart data={analytics.distribution}>
                <CartesianGrid strokeDasharray='3 3' strokeOpacity={0.2} />
                <XAxis dataKey='band' fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Bar dataKey='count' fill='#166534' radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Leaderboard Table */}
      <Card className='border-border/60'>
        <CardHeader className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <div className='space-y-1'>
            <CardTitle className='text-sm font-semibold flex items-center gap-2'>
              <Trophy className='size-4 text-amber-500' />
              Submissions &amp; Leaderboard ({submissions.length})
            </CardTitle>
            <CardDescription className='text-xs'>
              Ranked by Total Score (descending) and Total Time Taken (ascending tie-breaker). Click View to inspect or override grades.
            </CardDescription>
            {aiStatus && (aiStatus.pending > 0 || aiStatus.graded > 0 || aiStatus.failed > 0 || aiStatus.isProcessing) && (
              <div className='flex flex-wrap items-center gap-2 pt-1 text-[11px]'>
                {aiStatus.isProcessing && (
                  <span className='inline-flex items-center gap-1 text-amber-600 font-medium'>
                    <Loader2 className='size-3 animate-spin' /> AI Evaluating...
                  </span>
                )}
                <Badge variant='outline' className='text-[10px]'>
                  AI Queue Pending: {aiStatus.pending}
                </Badge>
                <Badge variant='secondary' className='text-[10px] text-emerald-700'>
                  AI Graded: {aiStatus.graded}
                </Badge>
                {aiStatus.failed > 0 && (
                  <Badge variant='destructive' className='text-[10px]'>
                    AI Failed: {aiStatus.failed}
                  </Badge>
                )}
              </div>
            )}
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            {assessment && (
              <Button
                type='button'
                size='sm'
                variant='outline'
                onClick={() => setRubricOpen(true)}
                className='gap-1.5 text-xs'
              >
                <SlidersHorizontal className='size-3.5' /> AI Rubric &amp; Prompt
              </Button>
            )}
            <Button
              type='button'
              size='sm'
              variant='secondary'
              disabled={isTriggeringAi || pendingTextCount === 0}
              onClick={() => handleRunAiGrading(false)}
              className='gap-1.5 text-xs'
            >
              {isTriggeringAi ? (
                <Loader2 className='size-3.5 animate-spin' />
              ) : (
                <Sparkles className='size-3.5 text-amber-600' />
              )}
              Grade Pending with AI ({pendingTextCount})
            </Button>
            {submissions.length > 0 && (
              <Button
                type='button'
                size='sm'
                variant='outline'
                disabled={isTriggeringAi}
                onClick={() => handleRunAiGrading(true)}
                className='gap-1.5 text-xs'
                title='Re-evaluate all text answers using current rubric & prompt'
              >
                <RefreshCw className='size-3.5' /> Re-grade All
              </Button>
            )}
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={() =>
                assessmentService
                  .downloadExportCsv(assessmentId)
                  .catch((err: any) => toast.error(err?.message || 'CSV export failed'))
              }
              className='gap-1.5 text-xs'
            >
              <Download className='size-3.5' /> Export CSV
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {submissions.length === 0 ? (
            <p className='text-xs text-muted-foreground py-8 text-center'>
              No submissions recorded yet.
            </p>
          ) : (
            <div className='overflow-x-auto'>
              <table className='w-full text-xs text-left'>
                <thead className='border-b text-muted-foreground'>
                  <tr>
                    <th className='py-2 pr-3'>Rank</th>
                    <th className='py-2 pr-3'>Participant</th>
                    <th className='py-2 pr-3'>Contact</th>
                    <th className='py-2 pr-3'>Score</th>
                    <th className='py-2 pr-3'>Time</th>
                    <th className='py-2 pr-3'>App Switches</th>
                    <th className='py-2 pr-3'>Status</th>
                    <th className='py-2 text-right'>Responses</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-border/60'>
                  {submissions.map((sub, idx) => {
                    const switches = Number(sub.tab_switch_count || 0)
                    return (
                      <tr key={sub.id} className='hover:bg-muted/30'>
                        <td className='py-2.5 pr-3 font-bold'>#{idx + 1}</td>
                        <td className='py-2.5 pr-3 font-medium'>{sub.participant?.name}</td>
                        <td className='py-2.5 pr-3 font-mono text-[11px] text-muted-foreground'>
                          {sub.participant?.phone || sub.participant?.email}
                        </td>
                        <td className='py-2.5 pr-3 font-semibold'>
                          {sub.auto_score} / {sub.max_score} ({sub.percentage}%)
                        </td>
                        <td className='py-2.5 pr-3 font-mono'>{sub.total_time_seconds}s</td>
                        <td className='py-2.5 pr-3'>
                          {switches > 0 ? (
                            <Badge variant='destructive' className='text-[10px] gap-1'>
                              <ShieldAlert className='size-3' /> {switches}
                            </Badge>
                          ) : (
                            <span className='text-emerald-600 font-medium'>0</span>
                          )}
                        </td>
                        <td className='py-2.5 pr-3'>
                          <Badge
                            variant={sub.status === 'graded' ? 'default' : 'secondary'}
                            className='text-[10px]'
                          >
                            {sub.status === 'needs_sheet_review' ? 'Needs Sheet Review' : 'Graded'}
                          </Badge>
                        </td>
                        <td className='py-2.5 text-right'>
                          <Button
                            type='button'
                            size='sm'
                            variant='outline'
                            onClick={() => openInspector(sub)}
                            className='h-7 gap-1 px-2.5 text-[11px]'
                          >
                            <Eye className='size-3.5' /> View
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Individual Submission Response Inspector */}
      <Dialog open={Boolean(selectedSub)} onOpenChange={(open) => !open && setSelectedSub(null)}>
        <DialogContent className='sm:max-w-2xl max-h-[85vh] overflow-y-auto'>
          {selectedSub && (
            <>
              <DialogHeader>
                <DialogTitle className='flex flex-wrap items-center justify-between gap-2 pe-6'>
                  <span>{selectedSub.participant?.name} — Responses</span>
                  <div className='flex items-center gap-2'>
                    {Number(selectedSub.tab_switch_count || 0) > 0 && (
                      <Badge variant='destructive' className='text-[10px] gap-1'>
                        <ShieldAlert className='size-3' />
                        {selectedSub.tab_switch_count} App Switch(es)
                      </Badge>
                    )}
                    <Badge variant='secondary' className='font-mono text-xs'>
                      {selectedSub.auto_score} / {selectedSub.max_score} ({selectedSub.percentage}%)
                    </Badge>
                  </div>
                </DialogTitle>
                <DialogDescription className='text-xs flex flex-wrap gap-x-4 gap-y-1'>
                  <span>Contact: {selectedSub.participant?.phone || selectedSub.participant?.email}</span>
                  <span>Total Time: {selectedSub.total_time_seconds}s</span>
                  <span>Submitted: {new Date(selectedSub.submitted_at).toLocaleString()}</span>
                </DialogDescription>
              </DialogHeader>

              <div className='space-y-3 pt-2'>
                {(selectedSub.raw_answers || []).length === 0 ? (
                  <p className='text-xs text-muted-foreground py-6 text-center'>
                    No per-question answers recorded for this submission.
                  </p>
                ) : (
                  (selectedSub.raw_answers || []).map((ans, idx) => {
                    const q = questionMap.get(ans.question_id)
                    const isText =
                      ans.question_type === 'short_text' || ans.question_type === 'long_text'

                    return (
                      <div
                        key={ans.question_id || idx}
                        className='rounded-lg border border-border/70 p-3.5 space-y-2 text-xs'
                      >
                        <div className='flex flex-wrap items-center justify-between gap-2'>
                          <div className='flex items-center gap-2 font-semibold text-foreground'>
                            <Badge variant='outline' className='text-[10px]'>
                              Q{idx + 1}
                            </Badge>
                            <span>{q?.question_text || `Question ${idx + 1}`}</span>
                          </div>

                          <div className='flex items-center gap-2'>
                            <span className='flex items-center gap-1 text-[11px] text-muted-foreground font-mono'>
                              <Clock className='size-3' /> {ans.time_spent_seconds}s
                            </span>
                            {ans.timed_out && (
                              <Badge variant='destructive' className='text-[10px]'>
                                Timed Out
                              </Badge>
                            )}
                            {!isText ? (
                              <Badge
                                variant={ans.is_correct ? 'default' : 'destructive'}
                                className='text-[10px] gap-1'
                              >
                                {ans.is_correct ? (
                                  <CheckCircle2 className='size-3' />
                                ) : (
                                  <XCircle className='size-3' />
                                )}
                                {ans.points_awarded}/{ans.max_points} pts
                              </Badge>
                            ) : (
                              <Badge variant='secondary' className='text-[10px] gap-1'>
                                {ans.graded_by === 'ai' && <Sparkles className='size-3 text-amber-600' />}
                                {ans.points_awarded}/{ans.max_points} pts
                                {ans.graded_by === 'ai'
                                  ? ' (AI)'
                                  : ans.graded_by === 'manual'
                                    ? ' (Manual)'
                                    : ''}
                              </Badge>
                            )}
                          </div>
                        </div>

                        {isText ? (
                          <div className='space-y-2'>
                            <div className='rounded-md bg-muted/40 p-2.5 text-foreground whitespace-pre-wrap'>
                              {ans.text_answer ? (
                                ans.text_answer
                              ) : (
                                <span className='italic text-muted-foreground'>No answer provided</span>
                              )}
                            </div>

                            {ans.ai_feedback && (
                              <div className='rounded-md border border-amber-500/20 bg-amber-500/5 p-2.5 space-y-1.5'>
                                <div className='flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300 text-[11px]'>
                                  <Sparkles className='size-3' /> AI Evaluation Feedback
                                </div>
                                <p className='text-[11px] text-muted-foreground'>{ans.ai_feedback}</p>
                                {ans.ai_criteria_scores && ans.ai_criteria_scores.length > 0 && (
                                  <div className='grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1'>
                                    {ans.ai_criteria_scores.map((cs, cIdx) => (
                                      <div
                                        key={cIdx}
                                        className='rounded border border-border/50 bg-background/70 p-1.5 text-[10px]'
                                      >
                                        <div className='flex items-center justify-between font-semibold'>
                                          <span>{cs.name}</span>
                                          <span>
                                            {cs.score}/{cs.max_score}
                                          </span>
                                        </div>
                                        {cs.comment && (
                                          <p className='text-muted-foreground mt-0.5 leading-tight'>
                                            {cs.comment}
                                          </p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            <div className='flex items-center justify-end gap-2 pt-1'>
                              <Label className='text-[11px] text-muted-foreground'>
                                Override Score (0–{ans.max_points}):
                              </Label>
                              <Input
                                type='number'
                                min={0}
                                max={ans.max_points}
                                step={0.5}
                                value={gradeDrafts[ans.question_id] ?? ans.points_awarded}
                                onChange={(e) =>
                                  setGradeDrafts((prev) => ({
                                    ...prev,
                                    [ans.question_id]: Math.max(
                                      0,
                                      Math.min(ans.max_points, Number(e.target.value))
                                    ),
                                  }))
                                }
                                className='h-7 w-20 text-xs font-mono'
                              />
                            </div>
                          </div>
                        ) : (
                          <div className='space-y-1 pt-1'>
                            {q?.options && q.options.length > 0 ? (
                              q.options.map((opt) => {
                                const wasSelected = (ans.selected_option_ids || []).includes(opt.id)
                                return (
                                  <div
                                    key={opt.id}
                                    className={`flex items-center justify-between rounded px-2.5 py-1.5 border ${
                                      wasSelected && opt.is_correct
                                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 font-medium'
                                        : wasSelected && !opt.is_correct
                                          ? 'border-destructive/40 bg-destructive/10 text-destructive font-medium'
                                          : opt.is_correct
                                            ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400'
                                            : 'border-border/40 text-muted-foreground'
                                    }`}
                                  >
                                    <span>{opt.text}</span>
                                    <div className='flex items-center gap-1.5 text-[10px]'>
                                      {wasSelected && <Badge variant='outline' className='text-[9px]'>Selected</Badge>}
                                      {opt.is_correct && <Badge variant='secondary' className='text-[9px]'>Correct Key</Badge>}
                                    </div>
                                  </div>
                                )
                              })
                            ) : (
                              <div className='text-muted-foreground font-mono'>
                                Selected Option IDs: {(ans.selected_option_ids || []).join(', ') || 'None'}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>

              {(selectedSub.raw_answers || []).some(
                (a) => a.question_type === 'short_text' || a.question_type === 'long_text'
              ) && (
                <DialogFooter className='pt-2'>
                  <Button
                    type='button'
                    size='sm'
                    onClick={handleSaveManualOverrides}
                    disabled={isSavingGrades}
                    className='gap-1.5 text-xs'
                  >
                    <Save className='size-3.5' />
                    {isSavingGrades ? 'Saving...' : 'Save Score Overrides'}
                  </Button>
                </DialogFooter>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* AI Rubric & Prompt Settings Modal */}
      <Dialog open={rubricOpen} onOpenChange={setRubricOpen}>
        <DialogContent className='sm:max-w-xl max-h-[85vh] overflow-y-auto'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2'>
              <SlidersHorizontal className='size-4 text-primary' />
              AI Evaluation Rubric &amp; Prompt
            </DialogTitle>
            <DialogDescription className='text-xs'>
              Configure the LLM-as-a-Judge parameters and custom prompt used by the AI grading queue for short &amp; long text responses.
            </DialogDescription>
          </DialogHeader>

          <div className='space-y-4 py-2 text-xs'>
            <div className='flex items-center justify-between rounded-lg border p-3'>
              <div>
                <div className='font-medium'>Auto-Grade Text Answers on Submit</div>
                <div className='text-[11px] text-muted-foreground'>
                  Automatically queue new submissions for AI evaluation in the background.
                </div>
              </div>
              <Switch checked={aiEnabled} onCheckedChange={setAiEnabled} />
            </div>

            <div className='space-y-1.5'>
              <Label className='text-xs'>Custom Evaluator Prompt (Optional)</Label>
              <Textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder='e.g. Grade with warmth and clarity. Reward practical real-life examples and clear philosophical understanding. Penalize vague one-liners.'
                rows={3}
                className='text-xs'
              />
            </div>

            <div className='space-y-2'>
              <div className='flex items-center justify-between'>
                <Label className='text-xs'>Weighted Evaluation Parameters</Label>
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  onClick={() =>
                    setAiCriteria((prev) => [
                      ...prev,
                      { name: 'New Criterion', weight: 20, description: '' },
                    ])
                  }
                  className='h-7 gap-1 text-[11px]'
                >
                  <Plus className='size-3' /> Add Parameter
                </Button>
              </div>

              <div className='space-y-2'>
                {aiCriteria.map((c, idx) => (
                  <div key={idx} className='rounded-lg border p-2.5 space-y-2 bg-muted/20'>
                    <div className='flex items-center gap-2'>
                      <Input
                        value={c.name}
                        onChange={(e) =>
                          setAiCriteria((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                          )
                        }
                        placeholder='Parameter name'
                        className='h-8 text-xs flex-1'
                      />
                      <div className='flex items-center gap-1'>
                        <Input
                          type='number'
                          min={0}
                          max={100}
                          value={c.weight}
                          onChange={(e) =>
                            setAiCriteria((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, weight: Math.max(0, Number(e.target.value)) } : item
                              )
                            )
                          }
                          className='h-8 w-16 text-xs font-mono'
                        />
                        <span className='text-[11px] text-muted-foreground'>%</span>
                      </div>
                      {aiCriteria.length > 1 && (
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon'
                          onClick={() =>
                            setAiCriteria((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className='size-8 text-destructive'
                        >
                          <Trash2 className='size-3.5' />
                        </Button>
                      )}
                    </div>
                    <Input
                      value={c.description}
                      onChange={(e) =>
                        setAiCriteria((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, description: e.target.value } : item
                          )
                        )
                      }
                      placeholder='What should the AI look for in this parameter?'
                      className='h-7 text-[11px]'
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type='button' variant='outline' size='sm' onClick={() => setRubricOpen(false)}>
              Cancel
            </Button>
            <Button
              type='button'
              size='sm'
              onClick={handleSaveRubricSettings}
              disabled={isSavingRubric}
              className='gap-1.5'
            >
              <Save className='size-3.5' />
              {isSavingRubric ? 'Saving...' : 'Save Rubric & Prompt'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
