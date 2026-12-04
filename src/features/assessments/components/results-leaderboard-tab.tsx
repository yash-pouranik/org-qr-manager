import { Download, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { SubmissionItem, assessmentService } from '@/services/assessment-service'

interface ResultsLeaderboardTabProps {
  assessmentId: string
  submissions: SubmissionItem[]
}

export function ResultsLeaderboardTab({
  assessmentId,
  submissions,
}: ResultsLeaderboardTabProps) {
  return (
    <Card className='border-border/60'>
      <CardHeader className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <CardTitle className='text-sm font-semibold flex items-center gap-2'>
            <Trophy className='size-4 text-amber-500' />
            Submissions & Leaderboard ({submissions.length})
          </CardTitle>
          <CardDescription className='text-xs'>
            Ranked by Auto Score (descending) and Total Time Taken (ascending tie-breaker). Export CSV to grade any text answers in a sheet.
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
                </tr>
              </thead>
              <tbody className='divide-y divide-border/60'>
                {submissions.map((sub, idx) => (
                  <tr key={sub.id}>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
