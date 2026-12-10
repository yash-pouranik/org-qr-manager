import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown } from 'lucide-react'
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
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription } from '@/components/ui/card'
import { FormItem, FormSubmissionItem } from '@/services/form-service'
import { buildQuestionSummaries } from '../utils/response-utils'

interface ResponsesSummaryViewProps {
  form: FormItem
  submissions: FormSubmissionItem[]
}

export function ResponsesSummaryView({ form, submissions }: ResponsesSummaryViewProps) {
  const isQuiz = Boolean(form.settings?.is_quiz)
  const [chartsOpen, setChartsOpen] = useState(true)
  const [openIds, setOpenIds] = useState<Set<string>>(() => {
    const initial = new Set<string>()
    ;(form.fields || []).slice(0, 2).forEach((f) => initial.add(f.id))
    return initial
  })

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

  const toggleQuestion = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allOpen =
    questionSummaries.length > 0 &&
    questionSummaries.every((q) => openIds.has(q.field.id))

  const toggleAll = () => {
    if (allOpen) {
      setOpenIds(new Set())
    } else {
      setOpenIds(new Set(questionSummaries.map((q) => q.field.id)))
    }
  }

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
    <div className='space-y-4'>
      {/* Collapsible Charts Section */}
      <Card className='border-border/60 overflow-hidden'>
        <button
          type='button'
          onClick={() => setChartsOpen((v) => !v)}
          className='w-full flex items-center justify-between px-4 py-3 text-left hover:bg-muted/30 transition-colors cursor-pointer'
        >
          <div className='flex items-center gap-2'>
            {chartsOpen ? (
              <ChevronDown className='size-4 text-muted-foreground shrink-0' />
            ) : (
              <ChevronRight className='size-4 text-muted-foreground shrink-0' />
            )}
            <span className='text-sm font-semibold'>
              Trends &amp; {isQuiz ? 'Score Distribution' : 'Charts'}
            </span>
          </div>
          <Badge variant='outline' className='text-[10px]'>
            {chartsOpen ? 'Hide' : 'Show'}
          </Badge>
        </button>

        {chartsOpen && (
          <CardContent className='pt-1 pb-4 border-t'>
            <div className={`grid gap-4 pt-3 ${isQuiz ? 'lg:grid-cols-2' : ''}`}>
              {dailyData.length > 0 && (
                <div className='space-y-2'>
                  <div>
                    <div className='text-xs font-semibold'>Daily Submissions</div>
                    <div className='text-[11px] text-muted-foreground'>Last 14 active days</div>
                  </div>
                  <div className='h-48'>
                    <ResponsiveContainer width='100%' height='100%'>
                      <BarChart data={dailyData}>
                        <CartesianGrid strokeDasharray='3 3' strokeOpacity={0.2} />
                        <XAxis dataKey='date' fontSize={11} />
                        <YAxis allowDecimals={false} fontSize={11} />
                        <Tooltip />
                        <Bar dataKey='count' fill='#166534' radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {isQuiz && (
                <div className='space-y-2'>
                  <div>
                    <div className='text-xs font-semibold'>Quiz Score Distribution</div>
                    <div className='text-[11px] text-muted-foreground'>
                      Respondent percentage breakdown
                    </div>
                  </div>
                  <div className='h-48'>
                    <ResponsiveContainer width='100%' height='100%'>
                      <BarChart data={scoreDistribution}>
                        <CartesianGrid strokeDasharray='3 3' strokeOpacity={0.2} />
                        <XAxis dataKey='range' fontSize={11} />
                        <YAxis allowDecimals={false} fontSize={11} />
                        <Tooltip />
                        <Bar dataKey='count' fill='#E9A23B' radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        )}
      </Card>

      {/* Collapsible Question-by-Question Header */}
      <div className='flex flex-wrap items-center justify-between gap-2 pt-1'>
        <div className='text-xs font-semibold text-muted-foreground uppercase tracking-wider'>
          Question Breakdown ({questionSummaries.length})
        </div>
        <Button
          type='button'
          size='sm'
          variant='outline'
          onClick={toggleAll}
          className='h-7 gap-1.5 text-xs'
        >
          {allOpen ? (
            <>
              <ChevronsDownUp className='size-3.5' /> Collapse All
            </>
          ) : (
            <>
              <ChevronsUpDown className='size-3.5' /> Expand All
            </>
          )}
        </Button>
      </div>

      {/* Collapsible Question Accordions */}
      <div className='space-y-2.5'>
        {questionSummaries.map((q, idx) => {
          const isOpen = openIds.has(q.field.id)
          const topOpt =
            q.optionStats.length > 0
              ? q.optionStats.reduce((best, curr) => (curr.count > best.count ? curr : best))
              : null

          return (
            <Card key={q.field.id} className='border-border/60 overflow-hidden'>
              <button
                type='button'
                onClick={() => toggleQuestion(q.field.id)}
                className='w-full flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-muted/30 transition-colors cursor-pointer'
              >
                <div className='flex items-start gap-2 min-w-0 flex-1'>
                  {isOpen ? (
                    <ChevronDown className='size-4 text-muted-foreground shrink-0 mt-0.5' />
                  ) : (
                    <ChevronRight className='size-4 text-muted-foreground shrink-0 mt-0.5' />
                  )}
                  <div className='min-w-0'>
                    <div className='text-xs sm:text-sm font-semibold leading-snug break-words'>
                      {idx + 1}. {q.field.label}
                    </div>
                    <div className='text-[11px] text-muted-foreground mt-0.5 flex flex-wrap items-center gap-2'>
                      <span>
                        {q.totalAnswered}/{submissions.length} answered
                      </span>
                      {!isOpen && topOpt && topOpt.count > 0 && (
                        <span className='truncate max-w-[220px] sm:max-w-xs text-foreground/80'>
                          • Top: <strong>{topOpt.label}</strong> ({topOpt.percentage}%)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <Badge variant='outline' className='text-[10px] shrink-0'>
                  {q.field.type}
                </Badge>
              </button>

              {isOpen && (
                <CardContent className='pt-3 pb-4 border-t space-y-2.5 text-xs bg-muted/10'>
                  {q.optionStats.length > 0 ? (
                    <>
                      {q.optionStats.map((opt) => (
                        <div key={opt.label} className='space-y-1'>
                          <div className='flex items-center justify-between gap-2'>
                            <span className='font-medium break-words'>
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
                          <div className='space-y-1 max-h-28 overflow-y-auto'>
                            {q.recentTexts.map((txt, tIdx) => (
                              <div
                                key={tIdx}
                                className='rounded bg-muted/50 px-2 py-1 text-[11px] break-words'
                              >
                                {txt}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : q.recentTexts.length > 0 ? (
                    <div className='space-y-1.5 max-h-48 overflow-y-auto pr-1'>
                      {q.recentTexts.map((txt, tIdx) => (
                        <div
                          key={tIdx}
                          className='rounded-md border bg-background px-2.5 py-1.5 text-xs break-words'
                        >
                          {txt}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <CardDescription className='text-xs italic'>
                      No answers yet.
                    </CardDescription>
                  )}
                </CardContent>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
