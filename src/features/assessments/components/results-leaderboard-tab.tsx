import { useState } from 'react'
import { Download, Trophy, Eye, CheckCircle2, XCircle, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AssessmentQuestionItem,
  SubmissionItem,
  assessmentService,
} from '@/services/assessment-service'

interface ResultsLeaderboardTabProps {
  assessmentId: string
  submissions: SubmissionItem[]
  questions?: AssessmentQuestionItem[]
}

export function ResultsLeaderboardTab({
  assessmentId,
  submissions,
  questions = [],
}: ResultsLeaderboardTabProps) {
  const [selectedSub, setSelectedSub] = useState<SubmissionItem | null>(null)

  const questionMap = new Map<string, AssessmentQuestionItem>(
    questions.map((q) => [q.id, q])
  )

  return (
    <>
      <Card className='border-border/60'>
        <CardHeader className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <div>
            <CardTitle className='text-sm font-semibold flex items-center gap-2'>
              <Trophy className='size-4 text-amber-500' />
              Submissions &amp; Leaderboard ({submissions.length})
            </CardTitle>
            <CardDescription className='text-xs'>
              Ranked by Auto Score (descending) and Total Time Taken (ascending tie-breaker). Click View to inspect individual answers.
            </CardDescription>
          </div>

          <Button asChild size='sm' variant='outline' className='gap-1.5 text-xs'>
            <a href={assessmentService.exportCsvUrl(assessmentId)} download>
              <Download className='size-3.5' /> Export Results CSV
            </a>
          </Button>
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
                    <th className='py-2 pr-3'>Status</th>
                    <th className='py-2 text-right'>Responses</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-border/60'>
                  {submissions.map((sub, idx) => (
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
                          onClick={() => setSelectedSub(sub)}
                          className='h-7 gap-1 px-2.5 text-[11px]'
                        >
                          <Eye className='size-3.5' /> View
                        </Button>
                      </td>
                    </tr>
                  ))}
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
                  <Badge variant='secondary' className='font-mono text-xs'>
                    {selectedSub.auto_score} / {selectedSub.max_score} ({selectedSub.percentage}%)
                  </Badge>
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
                            {!isText && (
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
                            )}
                          </div>
                        </div>

                        {isText ? (
                          <div className='rounded-md bg-muted/40 p-2.5 text-foreground whitespace-pre-wrap'>
                            {ans.text_answer ? (
                              ans.text_answer
                            ) : (
                              <span className='italic text-muted-foreground'>No answer provided</span>
                            )}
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
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
