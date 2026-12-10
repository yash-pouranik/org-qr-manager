import { ChevronLeft, ChevronRight, Printer } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FormItem, FormSubmissionItem } from '@/services/form-service'
import { getAnswerPoints, getAnswerText, printResponsesReport } from '../utils/response-utils'

interface ResponsesInspectorViewProps {
  form: FormItem
  submissions: FormSubmissionItem[]
  activeIndex: number
  onIndexChange: (nextIndex: number) => void
}

export function ResponsesInspectorView({
  form,
  submissions,
  activeIndex,
  onIndexChange,
}: ResponsesInspectorViewProps) {
  const isQuiz = Boolean(form.settings?.is_quiz)

  if (submissions.length === 0) {
    return (
      <Card className='border-border/60'>
        <CardContent className='py-12 text-center text-xs text-muted-foreground'>
          No submissions available to inspect.
        </CardContent>
      </Card>
    )
  }

  const safeIndex = Math.min(Math.max(0, activeIndex), submissions.length - 1)
  const sub = submissions[safeIndex]
  const ansMap = new Map((sub.answers || []).map((a) => [a.field_id, a]))

  return (
    <div className='space-y-4'>
      {/* Navigation Bar */}
      <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3'>
        <div className='flex items-center gap-2'>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={safeIndex === 0}
            onClick={() => onIndexChange(safeIndex - 1)}
            className='h-8 gap-1 text-xs'
          >
            <ChevronLeft className='size-3.5' /> Prev
          </Button>
          <span className='text-xs font-medium px-2'>
            Response <span className='font-mono font-bold'>{safeIndex + 1}</span> of{' '}
            <span className='font-mono'>{submissions.length}</span>
          </span>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={safeIndex >= submissions.length - 1}
            onClick={() => onIndexChange(safeIndex + 1)}
            className='h-8 gap-1 text-xs'
          >
            Next <ChevronRight className='size-3.5' />
          </Button>
        </div>

        <Button
          type='button'
          size='sm'
          variant='outline'
          onClick={() => printResponsesReport(form, [sub])}
          className='h-8 gap-1.5 text-xs'
        >
          <Printer className='size-3.5' /> Print / PDF This Entry
        </Button>
      </div>

      {/* Individual Response Card */}
      <Card className='border-border/60'>
        <CardHeader className='border-b bg-muted/20'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div>
              <CardTitle className='text-base font-bold flex items-center gap-2'>
                <span>{sub.respondent_label || 'Anonymous'}</span>
                <Badge variant='outline' className='text-[10px]'>
                  {sub.language === 'hi' ? 'हिंदी' : 'English'}
                </Badge>
              </CardTitle>
              <CardDescription className='text-xs mt-0.5'>
                Submitted {new Date(sub.submitted_at).toLocaleString()}
              </CardDescription>
            </div>
            {isQuiz && sub.total_score !== undefined && (
              <Badge variant='secondary' className='text-sm font-mono px-3 py-1'>
                Score: {sub.total_score}
                {sub.max_score ? ` / ${sub.max_score}` : ''} pts
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className='pt-4 grid gap-3 md:grid-cols-2'>
          {(form.fields || []).map((field, idx) => {
            const ans = ansMap.get(field.id)
            const val = getAnswerText(ans)
            const pts = getAnswerPoints(form, ans)
            return (
              <div key={field.id} className='rounded-lg border p-3 space-y-1 bg-muted/10'>
                <div className='flex items-start justify-between gap-2'>
                  <div className='text-xs font-semibold text-muted-foreground leading-snug'>
                    {idx + 1}. {field.label}
                  </div>
                  {isQuiz && pts !== undefined && (
                    <Badge variant='outline' className='text-[10px] font-mono shrink-0'>
                      {pts > 0 ? `+${pts}` : pts} pts
                    </Badge>
                  )}
                </div>
                <div className='text-sm text-foreground whitespace-pre-wrap break-words'>
                  {val || <span className='text-muted-foreground italic'>—</span>}
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}
