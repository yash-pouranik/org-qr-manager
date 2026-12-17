import { useEffect, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Languages,
  Lock,
  Send,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PublicFormPayload, formService } from '@/services/form-service'
import { parseFieldHelper } from './utils/field-doc-utils'

type Lang = 'en' | 'hi'

function isOtherOption(opt: { text: string; text_hi?: string }): boolean {
  const en = opt.text.trim().toLowerCase()
  const hi = (opt.text_hi || '').trim()
  return (
    en === 'other' ||
    en === 'others' ||
    en.startsWith('other (') ||
    hi === 'अन्य'
  )
}

const COPY = {
  en: {
    badge: 'Organization Form Portal',
    loading: 'Loading Form...',
    unavailable: 'Form Unavailable',
    invalid: 'Invalid form link.',
    pausedTitle: 'Form Paused',
    notOpenTitle: 'Form Not Open Yet',
    draftDesc: 'This form is currently in draft mode.',
    pausedDesc: 'This form is temporarily paused by the administrator.',
    closedTitle: 'Form Closed',
    closedDesc: 'This form is no longer accepting responses.',
    submittedTitle: 'Response Submitted!',
    chooseLang: 'Preferred Language',
    selectOption: 'Select an option...',
    submit: 'Submit Response',
    submitting: 'Submitting...',
    yourScore: 'Your Score',
    points: 'pts',
    otherPlaceholder: 'Please specify...',
    otherRequiredErr: (label: string) => `Please specify your "Other" answer for: ${label}`,
    reviewTitle: 'Review Your Response',
    reviewDesc: 'Please verify your filled details before final submission.',
    editAnswers: 'Edit Answers',
    confirmSubmit: 'Confirm & Submit',
    notAnswered: 'Not answered',
    continueBtn: 'Continue',
    backToOverview: 'View Instructions',
    questionsCount: (n: number) => `${n} ${n === 1 ? 'Question' : 'Questions'}`,
    requiredErr: (label: string) => `Please fill in required field: ${label}`,
  },
  hi: {
    badge: 'संगठन फॉर्म पोर्टल',
    loading: 'फॉर्म लोड हो रहा है...',
    unavailable: 'फॉर्म उपलब्ध नहीं है',
    invalid: 'अमान्य फॉर्म लिंक।',
    pausedTitle: 'फॉर्म अस्थायी रूप से रोका गया है',
    notOpenTitle: 'फॉर्म अभी खुला नहीं है',
    draftDesc: 'यह फॉर्म अभी ड्राफ्ट मोड में है।',
    pausedDesc: 'यह फॉर्म व्यवस्थापक द्वारा अस्थायी रूप से रोका गया है।',
    closedTitle: 'फॉर्म बंद हो गया है',
    closedDesc: 'यह फॉर्म अब नए उत्तर स्वीकार नहीं कर रहा है।',
    submittedTitle: 'उत्तर सफलतापूर्वक जमा हो गया!',
    chooseLang: 'भाषा चुनें',
    selectOption: 'एक विकल्प चुनें...',
    submit: 'फॉर्म जमा करें',
    submitting: 'जमा किया जा रहा है...',
    yourScore: 'आपका स्कोर',
    points: 'अंक',
    otherPlaceholder: 'कृपया विवरण लिखें...',
    otherRequiredErr: (label: string) => `कृपया "${label}" के लिए "अन्य" का विवरण लिखें`,
    reviewTitle: 'अपने उत्तर की समीक्षा करें',
    reviewDesc: 'अंतिम सबमिशन से पहले अपने भरे हुए उत्तर जांच लें।',
    editAnswers: 'सुधार करें',
    confirmSubmit: 'पुष्टि करें और जमा करें',
    notAnswered: 'उत्तर नहीं दिया',
    continueBtn: 'आगे बढ़ें',
    backToOverview: 'विवरण देखें',
    questionsCount: (n: number) => `${n} प्रश्न`,
    requiredErr: (label: string) => `कृपया आवश्यक फ़ील्ड भरें: ${label}`,
  },
} as const

export function PublicFormRunner() {
  const { slug } = useParams({ strict: false }) as { slug: string }

  const [lang, setLang] = useState<Lang>(() => {
    try {
      return localStorage.getItem(`form_lang_${slug}`) === 'hi' ? 'hi' : 'en'
    } catch {
      return 'en'
    }
  })
  const updateLang = (next: Lang) => {
    setLang(next)
    try {
      localStorage.setItem(`form_lang_${slug}`, next)
    } catch {
      // Ignore storage errors in restricted webviews
    }
  }
  const t = COPY[lang]

  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<PublicFormPayload | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [answers, setAnswers] = useState<Record<string, string | string[]>>({})
  const [otherTexts, setOtherTexts] = useState<Record<string, string>>({})
  const [started, setStarted] = useState(false)
  const [pendingSubmission, setPendingSubmission] = useState<Record<string, string | string[]> | null>(
    null
  )
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null)
  const [submittedScore, setSubmittedScore] = useState<{
    total_score: number
    max_score: number
  } | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        setLoading(true)
        const data = await formService.getPublicForm(slug)
        if (active) {
          setForm(data)
          document.title = `${data.title} | Form`
        }
      } catch (err: any) {
        if (active) setLoadError(err?.message || 'Form not found')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [slug])

  const setFieldVal = (fieldId: string, val: string | string[]) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: val }))
  }

  const toggleCheckboxOption = (fieldId: string, optText: string) => {
    const curr = Array.isArray(answers[fieldId]) ? (answers[fieldId] as string[]) : []
    setFieldVal(
      fieldId,
      curr.includes(optText) ? curr.filter((v) => v !== optText) : [...curr, optText]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return

    const finalAnswers: Record<string, string | string[]> = { ...answers }

    for (const f of form.fields) {
      const val = answers[f.id]
      const empty =
        val === undefined ||
        val === null ||
        (Array.isArray(val) ? val.length === 0 : String(val).trim() === '')
      const lbl = lang === 'hi' && f.label_hi?.trim() ? f.label_hi : f.label
      if (f.required && empty) {
        toast.error(t.requiredErr(lbl))
        return
      }

      if (f.type === 'radio' || f.type === 'dropdown') {
        const selectedOpt = (f.options || []).find((o) => o.text === val)
        if (selectedOpt && isOtherOption(selectedOpt)) {
          const specified = (otherTexts[f.id] || '').trim()
          if (f.required && !specified) {
            toast.error(t.otherRequiredErr(lbl))
            return
          }
          if (specified) {
            finalAnswers[f.id] = `${selectedOpt.text}: ${specified}`
          }
        }
      } else if (f.type === 'checkbox' && Array.isArray(val)) {
        const otherOpt = (f.options || []).find(
          (o) => isOtherOption(o) && val.includes(o.text)
        )
        if (otherOpt) {
          const specified = (otherTexts[f.id] || '').trim()
          if (f.required && !specified) {
            toast.error(t.otherRequiredErr(lbl))
            return
          }
          if (specified) {
            finalAnswers[f.id] = val.map((v) =>
              v === otherOpt.text ? `${otherOpt.text}: ${specified}` : v
            )
          }
        }
      }
    }

    setPendingSubmission(finalAnswers)
  }

  const handleConfirmSubmit = async () => {
    if (!form || !pendingSubmission) return
    try {
      setIsSubmitting(true)
      const res = await formService.submitPublicForm(slug, {
        answers: pendingSubmission,
        language: lang,
      })
      setPendingSubmission(null)
      setSubmittedMsg(res.message)
      if (res.total_score !== undefined) {
        setSubmittedScore({
          total_score: res.total_score,
          max_score: res.max_score ?? 0,
        })
      }
    } catch (err: any) {
      toast.error(err?.message || 'Submission failed')
    } finally {
      setIsSubmitting(false)
    }
  }

  const formatReviewValue = (field: PublicFormPayload['fields'][number], rawVal: string | string[] | undefined): string => {
    if (rawVal === undefined || rawVal === null) return ''
    const mapSingle = (val: string) => {
      if (!val.trim()) return ''
      const colonIdx = val.indexOf(':')
      if (colonIdx > 0) {
        const prefix = val.slice(0, colonIdx).trim()
        const rest = val.slice(colonIdx + 1).trim()
        const matched = (field.options || []).find((o) => o.text === prefix)
        if (matched && lang === 'hi' && matched.text_hi?.trim()) {
          return `${matched.text_hi}: ${rest}`
        }
        return val
      }
      const matched = (field.options || []).find((o) => o.text === val)
      if (matched && lang === 'hi' && matched.text_hi?.trim()) {
        return matched.text_hi
      }
      return val
    }

    if (Array.isArray(rawVal)) {
      return rawVal.map(mapSingle).filter(Boolean).join(', ')
    }
    return mapSingle(String(rawVal))
  }

  const bgClass =
    'relative min-h-screen bg-gradient-to-br from-emerald-100 via-amber-50 to-orange-100 text-stone-900 py-14 px-4 flex flex-col items-center justify-center'

  const LanguageTogglePill = (
    <div className='fixed top-4 right-4 z-50 flex items-center gap-1 rounded-full border border-emerald-300/80 bg-white/95 p-1 shadow-md backdrop-blur-sm'>
      <Languages className='size-3.5 text-emerald-700 ml-2 mr-1' />
      <button
        type='button'
        onClick={() => updateLang('en')}
        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
          lang === 'en' ? 'bg-emerald-700 text-white' : 'text-stone-700 hover:bg-emerald-50'
        }`}
      >
        English
      </button>
      <button
        type='button'
        onClick={() => updateLang('hi')}
        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
          lang === 'hi' ? 'bg-emerald-700 text-white' : 'text-stone-700 hover:bg-emerald-50'
        }`}
      >
        हिंदी
      </button>
    </div>
  )

  if (loading) {
    return (
      <div className={bgClass}>
        {LanguageTogglePill}
        <div className='text-center space-y-3'>
          <div className='size-9 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent mx-auto' />
          <p className='text-xs font-medium text-emerald-900'>{t.loading}</p>
        </div>
      </div>
    )
  }

  if (loadError || !form) {
    return (
      <div className={bgClass}>
        {LanguageTogglePill}
        <Card className='w-full max-w-md text-center bg-white/95 border-red-200 text-stone-900 shadow-xl'>
          <CardHeader>
            <AlertTriangle className='mx-auto size-10 text-red-600 mb-2' />
            <CardTitle>{t.unavailable}</CardTitle>
            <CardDescription className='text-stone-600'>{loadError || t.invalid}</CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  if (submittedMsg) {
    const tyText =
      lang === 'hi'
        ? form.thank_you_message_hi || submittedMsg
        : form.thank_you_message || submittedMsg
    return (
      <div className={bgClass}>
        {LanguageTogglePill}
        <Card className='w-full max-w-md text-center bg-white/95 border-emerald-300 text-stone-900 shadow-xl'>
          <CardHeader className='space-y-3'>
            <div className='mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700'>
              <CheckCircle2 className='size-8' />
            </div>
            <CardTitle className='text-2xl text-emerald-950'>{t.submittedTitle}</CardTitle>
            <CardDescription className='text-sm text-stone-600 leading-relaxed pt-1'>
              {tyText}
            </CardDescription>
            {submittedScore && (
              <div className='mx-auto mt-3 inline-flex flex-col items-center rounded-xl border border-emerald-200 bg-emerald-50/80 px-6 py-3'>
                <span className='text-[11px] font-semibold uppercase tracking-wider text-emerald-700'>
                  {t.yourScore}
                </span>
                <span className='text-2xl font-bold text-emerald-950 mt-0.5'>
                  {submittedScore.total_score}
                  {submittedScore.max_score > 0 ? ` / ${submittedScore.max_score}` : ''}{' '}
                  <span className='text-sm font-medium text-emerald-700'>{t.points}</span>
                </span>
              </div>
            )}
          </CardHeader>
        </Card>
      </div>
    )
  }

  const displayTitle = lang === 'hi' && form.title_hi?.trim() ? form.title_hi : form.title
  const displayDesc =
    lang === 'hi' && form.description_hi?.trim()
      ? form.description_hi.trim()
      : (form.description || '').trim()

  return (
    <div className={bgClass} translate='no'>
      {LanguageTogglePill}
      <div className='w-full max-w-2xl space-y-5'>
        {(form.window_status !== 'live' || started) && (
          <div className='text-center space-y-2'>
            <div className='inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-white/80 px-3.5 py-1 text-xs font-semibold text-amber-800 shadow-xs'>
              <Sparkles className='size-3.5 text-amber-500' />
              <span>{t.badge}</span>
            </div>
            <h1 className='text-2xl sm:text-3xl font-bold tracking-tight text-emerald-950'>
              {displayTitle}
            </h1>
          </div>
        )}

        {form.window_status !== 'live' ? (
          <Card className='text-center bg-white/95 border-amber-200 text-stone-900 shadow-xl'>
            <CardHeader>
              <Lock className='mx-auto size-10 text-amber-600 mb-2' />
              <CardTitle>
                {form.window_status === 'paused'
                  ? t.pausedTitle
                  : form.window_status === 'closed'
                    ? t.closedTitle
                    : t.notOpenTitle}
              </CardTitle>
              <CardDescription className='text-stone-600'>
                {form.window_status === 'draft'
                  ? t.draftDesc
                  : form.window_status === 'paused'
                    ? t.pausedDesc
                    : t.closedDesc}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : !started ? (
          <div key='intro-step'>
            <Card className='bg-white/95 border-emerald-200/80 text-stone-900 shadow-xl'>
            <CardHeader className='space-y-4 text-center pb-2'>
              <div className='mx-auto inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-50 px-3.5 py-1 text-xs font-semibold text-amber-800'>
                <Sparkles className='size-3.5 text-amber-500' />
                <span>{t.badge}</span>
              </div>
              <CardTitle className='text-2xl sm:text-3xl font-bold tracking-tight text-emerald-950'>
                {displayTitle}
              </CardTitle>
              {displayDesc && (
                <CardDescription className='text-sm sm:text-base text-stone-700 leading-relaxed whitespace-pre-wrap text-left rounded-xl border border-stone-200/80 bg-stone-50/70 p-4'>
                  {displayDesc}
                </CardDescription>
              )}
            </CardHeader>
            <CardContent className='pt-4 space-y-4'>
              <div className='flex items-center justify-center'>
                <span className='inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-medium text-emerald-800'>
                  {t.questionsCount(form.fields.length)}
                </span>
              </div>
              <Button
                type='button'
                size='lg'
                onClick={() => setStarted(true)}
                className='w-full gap-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer'
              >
                <span>{t.continueBtn}</span>
                <ArrowRight className='size-4' />
              </Button>
            </CardContent>
            </Card>
          </div>
        ) : (
          <div key='questions-step'>
            <Card className='bg-white/95 border-emerald-200/80 text-stone-900 shadow-xl'>
            <CardContent className='pt-6'>
              <div className='mb-4 flex items-center justify-between border-b border-stone-200/70 pb-3'>
                <button
                  type='button'
                  onClick={() => setStarted(false)}
                  className='inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 hover:underline cursor-pointer'
                >
                  <ArrowLeft className='size-3.5' />
                  <span>{t.backToOverview}</span>
                </button>
                <span className='text-xs text-stone-500'>
                  {t.questionsCount(form.fields.length)}
                </span>
              </div>
              <form onSubmit={handleSubmit} className='space-y-5'>
                {form.fields.map((field) => {
                  const label =
                    lang === 'hi' && field.label_hi?.trim() ? field.label_hi : field.label
                  const placeholder =
                    lang === 'hi' && field.placeholder_hi?.trim()
                      ? field.placeholder_hi
                      : field.placeholder || ''
                  const parsedEn = parseFieldHelper(field.helper_text)
                  const parsedHi = parseFieldHelper(field.helper_text_hi)
                  const helperNote =
                    lang === 'hi' && parsedHi.text ? parsedHi.text : parsedEn.text
                  const docUrl = parsedEn.docUrl || parsedHi.docUrl
                  const docLabel =
                    (lang === 'hi' && parsedHi.docLabel) ||
                    parsedEn.docLabel ||
                    (lang === 'hi'
                      ? 'दस्तावेज़ पढ़ें / डाउनलोड करें'
                      : 'Download / View Document')

                  return (
                    <div key={field.id} className='space-y-1.5'>
                      <Label className='text-sm font-medium text-stone-800'>
                        {label}
                        {field.required && <span className='text-red-600 ml-1'>*</span>}
                      </Label>

                      {helperNote && (
                        <p className='text-xs text-stone-600 leading-relaxed whitespace-pre-wrap'>
                          {helperNote}
                        </p>
                      )}

                      {docUrl && (
                        <a
                          href={docUrl}
                          target='_blank'
                          rel='noopener noreferrer'
                          download
                          className='flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100/80 transition-colors'
                        >
                          <span className='flex items-center gap-2 min-w-0'>
                            <FileText className='size-4 text-emerald-700 shrink-0' />
                            <span className='truncate'>{docLabel}</span>
                          </span>
                          <span className='inline-flex items-center gap-1 rounded-md bg-white border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-800 shrink-0'>
                            <Download className='size-3' />
                            <ExternalLink className='size-3' />
                          </span>
                        </a>
                      )}

                      {field.type === 'short_text' && (
                        <Input
                          value={String(answers[field.id] || '')}
                          onChange={(e) => setFieldVal(field.id, e.target.value)}
                          placeholder={placeholder}
                          className='bg-white border-stone-300 text-stone-900'
                          required={field.required}
                        />
                      )}

                      {field.type === 'long_text' && (
                        <Textarea
                          value={String(answers[field.id] || '')}
                          onChange={(e) => setFieldVal(field.id, e.target.value)}
                          placeholder={placeholder}
                          rows={4}
                          className='bg-white border-stone-300 text-stone-900'
                          required={field.required}
                        />
                      )}

                      {(field.type === 'number' ||
                        field.type === 'phone' ||
                        field.type === 'email' ||
                        field.type === 'date') && (
                        <Input
                          type={
                            field.type === 'phone'
                              ? 'tel'
                              : field.type === 'number'
                                ? 'number'
                                : field.type
                          }
                          value={String(answers[field.id] || '')}
                          onChange={(e) => setFieldVal(field.id, e.target.value)}
                          placeholder={placeholder}
                          className='bg-white border-stone-300 text-stone-900'
                          required={field.required}
                        />
                      )}

                      {field.type === 'dropdown' && (
                        <div className='space-y-2'>
                          <Select
                            value={String(answers[field.id] || '')}
                            onValueChange={(v) => setFieldVal(field.id, v)}
                          >
                            <SelectTrigger className='bg-white border-stone-300 text-stone-900'>
                              <SelectValue placeholder={t.selectOption} />
                            </SelectTrigger>
                            <SelectContent>
                              {(field.options || []).map((opt) => {
                                const optLabel =
                                  lang === 'hi' && opt.text_hi?.trim() ? opt.text_hi : opt.text
                                return (
                                  <SelectItem key={opt.id} value={opt.text}>
                                    {optLabel}
                                  </SelectItem>
                                )
                              })}
                            </SelectContent>
                          </Select>
                          {(field.options || []).some(
                            (o) => isOtherOption(o) && answers[field.id] === o.text
                          ) && (
                            <Input
                              value={otherTexts[field.id] || ''}
                              onChange={(e) =>
                                setOtherTexts((prev) => ({
                                  ...prev,
                                  [field.id]: e.target.value,
                                }))
                              }
                              placeholder={t.otherPlaceholder}
                              className='bg-white border-stone-300 text-stone-900'
                              required={field.required}
                            />
                          )}
                        </div>
                      )}

                      {field.type === 'radio' && (
                        <div className='space-y-2 pt-1'>
                          {(field.options || []).map((opt) => {
                            const optLabel =
                              lang === 'hi' && opt.text_hi?.trim() ? opt.text_hi : opt.text
                            const checked = answers[field.id] === opt.text
                            return (
                              <button
                                key={opt.id}
                                type='button'
                                onClick={() => setFieldVal(field.id, opt.text)}
                                className={`w-full flex items-center gap-3 rounded-xl border p-3 text-left text-sm cursor-pointer ${
                                  checked
                                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-medium'
                                    : 'border-stone-200 bg-white text-stone-800 hover:border-emerald-300'
                                }`}
                              >
                                <span
                                  className={`size-4 rounded-full border flex items-center justify-center ${
                                    checked
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-stone-400'
                                  }`}
                                >
                                  {checked && <span className='size-1.5 rounded-full bg-current' />}
                                </span>
                                <span>{optLabel}</span>
                              </button>
                            )
                          })}
                          {(field.options || []).some(
                            (o) => isOtherOption(o) && answers[field.id] === o.text
                          ) && (
                            <Input
                              value={otherTexts[field.id] || ''}
                              onChange={(e) =>
                                setOtherTexts((prev) => ({
                                  ...prev,
                                  [field.id]: e.target.value,
                                }))
                              }
                              placeholder={t.otherPlaceholder}
                              className='bg-white border-stone-300 text-stone-900'
                              required={field.required}
                            />
                          )}
                        </div>
                      )}

                      {field.type === 'checkbox' && (
                        <div className='space-y-2 pt-1'>
                          {(field.options || []).map((opt) => {
                            const optLabel =
                              lang === 'hi' && opt.text_hi?.trim() ? opt.text_hi : opt.text
                            const selected = Array.isArray(answers[field.id])
                              ? (answers[field.id] as string[]).includes(opt.text)
                              : false
                            return (
                              <button
                                key={opt.id}
                                type='button'
                                onClick={() => toggleCheckboxOption(field.id, opt.text)}
                                className={`w-full flex items-center gap-3 rounded-xl border p-3 text-left text-sm cursor-pointer ${
                                  selected
                                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-medium'
                                    : 'border-stone-200 bg-white text-stone-800 hover:border-emerald-300'
                                }`}
                              >
                                <span
                                  className={`size-4 rounded-sm border flex items-center justify-center ${
                                    selected
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-stone-400'
                                  }`}
                                >
                                  {selected && <span className='size-2 rounded-xs bg-current' />}
                                </span>
                                <span>{optLabel}</span>
                              </button>
                            )
                          })}
                          {(field.options || []).some(
                            (o) =>
                              isOtherOption(o) &&
                              Array.isArray(answers[field.id]) &&
                              (answers[field.id] as string[]).includes(o.text)
                          ) && (
                            <Input
                              value={otherTexts[field.id] || ''}
                              onChange={(e) =>
                                setOtherTexts((prev) => ({
                                  ...prev,
                                  [field.id]: e.target.value,
                                }))
                              }
                              placeholder={t.otherPlaceholder}
                              className='bg-white border-stone-300 text-stone-900'
                              required={field.required}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}

                <Button
                  type='submit'
                  size='lg'
                  disabled={isSubmitting}
                  className='w-full gap-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer'
                >
                  <Send className='size-4' />
                  {isSubmitting ? t.submitting : t.submit}
                </Button>
              </form>
            </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Submission Review & Confirmation Modal */}
      <Dialog
        open={Boolean(pendingSubmission)}
        onOpenChange={(open) => {
          if (!open && !isSubmitting) setPendingSubmission(null)
        }}
      >
        <DialogContent className='w-[95vw] sm:max-w-lg max-h-[85vh] flex flex-col bg-white text-stone-900 border-emerald-200'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2 text-lg text-emerald-950'>
              <CheckCircle2 className='size-5 text-emerald-700 shrink-0' />
              <span>{t.reviewTitle}</span>
            </DialogTitle>
            <DialogDescription className='text-xs text-stone-600'>
              {t.reviewDesc}
            </DialogDescription>
          </DialogHeader>

          <div className='flex-1 overflow-y-auto space-y-2.5 pr-1 py-1'>
            {form.fields.map((field, idx) => {
              const label =
                lang === 'hi' && field.label_hi?.trim() ? field.label_hi : field.label
              const displayVal = formatReviewValue(field, pendingSubmission?.[field.id])
              return (
                <div
                  key={field.id}
                  className='rounded-xl border border-stone-200 bg-stone-50/80 p-3 space-y-1'
                >
                  <div className='text-xs font-semibold text-stone-500'>
                    {idx + 1}. {label}
                  </div>
                  <div className='text-sm font-medium text-stone-900 break-words whitespace-pre-wrap'>
                    {displayVal || (
                      <span className='text-stone-400 italic font-normal'>{t.notAnswered}</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          <DialogFooter className='flex-col-reverse sm:flex-row gap-2 pt-2 border-t border-stone-200'>
            <Button
              type='button'
              variant='outline'
              onClick={() => setPendingSubmission(null)}
              disabled={isSubmitting}
              className='w-full sm:w-auto border-stone-300 text-stone-700 hover:bg-stone-100'
            >
              {t.editAnswers}
            </Button>
            <Button
              type='button'
              onClick={handleConfirmSubmit}
              disabled={isSubmitting}
              className='w-full sm:w-auto gap-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold'
            >
              <Send className='size-4' />
              {isSubmitting ? t.submitting : t.confirmSubmit}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
