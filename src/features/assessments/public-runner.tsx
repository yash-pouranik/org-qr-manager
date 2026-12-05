import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams } from '@tanstack/react-router'
import {
  Clock,
  CheckCircle2,
  Lock,
  Sparkles,
  ArrowRight,
  AlertTriangle,
  ShieldAlert,
  RefreshCw,
  FileQuestion,
  Play,
  Languages,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AssessmentQuestionItem, assessmentService } from '@/services/assessment-service'
import {
  RUNNER_TRANSLATIONS,
  RunnerLanguage,
  formatRunnerDuration,
} from './runner-i18n'

export function PublicAssessmentRunner() {
  const { slug } = useParams({ strict: false }) as { slug: string }

  const langStorageKey = `asmt_lang_${slug}`
  const [lang, setLang] = useState<RunnerLanguage>(() => {
    const saved = localStorage.getItem(`asmt_lang_${slug}`)
    return saved === 'hi' ? 'hi' : 'en'
  })

  const updateLang = (next: RunnerLanguage) => {
    setLang(next)
    localStorage.setItem(langStorageKey, next)
  }

  const t = RUNNER_TRANSLATIONS[lang]

  const [statusLoading, setStatusLoading] = useState(true)
  const [meta, setMeta] = useState<{
    title: string
    title_hi?: string
    description: string
    description_hi?: string
    window_status: 'draft' | 'upcoming' | 'live' | 'paused' | 'closed'
    start_at: string
    end_at: string
    server_now: string
    total_questions: number
    total_duration_seconds?: number
    min_question_seconds?: number
    max_question_seconds?: number
  } | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)

  // Participant Verification & Session State
  const [identifier, setIdentifier] = useState('')
  const [isVerifying, setIsVerifying] = useState(false)
  const [sessionToken, setSessionToken] = useState<string | null>(null)
  const [participantName, setParticipantName] = useState('')
  const [currentIndex, setCurrentIndex] = useState(0)
  const [totalQuestions, setTotalQuestions] = useState(0)
  const [question, setQuestion] = useState<AssessmentQuestionItem | null>(null)
  const [questionDeadline, setQuestionDeadline] = useState<string | null>(null)
  const [clockOffsetMs, setClockOffsetMs] = useState(0)
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null)

  // App / Tab Switch Proctoring State
  const switchStorageKey = `asmt_switches_${slug}`
  const [tabSwitchCount, setTabSwitchCount] = useState<number>(() => {
    const saved = localStorage.getItem(`asmt_switches_${slug}`)
    return saved ? Number(saved) || 0 : 0
  })
  const lastSwitchAtRef = useRef<number>(0)

  // Current Answer State
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([])
  const [textAnswer, setTextAnswer] = useState('')
  const [isSubmittingAnswer, setIsSubmittingAnswer] = useState(false)
  const [isCompleted, setIsCompleted] = useState(false)
  const [completionMessage, setCompletionMessage] = useState('')
  const questionStartMsRef = useRef<number>(Date.now())
  const autoSubmittedRef = useRef<string | null>(null)

  const storageKey = `asmt_session_${slug}`

  const applyQuestionPayload = useCallback(
    (data: {
      session_token?: string
      participant_name?: string
      done: boolean
      total_questions: number
      current_question_index: number
      question: AssessmentQuestionItem | null
      question_deadline: string | null
      server_now: string
    }) => {
      if (data.session_token) setSessionToken(data.session_token)
      if (data.participant_name) setParticipantName(data.participant_name)
      setTotalQuestions(data.total_questions)
      setCurrentIndex(data.current_question_index)
      setQuestion(data.question)
      setQuestionDeadline(data.question_deadline)
      setClockOffsetMs(Date.parse(data.server_now) - Date.now())
      questionStartMsRef.current = Date.now()
      autoSubmittedRef.current = null

      if (data.question) {
        const draftRaw = localStorage.getItem(`asmt_draft_${slug}_${data.question.id}`)
        if (draftRaw) {
          try {
            const parsed = JSON.parse(draftRaw)
            setSelectedOptionIds(parsed.selectedOptionIds || [])
            setTextAnswer(parsed.textAnswer || '')
          } catch {
            setSelectedOptionIds([])
            setTextAnswer('')
          }
        } else {
          setSelectedOptionIds([])
          setTextAnswer('')
        }
      }
    },
    [slug]
  )

  const handleFinalSubmit = useCallback(
    async (token: string, switchesOverride?: number) => {
      try {
        const switches =
          typeof switchesOverride === 'number' ? switchesOverride : tabSwitchCount
        const res = await assessmentService.submitFinal(slug, token, switches)
        localStorage.removeItem(storageKey)
        localStorage.removeItem(switchStorageKey)
        setCompletionMessage(
          res.message ||
            'Thank you for completing the assessment! Our team will review the responses and contact the winners.'
        )
        setIsCompleted(true)
      } catch (err: any) {
        toast.error(err.message || 'Final submission failed')
      }
    },
    [slug, storageKey, switchStorageKey, tabSwitchCount]
  )

  // Track App / Tab Switches ONLY while an active question is running
  useEffect(() => {
    if (!question || isCompleted) return

    const recordSwitch = () => {
      const now = Date.now()
      if (now - lastSwitchAtRef.current < 800) return
      lastSwitchAtRef.current = now

      setTabSwitchCount((prev) => {
        const next = prev + 1
        localStorage.setItem(switchStorageKey, String(next))
        toast.warning(RUNNER_TRANSLATIONS[lang].switchToast(next))
        return next
      })
    }

    const handleVisibility = () => {
      if (document.hidden) recordSwitch()
    }
    const handleBlur = () => {
      recordSwitch()
    }

    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('blur', handleBlur)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('blur', handleBlur)
    }
  }, [question, isCompleted, switchStorageKey])

  // Initial status fetch + auto-resume if session exists in localStorage
  useEffect(() => {
    async function init() {
      try {
        setStatusLoading(true)
        const s = await assessmentService.getPublicStatus(slug)
        setMeta(s)

        const saved = localStorage.getItem(storageKey)
        if (
          saved &&
          s.window_status !== 'upcoming' &&
          s.window_status !== 'draft' &&
          s.window_status !== 'paused'
        ) {
          try {
            const parsed = JSON.parse(saved)
            if (parsed.identifier) {
              const res = await assessmentService.verifyParticipant(slug, parsed.identifier)
              if (res.done) {
                await handleFinalSubmit(res.session_token)
              } else {
                applyQuestionPayload(res)
              }
            }
          } catch (resumeErr: any) {
            if (resumeErr?.code === 'ALREADY_COMPLETED') {
              localStorage.removeItem(storageKey)
              localStorage.removeItem(switchStorageKey)
              setCompletionMessage(
                'Thank you! Your assessment has already been submitted. Our team will contact the winners.'
              )
              setIsCompleted(true)
            }
          }
        }
      } catch (err: any) {
        setStatusError(err.message || 'Assessment not found')
      } finally {
        setStatusLoading(false)
      }
    }
    init()
  }, [slug, storageKey, switchStorageKey, applyQuestionPayload, handleFinalSubmit])

  useEffect(() => {
    if (meta?.title) {
      document.title = `${meta.title} | Assessment`
    }
  }, [meta?.title])

  // Persist draft answer locally on change
  useEffect(() => {
    if (!question) return
    localStorage.setItem(
      `asmt_draft_${slug}_${question.id}`,
      JSON.stringify({ selectedOptionIds, textAnswer })
    )
  }, [slug, question, selectedOptionIds, textAnswer])

  const submitCurrentAnswer = useCallback(
    async (timedOut = false) => {
      if (!sessionToken || !question || isSubmittingAnswer) return
      try {
        setIsSubmittingAnswer(true)
        const timeSpent = Math.max(1, Math.round((Date.now() - questionStartMsRef.current) / 1000))
        const res = await assessmentService.submitAnswer(slug, {
          session_token: sessionToken,
          question_id: question.id,
          selected_option_ids: selectedOptionIds,
          text_answer: textAnswer,
          time_spent_seconds: timeSpent,
          timed_out: timedOut,
          tab_switch_count: tabSwitchCount,
        })
        localStorage.removeItem(`asmt_draft_${slug}_${question.id}`)

        if (res.done) {
          await handleFinalSubmit(sessionToken, tabSwitchCount)
        } else {
          applyQuestionPayload(res)
        }
      } catch (err: any) {
        toast.error(err.message || 'Failed to save answer')
      } finally {
        setIsSubmittingAnswer(false)
      }
    },
    [
      sessionToken,
      question,
      isSubmittingAnswer,
      slug,
      selectedOptionIds,
      textAnswer,
      tabSwitchCount,
      handleFinalSubmit,
      applyQuestionPayload,
    ]
  )

  // Server-synced per-question countdown timer
  useEffect(() => {
    if (!question || !questionDeadline || isCompleted) {
      setRemainingSeconds(null)
      return
    }

    const tick = () => {
      const serverNow = Date.now() + clockOffsetMs
      const diffSec = Math.max(0, Math.ceil((Date.parse(questionDeadline) - serverNow) / 1000))
      setRemainingSeconds(diffSec)

      if (diffSec === 0 && autoSubmittedRef.current !== question.id) {
        autoSubmittedRef.current = question.id
        submitCurrentAnswer(true)
      }
    }

    tick()
    const interval = setInterval(tick, 500)
    return () => clearInterval(interval)
  }, [question, questionDeadline, clockOffsetMs, isCompleted, submitCurrentAnswer])

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!identifier.trim()) {
      toast.error(t.identifierRequired)
      return
    }
    try {
      setIsVerifying(true)
      const res = await assessmentService.verifyParticipant(slug, identifier.trim())
      localStorage.setItem(
        storageKey,
        JSON.stringify({ identifier: identifier.trim(), session_token: res.session_token })
      )
      if (res.done) {
        await handleFinalSubmit(res.session_token)
      } else {
        applyQuestionPayload(res)
      }
    } catch (err: any) {
      if (err?.code === 'ALREADY_COMPLETED') {
        setCompletionMessage(t.alreadySubmitted)
        setIsCompleted(true)
      } else {
        toast.error(err.message || 'Verification failed')
      }
    } finally {
      setIsVerifying(false)
    }
  }

  const toggleOption = (optId: string) => {
    if (!question) return
    if (question.question_type === 'mcq_single') {
      setSelectedOptionIds([optId])
    } else {
      setSelectedOptionIds((prev) =>
        prev.includes(optId) ? prev.filter((id) => id !== optId) : [...prev, optId]
      )
    }
  }

  const perQuestionTimerLabel =
    meta?.min_question_seconds && meta?.max_question_seconds
      ? meta.min_question_seconds === meta.max_question_seconds
        ? `${meta.min_question_seconds} ${t.secPerQuestion}`
        : `${meta.min_question_seconds}–${meta.max_question_seconds} ${t.secPerQuestion}`
      : t.perQuestionFallback

  const displayTitle =
    lang === 'hi' && meta?.title_hi?.trim() ? meta.title_hi : meta?.title || ''
  const displayDescription =
    lang === 'hi' && meta?.description_hi?.trim()
      ? meta.description_hi
      : meta?.description || ''

  const brightGradientBg =
    'relative min-h-screen bg-gradient-to-br from-emerald-100 via-amber-50 to-orange-100 text-stone-900 py-14 px-4 flex flex-col items-center justify-center'

  const LanguageTogglePill = (
    <div className='fixed top-4 right-4 z-50 flex items-center gap-1 rounded-full border border-emerald-300/80 bg-white/95 p-1 shadow-md backdrop-blur-sm'>
      <Languages className='size-3.5 text-emerald-700 ml-2 mr-1' />
      <button
        type='button'
        onClick={() => updateLang('en')}
        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
          lang === 'en'
            ? 'bg-emerald-700 text-white'
            : 'text-stone-700 hover:bg-emerald-50'
        }`}
      >
        English
      </button>
      <button
        type='button'
        onClick={() => updateLang('hi')}
        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
          lang === 'hi'
            ? 'bg-emerald-700 text-white'
            : 'text-stone-700 hover:bg-emerald-50'
        }`}
      >
        हिंदी
      </button>
    </div>
  )

  if (statusLoading) {
    return (
      <div className={brightGradientBg}>
        {LanguageTogglePill}
        <div className='text-center space-y-3'>
          <div className='size-9 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent mx-auto' />
          <p className='text-xs font-medium text-emerald-900'>{t.loading}</p>
        </div>
      </div>
    )
  }

  if (statusError || !meta) {
    return (
      <div className={brightGradientBg}>
        {LanguageTogglePill}
        <Card className='w-full max-w-md text-center bg-white/95 border-red-200 text-stone-900 shadow-xl'>
          <CardHeader>
            <AlertTriangle className='mx-auto size-10 text-red-600 mb-2' />
            <CardTitle>{t.unavailableTitle}</CardTitle>
            <CardDescription className='text-stone-600'>
              {statusError || t.invalidLink}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  if (isCompleted) {
    return (
      <div className={brightGradientBg}>
        {LanguageTogglePill}
        <Card className='w-full max-w-md text-center bg-white/95 border-emerald-300 text-stone-900 shadow-xl'>
          <CardHeader className='space-y-3'>
            <div className='mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700'>
              <CheckCircle2 className='size-8' />
            </div>
            <CardTitle className='text-2xl text-emerald-950'>{t.submittedTitle}</CardTitle>
            <CardDescription className='text-sm text-stone-600 leading-relaxed pt-1'>
              {lang === 'hi' ? t.submittedDefault : completionMessage || t.submittedDefault}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  return (
    <div className={brightGradientBg}>
      {LanguageTogglePill}
      <div className='w-full max-w-2xl space-y-5'>
        {/* Top Portal Header */}
        <div className='text-center space-y-2'>
          <div className='inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-white/80 px-3.5 py-1 text-xs font-semibold text-amber-800 shadow-xs'>
            <Sparkles className='size-3.5 text-amber-500' />
            <span>{t.portalBadge}</span>
          </div>
          <h1 className='text-2xl sm:text-3xl font-bold tracking-tight text-emerald-950'>
            {displayTitle}
          </h1>
          {!question && displayDescription && (
            <p className='text-sm text-stone-700 max-w-lg mx-auto'>{displayDescription}</p>
          )}
        </div>

        {/* Upcoming / Draft / Paused States */}
        {!question &&
          (meta.window_status === 'upcoming' ||
            meta.window_status === 'draft' ||
            meta.window_status === 'paused') && (
            <Card className='text-center bg-white/95 border-amber-200 text-stone-900 shadow-xl'>
              <CardHeader>
                <Lock className='mx-auto size-10 text-amber-600 mb-2' />
                <CardTitle className='text-lg text-emerald-950'>
                  {meta.window_status === 'paused' ? t.pausedTitle : t.notOpenTitle}
                </CardTitle>
                <CardDescription className='text-stone-600'>
                  {meta.window_status === 'draft'
                    ? t.draftDesc
                    : meta.window_status === 'paused'
                      ? t.pausedDesc
                      : `${t.opensOn} ${new Date(meta.start_at).toLocaleString()}`}
                </CardDescription>
              </CardHeader>
            </Card>
          )}

        {!question && meta.window_status === 'closed' && (
          <Card className='text-center bg-white/95 border-red-200 text-stone-900 shadow-xl'>
            <CardHeader>
              <Lock className='mx-auto size-10 text-red-600 mb-2' />
              <CardTitle className='text-lg text-stone-900'>{t.closedTitle}</CardTitle>
              <CardDescription className='text-stone-600'>
                {t.closedDesc} {new Date(meta.end_at).toLocaleString()}.
              </CardDescription>
            </CardHeader>
          </Card>
        )}

        {/* Instructions + Phone/Email Verification Gate */}
        {!question && meta.window_status === 'live' && (
          <Card className='bg-white/95 border-emerald-200/80 text-stone-900 shadow-xl'>
            <CardHeader className='border-b border-emerald-100 pb-4'>
              <CardTitle className='text-lg text-emerald-950'>
                {t.instructionsTitle}
              </CardTitle>
              <CardDescription className='text-xs text-stone-600'>
                {t.instructionsSubtitle}
              </CardDescription>
            </CardHeader>

            <CardContent className='space-y-5 pt-5'>
              {/* Prominent Start-Time Language Choice */}
              <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3'>
                <div className='flex items-center gap-2 text-xs font-semibold text-emerald-950'>
                  <Languages className='size-4 text-emerald-700' />
                  <span>{t.chooseLangLabel}</span>
                </div>
                <div className='flex items-center gap-1.5'>
                  <Button
                    type='button'
                    size='sm'
                    variant={lang === 'en' ? 'default' : 'outline'}
                    onClick={() => updateLang('en')}
                    className={`h-8 text-xs cursor-pointer ${
                      lang === 'en' ? 'bg-emerald-700 hover:bg-emerald-800 text-white' : ''
                    }`}
                  >
                    English
                  </Button>
                  <Button
                    type='button'
                    size='sm'
                    variant={lang === 'hi' ? 'default' : 'outline'}
                    onClick={() => updateLang('hi')}
                    className={`h-8 text-xs cursor-pointer ${
                      lang === 'hi' ? 'bg-emerald-700 hover:bg-emerald-800 text-white' : ''
                    }`}
                  >
                    हिंदी (Hindi)
                  </Button>
                </div>
              </div>

              {/* Key Metrics Row */}
              <div className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
                <div className='rounded-xl border border-emerald-200 bg-emerald-50/70 p-3'>
                  <div className='flex items-center gap-1.5 text-[11px] font-medium text-emerald-800'>
                    <FileQuestion className='size-3.5 text-emerald-700' />
                    <span>{t.totalQuestions}</span>
                  </div>
                  <div className='mt-1 text-lg font-bold text-emerald-950'>
                    {meta.total_questions}
                  </div>
                </div>

                <div className='rounded-xl border border-amber-200 bg-amber-50/80 p-3'>
                  <div className='flex items-center gap-1.5 text-[11px] font-medium text-amber-900'>
                    <Clock className='size-3.5 text-amber-600' />
                    <span>{t.totalTestTime}</span>
                  </div>
                  <div className='mt-1 text-lg font-bold text-amber-950'>
                    {formatRunnerDuration(meta.total_duration_seconds || 0, lang)}
                  </div>
                </div>

                <div className='col-span-2 sm:col-span-1 rounded-xl border border-orange-200 bg-orange-50/70 p-3'>
                  <div className='flex items-center gap-1.5 text-[11px] font-medium text-orange-900'>
                    <Clock className='size-3.5 text-orange-600' />
                    <span>{t.perQuestion}</span>
                  </div>
                  <div className='mt-1 text-xs font-bold text-orange-950'>
                    {perQuestionTimerLabel}
                  </div>
                </div>
              </div>

              {/* Detailed Guidelines */}
              <div className='space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/90 p-4 text-xs text-stone-700'>
                <div className='flex items-start gap-2.5'>
                  <Clock className='size-4 shrink-0 text-amber-600 mt-0.5' />
                  <div>
                    <strong className='text-stone-900'>{t.timerRuleTitle}</strong> {t.timerRuleDesc}
                  </div>
                </div>

                <div className='flex items-start gap-2.5'>
                  <RefreshCw className='size-4 shrink-0 text-emerald-700 mt-0.5' />
                  <div>
                    <strong className='text-stone-900'>{t.resumeRuleTitle}</strong> {t.resumeRuleDesc}
                  </div>
                </div>

                <div className='flex items-start gap-2.5'>
                  <ShieldAlert className='size-4 shrink-0 text-red-600 mt-0.5' />
                  <div>
                    <strong className='text-stone-900'>{t.proctorRuleTitle}</strong> {t.proctorRuleDesc}
                  </div>
                </div>
              </div>

              {/* Phone / Email Form */}
              <form onSubmit={handleVerify} className='space-y-4 pt-1'>
                <div className='space-y-1.5'>
                  <Label htmlFor='participant-id' className='text-stone-800 font-medium'>
                    {t.identifierLabel}
                  </Label>
                  <Input
                    id='participant-id'
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={t.identifierPlaceholder}
                    className='bg-white border-stone-300 text-stone-900 placeholder:text-stone-400'
                    required
                  />
                </div>
                <Button
                  type='submit'
                  size='lg'
                  className='w-full gap-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold shadow-md cursor-pointer'
                  disabled={isVerifying}
                >
                  <Play className='size-4 fill-current' />
                  {isVerifying ? t.verifyingBtn : t.startBtn}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Active 1-Question-at-a-Time Runner */}
        {question && (
          <Card className='bg-white/95 border-emerald-200/80 text-stone-900 shadow-xl'>
            <CardHeader className='pb-3 border-b border-stone-200'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='space-y-1'>
                  <div className='flex items-center gap-2'>
                    <Badge className='bg-emerald-100 text-emerald-800 border-emerald-300 text-[11px]'>
                      {t.questionOf(currentIndex + 1, totalQuestions)}
                    </Badge>
                    {tabSwitchCount > 0 && (
                      <Badge variant='destructive' className='text-[10px] gap-1'>
                        <ShieldAlert className='size-3' />
                        {t.switchesBadge(tabSwitchCount)}
                      </Badge>
                    )}
                  </div>
                  <div className='text-[11px] text-stone-600'>
                    {t.participantLabel} <strong className='text-stone-900'>{participantName}</strong>
                  </div>
                </div>

                {remainingSeconds !== null && (
                  <div
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-sm font-bold ${
                      remainingSeconds <= 10
                        ? 'bg-red-100 text-red-700 border border-red-300 animate-pulse'
                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}
                  >
                    <Clock className='size-4' />
                    <span>{remainingSeconds}s</span>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className='pt-5 space-y-5'>
              <div className='text-base sm:text-lg font-semibold leading-snug text-stone-900'>
                {lang === 'hi' && question.question_text_hi?.trim()
                  ? question.question_text_hi
                  : question.question_text}
              </div>

              {(question.question_type === 'mcq_single' ||
                question.question_type === 'mcq_multiple') && (
                <div className='space-y-2.5'>
                  {question.question_type === 'mcq_multiple' && (
                    <p className='text-[11px] text-stone-500'>{t.selectAllApply}</p>
                  )}
                  {question.options.map((opt) => {
                    const checked = selectedOptionIds.includes(opt.id)
                    const optLabel =
                      lang === 'hi' && opt.text_hi?.trim() ? opt.text_hi : opt.text
                    return (
                      <button
                        key={opt.id}
                        type='button'
                        onClick={() => toggleOption(opt.id)}
                        className={`w-full flex items-center gap-3 rounded-xl border p-3.5 text-left text-sm transition-all cursor-pointer ${
                          checked
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-medium ring-1 ring-emerald-500/40'
                            : 'border-stone-200 bg-white text-stone-800 hover:border-emerald-300 hover:bg-emerald-50/40'
                        }`}
                      >
                        <span
                          className={`flex size-4 shrink-0 items-center justify-center border ${
                            question.question_type === 'mcq_single' ? 'rounded-full' : 'rounded-sm'
                          } ${checked ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-stone-400'}`}
                        >
                          {checked && <span className='size-2 rounded-full bg-current' />}
                        </span>
                        <span>{optLabel}</span>
                      </button>
                    )
                  })}
                </div>
              )}

              {question.question_type === 'short_text' && (
                <Input
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  placeholder={t.shortPlaceholder}
                  className='bg-white border-stone-300 text-stone-900'
                />
              )}

              {question.question_type === 'long_text' && (
                <Textarea
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  placeholder={t.longPlaceholder}
                  rows={5}
                  className='bg-white border-stone-300 text-stone-900'
                />
              )}

              <Button
                type='button'
                onClick={() => submitCurrentAnswer(false)}
                disabled={isSubmittingAnswer}
                size='lg'
                className='w-full gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer'
              >
                {isSubmittingAnswer
                  ? t.savingBtn
                  : currentIndex + 1 >= totalQuestions
                    ? t.submitBtn
                    : t.nextBtn}
                <ArrowRight className='size-4' />
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
