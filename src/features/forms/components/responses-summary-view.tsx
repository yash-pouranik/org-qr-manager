import { useMemo } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FormItem, FormSubmissionItem } from '@/services/form-service'
import { buildQuestionSummaries } from '../utils/response-utils'

interface ResponsesSummaryViewProps {
  form: FormItem
  submissions: FormSubmissionItem[]
}

export function ResponsesSummaryView({ form, submissions }: ResponsesSummaryViewProps) {
  const isQuiz = Boolean(form.settings?.is_quiz)

  const dailyData = useMemo(() => {
    const byDate = new Map<string, number>()
    for (const s of submissions) {
      const d = String(s.submitted_at || '').slice(0, 10)
      if (d) byDate.set(d, (byDate.get(d) || 0) + 1)
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, count]) => ({ date: date.slice(5), count }))
  }, [submissions])

  const scoreDistribution = useMemo(() => {
    if (!isQuiz) return []
    const buckets = [
      { range: '0-25%', count: 0 },
      { range: '26-50%', count: 0 },
      { range: '51-75%', count: 0 },
      { range: '76-100%', count: 0 },
    ]
    for (const s of submissions) {
      const max = Number(s.max_score || 0)
      const total = Number(s.total_score ?? 0)
      const pct = max > 0 ? (total / max) * 100 : 0
      if (pct <= 25) buckets[0].count += 1
      else if (pct <= 50) buckets[1].count += 1
      else if (pct <= 75) buckets[2].count += 1
      else buckets[3].count += 1
    }
    return buckets
  }, [isQuiz, submissions])

  const questionSummaries = useMemo(
    () => buildQuestionSummaries(form, submissions),
    [form, submissions]
  )

  if (submissions.length === 0) {
    return (
      <Card className='border-border/60'>
        <CardContent className='py-12 text-center text-xs text-muted-foreground'>
          No responses recorded yet to summarize.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className='space-y-6'>
      {/* Trend & Score Charts */}
      <div className={`grid gap-4 ${isQuiz ? 'lg:grid-cols-2' : ''}`}>
        {dailyData.length > 0 && (
          <Card className='border-border/60'>
            <CardHeader className='pb-2'>
              <CardTitle className='text-sm font-semibold'>Daily Submissions</CardTitle>
              <CardDescription className='text-xs'>Last 14 active days</CardDescription>
            </CardHeader>
            <CardContent className='h-52'>
              <ResponsiveContainer width='100%' height='100%'>
                <BarChart data={dailyData}>
                  <CartesianGrid strokeDasharray='3 3' strokeOpacity={0.2} />
                  <XAxis dataKey='date' fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey='count' fill='#166534' radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {isQuiz && (
          <Card className='border-border/60'>
            <CardHeader className='pb-2'>
              <CardTitle className='text-sm font-semibold'>Quiz Score Distribution</CardTitle>
              <CardDescription className='text-xs'>
                Respondent percentage breakdown
              </CardDescription>
            </CardHeader>
            <CardContent className='h-52'>
              <ResponsiveContainer width='100%' height='100%'>
                <BarChart data={scoreDistribution}>
                  <CartesianGrid strokeDasharray='3 3' strokeOpacity={0.2} />
                  <XAxis dataKey='range' fontSize={11} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey='count' fill='#E9A23B' radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Question-by-Question Breakdown */}
      <div className='grid gap-4 md:grid-cols-2'>
        {questionSummaries.map((q, idx) => (
          <Card key={q.field.id} className='border-border/60'>
            <CardHeader className='pb-3'>
              <div className='flex items-start justify-between gap-2'>
                <div>
                  <CardTitle className='text-sm font-semibold'>
                    {idx + 1}. {q.field.label}
                  </CardTitle>
                  <CardDescription className='text-[11px] mt-0.5'>
                    {q.totalAnswered} of {submissions.length} answered
                  </CardDescription>
                </div>
                <Badge variant='outline' className='text-[10px] shrink-0'>
                  {q.field.type}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className='space-y-2.5 text-xs'>
              {q.optionStats.length > 0 ? (
                <>
                  {q.optionStats.map((opt) => (
                    <div key={opt.label} className='space-y-1'>
                      <div className='flex items-center justify-between gap-2'>
                        <span className='font-medium truncate'>
                          {opt.label}
                          {isQuiz && opt.points !== undefined && (
                            <span className='ml-1.5 text-[10px] text-muted-foreground font-mono'>
                              ({opt.points} pts)
                            </span>
                          )}
                        </span>
                        <span className='font-mono text-muted-foreground shrink-0'>
                          {opt.count} ({opt.percentage}%)
                        </span>
                      </div>
                      <div className='h-2 w-full rounded-full bg-muted overflow-hidden'>
                        <div
                          className='h-full rounded-full bg-primary transition-all'
                          style={{ width: `${opt.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                  {q.recentTexts.length > 0 && (
                    <div className='pt-2 border-t space-y-1'>
                      <div className='text-[11px] font-medium text-muted-foreground'>
                        &ldquo;Other&rdquo; responses:
                      </div>
                      <div className='space-y-1 max-h-24 overflow-y-auto'>
                        {q.recentTexts.map((txt, tIdx) => (
                          <div
                            key={tIdx}
                            className='rounded bg-muted/50 px-2 py-1 text-[11px]'
                          >
                            {txt}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : q.recentTexts.length > 0 ? (
                <div className='space-y-1.5 max-h-44 overflow-y-auto pr-1'>
                  {q.recentTexts.map((txt, tIdx) => (
                    <div
                      key={tIdx}
                      className='rounded-md border bg-muted/30 px-2.5 py-1.5 text-xs break-words'
                    >
                      {txt}
                    </div>
                  ))}
                </div>
              ) : (
                <p className='text-muted-foreground italic'>No answers yet.</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
