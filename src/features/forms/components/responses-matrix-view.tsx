import { Eye } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FormItem, FormSubmissionItem } from '@/services/form-service'
import { getAnswerText } from '../utils/response-utils'

interface ResponsesMatrixViewProps {
  form: FormItem
  submissions: FormSubmissionItem[]
  onInspect: (index: number) => void
}

export function ResponsesMatrixView({
  form,
  submissions,
  onInspect,
}: ResponsesMatrixViewProps) {
  const isQuiz = Boolean(form.settings?.is_quiz)
  const fields = form.fields || []

  if (submissions.length === 0) {
    return (
      <Card className='border-border/60'>
        <CardContent className='py-12 text-center text-xs text-muted-foreground'>
          No matching submissions found.
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className='border-border/60'>
      <CardContent className='p-0'>
        <div className='overflow-x-auto'>
          <table className='w-full text-xs text-left border-collapse'>
            <thead className='bg-muted/50 border-b text-muted-foreground'>
              <tr>
                <th className='py-2.5 px-3 font-semibold whitespace-nowrap'>#</th>
                <th className='py-2.5 px-3 font-semibold whitespace-nowrap'>Respondent</th>
                {isQuiz && (
                  <th className='py-2.5 px-3 font-semibold whitespace-nowrap'>Score</th>
                )}
                <th className='py-2.5 px-3 font-semibold whitespace-nowrap'>Lang</th>
                <th className='py-2.5 px-3 font-semibold whitespace-nowrap'>Submitted</th>
                {fields.map((f) => (
                  <th
                    key={f.id}
                    className='py-2.5 px-3 font-semibold min-w-[150px] max-w-[240px] truncate'
                    title={f.label}
                  >
                    {f.label}
                  </th>
                ))}
                <th className='py-2.5 px-3 text-right font-semibold whitespace-nowrap'>
                  Action
                </th>
              </tr>
            </thead>
            <tbody className='divide-y divide-border/60'>
              {submissions.map((sub, idx) => {
                const ansMap = new Map((sub.answers || []).map((a) => [a.field_id, a]))
                return (
                  <tr
                    key={sub.id}
                    onClick={() => onInspect(idx)}
                    className='hover:bg-muted/30 cursor-pointer transition-colors'
                  >
                    <td className='py-2.5 px-3 font-mono text-muted-foreground'>
                      {idx + 1}
                    </td>
                    <td className='py-2.5 px-3 font-medium whitespace-nowrap'>
                      {sub.respondent_label || 'Anonymous'}
                    </td>
                    {isQuiz && (
                      <td className='py-2.5 px-3 whitespace-nowrap'>
                        <Badge variant='secondary' className='text-[10px] font-mono'>
                          {sub.total_score ?? 0}
                          {sub.max_score ? ` / ${sub.max_score}` : ''} pts
                        </Badge>
                      </td>
                    )}
                    <td className='py-2.5 px-3 whitespace-nowrap'>
                      <Badge variant='outline' className='text-[10px]'>
                        {sub.language === 'hi' ? 'हिंदी' : 'EN'}
                      </Badge>
                    </td>
                    <td className='py-2.5 px-3 text-muted-foreground whitespace-nowrap'>
                      {new Date(sub.submitted_at).toLocaleString()}
                    </td>
                    {fields.map((f) => {
                      const val = getAnswerText(ansMap.get(f.id))
                      return (
                        <td
                          key={f.id}
                          className='py-2.5 px-3 max-w-[240px] truncate'
                          title={val}
                        >
                          {val || <span className='text-muted-foreground/50'>—</span>}
                        </td>
                      )
                    })}
                    <td
                      className='py-2.5 px-3 text-right whitespace-nowrap'
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        type='button'
                        size='sm'
                        variant='outline'
                        onClick={() => onInspect(idx)}
                        className='h-7 gap-1 px-2.5 text-[11px]'
                      >
                        <Eye className='size-3.5' /> Inspect
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
