import { apiFetch, apiUrl } from '@/lib/api-client'

export type QuestionType = 'mcq_single' | 'mcq_multiple' | 'short_text' | 'long_text'

export interface AssessmentOption {
  id: string
  text: string
  text_hi?: string
  is_correct?: boolean
}

export interface AssessmentQuestionItem {
  id: string
  assessment_id?: string
  order_index: number
  question_type: QuestionType
  question_text: string
  question_text_hi?: string
  time_limit_seconds: number
  points: number
  options: AssessmentOption[]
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

export interface AssessmentItem {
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
  settings: {
    start_at: string
    end_at: string
    shuffle_questions: boolean
    allow_retake: boolean
    negative_marking: boolean
    ai_grading?: AiGradingSettings
  }
  total_questions: number
  total_points: number
  total_submissions: number
  created_at: string
  updated_at: string
}

export interface ParticipantItem {
  id: string
  assessment_id: string
  name: string
  phone: string
  phone_normalized: string
  email: string
  email_normalized: string
  session_token: string
  status: 'invited' | 'started' | 'completed'
  current_question_index: number
  started_at: string | null
  completed_at: string | null
  expires_at: string
}

export interface SubmissionAnswerItem {
  question_id: string
  question_type: QuestionType
  selected_option_ids: string[]
  text_answer: string
  time_spent_seconds: number
  timed_out: boolean
  is_correct: boolean | null
  points_awarded: number
  max_points: number
  ai_feedback?: string
  ai_criteria_scores?: Array<{
    name: string
    score: number
    max_score: number
    comment: string
  }>
  graded_by?: 'auto' | 'ai' | 'manual'
}

export interface SubmissionItem {
  id: string
  assessment_id: string
  participant_id: string
  participant: {
    name: string
    phone: string
    email: string
  }
  raw_answers?: SubmissionAnswerItem[]
  auto_score: number
  max_score: number
  percentage: number
  has_text_questions: boolean
  status: 'graded' | 'needs_sheet_review'
  total_time_seconds: number
  tab_switch_count?: number
  submitted_at: string
}

export const assessmentService = {
  async getAll(params?: { departmentId?: string; status?: string }): Promise<AssessmentItem[]> {
    const q = new URLSearchParams()
    if (params?.departmentId && params.departmentId !== 'all') q.set('departmentId', params.departmentId)
    if (params?.status && params.status !== 'all') q.set('status', params.status)
    const res = await apiFetch(`/api/admin/assessments${q.toString() ? `?${q.toString()}` : ''}`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load assessments')
    return json.data || []
  },

  async getById(id: string): Promise<AssessmentItem> {
    const res = await apiFetch(`/api/admin/assessments/${id}`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Assessment not found')
    return json.data
  },

  async create(input: {
    title: string
    description?: string
    slug: string
    departmentId: string
    departmentName: string
    createdBy?: string
    settings: {
      start_at: string
      end_at: string
      shuffle_questions: boolean
    }
  }): Promise<AssessmentItem> {
    const res = await apiFetch('/api/admin/assessments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to create assessment')
    return json.data
  },

  async update(id: string, input: Partial<AssessmentItem>): Promise<AssessmentItem> {
    const res = await apiFetch(`/api/admin/assessments/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to update assessment')
    return json.data
  },

  async extendEndAt(id: string, endAtIso: string): Promise<{ end_at: string }> {
    const res = await apiFetch(`/api/admin/assessments/${id}/extend`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ end_at: endAtIso }),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to extend end time')
    return json.data
  },

  async remove(id: string): Promise<void> {
    const res = await apiFetch(`/api/admin/assessments/${id}`, { method: 'DELETE' })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to delete assessment')
  },

  async getQuestions(id: string): Promise<AssessmentQuestionItem[]> {
    const res = await apiFetch(`/api/admin/assessments/${id}/questions`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load questions')
    return json.data || []
  },

  async saveQuestions(id: string, questions: AssessmentQuestionItem[]): Promise<AssessmentQuestionItem[]> {
    const res = await apiFetch(`/api/admin/assessments/${id}/questions`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questions }),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to save questions')
    return json.data || []
  },

  async getParticipants(id: string): Promise<ParticipantItem[]> {
    const res = await apiFetch(`/api/admin/assessments/${id}/participants`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load participants')
    return json.data || []
  },

  async importParticipants(
    id: string,
    participants: Array<{ name: string; phone?: string; email?: string }>,
    sendEmails = true
  ): Promise<{
    importedCount: number
    rejectedCount: number
    queuedEmailCount?: number
    rejected: Array<{ row: number; name: string; phone?: string; email?: string; reason: string }>
  }> {
    const res = await apiFetch(`/api/admin/assessments/${id}/participants/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ participants, sendEmails }),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to import participants')
    return json.data
  },

  async sendInvites(id: string): Promise<{
    queuedCount: number
    status: { pending: number; sent: number; failed: number; isProcessing: boolean }
  }> {
    const res = await apiFetch(`/api/admin/assessments/${id}/participants/send-invites`, {
      method: 'POST',
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to queue email invites')
    return json.data
  },

  async getEmailStatus(id: string): Promise<{
    pending: number
    sent: number
    failed: number
    isProcessing: boolean
  }> {
    const res = await apiFetch(`/api/admin/assessments/${id}/email-status`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to fetch email status')
    return json.data
  },

  async resetParticipantAttempt(assessmentId: string, participantId: string): Promise<void> {
    const res = await apiFetch(
      `/api/admin/assessments/${assessmentId}/participants/${participantId}/reset`,
      { method: 'POST' }
    )
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to reset attempt')
  },

  async getSubmissions(id: string): Promise<SubmissionItem[]> {
    const res = await apiFetch(`/api/admin/assessments/${id}/submissions`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load submissions')
    return json.data || []
  },

  exportCsvUrl(id: string): string {
    return apiUrl(`/api/admin/assessments/${id}/export`)
  },

  async downloadExportCsv(id: string): Promise<void> {
    const res = await apiFetch(`/api/admin/assessments/${id}/export`)
    if (!res.ok) {
      throw new Error('Failed to export CSV')
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `assessment-${id}-results.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  },

  async generateQuestionsWithAI(
    id: string,
    payload: {
      topic: string
      contextNotes?: string
      difficulty?: 'easy' | 'medium' | 'hard' | 'mixed'
      language?: string
      counts: {
        mcq_single: number
        mcq_multiple: number
        short_text: number
        long_text: number
      }
    }
  ): Promise<
    Array<{
      question_type: QuestionType
      question_text: string
      time_limit_seconds: number
      points: number
      rubric: string
      options: Array<{ text: string; is_correct: boolean }>
    }>
  > {
    const res = await apiFetch(`/api/admin/assessments/${id}/ai/generate-questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'AI generation failed')
    return json.data || []
  },

  async translateQuestionsToHindi(
    id: string,
    questions: AssessmentQuestionItem[]
  ): Promise<{
    title_hi: string
    description_hi: string
    questions: Array<{
      id: string
      question_text_hi: string
      options: Array<{ id: string; text_hi: string }>
    }>
  }> {
    const res = await apiFetch(`/api/admin/assessments/${id}/ai/translate-hindi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questions }),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Hindi translation failed')
    return json.data
  },

  async importHindiQuestionsWithAI(
    id: string,
    payload: {
      rawText: string
      defaultMcqSeconds?: number
      defaultTextSeconds?: number
    }
  ): Promise<
    Array<{
      question_type: QuestionType
      question_text: string
      question_text_hi: string
      time_limit_seconds: number
      points: number
      rubric: string
      options: Array<{ text: string; text_hi: string; is_correct: boolean }>
    }>
  > {
    const res = await apiFetch(`/api/admin/assessments/${id}/ai/import-hindi-questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to parse Hindi questions')
    return json.data || []
  },

  async triggerAiGrading(
    id: string,
    forceRegrade = false
  ): Promise<{
    queuedCount: number
    status: { pending: number; graded: number; failed: number; isProcessing: boolean }
  }> {
    const res = await apiFetch(`/api/admin/assessments/${id}/ai/grade-pending`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceRegrade }),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to queue AI grading')
    return json.data
  },

  async getAiGradingStatus(id: string): Promise<{
    pending: number
    graded: number
    failed: number
    isProcessing: boolean
    configured: boolean
  }> {
    const res = await apiFetch(`/api/admin/assessments/${id}/ai/grading-status`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to get AI grading status')
    return json.data
  },

  async overrideSubmissionGrade(
    assessmentId: string,
    submissionId: string,
    grades: Array<{ question_id: string; points_awarded: number }>
  ): Promise<SubmissionItem> {
    const res = await apiFetch(
      `/api/admin/assessments/${assessmentId}/submissions/${submissionId}/grade`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grades }),
      }
    )
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to save grades')
    return json.data
  },

  // Public Runner APIs
  async getPublicStatus(slug: string) {
    const res = await fetch(apiUrl(`/api/public/assessments/${slug}/status`))
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Assessment not found')
    return json.data as {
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
    }
  },

  async verifyParticipant(slug: string, identifier: string) {
    const res = await fetch(apiUrl(`/api/public/assessments/${slug}/verify`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier }),
    })
    const json = await res.json()
    if (!res.ok || !json.success) {
      const err: any = new Error(json.error || 'Verification failed')
      err.code = json.code
      throw err
    }
    return json.data as {
      session_token: string
      participant_name: string
      done: boolean
      total_questions: number
      current_question_index: number
      question: AssessmentQuestionItem | null
      question_deadline: string | null
      server_now: string
    }
  },

  async submitAnswer(
    slug: string,
    payload: {
      session_token: string
      question_id: string
      selected_option_ids: string[]
      text_answer: string
      time_spent_seconds: number
      timed_out: boolean
      tab_switch_count?: number
    }
  ) {
    const res = await fetch(apiUrl(`/api/public/assessments/${slug}/answer`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to save answer')
    return json.data as {
      done: boolean
      total_questions: number
      current_question_index: number
      question: AssessmentQuestionItem | null
      question_deadline: string | null
      server_now: string
    }
  },

  async submitFinal(slug: string, session_token: string, tab_switch_count = 0) {
    const res = await fetch(apiUrl(`/api/public/assessments/${slug}/submit`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_token, tab_switch_count }),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Submission failed')
    return json as { success: boolean; message: string }
  },
}
