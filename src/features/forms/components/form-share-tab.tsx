import { useState } from 'react'
import {
  Copy,
  ExternalLink,
  QrCode,
  Play,
  Pause,
  Lock,
  Save,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { qrService } from '@/services/qr-service'
import { FormItem, formService } from '@/services/form-service'

interface FormShareTabProps {
  form: FormItem
  onUpdated: () => void
}

export function FormShareTab({ form, onUpdated }: FormShareTabProps) {
  const [slug, setSlug] = useState(form.slug)
  const [slugCheck, setSlugCheck] = useState<{ available?: boolean; reason?: string }>({})
  const [onePerContact, setOnePerContact] = useState(
    Boolean(form.settings?.one_response_per_contact)
  )
  const [isQuiz, setIsQuiz] = useState(Boolean(form.settings?.is_quiz))
  const [showScoreToRespondent, setShowScoreToRespondent] = useState(
    Boolean(form.settings?.show_score_to_respondent)
  )
  const [thankYouEn, setThankYouEn] = useState(
    form.settings?.thank_you_message || 'Thank you! Your response has been recorded.'
  )
  const [thankYouHi, setThankYouHi] = useState(
    form.settings?.thank_you_message_hi ||
      'धन्यवाद! आपका उत्तर सफलतापूर्वक दर्ज कर लिया गया है।'
  )
  const [isSaving, setIsSaving] = useState(false)
  const [isCreatingQr, setIsCreatingQr] = useState(false)
  const [createdQrUrl, setCreatedQrUrl] = useState<string | null>(null)

  const publicUrl = `${window.location.origin}/f/${form.slug}`

  const handleCopy = () => {
    navigator.clipboard.writeText(publicUrl)
    toast.success('Copied public form link!')
  }

  const handleCreateQr = async () => {
    try {
      setIsCreatingQr(true)
      const qr = await qrService.create({
        name: `Form: ${form.title}`,
        category: 'dynamic',
        type: 'dynamic_url',
        destinationUrl: publicUrl,
        departmentId: form.department_id,
      })
      setCreatedQrUrl(qr.shortUrl || publicUrl)
      toast.success(`Dynamic QR Code created for "${form.title}"!`)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create QR code')
    } finally {
      setIsCreatingQr(false)
    }
  }

  const handleStatusChange = async (status: FormItem['status']) => {
    try {
      await formService.update(form.id, { status })
      toast.success(`Form status updated to ${status}.`)
      onUpdated()
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update status')
    }
  }

  const handleCheckSlug = async (val: string) => {
    setSlug(val)
    if (val.trim().length < 3) {
      setSlugCheck({ available: false, reason: 'Minimum 3 characters required' })
      return
    }
    try {
      const res = await formService.checkSlug(val, form.id)
      setSlugCheck({ available: res.available, reason: res.reason })
    } catch {
      setSlugCheck({})
    }
  }

  const handleSaveSettings = async () => {
    if (slugCheck.available === false) {
      toast.error(slugCheck.reason || 'Slug is unavailable')
      return
    }
    try {
      setIsSaving(true)
      await formService.update(form.id, {
        slug: slug.trim(),
        settings: {
          ...form.settings,
          one_response_per_contact: onePerContact,
          is_quiz: isQuiz,
          show_score_to_respondent: isQuiz ? showScoreToRespondent : false,
          thank_you_message: thankYouEn.trim(),
          thank_you_message_hi: thankYouHi.trim(),
        },
      })
      toast.success('Share & form settings saved!')
      onUpdated()
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save settings')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className='space-y-6 max-w-3xl'>
      {/* Publish & Share Link */}
      <Card className='border-border/60'>
        <CardHeader>
          <CardTitle className='text-sm font-semibold'>Publish &amp; Share Link</CardTitle>
          <CardDescription className='text-xs'>
            Control live access and generate a trackable Dynamic QR code pointing to this form.
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-4 text-xs'>
          <div className='flex flex-wrap items-center gap-2'>
            <Input value={publicUrl} readOnly className='font-mono text-xs flex-1 min-w-[220px]' />
            <Button type='button' size='sm' variant='outline' onClick={handleCopy} className='gap-1.5'>
              <Copy className='size-3.5' /> Copy
            </Button>
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={() => window.open(publicUrl, '_blank')}
              className='gap-1.5'
            >
              <ExternalLink className='size-3.5' /> Open
            </Button>
            <Button
              type='button'
              size='sm'
              onClick={handleCreateQr}
              disabled={isCreatingQr}
              className='gap-1.5'
            >
              <QrCode className='size-3.5' />
              {isCreatingQr ? 'Creating QR...' : 'Create QR Code'}
            </Button>
          </div>

          {createdQrUrl && (
            <div className='rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300'>
              Dynamic QR created! Short link: <strong className='font-mono'>{createdQrUrl}</strong>{' '}
              (Manage &amp; download PNG/SVG from QR Directory).
            </div>
          )}

          <div className='flex flex-wrap items-center gap-2 pt-2 border-t'>
            {form.status !== 'published' && (
              <Button
                type='button'
                size='sm'
                onClick={() => handleStatusChange('published')}
                className='gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white'
              >
                <Play className='size-3.5' /> Publish Live
              </Button>
            )}
            {form.status === 'published' && (
              <Button
                type='button'
                size='sm'
                variant='secondary'
                onClick={() => handleStatusChange('paused')}
                className='gap-1.5'
              >
                <Pause className='size-3.5' /> Pause Form
              </Button>
            )}
            {form.status !== 'closed' && (
              <Button
                type='button'
                size='sm'
                variant='outline'
                onClick={() => handleStatusChange('closed')}
                className='gap-1.5'
              >
                <Lock className='size-3.5' /> Close Form
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Slug & Submission Settings */}
      <Card className='border-border/60'>
        <CardHeader>
          <CardTitle className='text-sm font-semibold'>Form URL &amp; Response Settings</CardTitle>
        </CardHeader>
        <CardContent className='space-y-4 text-xs'>
          <div className='space-y-1.5'>
            <Label>Unique URL Slug</Label>
            <div className='flex items-center gap-2'>
              <span className='text-muted-foreground font-mono'>/f/</span>
              <Input
                value={slug}
                onChange={(e) => handleCheckSlug(e.target.value)}
                className='font-mono'
              />
            </div>
            {slugCheck.available === true && (
              <p className='text-[11px] text-emerald-600 flex items-center gap-1'>
                <CheckCircle2 className='size-3' /> Slug available
              </p>
            )}
            {slugCheck.available === false && slugCheck.reason && (
              <p className='text-[11px] text-destructive flex items-center gap-1'>
                <AlertCircle className='size-3' /> {slugCheck.reason}
              </p>
            )}
          </div>

          <div className='flex items-center justify-between rounded-lg border p-3'>
            <div>
              <div className='font-medium'>Limit 1 Response per Phone / Email</div>
              <div className='text-[11px] text-muted-foreground'>
                Blocks duplicate submissions using the same phone number or email.
              </div>
            </div>
            <Switch checked={onePerContact} onCheckedChange={setOnePerContact} />
          </div>

          <div className='space-y-3 rounded-lg border p-3'>
            <div className='flex items-center justify-between'>
              <div>
                <div className='font-medium'>Quiz / Point-Based Scoring</div>
                <div className='text-[11px] text-muted-foreground'>
                  Assign points directly to choice options in the Builder. Selected option points add up automatically.
                </div>
              </div>
              <Switch checked={isQuiz} onCheckedChange={setIsQuiz} />
            </div>

            {isQuiz && (
              <div className='flex items-center justify-between border-t pt-2.5'>
                <div>
                  <div className='font-medium'>Show Score After Submission</div>
                  <div className='text-[11px] text-muted-foreground'>
                    Display total points earned to the respondent on the Thank You screen.
                  </div>
                </div>
                <Switch
                  checked={showScoreToRespondent}
                  onCheckedChange={setShowScoreToRespondent}
                />
              </div>
            )}
          </div>

          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label>Thank You Message (English)</Label>
              <Textarea
                value={thankYouEn}
                onChange={(e) => setThankYouEn(e.target.value)}
                rows={2}
              />
            </div>
            <div className='space-y-1.5'>
              <Label>Thank You Message (हिंदी)</Label>
              <Textarea
                value={thankYouHi}
                onChange={(e) => setThankYouHi(e.target.value)}
                rows={2}
              />
            </div>
          </div>

          <Button type='button' size='sm' onClick={handleSaveSettings} disabled={isSaving} className='gap-1.5'>
            <Save className='size-3.5' /> {isSaving ? 'Saving...' : 'Save Settings'}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
