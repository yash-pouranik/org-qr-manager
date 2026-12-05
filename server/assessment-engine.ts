import Redis from 'ioredis'

export type QuestionType = 'mcq_single' | 'mcq_multiple' | 'short_text' | 'long_text'

export interface QuestionOption {
  id: string
  text: string
  text_hi?: string
  is_correct: boolean
}

export interface AssessmentQuestion {
  id: string
  assessment_id: string
  order_index: number
  question_type: QuestionType
  question_text: string
  question_text_hi?: string
  time_limit_seconds: number
  points: number
  options: QuestionOption[]
  rubric?: string
}

export interface AiGradingCriterion {
  name: string
  weight: number
  description: string
}

export interface AiGradingSettings {
  enabled: boolean
  system_prompt?: string
  criteria?: AiGradingCriterion[]
}

export interface AssessmentSettings {
  start_at: string
  end_at: string
  shuffle_questions: boolean
  allow_retake: boolean
  negative_marking: boolean
  ai_grading?: AiGradingSettings
}

export interface AssessmentRecord {
  id: string
  title: string
  title_hi?: string
  description: string
  description_hi?: string
  slug: string
  department_id: string
  department_name: string
  created_by: string
  status: 'draft' | 'published' | 'paused' | 'closed' | 'archived'
  settings: AssessmentSettings
  total_questions: number
  total_points: number
  total_submissions: number
  isDeleted: boolean
  created_at: string
  updated_at: string
}

export interface RawAnswerEntry {
  question_id: string
  selected_option_ids: string[]
  text_answer: string
  time_spent_seconds: number
  timed_out: boolean
  answered_at: string
}

export interface AssessmentParticipantRecord {
  id: string
  assessment_id: string
  department_id: string
  name: string
  phone: string
  phone_normalized: string
  email: string
  email_normalized: string
  session_token: string
  status: 'invited' | 'started' | 'completed'
  question_order: string[]
  current_question_index: number
  current_question_deadline: string | null
  raw_answers: RawAnswerEntry[]
  tab_switch_count?: number
  started_at: string | null
  completed_at: string | null
  created_at: string
  expires_at: string
}

export interface AiCriterionScore {
  name: string
  score: number
  max_score: number
  comment: string
}

export interface GradedAnswerEntry extends RawAnswerEntry {
  question_type: QuestionType
  is_correct: boolean | null
  points_awarded: number
  max_points: number
  ai_feedback?: string
  ai_criteria_scores?: AiCriterionScore[]
  graded_by?: 'auto' | 'ai' | 'manual'
}

export interface AssessmentSubmissionRecord {
  id: string
  assessment_id: string
  department_id: string
  participant_id: string
  participant: {
    name: string
    phone: string
    email: string
  }
  raw_answers: GradedAnswerEntry[]
  auto_score: number
  max_score: number
  percentage: number
  has_text_questions: boolean
  status: 'graded' | 'needs_sheet_review'
  total_time_seconds: number
  tab_switch_count?: number
  submitted_at: string
}

/**
 * Strip all non-digits and take the last 10 digits to safely match +91 / 0 / raw numbers
 * without corrupting 10-digit numbers that legitimately start with 91.
 */
export function normalizePhone(raw?: string | null): string {
  if (!raw) return ''
  const digits = String(raw).replace(/\D/g, '')
  if (!digits) return ''
  return digits.length >= 10 ? digits.slice(-10) : digits
}

export function normalizeEmail(raw?: string | null): string {
  if (!raw) return ''
  return String(raw).trim().toLowerCase()
}

export function computeWindowStatus(
  assessment: Pick<AssessmentRecord, 'status' | 'settings'>,
  nowMs = Date.now()
): 'draft' | 'upcoming' | 'live' | 'paused' | 'closed' {
  if (assessment.status === 'draft') return 'draft'
  if (assessment.status === 'paused') return 'paused'
  if (assessment.status === 'closed' || assessment.status === 'archived') return 'closed'

  const startMs = assessment.settings?.start_at ? Date.parse(assessment.settings.start_at) : 0
  const endMs = assessment.settings?.end_at ? Date.parse(assessment.settings.end_at) : Number.MAX_SAFE_INTEGER

  if (startMs && nowMs < startMs) return 'upcoming'
  if (endMs && nowMs > endMs) return 'closed'
  return 'live'
}

/**
 * Strictly strip answer keys before sending any question to the public client.
 */
export function sanitizeQuestionForClient(q: AssessmentQuestion) {
  return {
    id: q.id,
    order_index: q.order_index,
    question_type: q.question_type,
    question_text: q.question_text,
    question_text_hi: q.question_text_hi || '',
    time_limit_seconds: Number(q.time_limit_seconds || 0),
    points: Number(q.points || 0),
    options: (q.options || []).map((opt) => ({
      id: opt.id,
      text: opt.text,
      text_hi: opt.text_hi || '',
    })),
  }
}

/**
 * Inline server-side MCQ grading (all-or-nothing for mcq_multiple, no negative marking).
 */
export function gradeAssessmentInline(
  questions: AssessmentQuestion[],
  rawAnswers: RawAnswerEntry[]
): {
  gradedAnswers: GradedAnswerEntry[]
  autoScore: number
  maxScore: number
  percentage: number
  hasTextQuestions: boolean
  totalTimeSeconds: number
} {
  const answerMap = new Map<string, RawAnswerEntry>()
  for (const ans of rawAnswers) {
    answerMap.set(ans.question_id, ans)
  }

  let autoScore = 0
  let maxScore = 0
  let hasTextQuestions = false
  let totalTimeSeconds = 0

  const gradedAnswers: GradedAnswerEntry[] = questions.map((q) => {
    const pts = Math.max(0, Number(q.points || 0))
    maxScore += pts
    const raw = answerMap.get(q.id)
    const timeSpent = Math.max(0, Number(raw?.time_spent_seconds || 0))
    totalTimeSeconds += timeSpent

    const base: RawAnswerEntry = raw || {
      question_id: q.id,
      selected_option_ids: [],
      text_answer: '',
      time_spent_seconds: 0,
      timed_out: false,
      answered_at: new Date().toISOString(),
    }

    if (q.question_type === 'short_text' || q.question_type === 'long_text') {
      hasTextQuestions = true
      return {
        ...base,
        question_type: q.question_type,
        is_correct: null,
        points_awarded: 0,
        max_points: pts,
      }
    }

    const correctIds = new Set(
      (q.options || []).filter((o) => o.is_correct).map((o) => o.id)
    )
    const selectedIds = new Set(base.selected_option_ids || [])

    let isCorrect = false
    if (q.question_type === 'mcq_single') {
      isCorrect =
        selectedIds.size === 1 &&
        correctIds.size >= 1 &&
        correctIds.has(Array.from(selectedIds)[0])
    } else if (q.question_type === 'mcq_multiple') {
      // All-or-nothing exact set match
      isCorrect =
        correctIds.size > 0 &&
        selectedIds.size === correctIds.size &&
        Array.from(correctIds).every((id) => selectedIds.has(id))
    }

    const awarded = isCorrect ? pts : 0
    autoScore += awarded

    return {
      ...base,
      question_type: q.question_type,
      is_correct: isCorrect,
      points_awarded: awarded,
      max_points: pts,
    }
  })

  const percentage = maxScore > 0 ? Math.round((autoScore / maxScore) * 10000) / 100 : 0

  return {
    gradedAnswers,
    autoScore,
    maxScore,
    percentage,
    hasTextQuestions,
    totalTimeSeconds,
  }
}

/**
 * Dual-layer Cache: Redis (via REDIS_URL) with automatic in-memory fallback.
 */
class AssessmentCache {
  private redis: Redis | null = null
  private memory = new Map<string, { value: string; expiresAt: number }>()

  constructor() {
    const redisUrl = process.env.REDIS_URL
    if (redisUrl) {
      try {
        this.redis = new Redis(redisUrl, {
          maxRetriesPerRequest: 2,
          enableReadyCheck: false,
          lazyConnect: true,
        })
        this.redis.on('error', (err) => {
          console.warn('[AssessmentCache] Redis warning (using memory fallback):', err.message)
        })
        this.redis.connect().catch(() => {})
      } catch {
        this.redis = null
      }
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.redis && this.redis.status === 'ready') {
      try {
        const raw = await this.redis.get(key)
        if (raw) return JSON.parse(raw) as T
      } catch {
        // fallback to memory
      }
    }

    const entry = this.memory.get(key)
    if (!entry) return null
    if (Date.now() > entry.expiresAt) {
      this.memory.delete(key)
      return null
    }
    try {
      return JSON.parse(entry.value) as T
    } catch {
      return null
    }
  }

  async set(key: string, value: unknown, ttlSeconds = 3600): Promise<void> {
    const serialized = JSON.stringify(value)
    this.memory.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlSeconds * 1000,
    })

    if (this.redis && this.redis.status === 'ready') {
      try {
        await this.redis.set(key, serialized, 'EX', ttlSeconds)
      } catch {
        // non-blocking
      }
    }
  }

  async del(key: string): Promise<void> {
    this.memory.delete(key)
    if (this.redis && this.redis.status === 'ready') {
      try {
        await this.redis.del(key)
      } catch {
        // non-blocking
      }
    }
  }
}

export const assessmentCache = new AssessmentCache()
