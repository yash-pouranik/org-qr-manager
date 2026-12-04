import {
  AssessmentQuestion,
  AssessmentRecord,
  AssessmentSubmissionRecord,
  GradedAnswerEntry,
} from './assessment-engine'
import { evaluateTextAnswerWithAI, hasOpenAiKey } from './ai-service'

export interface AiGradingJob {
  assessmentId: string
  submissionId: string
  assessment: AssessmentRecord
  questions: AssessmentQuestion[]
  forceRegrade: boolean
  attempts: number
}

export interface AiGradingQueueStatus {
  pending: number
  graded: number
  failed: number
  isProcessing: boolean
}

type LoadSubmissionFn = (submissionId: string) => Promise<AssessmentSubmissionRecord | null>
type UpdateSubmissionFn = (
  submissionId: string,
  patch: Partial<AssessmentSubmissionRecord>
) => Promise<void>

/**
 * Throttled background Message Queue for LLM-as-a-Judge text answer grading.
 * Evaluates short_text and long_text answers sequentially with rate-limit spacing
 * and retries, then updates auto_score, percentage, and submission status.
 */
class AssessmentAiGradingQueue {
  private queue: AiGradingJob[] = []
  private queuedKeys = new Set<string>()
  private isProcessing = false
  private statsByAssessment = new Map<string, { graded: number; failed: number }>()

  private loadSubmissionFn: LoadSubmissionFn | null = null
  private updateSubmissionFn: UpdateSubmissionFn | null = null

  private readonly DELAY_MS = 350
  private readonly MAX_RETRIES = 2

  configurePersistence(loadFn: LoadSubmissionFn, updateFn: UpdateSubmissionFn) {
    this.loadSubmissionFn = loadFn
    this.updateSubmissionFn = updateFn
  }

  enqueueSubmission(params: {
    assessment: AssessmentRecord
    questions: AssessmentQuestion[]
    submissionId: string
    forceRegrade?: boolean
  }): boolean {
    if (!hasOpenAiKey()) return false
    const key = `${params.assessment.id}:${params.submissionId}`
    if (this.queuedKeys.has(key)) return false

    this.queuedKeys.add(key)
    this.queue.push({
      assessmentId: params.assessment.id,
      submissionId: params.submissionId,
      assessment: params.assessment,
      questions: params.questions,
      forceRegrade: Boolean(params.forceRegrade),
      attempts: 0,
    })

    if (!this.isProcessing) {
      void this.processLoop()
    }
    return true
  }

  enqueueBatch(params: {
    assessment: AssessmentRecord
    questions: AssessmentQuestion[]
    submissionIds: string[]
    forceRegrade?: boolean
  }): number {
    if (!hasOpenAiKey()) return 0
    let added = 0
    for (const submissionId of params.submissionIds) {
      if (
        this.enqueueSubmission({
          assessment: params.assessment,
          questions: params.questions,
          submissionId,
          forceRegrade: params.forceRegrade,
        })
      ) {
        added++
      }
    }
    return added
  }

  getStatus(assessmentId: string): AiGradingQueueStatus {
    const pending = this.queue.filter((j) => j.assessmentId === assessmentId).length
    const stats = this.statsByAssessment.get(assessmentId) || { graded: 0, failed: 0 }
    return {
      pending,
      graded: stats.graded,
      failed: stats.failed,
      isProcessing: this.isProcessing && pending > 0,
    }
  }

  private recordResult(assessmentId: string, ok: boolean) {
    const current = this.statsByAssessment.get(assessmentId) || { graded: 0, failed: 0 }
    if (ok) current.graded += 1
    else current.failed += 1
    this.statsByAssessment.set(assessmentId, current)
  }

  private async processLoop(): Promise<void> {
    if (this.isProcessing) return
    this.isProcessing = true

    try {
      while (this.queue.length > 0) {
        const job = this.queue.shift()
        if (!job) break

        const key = `${job.assessmentId}:${job.submissionId}`
        try {
          await this.gradeOneSubmission(job)
          this.queuedKeys.delete(key)
          this.recordResult(job.assessmentId, true)
        } catch (err: any) {
          console.error(
            `[AiGradingQueue] Failed submission ${job.submissionId} (attempt ${job.attempts + 1}):`,
            err?.message || err
          )
          if (job.attempts < this.MAX_RETRIES) {
            job.attempts += 1
            this.queue.push(job)
          } else {
            this.queuedKeys.delete(key)
            this.recordResult(job.assessmentId, false)
          }
        }

        if (this.queue.length > 0) {
          await new Promise((resolve) => setTimeout(resolve, this.DELAY_MS))
        }
      }
    } finally {
      this.isProcessing = false
    }
  }

  private async gradeOneSubmission(job: AiGradingJob): Promise<void> {
    if (!this.loadSubmissionFn || !this.updateSubmissionFn) {
      throw new Error('AiGradingQueue persistence hooks are not configured.')
    }

    const sub = await this.loadSubmissionFn(job.submissionId)
    if (!sub) return

    const questionMap = new Map(job.questions.map((q) => [q.id, q]))
    const aiSettings = job.assessment.settings?.ai_grading

    const updatedAnswers: GradedAnswerEntry[] = []
    let newTotalScore = 0
    let maxScore = 0

    for (const ans of sub.raw_answers || []) {
      const q = questionMap.get(ans.question_id)
      const qMax = Math.max(0, Number(ans.max_points ?? q?.points ?? 0))
      maxScore += qMax

      const isText = ans.question_type === 'short_text' || ans.question_type === 'long_text'
      if (!isText) {
        newTotalScore += Math.max(0, Number(ans.points_awarded || 0))
        updatedAnswers.push(ans)
        continue
      }

      // Skip already manually or AI-graded unless forceRegrade
      if (!job.forceRegrade && (ans.graded_by === 'manual' || ans.graded_by === 'ai')) {
        newTotalScore += Math.max(0, Number(ans.points_awarded || 0))
        updatedAnswers.push(ans)
        continue
      }

      const evalResult = await evaluateTextAnswerWithAI({
        assessmentTitle: job.assessment.title,
        questionText: q?.question_text || 'Open-ended question',
        questionType: ans.question_type as 'short_text' | 'long_text',
        maxPoints: qMax,
        questionRubric: q?.rubric,
        customSystemPrompt: aiSettings?.system_prompt,
        criteria: aiSettings?.criteria,
        candidateAnswer: ans.text_answer || '',
      })

      newTotalScore += evalResult.points_awarded
      updatedAnswers.push({
        ...ans,
        points_awarded: evalResult.points_awarded,
        ai_feedback: evalResult.ai_feedback,
        ai_criteria_scores: evalResult.ai_criteria_scores,
        graded_by: 'ai',
      })
    }

    const finalMax = maxScore > 0 ? maxScore : Number(sub.max_score || 0)
    const percentage = finalMax > 0 ? Math.round((newTotalScore / finalMax) * 100) : 0

    await this.updateSubmissionFn(job.submissionId, {
      raw_answers: updatedAnswers,
      auto_score: Number(newTotalScore.toFixed(2)),
      max_score: finalMax,
      percentage,
      status: 'graded',
    })
  }
}

export const aiGradingQueue = new AssessmentAiGradingQueue()
