import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams } from '@tanstack/react-router'
import { Clock, CheckCircle2, Lock, Sparkles, ArrowRight, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AssessmentQuestionItem, assessmentService } from '@/services/assessment-service'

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
    async (token: string) => {
      try {
        const res = await assessmentService.submitFinal(slug, token)
        localStorage.removeItem(storageKey)
        setCompletionMessage(
          res.message ||
            'Thank you for completing the assessment! Our team will review the responses and contact the winners.'
        )
        setIsCompleted(true)
      } catch (err: any) {
        toast.error(err.message || 'Final submission failed')
      }
    },
    [slug, storageKey]
  )

  // Initial status fetch + auto-resume if session exists in localStorage
  useEffect(() => {
    async function init() {
      try {
        setStatusLoading(true)
        const s = await assessmentService.getPublicStatus(slug)
        setMeta(s)

        const saved = localStorage.getItem(storageKey)
        if (saved && s.window_status !== 'upcoming' && s.window_status !== 'draft') {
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
  }, [slug, storageKey, applyQuestionPayload, handleFinalSubmit])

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
        })
        localStorage.removeItem(`asmt_draft_${slug}_${question.id}`)

        if (res.done) {
          await handleFinalSubmit(sessionToken)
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

  if (statusLoading) {
    return (
      <div className='flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950 p-4'>
        <div className='text-center space-y-2'>
          <div className='size-8 animate-spin rounded-full border-2 border-primary border-t-transparent mx-auto' />
          <p className='text-xs text-muted-foreground'>Loading Assessment...</p>
        </div>
      </div>
    )
  }

  if (statusError || !meta) {
    return (
      <div className='flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950 p-4'>
        <Card className='w-full max-w-md text-center'>
          <CardHeader>
            <AlertTriangle className='mx-auto size-10 text-destructive mb-2' />
            <CardTitle>Assessment Unavailable</CardTitle>
            <CardDescription>{statusError || 'Invalid assessment link.'}</CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  if (isCompleted) {
    return (
      <div className='flex min-h-screen items-center justify-center bg-gradient-to-b from-emerald-50/50 via-slate-50 to-amber-50/30 dark:from-slate-950 dark:to-slate-900 p-4'>
        <Card className='w-full max-w-md text-center border-emerald-500/30 shadow-md'>
          <CardHeader>
            <CheckCircle2 className='mx-auto size-12 text-emerald-600 mb-2' />
            <CardTitle className='text-xl'>Assessment Submitted!</CardTitle>
            <CardDescription className='text-sm pt-2'>{completionMessage}</CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  return (
    <div className='min-h-screen bg-gradient-to-b from-emerald-50/40 via-slate-50 to-amber-50/30 dark:from-slate-950 dark:to-slate-900 py-8 px-4 flex flex-col items-center justify-center'>
      <div className='w-full max-w-xl space-y-4'>
        {/* Header */}
        <div className='text-center space-y-1'>
          <div className='inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary'>
            <Sparkles className='size-3.5 text-amber-500' />
            <span>Organization Assessment Portal</span>
          </div>
          <h1 className='text-xl sm:text-2xl font-bold tracking-tight'>{meta.title}</h1>
          {!question && meta.description && (
            <p className='text-xs text-muted-foreground max-w-md mx-auto'>{meta.description}</p>
          )}
        </div>

        {/* Upcoming / Closed States (when not already in an active session) */}
        {!question && (meta.window_status === 'upcoming' || meta.window_status === 'draft' || meta.window_status === 'paused') && (
          <Card className='text-center'>
            <CardHeader>
              <Lock className='mx-auto size-9 text-amber-500 mb-1' />
              <CardTitle className='text-lg'>
                {meta.window_status === 'paused' ? 'Assessment Paused' : 'Assessment Not Yet Open'}
              </CardTitle>
              <CardDescription>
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
          <Card className='text-center'>
            <CardHeader>
              <Lock className='mx-auto size-9 text-destructive mb-1' />
              <CardTitle className='text-lg'>Assessment Window Closed</CardTitle>
              <CardDescription>
                The entry window ended on {new Date(meta.end_at).toLocaleString()}.
              </CardDescription>
            </CardHeader>
          </Card>
        )}

        {/* Phone / Email Verification Gate */}
        {!question && meta.window_status === 'live' && (
          <Card className='shadow-md'>
            <CardHeader>
              <CardTitle className='text-base'>Participant Verification</CardTitle>
              <CardDescription className='text-xs'>
                Enter your registered mobile number (or email) to begin. Total Questions:{' '}
                <strong>{meta.total_questions}</strong>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleVerify} className='space-y-4'>
                <div className='space-y-1.5'>
                  <Label htmlFor='participant-id'>Registered Phone Number or Email</Label>
                  <Input
                    id='participant-id'
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder='e.g. 9876543210 or name@example.com'
                    required
                  />
                </div>
                <Button type='submit' className='w-full gap-1.5' disabled={isVerifying}>
                  {isVerifying ? 'Verifying...' : 'Start / Resume Assessment'}
                  <ArrowRight className='size-4' />
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Active 1-Question-at-a-Time Runner */}
        {question && (
          <Card className='shadow-md border-border/80'>
            <CardHeader className='pb-3 border-b border-border/60'>
              <div className='flex items-center justify-between gap-2'>
                <div className='space-y-0.5'>
                  <Badge variant='outline' className='text-[11px]'>
                    Question {currentIndex + 1} of {totalQuestions}
                  </Badge>
                  <div className='text-[11px] text-muted-foreground'>
                    Participant: <strong>{participantName}</strong>
                  </div>
                </div>

                {remainingSeconds !== null && (
                  <div
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-bold ${
                      remainingSeconds <= 10
                        ? 'bg-destructive/15 text-destructive animate-pulse'
                        : 'bg-primary/10 text-primary'
                    }`}
                  >
                    <Clock className='size-3.5' />
                    <span>{remainingSeconds}s</span>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className='pt-5 space-y-5'>
              <div className='text-base font-semibold leading-snug text-foreground'>
                {question.question_text}
              </div>

              {(question.question_type === 'mcq_single' ||
                question.question_type === 'mcq_multiple') && (
                <div className='space-y-2.5'>
                  {question.question_type === 'mcq_multiple' && (
                    <p className='text-[11px] text-muted-foreground'>
                      Select all that apply
                    </p>
                  )}
                  {question.options.map((opt) => {
                    const checked = selectedOptionIds.includes(opt.id)
                    return (
                      <button
                        key={opt.id}
                        type='button'
                        onClick={() => toggleOption(opt.id)}
                        className={`w-full flex items-center gap-3 rounded-lg border p-3 text-left text-sm transition-all cursor-pointer ${
                          checked
                            ? 'border-primary bg-primary/10 font-medium ring-1 ring-primary/40'
                            : 'border-border/70 hover:border-primary/40 hover:bg-muted/30'
                        }`}
                      >
                        <span
                          className={`flex size-4 shrink-0 items-center justify-center border ${
                            question.question_type === 'mcq_single' ? 'rounded-full' : 'rounded-sm'
                          } ${checked ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50'}`}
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
                />
              )}

              {question.question_type === 'long_text' && (
                <Textarea
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  placeholder='Write your detailed response here...'
                  rows={5}
                />
              )}

              <Button
                type='button'
                onClick={() => submitCurrentAnswer(false)}
                disabled={isSubmittingAnswer}
                className='w-full gap-1.5'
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
