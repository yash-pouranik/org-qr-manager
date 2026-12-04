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
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AssessmentQuestionItem, assessmentService } from '@/services/assessment-service'

function formatDuration(totalSec: number): string {
  if (!totalSec || totalSec <= 0) return 'Untimed'
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  if (mins === 0) return `${secs} sec`
  if (secs === 0) return `${mins} min`
  return `${mins} min ${secs} sec`
}

export function PublicAssessmentRunner() {
  const { slug } = useParams({ strict: false }) as { slug: string }

  const [statusLoading, setStatusLoading] = useState(true)
  const [meta, setMeta] = useState<{
    title: string
    description: string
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
      // Debounce 800ms so blur + visibilitychange don't double-count a single app switch
      if (now - lastSwitchAtRef.current < 800) return
      lastSwitchAtRef.current = now

      setTabSwitchCount((prev) => {
        const next = prev + 1
        localStorage.setItem(switchStorageKey, String(next))
        toast.warning(`App / Tab switch detected (#${next}). This activity is recorded.`)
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
      toast.error('Please enter your registered phone number or email.')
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
        setCompletionMessage(
          'Thank you! You have already submitted this assessment. Our team will contact the winners.'
        )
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
        ? `${meta.min_question_seconds} seconds per question`
        : `${meta.min_question_seconds}–${meta.max_question_seconds} seconds per question`
      : 'Per-question server timer'

  const gradientBg =
    'min-h-screen bg-gradient-to-br from-emerald-950 via-slate-900 to-amber-950/90 text-slate-50 py-8 px-4 flex flex-col items-center justify-center'

  if (statusLoading) {
    return (
      <div className={gradientBg}>
        <div className='text-center space-y-3'>
          <div className='size-9 animate-spin rounded-full border-2 border-amber-400 border-t-transparent mx-auto' />
          <p className='text-xs text-slate-300'>Loading Assessment...</p>
        </div>
      </div>
    )
  }

  if (statusError || !meta) {
    return (
      <div className={gradientBg}>
        <Card className='w-full max-w-md text-center bg-slate-900/80 border-slate-800 text-slate-100 backdrop-blur-md'>
          <CardHeader>
            <AlertTriangle className='mx-auto size-10 text-red-400 mb-2' />
            <CardTitle>Assessment Unavailable</CardTitle>
            <CardDescription className='text-slate-300'>
              {statusError || 'Invalid assessment link.'}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  if (isCompleted) {
    return (
      <div className={gradientBg}>
        <Card className='w-full max-w-md text-center bg-slate-900/85 border-emerald-500/40 text-slate-100 shadow-2xl backdrop-blur-md'>
          <CardHeader className='space-y-3'>
            <div className='mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400'>
              <CheckCircle2 className='size-8' />
            </div>
            <CardTitle className='text-2xl text-white'>Assessment Submitted!</CardTitle>
            <CardDescription className='text-sm text-slate-300 leading-relaxed pt-1'>
              {completionMessage}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  return (
    <div className={gradientBg}>
      <div className='w-full max-w-2xl space-y-5'>
        {/* Top Portal Header */}
        <div className='text-center space-y-2'>
          <div className='inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3.5 py-1 text-xs font-semibold text-amber-300'>
            <Sparkles className='size-3.5 text-amber-400' />
            <span>Organization Assessment Portal</span>
          </div>
          <h1 className='text-2xl sm:text-3xl font-bold tracking-tight text-white'>
            {meta.title}
          </h1>
          {!question && meta.description && (
            <p className='text-sm text-slate-300 max-w-lg mx-auto'>{meta.description}</p>
          )}
        </div>

        {/* Upcoming / Draft / Paused States */}
        {!question &&
          (meta.window_status === 'upcoming' ||
            meta.window_status === 'draft' ||
            meta.window_status === 'paused') && (
            <Card className='text-center bg-slate-900/80 border-slate-800 text-slate-100 backdrop-blur-md shadow-xl'>
              <CardHeader>
                <Lock className='mx-auto size-10 text-amber-400 mb-2' />
                <CardTitle className='text-lg text-white'>
                  {meta.window_status === 'paused'
                    ? 'Assessment Paused'
                    : 'Assessment Not Yet Open'}
                </CardTitle>
                <CardDescription className='text-slate-300'>
                  {meta.window_status === 'draft'
                    ? 'This assessment is currently in draft mode.'
                    : meta.window_status === 'paused'
                      ? 'This assessment is temporarily paused by the administrator. Please check back shortly.'
                      : `Opens on ${new Date(meta.start_at).toLocaleString()}`}
                </CardDescription>
              </CardHeader>
            </Card>
          )}

        {!question && meta.window_status === 'closed' && (
          <Card className='text-center bg-slate-900/80 border-slate-800 text-slate-100 backdrop-blur-md shadow-xl'>
            <CardHeader>
              <Lock className='mx-auto size-10 text-red-400 mb-2' />
              <CardTitle className='text-lg text-white'>Assessment Window Closed</CardTitle>
              <CardDescription className='text-slate-300'>
                The entry window ended on {new Date(meta.end_at).toLocaleString()}.
              </CardDescription>
            </CardHeader>
          </Card>
        )}

        {/* Instructions + Phone/Email Verification Gate */}
        {!question && meta.window_status === 'live' && (
          <Card className='bg-slate-900/85 border-slate-700/80 text-slate-100 shadow-2xl backdrop-blur-md'>
            <CardHeader className='border-b border-slate-800 pb-4'>
              <CardTitle className='text-lg text-white'>Test Instructions &amp; Rules</CardTitle>
              <CardDescription className='text-xs text-slate-300'>
                Please read all instructions carefully before clicking Start Test.
              </CardDescription>
            </CardHeader>

            <CardContent className='space-y-5 pt-5'>
              {/* Key Metrics Row */}
              <div className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
                <div className='rounded-lg border border-slate-700/80 bg-slate-800/60 p-3'>
                  <div className='flex items-center gap-1.5 text-[11px] text-slate-400'>
                    <FileQuestion className='size-3.5 text-emerald-400' />
                    <span>Total Questions</span>
                  </div>
                  <div className='mt-1 text-lg font-bold text-white'>{meta.total_questions}</div>
                </div>

                <div className='rounded-lg border border-slate-700/80 bg-slate-800/60 p-3'>
                  <div className='flex items-center gap-1.5 text-[11px] text-slate-400'>
                    <Clock className='size-3.5 text-amber-400' />
                    <span>Total Test Time</span>
                  </div>
                  <div className='mt-1 text-lg font-bold text-white'>
                    {formatDuration(meta.total_duration_seconds || 0)}
                  </div>
                </div>

                <div className='col-span-2 sm:col-span-1 rounded-lg border border-slate-700/80 bg-slate-800/60 p-3'>
                  <div className='flex items-center gap-1.5 text-[11px] text-slate-400'>
                    <Clock className='size-3.5 text-sky-400' />
                    <span>Per Question</span>
                  </div>
                  <div className='mt-1 text-xs font-semibold text-white'>
                    {perQuestionTimerLabel}
                  </div>
                </div>
              </div>

              {/* Detailed Guidelines */}
              <div className='space-y-2.5 rounded-xl border border-slate-700/80 bg-slate-950/50 p-4 text-xs text-slate-300'>
                <div className='flex items-start gap-2.5'>
                  <Clock className='size-4 shrink-0 text-amber-400 mt-0.5' />
                  <div>
                    <strong className='text-white'>Strict Per-Question Timer:</strong> Each question has its own countdown timer enforced by the server. When time runs out, your answer is auto-submitted and the test moves to the next question.
                  </div>
                </div>

                <div className='flex items-start gap-2.5'>
                  <RefreshCw className='size-4 shrink-0 text-emerald-400 mt-0.5' />
                  <div>
                    <strong className='text-white'>Resume Policy:</strong> If your internet disconnects or you accidentally refresh, re-open this link and enter your registered phone/email to resume from the exact question and remaining server time.
                  </div>
                </div>

                <div className='flex items-start gap-2.5'>
                  <ShieldAlert className='size-4 shrink-0 text-rose-400 mt-0.5' />
                  <div>
                    <strong className='text-white'>App &amp; Tab Switch Monitoring:</strong> Switching to another app on your phone, minimizing the browser, or changing tabs is automatically tracked and recorded in your submission report.
                  </div>
                </div>
              </div>

              {/* Phone / Email Form */}
              <form onSubmit={handleVerify} className='space-y-4 pt-1'>
                <div className='space-y-1.5'>
                  <Label htmlFor='participant-id' className='text-slate-200'>
                    Registered Mobile Number or Email
                  </Label>
                  <Input
                    id='participant-id'
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder='e.g. 9876543210 or name@example.com'
                    className='bg-slate-950/70 border-slate-700 text-white placeholder:text-slate-500'
                    required
                  />
                </div>
                <Button
                  type='submit'
                  size='lg'
                  className='w-full gap-2 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-semibold shadow-lg'
                  disabled={isVerifying}
                >
                  <Play className='size-4 fill-current' />
                  {isVerifying ? 'Verifying & Starting...' : 'Start / Resume Test'}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Active 1-Question-at-a-Time Runner */}
        {question && (
          <Card className='bg-slate-900/90 border-slate-700/80 text-slate-100 shadow-2xl backdrop-blur-md'>
            <CardHeader className='pb-3 border-b border-slate-800'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='space-y-1'>
                  <div className='flex items-center gap-2'>
                    <Badge className='bg-emerald-600/20 text-emerald-300 border-emerald-500/30 text-[11px]'>
                      Question {currentIndex + 1} of {totalQuestions}
                    </Badge>
                    {tabSwitchCount > 0 && (
                      <Badge variant='destructive' className='text-[10px] gap-1'>
                        <ShieldAlert className='size-3' />
                        Switches: {tabSwitchCount}
                      </Badge>
                    )}
                  </div>
                  <div className='text-[11px] text-slate-400'>
                    Participant: <strong className='text-slate-200'>{participantName}</strong>
                  </div>
                </div>

                {remainingSeconds !== null && (
                  <div
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-sm font-bold ${
                      remainingSeconds <= 10
                        ? 'bg-red-500/20 text-red-300 border border-red-500/40 animate-pulse'
                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    <Clock className='size-4' />
                    <span>{remainingSeconds}s</span>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className='pt-5 space-y-5'>
              <div className='text-base sm:text-lg font-semibold leading-snug text-white'>
                {question.question_text}
              </div>

              {(question.question_type === 'mcq_single' ||
                question.question_type === 'mcq_multiple') && (
                <div className='space-y-2.5'>
                  {question.question_type === 'mcq_multiple' && (
                    <p className='text-[11px] text-slate-400'>Select all that apply</p>
                  )}
                  {question.options.map((opt) => {
                    const checked = selectedOptionIds.includes(opt.id)
                    return (
                      <button
                        key={opt.id}
                        type='button'
                        onClick={() => toggleOption(opt.id)}
                        className={`w-full flex items-center gap-3 rounded-lg border p-3.5 text-left text-sm transition-all cursor-pointer ${
                          checked
                            ? 'border-emerald-400 bg-emerald-500/15 text-white font-medium ring-1 ring-emerald-400/50'
                            : 'border-slate-700 bg-slate-800/50 text-slate-200 hover:border-slate-500 hover:bg-slate-800'
                        }`}
                      >
                        <span
                          className={`flex size-4 shrink-0 items-center justify-center border ${
                            question.question_type === 'mcq_single' ? 'rounded-full' : 'rounded-sm'
                          } ${checked ? 'border-emerald-400 bg-emerald-500 text-white' : 'border-slate-500'}`}
                        >
                          {checked && <span className='size-2 rounded-full bg-current' />}
                        </span>
                        <span>{opt.text}</span>
                      </button>
                    )
                  })}
                </div>
              )}

              {question.question_type === 'short_text' && (
                <Input
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  placeholder='Type your short answer here...'
                  className='bg-slate-950/70 border-slate-700 text-white placeholder:text-slate-500'
                />
              )}

              {question.question_type === 'long_text' && (
                <Textarea
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  placeholder='Write your detailed response here...'
                  rows={5}
                  className='bg-slate-950/70 border-slate-700 text-white placeholder:text-slate-500'
                />
              )}

              <Button
                type='button'
                onClick={() => submitCurrentAnswer(false)}
                disabled={isSubmittingAnswer}
                size='lg'
                className='w-full gap-1.5 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-semibold'
              >
                {isSubmittingAnswer
                  ? 'Saving...'
                  : currentIndex + 1 >= totalQuestions
                    ? 'Submit Assessment'
                    : 'Save & Next Question'}
                <ArrowRight className='size-4' />
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
