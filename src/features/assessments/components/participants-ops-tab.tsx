import { useState, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Upload, RotateCcw, Search as SearchIcon, Clock, AlertCircle, CheckCircle2, Mail, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AssessmentItem, ParticipantItem, assessmentService } from '@/services/assessment-service'

interface ParticipantsOpsTabProps {
  assessment: AssessmentItem
  participants: ParticipantItem[]
  onRefresh: () => void
}

function parseCsvRows(raw: string): Array<{ name: string; phone?: string; email?: string }> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return []

  const firstLower = lines[0].toLowerCase()
  const hasHeader =
    firstLower.includes('name') || firstLower.includes('phone') || firstLower.includes('email')
  const startIdx = hasHeader ? 1 : 0

  const rows: Array<{ name: string; phone?: string; email?: string }> = []
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
    const name = cols[0] || ''
    const col1 = cols[1] || ''
    const col2 = cols[2] || ''

    // Auto-detect if col1 is email or phone
    if (col1.includes('@')) {
      rows.push({ name, email: col1, phone: col2 })
    } else {
      rows.push({ name, phone: col1, email: col2 })
    }
  }
  return rows
}

export function ParticipantsOpsTab({
  assessment,
  participants,
  onRefresh,
}: ParticipantsOpsTabProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [csvText, setCsvText] = useState('')
  const [search, setSearch] = useState('')
  const [sendEmails, setSendEmails] = useState(true)
  const [isSendingInvites, setIsSendingInvites] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [importReport, setImportReport] = useState<{
    importedCount: number
    rejectedCount: number
    queuedEmailCount?: number
    rejected: Array<{ row: number; name: string; phone?: string; email?: string; reason: string }>
  } | null>(null)

  const { data: emailStatus, refetch: refetchEmailStatus } = useQuery({
    queryKey: ['assessment-email-status', assessment.id],
    queryFn: () => assessmentService.getEmailStatus(assessment.id),
    refetchInterval: (query) => (query.state.data?.isProcessing ? 3000 : false),
  })

  const [extendEndAt, setExtendEndAt] = useState(() => {
    const d = assessment.settings?.end_at ? new Date(assessment.settings.end_at) : new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  })
  const [isExtending, setIsExtending] = useState(false)

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      setCsvText(String(ev.target?.result || ''))
    }
    reader.readAsText(file)
  }

  const handleImport = async () => {
    const parsed = parseCsvRows(csvText)
    if (parsed.length === 0) {
      toast.error('Please paste or upload valid CSV rows (Name, Phone, Email).')
      return
    }
    try {
      setIsImporting(true)
      const report = await assessmentService.importParticipants(assessment.id, parsed, sendEmails)
      setImportReport(report)
      const emailMsg =
        sendEmails && report.queuedEmailCount
          ? ` • ${report.queuedEmailCount} invite email(s) queued.`
          : ''
      toast.success(
        `Imported ${report.importedCount} participants (${report.rejectedCount} rejected)${emailMsg}`
      )
      setCsvText('')
      onRefresh()
      refetchEmailStatus()
    } catch (err: any) {
      toast.error(err.message || 'CSV import failed')
    } finally {
      setIsImporting(false)
    }
  }

  const handleSendInvites = async () => {
    try {
      setIsSendingInvites(true)
      const res = await assessmentService.sendInvites(assessment.id)
      toast.success(`Queued ${res.queuedCount} invitation email(s) for background dispatch.`)
      refetchEmailStatus()
    } catch (err: any) {
      toast.error(err.message || 'Failed to queue email invites')
    } finally {
      setIsSendingInvites(false)
    }
  }

  const handleResetAttempt = async (p: ParticipantItem) => {
    if (!confirm(`Reset attempt for "${p.name}"? This clears their current progress/submission.`)) {
      return
    }
    try {
      await assessmentService.resetParticipantAttempt(assessment.id, p.id)
      toast.success(`Reset attempt for ${p.name}`)
      onRefresh()
    } catch (err: any) {
      toast.error(err.message || 'Failed to reset attempt')
    }
  }

  const handleExtendEnd = async () => {
    try {
      setIsExtending(true)
      await assessmentService.extendEndAt(assessment.id, new Date(extendEndAt).toISOString())
      toast.success('Assessment entry window (end_at) extended!')
      onRefresh()
    } catch (err: any) {
      toast.error(err.message || 'Failed to extend end time')
    } finally {
      setIsExtending(false)
    }
  }

  const filtered = participants.filter((p) => {
    const q = search.toLowerCase()
    return (
      p.name.toLowerCase().includes(q) ||
      (p.phone || '').toLowerCase().includes(q) ||
      (p.email || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className='space-y-6'>
      {/* Test-Day Ops: Extend Window */}
      <Card className='border-border/60'>
        <CardHeader className='pb-3'>
          <CardTitle className='text-sm font-semibold flex items-center gap-2'>
            <Clock className='size-4 text-primary' />
            Test-Day Ops: Extend Entry Window (end_at)
          </CardTitle>
          <CardDescription className='text-xs'>
            Extend the last allowed start time live without affecting locked questions.
          </CardDescription>
        </CardHeader>
        <CardContent className='flex flex-wrap items-end gap-3'>
          <div className='space-y-1'>
            <Label className='text-xs'>New Last Allowed Start Time</Label>
            <Input
              type='datetime-local'
              value={extendEndAt}
              onChange={(e) => setExtendEndAt(e.target.value)}
              className='w-[220px] text-xs'
            />
          </div>
          <Button size='sm' onClick={handleExtendEnd} disabled={isExtending} className='text-xs'>
            {isExtending ? 'Updating...' : 'Extend Window'}
          </Button>
        </CardContent>
      </Card>

      {/* Bulk CSV Importer */}
      <Card className='border-border/60'>
        <CardHeader className='pb-3'>
          <CardTitle className='text-sm font-semibold'>
            Import Participants (800+ CSV Ready)
          </CardTitle>
          <CardDescription className='text-xs'>
            Format: <code>Name, Phone, Email</code> (at least Phone or Email required). Phone numbers are normalized to last 10 digits and duplicates are rejected automatically. TTL expiry = <code>end_at + 7 days</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-3'>
          <div className='flex items-center gap-2'>
            <input
              ref={fileRef}
              type='file'
              accept='.csv,text/csv'
              onChange={handleFileUpload}
              className='hidden'
              id='csv-participant-upload'
            />
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => fileRef.current?.click()}
              className='gap-1.5 text-xs'
            >
              <Upload className='size-3.5' /> Upload CSV File
            </Button>
          </div>

          <Textarea
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={'Name,Phone,Email\nRahul Sharma,+91 9876543210,\nPriya Patel,9876543211,priya@example.com'}
            rows={5}
            className='font-mono text-xs'
          />

          <div className='flex flex-wrap items-center justify-between gap-3 pt-1'>
            <div className='flex items-center gap-2'>
              <Switch
                id='send-invite-emails'
                checked={sendEmails}
                onCheckedChange={setSendEmails}
              />
              <Label htmlFor='send-invite-emails' className='text-xs cursor-pointer'>
                Automatically queue invitation emails for imported participants
              </Label>
            </div>
            <Button
              type='button'
              size='sm'
              onClick={handleImport}
              disabled={isImporting || !csvText.trim()}
              className='text-xs'
            >
              {isImporting ? 'Importing...' : 'Import & Normalize Participants'}
            </Button>
          </div>

          {importReport && (
            <div className='rounded-lg border p-3 text-xs space-y-2 bg-muted/20'>
              <div className='flex flex-wrap items-center gap-4'>
                <span className='flex items-center gap-1 text-emerald-600 font-semibold'>
                  <CheckCircle2 className='size-4' /> Imported: {importReport.importedCount}
                </span>
                <span className='flex items-center gap-1 text-amber-600 font-semibold'>
                  <AlertCircle className='size-4' /> Rejected: {importReport.rejectedCount}
                </span>
                {typeof importReport.queuedEmailCount === 'number' && importReport.queuedEmailCount > 0 && (
                  <span className='flex items-center gap-1 text-primary font-semibold'>
                    <Mail className='size-4' /> Emails Queued: {importReport.queuedEmailCount}
                  </span>
                )}
              </div>
              {importReport.rejected.length > 0 && (
                <div className='max-h-36 overflow-y-auto border-t pt-2 space-y-1 text-[11px] text-muted-foreground'>
                  {importReport.rejected.map((r, i) => (
                    <div key={i}>
                      Row {r.row} ({r.name} / {r.phone || r.email}):{' '}
                      <span className='text-destructive'>{r.reason}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Participant Roster & Reset Attempt */}
      <Card className='border-border/60'>
        <CardHeader className='pb-3'>
          <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
            <div className='space-y-1'>
              <CardTitle className='text-sm font-semibold'>
                Registered Participants ({participants.length})
              </CardTitle>
              {emailStatus && (emailStatus.pending > 0 || emailStatus.sent > 0 || emailStatus.failed > 0 || emailStatus.isProcessing) && (
                <div className='flex flex-wrap items-center gap-2 text-[11px]'>
                  {emailStatus.isProcessing && (
                    <span className='inline-flex items-center gap-1 text-amber-600 font-medium'>
                      <Loader2 className='size-3 animate-spin' /> Sending...
                    </span>
                  )}
                  <Badge variant='outline' className='text-[10px]'>
                    Pending: {emailStatus.pending}
                  </Badge>
                  <Badge variant='secondary' className='text-[10px] text-emerald-700'>
                    Sent: {emailStatus.sent}
                  </Badge>
                  {emailStatus.failed > 0 && (
                    <Badge variant='destructive' className='text-[10px]'>
                      Failed: {emailStatus.failed}
                    </Badge>
                  )}
                </div>
              )}
            </div>
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                type='button'
                size='sm'
                variant='outline'
                onClick={handleSendInvites}
                disabled={isSendingInvites || !participants.some((p) => Boolean(p.email))}
                className='h-8 gap-1.5 text-xs'
              >
                {isSendingInvites ? (
                  <Loader2 className='size-3.5 animate-spin' />
                ) : (
                  <Mail className='size-3.5' />
                )}
                Send Email Invites
              </Button>
              <div className='relative w-full sm:w-56'>
                <SearchIcon className='absolute left-2.5 top-2.5 size-3.5 text-muted-foreground' />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder='Search name, phone, email...'
                  className='h-8 pl-8 text-xs'
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className='text-xs text-muted-foreground py-6 text-center'>
              No participants found.
            </p>
          ) : (
            <div className='divide-y divide-border/60 max-h-[420px] overflow-y-auto'>
              {filtered.map((p) => (
                <div
                  key={p.id}
                  className='flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between text-xs'
                >
                  <div>
                    <div className='font-medium text-foreground'>{p.name}</div>
                    <div className='text-muted-foreground font-mono text-[11px]'>
                      {p.phone_normalized || p.phone || '—'} {p.email ? `• ${p.email}` : ''}
                    </div>
                  </div>
                  <div className='flex items-center gap-2'>
                    <Badge
                      variant={
                        p.status === 'completed'
                          ? 'default'
                          : p.status === 'started'
                            ? 'secondary'
                            : 'outline'
                      }
                      className='text-[10px] uppercase'
                    >
                      {p.status}
                    </Badge>
                    {p.status !== 'invited' && (
                      <Button
                        type='button'
                        size='sm'
                        variant='outline'
                        onClick={() => handleResetAttempt(p)}
                        className='h-7 gap-1 px-2 text-[11px]'
                        title='Reset Attempt (if phone died or network dropped)'
                      >
                        <RotateCcw className='size-3' /> Reset
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
