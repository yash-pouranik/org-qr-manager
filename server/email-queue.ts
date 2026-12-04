import type { UrBackendClient } from '@urbackend/sdk'

export interface InviteEmailJob {
  id: string
  assessmentId: string
  to: string
  participantName: string
  participantPhone?: string
  assessmentTitle: string
  assessmentUrl: string
  startAt: string
  endAt: string
  totalQuestions: number
  totalDurationSeconds: number
  attempts: number
}

export interface EmailQueueStats {
  pending: number
  sent: number
  failed: number
  isProcessing: boolean
}

function formatDurationText(totalSec: number): string {
  if (!totalSec || totalSec <= 0) return 'Per-question timer'
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  if (mins === 0) return `${secs} seconds`
  if (secs === 0) return `${mins} minutes`
  return `${mins} min ${secs} sec`
}

function buildInviteHtml(job: InviteEmailJob): string {
  const startStr = job.startAt ? new Date(job.startAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'Open Now'
  const endStr = job.endAt ? new Date(job.endAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'Until Closed'
  const durationStr = formatDurationText(job.totalDurationSeconds)
  const loginHint = job.participantPhone ? `${job.participantPhone} or ${job.to}` : job.to

  return `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #166534 0%, #15803d 65%, #d97706 100%); padding: 24px 28px; color: #ffffff;">
        <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 1px; opacity: 0.9;">Assessment Invitation</div>
        <h1 style="margin: 6px 0 0 0; font-size: 22px; line-height: 1.3;">${job.assessmentTitle}</h1>
      </div>

      <div style="padding: 24px 28px; color: #1e293b; font-size: 14px; line-height: 1.6;">
        <p style="margin-top: 0;">Dear <strong>${job.participantName}</strong>,</p>
        <p>You have been invited to take the <strong>${job.assessmentTitle}</strong> online assessment.</p>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; margin: 18px 0;">
          <div style="font-weight: 600; color: #166534; margin-bottom: 8px;">Assessment Schedule &amp; Summary</div>
          <ul style="margin: 0; padding-left: 18px; color: #334155;">
            <li><strong>Entry Window (IST):</strong> ${startStr} to ${endStr}</li>
            <li><strong>Total Questions:</strong> ${job.totalQuestions}</li>
            <li><strong>Total Estimated Time:</strong> ${durationStr}</li>
            <li><strong>Login Verification:</strong> Enter <code>${loginHint}</code></li>
          </ul>
        </div>

        <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 14px 16px; margin: 18px 0;">
          <div style="font-weight: 600; color: #92400e; margin-bottom: 8px;">Important Instructions</div>
          <ol style="margin: 0; padding-left: 18px; color: #78350f;">
            <li><strong>Per-Question Timer:</strong> Each question has its own server-enforced countdown timer. It will auto-advance when time expires.</li>
            <li><strong>Resume Policy:</strong> If your connection drops or you refresh accidentally, re-open the same link and verify with your phone/email to resume where you left off.</li>
            <li><strong>App &amp; Tab Monitoring:</strong> Do not switch apps or browser tabs during the test — all app/tab switches are automatically tracked and recorded.</li>
          </ol>
        </div>

        <div style="text-align: center; margin: 26px 0 18px 0;">
          <a href="${job.assessmentUrl}" style="display: inline-block; background: #166534; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 28px; border-radius: 8px; font-size: 15px;">
            Open Assessment Portal
          </a>
        </div>

        <p style="font-size: 12px; color: #64748b; word-break: break-all;">
          Direct Link: <a href="${job.assessmentUrl}" style="color: #166534;">${job.assessmentUrl}</a>
        </p>
      </div>
    </div>
  `
}

function buildInviteText(job: InviteEmailJob): string {
  const loginHint = job.participantPhone ? `${job.participantPhone} or ${job.to}` : job.to
  return [
    `Dear ${job.participantName},`,
    ``,
    `You are invited to take the assessment: ${job.assessmentTitle}`,
    `Assessment Link: ${job.assessmentUrl}`,
    `Verify using: ${loginHint}`,
    `Total Questions: ${job.totalQuestions}`,
    `Estimated Time: ${formatDurationText(job.totalDurationSeconds)}`,
    ``,
    `Important Instructions:`,
    `1. Strict Per-Question Timer: Each question has a server-enforced timer and auto-advances on timeout.`,
    `2. Resume Policy: On refresh or network drop, re-open the link and enter your registered phone/email to resume.`,
    `3. App/Tab Monitoring: Switching apps or browser tabs during the test is tracked and recorded.`,
  ].join('\n')
}

export class AssessmentEmailQueue {
  private queue: InviteEmailJob[] = []
  private isProcessing = false
  private statsByAssessment = new Map<string, { pending: number; sent: number; failed: number }>()

  private getStatsObj(assessmentId: string) {
    let s = this.statsByAssessment.get(assessmentId)
    if (!s) {
      s = { pending: 0, sent: 0, failed: 0 }
      this.statsByAssessment.set(assessmentId, s)
    }
    return s
  }

  getStatus(assessmentId: string): EmailQueueStats {
    const s = this.getStatsObj(assessmentId)
    return { ...s, isProcessing: this.isProcessing }
  }

  enqueueBatch(
    jobs: Omit<InviteEmailJob, 'id' | 'attempts'>[],
    serverUrClient: UrBackendClient,
    hasSecretKey: () => boolean
  ) {
    if (jobs.length === 0) return 0
    for (const j of jobs) {
      const s = this.getStatsObj(j.assessmentId)
      s.pending++
      this.queue.push({
        ...j,
        id: `mail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        attempts: 0,
      })
    }

    if (!this.isProcessing) {
      void this.processLoop(serverUrClient, hasSecretKey)
    }
    return jobs.length
  }

  private async processLoop(
    serverUrClient: UrBackendClient,
    hasSecretKey: () => boolean
  ) {
    this.isProcessing = true
    try {
      while (this.queue.length > 0) {
        const job = this.queue.shift()!
        const stats = this.getStatsObj(job.assessmentId)

        if (!hasSecretKey()) {
          console.log(`[EmailMQ Dev Preview] Would send invite to ${job.to} -> ${job.assessmentUrl}`)
          stats.pending = Math.max(0, stats.pending - 1)
          stats.sent++
          continue
        }

        try {
          await serverUrClient.mail.send({
            to: job.to,
            subject: `Assessment Invitation: ${job.assessmentTitle}`,
            html: buildInviteHtml(job),
            text: buildInviteText(job),
          })
          stats.pending = Math.max(0, stats.pending - 1)
          stats.sent++
        } catch (err: any) {
          console.error(`[EmailMQ] Failed to send to ${job.to}:`, err?.message || err)
          if (job.attempts < 2) {
            job.attempts++
            this.queue.push(job)
          } else {
            stats.pending = Math.max(0, stats.pending - 1)
            stats.failed++
          }
        }

        // Gentle throttle (250ms) to respect mail provider rate limits
        await new Promise((resolve) => setTimeout(resolve, 250))
      }
    } finally {
      this.isProcessing = false
    }
  }
}

export const assessmentEmailQueue = new AssessmentEmailQueue()
