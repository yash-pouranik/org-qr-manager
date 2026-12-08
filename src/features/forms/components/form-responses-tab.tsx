import { useMemo, useState } from 'react'
import { Download, Eye, Search as SearchIcon, Users, Languages, Calendar } from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FormItem, FormSubmissionItem, formService } from '@/services/form-service'

interface FormResponsesTabProps {
  form: FormItem
  submissions: FormSubmissionItem[]
}

export function FormResponsesTab({ form, submissions }: FormResponsesTabProps) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<FormSubmissionItem | null>(null)

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    if (!q) return submissions
    return submissions.filter(
      (s) =>
        (s.respondent_label || '').toLowerCase().includes(q) ||
        (s.answers || []).some((a) => String(a.value || '').toLowerCase().includes(q))
    )
  }, [submissions, search])

  const analytics = useMemo(() => {
    const total = submissions.length
    const hindiCount = submissions.filter((s) => s.language === 'hi').length
    const todayStr = new Date().toISOString().slice(0, 10)
    const todayCount = submissions.filter(
      (s) => String(s.submitted_at || '').slice(0, 10) === todayStr
    ).length

    const byDate = new Map<string, number>()
    for (const s of submissions) {
      const d = String(s.submitted_at || '').slice(0, 10)
      if (d) byDate.set(d, (byDate.get(d) || 0) + 1)
    }
    const chartData = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, count]) => ({ date: date.slice(5), count }))

    return { total, hindiCount, englishCount: total - hindiCount, todayCount, chartData }
  }, [submissions])

  return (
    <div className='space-y-6'>
      {/* Summary KPIs */}
      <div className='grid gap-4 sm:grid-cols-3'>
        <Card className='border-border/60'>
          <CardHeader className='pb-2'>
            <CardDescription className='text-xs flex items-center gap-1.5'>
              <Users className='size-3.5 text-primary' /> Total Responses
            </CardDescription>
            <CardTitle className='text-2xl font-bold'>{analytics.total}</CardTitle>
          </CardHeader>
        </Card>
        <Card className='border-border/60'>
          <CardHeader className='pb-2'>
            <CardDescription className='text-xs flex items-center gap-1.5'>
              <Calendar className='size-3.5 text-emerald-600' /> Today
            </CardDescription>
            <CardTitle className='text-2xl font-bold'>{analytics.todayCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card className='border-border/60'>
          <CardHeader className='pb-2'>
            <CardDescription className='text-xs flex items-center gap-1.5'>
              <Languages className='size-3.5 text-amber-600' /> Language Split
            </CardDescription>
            <CardTitle className='text-lg font-bold'>
              EN: {analytics.englishCount} • हिंदी: {analytics.hindiCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Daily Trend Chart */}
      {analytics.chartData.length > 0 && (
        <Card className='border-border/60'>
          <CardHeader className='pb-2'>
            <CardTitle className='text-sm font-semibold'>Daily Submissions</CardTitle>
          </CardHeader>
          <CardContent className='h-56'>
            <ResponsiveContainer width='100%' height='100%'>
              <BarChart data={analytics.chartData}>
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

      {/* Table */}
      <Card className='border-border/60'>
        <CardHeader className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <div>
            <CardTitle className='text-sm font-semibold'>
              Form Responses ({filtered.length})
            </CardTitle>
            <CardDescription className='text-xs'>
              Click View to inspect full submission details or export everything to CSV.
            </CardDescription>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <div className='relative w-56'>
              <SearchIcon className='absolute left-2.5 top-2.5 size-3.5 text-muted-foreground' />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder='Search responses...'
                className='h-8 pl-8 text-xs'
              />
            </div>
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={() =>
                formService
                  .downloadExportCsv(form.id, form.slug)
                  .catch((err: any) => toast.error(err?.message || 'Export failed'))
              }
              className='h-8 gap-1.5 text-xs'
            >
              <Download className='size-3.5' /> Export CSV
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {filtered.length === 0 ? (
            <p className='text-xs text-muted-foreground py-8 text-center'>
              No submissions recorded yet.
            </p>
          ) : (
            <div className='overflow-x-auto'>
              <table className='w-full text-xs text-left'>
                <thead className='border-b text-muted-foreground'>
                  <tr>
                    <th className='py-2 pr-3'>#</th>
                    <th className='py-2 pr-3'>Respondent</th>
                    <th className='py-2 pr-3'>Language</th>
                    <th className='py-2 pr-3'>Submitted At</th>
                    <th className='py-2 text-right'>Action</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-border/60'>
                  {filtered.map((sub, idx) => (
                    <tr key={sub.id} className='hover:bg-muted/30'>
                      <td className='py-2.5 pr-3 font-mono'>{idx + 1}</td>
                      <td className='py-2.5 pr-3 font-medium'>{sub.respondent_label}</td>
                      <td className='py-2.5 pr-3'>
                        <Badge variant='outline' className='text-[10px]'>
                          {sub.language === 'hi' ? 'हिंदी' : 'EN'}
                        </Badge>
                      </td>
                      <td className='py-2.5 pr-3 text-muted-foreground'>
                        {new Date(sub.submitted_at).toLocaleString()}
                      </td>
                      <td className='py-2.5 text-right'>
                        <Button
                          type='button'
                          size='sm'
                          variant='outline'
                          onClick={() => setSelected(sub)}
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

      {/* Response Detail Modal */}
      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className='sm:max-w-xl max-h-[85vh] overflow-y-auto'>
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.respondent_label} — Response</DialogTitle>
                <DialogDescription className='text-xs'>
                  Submitted {new Date(selected.submitted_at).toLocaleString()} • Language:{' '}
                  {selected.language === 'hi' ? 'हिंदी' : 'English'}
                </DialogDescription>
              </DialogHeader>
              <div className='space-y-3 pt-2 text-xs'>
                {(selected.answers || []).map((ans, idx) => (
                  <div key={ans.field_id || idx} className='rounded-lg border p-3 space-y-1'>
                    <div className='font-semibold text-muted-foreground'>{ans.label}</div>
                    <div className='text-sm text-foreground whitespace-pre-wrap'>
                      {Array.isArray(ans.value)
                        ? ans.value.join(', ') || '—'
                        : ans.value || '—'}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
