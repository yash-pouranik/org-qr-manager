import { useMemo, useState } from 'react'
import {
  Award,
  BarChart3,
  Calendar,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Languages,
  Printer,
  Search as SearchIcon,
  Table2,
  UserCheck,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FormItem, FormSubmissionItem } from '@/services/form-service'
import {
  exportResponsesCsv,
  exportResponsesExcel,
  getAnswerText,
  printResponsesReport,
} from '../utils/response-utils'
import { ResponsesSummaryView } from './responses-summary-view'
import { ResponsesMatrixView } from './responses-matrix-view'
import { ResponsesInspectorView } from './responses-inspector-view'

interface FormResponsesTabProps {
  form: FormItem
  submissions: FormSubmissionItem[]
}

type ViewMode = 'summary' | 'matrix' | 'individual'
type SortMode = 'newest' | 'oldest' | 'score_desc' | 'score_asc'

export function FormResponsesTab({ form, submissions }: FormResponsesTabProps) {
  const isQuiz = Boolean(form.settings?.is_quiz)
  const [viewMode, setViewMode] = useState<ViewMode>('summary')
  const [search, setSearch] = useState('')
  const [langFilter, setLangFilter] = useState<'all' | 'en' | 'hi'>('all')
  const [sortMode, setSortMode] = useState<SortMode>('newest')
  const [inspectorIdx, setInspectorIdx] = useState(0)

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    const list = submissions.filter((s) => {
      if (langFilter !== 'all' && s.language !== langFilter) return false
      if (!q) return true
      return (
        (s.respondent_label || '').toLowerCase().includes(q) ||
        (s.answers || []).some((a) => getAnswerText(a).toLowerCase().includes(q))
      )
    })

    const sorted = [...list]
    sorted.sort((a, b) => {
      if (sortMode === 'oldest') {
        return new Date(a.submitted_at || 0).getTime() - new Date(b.submitted_at || 0).getTime()
      }
      if (sortMode === 'score_desc') {
        return Number(b.total_score ?? 0) - Number(a.total_score ?? 0)
      }
      if (sortMode === 'score_asc') {
        return Number(a.total_score ?? 0) - Number(b.total_score ?? 0)
      }
      return new Date(b.submitted_at || 0).getTime() - new Date(a.submitted_at || 0).getTime()
    })
    return sorted
  }, [submissions, search, langFilter, sortMode])

  const analytics = useMemo(() => {
    const total = submissions.length
    const hindiCount = submissions.filter((s) => s.language === 'hi').length
    const todayStr = new Date().toISOString().slice(0, 10)
    const todayCount = submissions.filter(
      (s) => String(s.submitted_at || '').slice(0, 10) === todayStr
    ).length

    const scoredSubs = submissions.filter((s) => typeof s.total_score === 'number')
    const avgScore =
      scoredSubs.length > 0
        ? Math.round(
            (scoredSubs.reduce((sum, s) => sum + Number(s.total_score || 0), 0) /
              scoredSubs.length) *
              100
          ) / 100
        : 0

    return { total, hindiCount, englishCount: total - hindiCount, todayCount, avgScore }
  }, [submissions])

  const handleInspect = (idx: number) => {
    setInspectorIdx(idx)
    setViewMode('individual')
  }

  const handleExport = (type: 'xlsx' | 'csv' | 'pdf') => {
    if (filtered.length === 0) {
      toast.error('No responses available to export.')
      return
    }
    try {
      if (type === 'xlsx') {
        exportResponsesExcel(form, filtered)
        toast.success(`Exported ${filtered.length} responses to Excel (.xlsx)!`)
      } else if (type === 'csv') {
        exportResponsesCsv(form, filtered)
        toast.success(`Exported ${filtered.length} responses to CSV!`)
      } else {
        printResponsesReport(form, filtered)
      }
    } catch (err: any) {
      toast.error(err?.message || 'Export failed')
    }
  }

  return (
    <div className='space-y-4'>
      {/* Summary KPIs */}
      <div className={`grid grid-cols-2 gap-3 ${isQuiz ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        <Card className='border-border/60'>
          <CardHeader className='p-3 sm:p-4 pb-2'>
            <CardDescription className='text-[11px] sm:text-xs flex items-center gap-1.5'>
              <Users className='size-3.5 text-primary shrink-0' /> Total Responses
            </CardDescription>
            <CardTitle className='text-xl sm:text-2xl font-bold'>{analytics.total}</CardTitle>
          </CardHeader>
        </Card>
        <Card className='border-border/60'>
          <CardHeader className='p-3 sm:p-4 pb-2'>
            <CardDescription className='text-[11px] sm:text-xs flex items-center gap-1.5'>
              <Calendar className='size-3.5 text-emerald-600 shrink-0' /> Today
            </CardDescription>
            <CardTitle className='text-xl sm:text-2xl font-bold'>{analytics.todayCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card className='border-border/60 col-span-2 sm:col-span-1'>
          <CardHeader className='p-3 sm:p-4 pb-2'>
            <CardDescription className='text-[11px] sm:text-xs flex items-center gap-1.5'>
              <Languages className='size-3.5 text-amber-600 shrink-0' /> Language Split
            </CardDescription>
            <CardTitle className='text-base sm:text-lg font-bold'>
              EN: {analytics.englishCount} • हिंदी: {analytics.hindiCount}
            </CardTitle>
          </CardHeader>
        </Card>
        {isQuiz && (
          <Card className='border-border/60 col-span-2 sm:col-span-1'>
            <CardHeader className='p-3 sm:p-4 pb-2'>
              <CardDescription className='text-[11px] sm:text-xs flex items-center gap-1.5'>
                <Award className='size-3.5 text-primary shrink-0' /> Avg Score
              </CardDescription>
              <CardTitle className='text-xl sm:text-2xl font-bold'>{analytics.avgScore} pts</CardTitle>
            </CardHeader>
          </Card>
        )}
      </div>

      {/* Filters + Export Toolbar */}
      <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-xl border bg-card p-3'>
        <div className='grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2'>
          <div className='relative col-span-2 sm:w-52'>
            <SearchIcon className='absolute left-2.5 top-2.5 size-3.5 text-muted-foreground' />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder='Search responses...'
              className='h-8 pl-8 text-xs w-full'
            />
          </div>

          <Select
            value={langFilter}
            onValueChange={(v) => setLangFilter(v as 'all' | 'en' | 'hi')}
          >
            <SelectTrigger className='h-8 w-full sm:w-28 text-xs'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>All Langs</SelectItem>
              <SelectItem value='en'>English</SelectItem>
              <SelectItem value='hi'>हिंदी</SelectItem>
            </SelectContent>
          </Select>

          <Select value={sortMode} onValueChange={(v) => setSortMode(v as SortMode)}>
            <SelectTrigger className='h-8 w-full sm:w-36 text-xs'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='newest'>Newest First</SelectItem>
              <SelectItem value='oldest'>Oldest First</SelectItem>
              {isQuiz && <SelectItem value='score_desc'>Highest Score</SelectItem>}
              {isQuiz && <SelectItem value='score_asc'>Lowest Score</SelectItem>}
            </SelectContent>
          </Select>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type='button' size='sm' variant='outline' className='h-8 w-full sm:w-auto gap-1.5 text-xs'>
              <Download className='size-3.5' />
              Export ({filtered.length})
              <ChevronDown className='size-3.5 opacity-60' />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' className='w-52 text-xs'>
            <DropdownMenuItem onClick={() => handleExport('xlsx')} className='gap-2 cursor-pointer'>
              <FileSpreadsheet className='size-3.5 text-emerald-600' />
              <span>Excel Workbook (.xlsx)</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleExport('csv')} className='gap-2 cursor-pointer'>
              <FileText className='size-3.5 text-blue-600' />
              <span>Filtered CSV (.csv)</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleExport('pdf')} className='gap-2 cursor-pointer'>
              <Printer className='size-3.5 text-amber-600' />
              <span>Print / Save as PDF</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* 3 Response View Modes */}
      <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
        <div className='overflow-x-auto pb-1'>
          <TabsList className='w-full sm:w-auto inline-flex'>
            <TabsTrigger value='summary' className='flex-1 sm:flex-initial gap-1.5 text-xs'>
              <BarChart3 className='size-3.5' /> Summary
            </TabsTrigger>
            <TabsTrigger value='matrix' className='flex-1 sm:flex-initial gap-1.5 text-xs'>
              <Table2 className='size-3.5' /> Table ({filtered.length})
            </TabsTrigger>
            <TabsTrigger value='individual' className='flex-1 sm:flex-initial gap-1.5 text-xs'>
              <UserCheck className='size-3.5' /> Individual
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value='summary' className='pt-3'>
          <ResponsesSummaryView form={form} submissions={filtered} />
        </TabsContent>

        <TabsContent value='matrix' className='pt-3'>
          <ResponsesMatrixView
            form={form}
            submissions={filtered}
            onInspect={handleInspect}
          />
        </TabsContent>

        <TabsContent value='individual' className='pt-3'>
          <ResponsesInspectorView
            form={form}
            submissions={filtered}
            activeIndex={inspectorIdx}
            onIndexChange={setInspectorIdx}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
