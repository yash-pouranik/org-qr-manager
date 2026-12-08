import express from 'express'
import crypto from 'crypto'
import type { UrBackendClient } from '@urbackend/sdk'
import {
  AssessmentParticipantRecord,
  AssessmentQuestion,
  AssessmentRecord,
  AssessmentSubmissionRecord,
  RawAnswerEntry,
  assessmentCache,
  computeWindowStatus,
  gradeAssessmentInline,
  normalizeEmail,
  normalizePhone,
  sanitizeQuestionForClient,
} from './assessment-engine'
import { assessmentEmailQueue } from './email-queue'
import { aiGradingQueue } from './ai-grading-queue'
import {
  generateAssessmentQuestionsWithAI,
  hasOpenAiKey,
  parseAndTranslateHindiQuestionsWithAI,
  translateAssessmentToHindiWithAI,
} from './ai-service'
import { requireRole } from './auth-middleware'

interface RegisterAssessmentDeps {
  app: express.Express
  serverUrClient: UrBackendClient
  hasSecretKey: () => boolean
}

const GRACE_MS = 5000

function safeId(doc: any): string {
  return String(doc?._id || doc?.id || '')
}

function isObjectId(val?: string | null): boolean {
  return /^[0-9a-fA-F]{24}$/.test(String(val || '').trim())
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function registerAssessmentRoutes({
  app,
  serverUrClient,
  hasSecretKey,
}: RegisterAssessmentDeps) {
  // In-memory fallback stores (used only when URBACKEND_SECRET_KEY is not configured in local dev)
  const memAssessments: AssessmentRecord[] = []
  const memQuestions: AssessmentQuestion[] = []
  const memParticipants: AssessmentParticipantRecord[] = []
  const memSubmissions: AssessmentSubmissionRecord[] = []

  // --- Low-level DB wrappers (urBackend MongoDB primary) ---
  async function dbGetAll(collection: string): Promise<any[]> {
    if (hasSecretKey()) {
      const rows = await serverUrClient.db.getAll(collection)
      return Array.isArray(rows) ? rows : []
    }
    if (collection === 'assessments') return memAssessments
    if (collection === 'assessment_questions') return memQuestions
    if (collection === 'assessment_participants') return memParticipants
    if (collection === 'assessment_submissions') return memSubmissions
    return []
  }

  async function dbGetOne(collection: string, id: string): Promise<any | null> {
    const all = await dbGetAll(collection)
    return all.find((item: any) => safeId(item) === String(id)) || null
  }

  async function dbInsert(collection: string, doc: any): Promise<any> {
    const nowIso = new Date().toISOString()
    const payload = {
      ...doc,
      created_at: doc.created_at || doc.createdAt || nowIso,
      updated_at: doc.updated_at || doc.updatedAt || nowIso,
      createdAt: doc.createdAt || doc.created_at || nowIso,
      updatedAt: doc.updatedAt || doc.updated_at || nowIso,
    }
    if (hasSecretKey()) {
      return await serverUrClient.db.insert(collection, payload)
    }
    const created = { ...payload, id: payload.id || `${collection}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }
    if (collection === 'assessments') memAssessments.push(created)
    if (collection === 'assessment_questions') memQuestions.push(created)
    if (collection === 'assessment_participants') memParticipants.push(created)
    if (collection === 'assessment_submissions') memSubmissions.push(created)
    return created
  }

  async function dbPatch(collection: string, id: string, patch: any): Promise<void> {
    const nowIso = new Date().toISOString()
    const fullPatch = {
      ...patch,
      updated_at: patch.updated_at || nowIso,
      updatedAt: patch.updatedAt || nowIso,
    }
    if (hasSecretKey()) {
      await serverUrClient.db.patch(collection, id, fullPatch)
      return
    }
    const list = await dbGetAll(collection)
    const idx = list.findIndex((item: any) => safeId(item) === id)
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...fullPatch }
    }
  }

  async function dbDelete(collection: string, id: string): Promise<void> {
    if (hasSecretKey()) {
      await serverUrClient.db.delete(collection, id).catch(() => {})
      return
    }
    const list = await dbGetAll(collection)
    const idx = list.findIndex((item: any) => safeId(item) === id)
    if (idx !== -1) list.splice(idx, 1)
  }

  aiGradingQueue.configurePersistence(
    async (submissionId: string) => {
      const sub = await dbGetOne('assessment_submissions', submissionId)
      return sub ? ({ ...sub, id: safeId(sub) } as AssessmentSubmissionRecord) : null
    },
    async (submissionId: string, patch: Partial<AssessmentSubmissionRecord>) => {
      await dbPatch('assessment_submissions', submissionId, patch)
    }
  )

  // --- Cache-aware Loaders ---
  async function loadAssessmentBySlug(slug: string): Promise<AssessmentRecord | null> {
    const cacheKey = `asmt:meta:${slug}`
    const cached = await assessmentCache.get<AssessmentRecord>(cacheKey)
    if (cached) return cached

    const all = await dbGetAll('assessments')
    const found = all.find((a: any) => a.slug === slug && !a.isDeleted)
    if (!found) return null

    const normalized: AssessmentRecord = {
      ...found,
      id: safeId(found),
      settings: found.settings || {
        start_at: new Date().toISOString(),
        end_at: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
        shuffle_questions: false,
        allow_retake: false,
        negative_marking: false,
      },
    }
    await assessmentCache.set(cacheKey, normalized, 300)
    return normalized
  }

  async function loadQuestionsForAssessment(assessmentId: string): Promise<AssessmentQuestion[]> {
    const cacheKey = `asmt:questions:${assessmentId}`
    const cached = await assessmentCache.get<AssessmentQuestion[]>(cacheKey)
    if (cached) return cached

    const all = await dbGetAll('assessment_questions')
    const filtered: AssessmentQuestion[] = all
      .filter((q: any) => String(q.assessment_id) === String(assessmentId))
      .map((q: any) => ({
        ...q,
        id: safeId(q),
        order_index: Number(q.order_index || 0),
        time_limit_seconds: Number(q.time_limit_seconds || 0),
        points: Number(q.points || 0),
        options: Array.isArray(q.options) ? q.options : [],
      }))
      .sort((a, b) => a.order_index - b.order_index)

    await assessmentCache.set(cacheKey, filtered, 600)
    return filtered
  }

  async function invalidateAssessmentCache(assessmentId: string, slug?: string) {
    await assessmentCache.del(`asmt:questions:${assessmentId}`)
    if (slug) await assessmentCache.del(`asmt:meta:${slug}`)
  }

  /* ========================================================================
     ADMIN ASSESSMENT APIS
     ======================================================================== */

  app.get('/api/admin/assessments', async (req, res) => {
    try {
      const { departmentId, status } = req.query
      const all = await dbGetAll('assessments')
      let list = all
        .filter((a: any) => !a.isDeleted)
        .map((a: any) => ({ ...a, id: safeId(a) }))

      if (departmentId && departmentId !== 'all') {
        list = list.filter((a) => a.department_id === departmentId)
      }
      if (status && status !== 'all') {
        list = list.filter((a) => a.status === status)
      }

      list.sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      )

      res.json({ success: true, data: list })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load assessments' })
    }
  })

  app.post('/api/admin/assessments', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      const {
        title,
        description = '',
        slug,
        departmentId,
        departmentName = 'General',
        createdBy = 'admin',
        settings,
      } = req.body

      if (!title || !slug || !departmentId) {
        return res
          .status(400)
          .json({ success: false, error: 'Title, slug, and departmentId are required' })
      }

      const cleanSlug = String(slug)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, '-')

      const existing = await dbGetAll('assessments')
      if (existing.some((a: any) => a.slug === cleanSlug && !a.isDeleted)) {
        return res
          .status(409)
          .json({ success: false, error: `Slug "${cleanSlug}" is already in use.` })
      }

      const nowIso = new Date().toISOString()
      const defaultEnd = new Date(Date.now() + 7 * 86400 * 1000).toISOString()

      // Resolve valid MongoDB ObjectId for department_id Ref
      let resolvedDeptId = String(departmentId)
      let resolvedDeptName = String(departmentName)
      if (hasSecretKey()) {
        try {
          const liveDepts = await dbGetAll('departments')
          const matchedDept = liveDepts.find(
            (d: any) =>
              safeId(d) === resolvedDeptId ||
              d.slug === resolvedDeptId ||
              d.name === resolvedDeptId
          )
          if (matchedDept && isObjectId(safeId(matchedDept))) {
            resolvedDeptId = safeId(matchedDept)
            resolvedDeptName = matchedDept.name || resolvedDeptName
          } else if (liveDepts.length > 0 && isObjectId(safeId(liveDepts[0]))) {
            resolvedDeptId = safeId(liveDepts[0])
            resolvedDeptName = liveDepts[0].name || resolvedDeptName
          }
        } catch (deptErr) {
          console.error('Error resolving department ObjectId:', deptErr)
        }
      }

      // Resolve valid MongoDB ObjectId for created_by (users Ref)
      let resolvedCreatedBy = String(createdBy || '')
      if (hasSecretKey() && !isObjectId(resolvedCreatedBy)) {
        try {
          const liveUsers = await dbGetAll('user_profiles')
          const lookup = resolvedCreatedBy.trim().toLowerCase()
          const matchedUser = liveUsers.find(
            (u: any) =>
              safeId(u) === resolvedCreatedBy ||
              String(u.auth_id || '').toLowerCase() === lookup ||
              String(u.email || '').toLowerCase() === lookup
          )
          if (matchedUser && isObjectId(safeId(matchedUser))) {
            resolvedCreatedBy = safeId(matchedUser)
          } else {
            const firstValid = liveUsers.find((u: any) => isObjectId(safeId(u)))
            if (firstValid) {
              resolvedCreatedBy = safeId(firstValid)
            }
          }
        } catch (userErr) {
          console.error('Error resolving created_by user ObjectId:', userErr)
        }
      }

      const doc: Omit<AssessmentRecord, 'id'> = {
        title: String(title).trim(),
        description: String(description).trim(),
        slug: cleanSlug,
        department_id: resolvedDeptId,
        department_name: resolvedDeptName,
        created_by: resolvedCreatedBy,
        status: 'draft',
        settings: {
          start_at: settings?.start_at || nowIso,
          end_at: settings?.end_at || defaultEnd,
          shuffle_questions: Boolean(settings?.shuffle_questions),
          allow_retake: false,
          negative_marking: false,
        },
        total_questions: 0,
        total_points: 0,
        total_submissions: 0,
        isDeleted: false,
        created_at: nowIso,
        updated_at: nowIso,
      }

      const inserted = await dbInsert('assessments', doc)
      res.status(201).json({
        success: true,
        data: { ...doc, id: safeId(inserted) },
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to create assessment' })
    }
  })

  app.get('/api/admin/assessments/:id', async (req, res) => {
    try {
      const { id } = req.params
      const all = await dbGetAll('assessments')
      const found = all.find((a: any) => safeId(a) === id && !a.isDeleted)
      if (!found) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }
      res.json({ success: true, data: { ...found, id: safeId(found) } })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load assessment' })
    }
  })

  app.put('/api/admin/assessments/:id', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      const { id } = req.params
      const { title, description, status, settings } = req.body
      const all = await dbGetAll('assessments')
      const current = all.find((a: any) => safeId(a) === id && !a.isDeleted)
      if (!current) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }

      const patch: any = { updated_at: new Date().toISOString() }
      if (title !== undefined) patch.title = String(title).trim()
      if (description !== undefined) patch.description = String(description).trim()
      if (status !== undefined) patch.status = status
      if (settings !== undefined) {
        patch.settings = {
          ...(current.settings || {}),
          ...settings,
          negative_marking: false,
          allow_retake: false,
        }
      }

      await dbPatch('assessments', id, patch)
      await invalidateAssessmentCache(id, current.slug)
      res.json({ success: true, data: { ...current, ...patch, id } })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to update assessment' })
    }
  })

  // Test-day Live Extend end_at
  app.patch('/api/admin/assessments/:id/extend', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      const { id } = req.params
      const { end_at } = req.body
      if (!end_at || Number.isNaN(Date.parse(end_at))) {
        return res.status(400).json({ success: false, error: 'Valid ISO end_at timestamp required' })
      }

      const all = await dbGetAll('assessments')
      const current = all.find((a: any) => safeId(a) === id && !a.isDeleted)
      if (!current) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }

      const updatedSettings = {
        ...(current.settings || {}),
        end_at: new Date(end_at).toISOString(),
      }
      await dbPatch('assessments', id, {
        settings: updatedSettings,
        updated_at: new Date().toISOString(),
      })
      await invalidateAssessmentCache(id, current.slug)
      res.json({ success: true, data: { end_at: updatedSettings.end_at } })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to extend end_at' })
    }
  })

  app.delete('/api/admin/assessments/:id', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      const { id } = req.params
      const all = await dbGetAll('assessments')
      const current = all.find((a: any) => safeId(a) === id)
      await dbPatch('assessments', id, { isDeleted: true, status: 'archived' })
      if (current) await invalidateAssessmentCache(id, current.slug)
      res.json({ success: true, message: 'Assessment archived' })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to delete assessment' })
    }
  })

  // Questions CRUD (Locked once published)
  app.get('/api/admin/assessments/:id/questions', async (req, res) => {
    try {
      const questions = await loadQuestionsForAssessment(req.params.id)
      res.json({ success: true, data: questions })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load questions' })
    }
  })

  app.put('/api/admin/assessments/:id/questions', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      const { id } = req.params
      const { questions } = req.body
      if (!Array.isArray(questions)) {
        return res.status(400).json({ success: false, error: 'questions array is required' })
      }

      const allAssessments = await dbGetAll('assessments')
      const assessment = allAssessments.find((a: any) => safeId(a) === id && !a.isDeleted)
      if (!assessment) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }

      if (
        assessment.status === 'published' ||
        assessment.status === 'paused' ||
        assessment.status === 'closed'
      ) {
        return res.status(400).json({
          success: false,
          error: 'Questions and answers are locked once an assessment is published.',
        })
      }

      // Replace existing questions for this assessment
      const existingQs = await dbGetAll('assessment_questions')
      const toRemove = existingQs.filter((q: any) => String(q.assessment_id) === String(id))
      await Promise.all(toRemove.map((q: any) => dbDelete('assessment_questions', safeId(q))))

      let totalPoints = 0
      const savedQuestions: AssessmentQuestion[] = []
      for (let idx = 0; idx < questions.length; idx++) {
        const q = questions[idx]
        const pts = Math.max(0, Number(q.points || 1))
        totalPoints += pts
        const qType = q.question_type || 'mcq_single'
        const isTextType = qType === 'short_text' || qType === 'long_text'
        const doc = {
          assessment_id: id,
          order_index: idx,
          question_type: qType,
          question_text: String(q.question_text || '').trim(),
          question_text_hi: String(q.question_text_hi || '').trim(),
          time_limit_seconds: Math.max(0, Number(q.time_limit_seconds || 0)),
          points: pts,
          rubric: isTextType ? String(q.rubric || '').trim() : '',
          options:
            !isTextType && Array.isArray(q.options)
              ? q.options
                  .filter((o: any) => String(o.text || '').trim().length > 0)
                  .map((o: any, oIdx: number) => ({
                    id: String(o.id || `opt_${idx}_${oIdx}_${Date.now()}`),
                    text: String(o.text || '').trim(),
                    text_hi: String(o.text_hi || '').trim(),
                    is_correct: Boolean(o.is_correct),
                  }))
              : [],
        }
        const inserted = await dbInsert('assessment_questions', doc)
        savedQuestions.push({ ...doc, id: safeId(inserted) })
      }

      await dbPatch('assessments', id, {
        total_questions: savedQuestions.length,
        total_points: totalPoints,
        updated_at: new Date().toISOString(),
      })
      await invalidateAssessmentCache(id, assessment.slug)

      res.json({ success: true, data: savedQuestions })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to save questions' })
    }
  })

  // Participants List & Bulk CSV Importer (Name + Phone OR Email, last-10-digit normalization, end_at + 7d TTL)
  app.get('/api/admin/assessments/:id/participants', async (req, res) => {
    try {
      const { id } = req.params
      const all = await dbGetAll('assessment_participants')
      const list = all
        .filter((p: any) => String(p.assessment_id) === String(id))
        .map((p: any) => ({ ...p, id: safeId(p) }))
      res.json({ success: true, data: list })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load participants' })
    }
  })

  app.post('/api/admin/assessments/:id/participants/import', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      const { id } = req.params
      const { participants, sendEmails = true } = req.body
      if (!Array.isArray(participants)) {
        return res.status(400).json({ success: false, error: 'participants array is required' })
      }

      const allAssessments = await dbGetAll('assessments')
      const assessment = allAssessments.find((a: any) => safeId(a) === id && !a.isDeleted)
      if (!assessment) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }

      const existingAll = await dbGetAll('assessment_participants')
      const existingForAsmt = existingAll.filter((p: any) => String(p.assessment_id) === String(id))

      const seenPhones = new Set<string>(
        existingForAsmt.map((p: any) => p.phone_normalized).filter(Boolean)
      )
      const seenEmails = new Set<string>(
        existingForAsmt.map((p: any) => p.email_normalized).filter(Boolean)
      )

      const endMs = assessment.settings?.end_at
        ? Date.parse(assessment.settings.end_at)
        : Date.now() + 7 * 86400 * 1000
      const expiresAt = new Date(endMs + 7 * 86400 * 1000).toISOString()
      const nowIso = new Date().toISOString()

      const imported: any[] = []
      const rejected: Array<{ row: number; name: string; phone?: string; email?: string; reason: string }> = []

      for (let i = 0; i < participants.length; i++) {
        const row = participants[i]
        const name = String(row.name || '').trim()
        const rawPhone = String(row.phone || '').trim()
        const rawEmail = String(row.email || '').trim()
        const phoneNorm = normalizePhone(rawPhone)
        const emailNorm = normalizeEmail(rawEmail)

        if (!name) {
          rejected.push({ row: i + 1, name: '(empty)', phone: rawPhone, email: rawEmail, reason: 'Missing name' })
          continue
        }
        if (!phoneNorm && !emailNorm) {
          rejected.push({ row: i + 1, name, phone: rawPhone, email: rawEmail, reason: 'Phone or Email required' })
          continue
        }
        if (rawPhone && phoneNorm.length < 10) {
          rejected.push({ row: i + 1, name, phone: rawPhone, email: rawEmail, reason: 'Invalid phone (<10 digits)' })
          continue
        }
        if (phoneNorm && seenPhones.has(phoneNorm)) {
          rejected.push({ row: i + 1, name, phone: rawPhone, email: rawEmail, reason: `Duplicate phone (${phoneNorm})` })
          continue
        }
        if (!phoneNorm && emailNorm && seenEmails.has(emailNorm)) {
          rejected.push({ row: i + 1, name, phone: rawPhone, email: rawEmail, reason: `Duplicate email (${emailNorm})` })
          continue
        }

        if (phoneNorm) seenPhones.add(phoneNorm)
        if (emailNorm) seenEmails.add(emailNorm)

        const doc: Omit<AssessmentParticipantRecord, 'id'> = {
          assessment_id: id,
          department_id: assessment.department_id,
          name,
          phone: rawPhone,
          phone_normalized: phoneNorm,
          email: rawEmail,
          email_normalized: emailNorm,
          session_token: `p_${crypto.randomBytes(6).toString('hex')}`,
          status: 'invited',
          question_order: [],
          current_question_index: 0,
          current_question_deadline: null,
          raw_answers: [],
          started_at: null,
          completed_at: null,
          created_at: nowIso,
          expires_at: expiresAt,
        }

        const inserted = await dbInsert('assessment_participants', doc)
        imported.push({ ...doc, id: safeId(inserted) })
      }

      // Enqueue invite emails asynchronously (throttled in background MQ)
      let queuedEmailCount = 0
      if (sendEmails !== false) {
        const questions = await loadQuestionsForAssessment(id)
        const totalDurationSeconds = questions.reduce(
          (sum, q) => sum + Math.max(0, Number(q.time_limit_seconds || 0)),
          0
        )
        const appBaseUrl =
          (process.env.APP_URL || process.env.VITE_APP_URL || 'https://tools.gitaforlife.net').replace(/\/$/, '')
        const assessmentUrl = `${appBaseUrl}/a/${assessment.slug}`

        const emailJobs = imported
          .filter((p) => Boolean(p.email_normalized))
          .map((p) => ({
            assessmentId: id,
            to: p.email_normalized,
            participantName: p.name,
            participantPhone: p.phone_normalized || p.phone || '',
            assessmentTitle: assessment.title,
            assessmentUrl,
            startAt: assessment.settings?.start_at || '',
            endAt: assessment.settings?.end_at || '',
            totalQuestions: questions.length || assessment.total_questions || 0,
            totalDurationSeconds,
          }))

        queuedEmailCount = assessmentEmailQueue.enqueueBatch(
          emailJobs,
          serverUrClient,
          hasSecretKey
        )
      }

      res.json({
        success: true,
        data: {
          importedCount: imported.length,
          rejectedCount: rejected.length,
          queuedEmailCount,
          rejected,
          imported,
        },
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Import failed' })
    }
  })

  // Manual Trigger: Enqueue Invite Emails for Participants with Email
  app.post('/api/admin/assessments/:id/participants/send-invites', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      const { id } = req.params
      const allAssessments = await dbGetAll('assessments')
      const assessment = allAssessments.find((a: any) => safeId(a) === id && !a.isDeleted)
      if (!assessment) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }

      const allParticipants = await dbGetAll('assessment_participants')
      const eligible = allParticipants.filter(
        (p: any) =>
          String(p.assessment_id) === String(id) &&
          p.status === 'invited' &&
          Boolean(p.email_normalized || p.email)
      )

      const questions = await loadQuestionsForAssessment(id)
      const totalDurationSeconds = questions.reduce(
        (sum, q) => sum + Math.max(0, Number(q.time_limit_seconds || 0)),
        0
      )
      const appBaseUrl =
        (process.env.APP_URL || process.env.VITE_APP_URL || 'https://tools.gitaforlife.net').replace(/\/$/, '')
      const assessmentUrl = `${appBaseUrl}/a/${assessment.slug}`

      const jobs = eligible.map((p: any) => ({
        assessmentId: id,
        to: p.email_normalized || normalizeEmail(p.email),
        participantName: p.name,
        participantPhone: p.phone_normalized || p.phone || '',
        assessmentTitle: assessment.title,
        assessmentUrl,
        startAt: assessment.settings?.start_at || '',
        endAt: assessment.settings?.end_at || '',
        totalQuestions: questions.length || assessment.total_questions || 0,
        totalDurationSeconds,
      }))

      const queuedCount = assessmentEmailQueue.enqueueBatch(
        jobs,
        serverUrClient,
        hasSecretKey
      )

      res.json({
        success: true,
        data: {
          queuedCount,
          status: assessmentEmailQueue.getStatus(id),
        },
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to enqueue invites' })
    }
  })

  // Email Queue Status Poll
  app.get('/api/admin/assessments/:id/email-status', (req, res) => {
    res.json({
      success: true,
      data: assessmentEmailQueue.getStatus(req.params.id),
    })
  })

  // Test-Day Op: Reset Participant Attempt
  app.post('/api/admin/assessments/:id/participants/:participantId/reset', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      const { id, participantId } = req.params
      await dbPatch('assessment_participants', participantId, {
        status: 'invited',
        session_token: `p_${crypto.randomBytes(6).toString('hex')}`,
        question_order: [],
        current_question_index: 0,
        current_question_deadline: null,
        raw_answers: [],
        started_at: null,
        completed_at: null,
      })

      // Remove any existing submission for this participant so unique guard stays clean
      const allSubs = await dbGetAll('assessment_submissions')
      const subsToRemove = allSubs.filter(
        (s: any) =>
          String(s.assessment_id) === String(id) &&
          String(s.participant_id) === String(participantId)
      )
      await Promise.all(subsToRemove.map((s: any) => dbDelete('assessment_submissions', safeId(s))))

      res.json({ success: true, message: 'Participant attempt reset successfully.' })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to reset attempt' })
    }
  })

  // Submissions & Leaderboard
  app.get('/api/admin/assessments/:id/submissions', async (req, res) => {
    try {
      const { id } = req.params
      const all = await dbGetAll('assessment_submissions')
      const list = all
        .filter((s: any) => String(s.assessment_id) === String(id))
        .map((s: any) => ({ ...s, id: safeId(s) }))
        .sort((a, b) => {
          if ((b.auto_score || 0) !== (a.auto_score || 0)) {
            return (b.auto_score || 0) - (a.auto_score || 0)
          }
          return (a.total_time_seconds || 0) - (b.total_time_seconds || 0)
        })

      res.json({ success: true, data: list })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load submissions' })
    }
  })

  // AI Test Generator (OpenAI gpt-6-luna)
  app.post('/api/admin/assessments/:id/ai/generate-questions', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      if (!hasOpenAiKey()) {
        return res.status(400).json({
          success: false,
          error: 'OPENAI_API_KEY is not configured on the backend server.',
        })
      }
      const { id } = req.params
      const assessment = await dbGetOne('assessments', id)
      if (!assessment) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }
      if (
        assessment.status === 'published' ||
        assessment.status === 'paused' ||
        assessment.status === 'closed'
      ) {
        return res.status(400).json({
          success: false,
          error: 'Questions are locked once an assessment is published.',
        })
      }

      const { topic, contextNotes, difficulty, language, counts } = req.body || {}
      if (!topic || !String(topic).trim()) {
        return res.status(400).json({ success: false, error: 'Topic is required.' })
      }

      const generated = await generateAssessmentQuestionsWithAI({
        assessmentTitle: assessment.title || 'Assessment',
        topic: String(topic).trim(),
        contextNotes: contextNotes ? String(contextNotes).trim() : '',
        difficulty: difficulty || 'mixed',
        language: language || 'English',
        counts: {
          mcq_single: Math.max(0, Number(counts?.mcq_single || 0)),
          mcq_multiple: Math.max(0, Number(counts?.mcq_multiple || 0)),
          short_text: Math.max(0, Number(counts?.short_text || 0)),
          long_text: Math.max(0, Number(counts?.long_text || 0)),
        },
      })

      res.json({ success: true, data: generated })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'AI question generation failed' })
    }
  })

  // AI Translate Assessment & Questions to Hindi (OpenAI gpt-6-luna)
  app.post('/api/admin/assessments/:id/ai/translate-hindi', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      if (!hasOpenAiKey()) {
        return res.status(400).json({
          success: false,
          error: 'OPENAI_API_KEY is not configured on the backend server.',
        })
      }
      const id = String(req.params.id)
      const assessment = await dbGetOne('assessments', id)
      if (!assessment) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }

      const incomingQuestions = Array.isArray(req.body?.questions)
        ? req.body.questions
        : await loadQuestionsForAssessment(id)

      const translated = await translateAssessmentToHindiWithAI({
        title: String(assessment.title || ''),
        description: String(assessment.description || ''),
        questions: incomingQuestions.map((q: any) => ({
          id: String(q.id),
          question_text: String(q.question_text || ''),
          options: Array.isArray(q.options)
            ? q.options.map((o: any) => ({
                id: String(o.id),
                text: String(o.text || ''),
              }))
            : [],
        })),
      })

      await dbPatch('assessments', id, {
        title_hi: translated.title_hi,
        description_hi: translated.description_hi,
        updated_at: new Date().toISOString(),
      })
      await invalidateAssessmentCache(id, assessment.slug)

      res.json({ success: true, data: translated })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Hindi translation failed' })
    }
  })

  // AI Parse & Translate Raw Hindi Questions List -> Bilingual (EN + HI)
  app.post('/api/admin/assessments/:id/ai/import-hindi-questions', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      if (!hasOpenAiKey()) {
        return res.status(400).json({
          success: false,
          error: 'OPENAI_API_KEY is not configured on the backend server.',
        })
      }
      const id = String(req.params.id)
      const assessment = await dbGetOne('assessments', id)
      if (!assessment) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }
      if (
        assessment.status === 'published' ||
        assessment.status === 'paused' ||
        assessment.status === 'closed'
      ) {
        return res.status(400).json({
          success: false,
          error: 'Questions are locked once an assessment is published.',
        })
      }

      const { rawText, defaultMcqSeconds, defaultTextSeconds } = req.body || {}
      if (!rawText || String(rawText).trim().length < 5) {
        return res.status(400).json({
          success: false,
          error: 'Please paste your Hindi questions list.',
        })
      }

      const parsed = await parseAndTranslateHindiQuestionsWithAI({
        assessmentTitle: String(assessment.title || 'Assessment'),
        rawText: String(rawText),
        defaultMcqSeconds,
        defaultTextSeconds,
      })

      res.json({ success: true, data: parsed })
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err?.message || 'Failed to parse Hindi questions',
      })
    }
  })

  // AI Grading Queue Trigger (LLM-as-a-Judge for short_text & long_text)
  app.post('/api/admin/assessments/:id/ai/grade-pending', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      if (!hasOpenAiKey()) {
        return res.status(400).json({
          success: false,
          error: 'OPENAI_API_KEY is not configured on the backend server.',
        })
      }
      const { id } = req.params
      const { forceRegrade = false } = req.body || {}

      const assessment = await dbGetOne('assessments', id)
      if (!assessment) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }

      const questions = await loadQuestionsForAssessment(id)
      const allSubs = await dbGetAll('assessment_submissions')
      const targetSubs = allSubs
        .filter((s: any) => String(s.assessment_id) === String(id))
        .filter((s: any) => {
          const hasText = (s.raw_answers || []).some(
            (a: any) => a.question_type === 'short_text' || a.question_type === 'long_text'
          )
          if (!hasText) return false
          return forceRegrade ? true : s.status === 'needs_sheet_review'
        })

      const queuedCount = aiGradingQueue.enqueueBatch({
        assessment: { ...assessment, id: safeId(assessment) } as AssessmentRecord,
        questions,
        submissionIds: targetSubs.map((s: any) => safeId(s)),
        forceRegrade: Boolean(forceRegrade),
      })

      res.json({
        success: true,
        data: {
          queuedCount,
          status: aiGradingQueue.getStatus(id),
        },
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to queue AI grading' })
    }
  })

  app.get('/api/admin/assessments/:id/ai/grading-status', async (req, res) => {
    const { id } = req.params
    res.json({
      success: true,
      data: {
        ...aiGradingQueue.getStatus(id),
        configured: hasOpenAiKey(),
      },
    })
  })

  // Manual Score Override for individual submission answers
  app.patch('/api/admin/assessments/:id/submissions/:subId/grade', requireRole(['super_admin', 'admin', 'manager']), async (req, res) => {
    try {
      const { id, subId } = req.params
      const { grades } = req.body || {}
      if (!Array.isArray(grades)) {
        return res.status(400).json({ success: false, error: 'grades array is required' })
      }

      const sub = await dbGetOne('assessment_submissions', subId)
      if (!sub || String(sub.assessment_id) !== String(id)) {
        return res.status(404).json({ success: false, error: 'Submission not found' })
      }

      const overrideMap = new Map<string, number>()
      for (const g of grades) {
        if (g?.question_id) {
          overrideMap.set(String(g.question_id), Number(g.points_awarded || 0))
        }
      }

      let newTotal = 0
      let maxScore = 0
      const updatedAnswers = (sub.raw_answers || []).map((ans: any) => {
        const maxPts = Math.max(0, Number(ans.max_points || 0))
        maxScore += maxPts
        if (overrideMap.has(String(ans.question_id))) {
          const clamped = Math.max(0, Math.min(maxPts, overrideMap.get(String(ans.question_id))!))
          newTotal += clamped
          return {
            ...ans,
            points_awarded: clamped,
            graded_by: 'manual',
          }
        }
        newTotal += Math.max(0, Number(ans.points_awarded || 0))
        return ans
      })

      const finalMax = maxScore > 0 ? maxScore : Number(sub.max_score || 0)
      const percentage = finalMax > 0 ? Math.round((newTotal / finalMax) * 100) : 0

      await dbPatch('assessment_submissions', subId, {
        raw_answers: updatedAnswers,
        auto_score: Number(newTotal.toFixed(2)),
        max_score: finalMax,
        percentage,
        status: 'graded',
      })

      const updated = await dbGetOne('assessment_submissions', subId)
      res.json({ success: true, data: updated ? { ...updated, id: safeId(updated) } : null })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to update grades' })
    }
  })

  // CSV Export (Leaderboard + Text Answers for Sheet Review)
  app.get('/api/admin/assessments/:id/export', async (req, res) => {
    try {
      const { id } = req.params
      const questions = await loadQuestionsForAssessment(id)
      const allSubs = await dbGetAll('assessment_submissions')
      const subs = allSubs
        .filter((s: any) => String(s.assessment_id) === String(id))
        .sort((a: any, b: any) => {
          if ((b.auto_score || 0) !== (a.auto_score || 0)) {
            return (b.auto_score || 0) - (a.auto_score || 0)
          }
          return (a.total_time_seconds || 0) - (b.total_time_seconds || 0)
        })

      const textQuestions = questions.filter(
        (q) => q.question_type === 'short_text' || q.question_type === 'long_text'
      )

      const escapeCsv = (val: any) => {
        const str = String(val ?? '').replace(/"/g, '""')
        return `"${str}"`
      }

      const headers = [
        'Rank',
        'Name',
        'Phone',
        'Email',
        'Auto Score',
        'Max Score',
        'Percentage',
        'Total Time (s)',
        'App/Tab Switches',
        'Status',
        'Submitted At',
        ...textQuestions.map((q, idx) => `Text Q${idx + 1}: ${q.question_text.slice(0, 40)}`),
      ]

      const rows = subs.map((s: any, idx: number) => {
        const answerMap = new Map<string, any>(
          (s.raw_answers || []).map((a: any) => [String(a.question_id), a])
        )
        return [
          idx + 1,
          s.participant?.name || '',
          s.participant?.phone || '',
          s.participant?.email || '',
          s.auto_score ?? 0,
          s.max_score ?? 0,
          `${s.percentage ?? 0}%`,
          s.total_time_seconds ?? 0,
          s.tab_switch_count ?? 0,
          s.status || 'graded',
          s.submitted_at || '',
          ...textQuestions.map((q) => answerMap.get(q.id)?.text_answer || ''),
        ]
          .map(escapeCsv)
          .join(',')
      })

      const csvContent = [headers.map(escapeCsv).join(','), ...rows].join('\n')
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="assessment-${id}-results.csv"`)
      res.send(csvContent)
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'CSV export failed' })
    }
  })

  /* ========================================================================
     PUBLIC PARTICIPANT APIS (/a/:slug — ZERO ANSWER LEAK)
     ======================================================================== */

  app.get('/api/public/assessments/:slug/status', async (req, res) => {
    try {
      const assessment = await loadAssessmentBySlug(req.params.slug)
      if (!assessment) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }

      const nowMs = Date.now()
      const windowStatus = computeWindowStatus(assessment, nowMs)
      const questions = await loadQuestionsForAssessment(assessment.id)
      const totalDurationSeconds = questions.reduce(
        (sum, q) => sum + Math.max(0, Number(q.time_limit_seconds || 0)),
        0
      )
      const timers = questions.map((q) => Number(q.time_limit_seconds || 0)).filter((t) => t > 0)
      const minQSec = timers.length > 0 ? Math.min(...timers) : 0
      const maxQSec = timers.length > 0 ? Math.max(...timers) : 0

      res.json({
        success: true,
        data: {
          title: assessment.title,
          title_hi: assessment.title_hi || '',
          description: assessment.description,
          description_hi: assessment.description_hi || '',
          window_status: windowStatus,
          start_at: assessment.settings?.start_at,
          end_at: assessment.settings?.end_at,
          server_now: new Date(nowMs).toISOString(),
          total_questions: questions.length || assessment.total_questions,
          total_duration_seconds: totalDurationSeconds,
          min_question_seconds: minQSec,
          max_question_seconds: maxQSec,
        },
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load assessment status' })
    }
  })

  app.post('/api/public/assessments/:slug/verify', async (req, res) => {
    try {
      const { identifier } = req.body // Phone or Email entered by participant
      const assessment = await loadAssessmentBySlug(req.params.slug)
      if (!assessment) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }

      const nowMs = Date.now()
      const windowStatus = computeWindowStatus(assessment, nowMs)
      if (windowStatus === 'draft') {
        return res.status(403).json({ success: false, error: 'Assessment is not published yet.' })
      }
      if (windowStatus === 'paused') {
        return res.status(403).json({
          success: false,
          code: 'PAUSED',
          error: 'Assessment is currently paused by the administrator.',
        })
      }
      if (windowStatus === 'upcoming') {
        return res.status(403).json({
          success: false,
          code: 'UPCOMING',
          error: 'Assessment has not started yet.',
          start_at: assessment.settings.start_at,
          server_now: new Date(nowMs).toISOString(),
        })
      }

      const rawId = String(identifier || '').trim()
      if (!rawId) {
        return res.status(400).json({ success: false, error: 'Please enter your registered phone number or email.' })
      }

      const phoneNorm = normalizePhone(rawId)
      const emailNorm = rawId.includes('@') ? normalizeEmail(rawId) : ''

      const allParticipants = await dbGetAll('assessment_participants')
      const participant = allParticipants.find(
        (p: any) =>
          String(p.assessment_id) === assessment.id &&
          ((phoneNorm && phoneNorm.length >= 10 && p.phone_normalized === phoneNorm) ||
            (emailNorm && p.email_normalized === emailNorm))
      )

      if (!participant) {
        return res.status(404).json({
          success: false,
          error: 'No registration found for this phone number or email.',
        })
      }

      const participantId = safeId(participant)

      if (participant.status === 'completed') {
        return res.status(409).json({
          success: false,
          code: 'ALREADY_COMPLETED',
          error: 'You have already submitted this assessment.',
        })
      }

      // Enforce end_at strictly for NEW starts; already-started sessions can finish!
      if (participant.status === 'invited' && windowStatus === 'closed') {
        return res.status(403).json({
          success: false,
          code: 'CLOSED',
          error: 'The assessment entry window has closed.',
        })
      }

      const questions = await loadQuestionsForAssessment(assessment.id)
      if (questions.length === 0) {
        return res.status(400).json({ success: false, error: 'No questions configured for this assessment.' })
      }

      let questionOrder: string[] = Array.isArray(participant.question_order) && participant.question_order.length > 0
        ? participant.question_order
        : questions.map((q) => q.id)

      if (participant.status === 'invited' && assessment.settings?.shuffle_questions) {
        questionOrder = shuffleArray(questions.map((q) => q.id))
      }

      let currentIndex = Number(participant.current_question_index || 0)
      if (currentIndex >= questionOrder.length) {
        return res.json({
          success: true,
          data: {
            session_token: participant.session_token,
            participant_name: participant.name,
            done: true,
            total_questions: questionOrder.length,
            current_question_index: currentIndex,
            question: null,
            question_deadline: null,
            server_now: new Date(nowMs).toISOString(),
          },
        })
      }

      const currentQuestion = questions.find((q) => q.id === questionOrder[currentIndex]) || questions[currentIndex]
      let deadlineIso: string | null = participant.current_question_deadline || null

      if (participant.status === 'invited' || !deadlineIso) {
        deadlineIso =
          currentQuestion.time_limit_seconds > 0
            ? new Date(nowMs + currentQuestion.time_limit_seconds * 1000).toISOString()
            : null

        await dbPatch('assessment_participants', participantId, {
          status: 'started',
          started_at: participant.started_at || new Date(nowMs).toISOString(),
          question_order: questionOrder,
          current_question_index: currentIndex,
          current_question_deadline: deadlineIso,
        })
      }

      res.json({
        success: true,
        data: {
          session_token: participant.session_token,
          participant_name: participant.name,
          done: false,
          total_questions: questionOrder.length,
          current_question_index: currentIndex,
          question: sanitizeQuestionForClient(currentQuestion),
          question_deadline: deadlineIso,
          server_now: new Date(nowMs).toISOString(),
        },
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Verification failed' })
    }
  })

  app.post('/api/public/assessments/:slug/answer', async (req, res) => {
    try {
      const {
        session_token,
        question_id,
        selected_option_ids = [],
        text_answer = '',
        time_spent_seconds = 0,
        timed_out = false,
        tab_switch_count,
      } = req.body

      const assessment = await loadAssessmentBySlug(req.params.slug)
      if (!assessment) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }

      const allParticipants = await dbGetAll('assessment_participants')
      const participant = allParticipants.find(
        (p: any) =>
          String(p.assessment_id) === assessment.id && p.session_token === session_token
      )

      if (!participant) {
        return res.status(401).json({ success: false, error: 'Invalid session' })
      }
      if (participant.status === 'completed') {
        return res.status(409).json({ success: false, error: 'Assessment already submitted' })
      }

      const participantId = safeId(participant)
      const nowMs = Date.now()
      const questions = await loadQuestionsForAssessment(assessment.id)
      const questionOrder: string[] =
        Array.isArray(participant.question_order) && participant.question_order.length > 0
          ? participant.question_order
          : questions.map((q) => q.id)

      const currentIndex = Number(participant.current_question_index || 0)
      const expectedQId = questionOrder[currentIndex]
      const currentQuestion = questions.find((q) => q.id === expectedQId)

      if (!currentQuestion || (question_id && question_id !== expectedQId)) {
        // Idempotent resume if client re-sent an already-advanced question
        const nextQ = questions.find((q) => q.id === expectedQId)
        return res.json({
          success: true,
          data: {
            done: currentIndex >= questionOrder.length,
            total_questions: questionOrder.length,
            current_question_index: currentIndex,
            question: nextQ ? sanitizeQuestionForClient(nextQ) : null,
            question_deadline: participant.current_question_deadline,
            server_now: new Date(nowMs).toISOString(),
          },
        })
      }

      // Check server deadline (+5s grace)
      const deadlineMs = participant.current_question_deadline
        ? Date.parse(participant.current_question_deadline)
        : 0
      const isLate = deadlineMs > 0 && nowMs > deadlineMs + GRACE_MS

      const rawAnswers: RawAnswerEntry[] = Array.isArray(participant.raw_answers)
        ? [...participant.raw_answers]
        : []

      const entry: RawAnswerEntry = {
        question_id: expectedQId,
        selected_option_ids: isLate ? [] : Array.isArray(selected_option_ids) ? selected_option_ids : [],
        text_answer: isLate ? '' : String(text_answer || ''),
        time_spent_seconds: Math.max(0, Number(time_spent_seconds || 0)),
        timed_out: Boolean(timed_out || isLate),
        answered_at: new Date(nowMs).toISOString(),
      }

      const existingIdx = rawAnswers.findIndex((a) => a.question_id === expectedQId)
      if (existingIdx !== -1) rawAnswers[existingIdx] = entry
      else rawAnswers.push(entry)

      const nextIndex = currentIndex + 1
      const isDone = nextIndex >= questionOrder.length
      const nextQuestion = !isDone ? questions.find((q) => q.id === questionOrder[nextIndex]) : null
      const nextDeadline =
        nextQuestion && nextQuestion.time_limit_seconds > 0
          ? new Date(nowMs + nextQuestion.time_limit_seconds * 1000).toISOString()
          : null

      await dbPatch('assessment_participants', participantId, {
        raw_answers: rawAnswers,
        current_question_index: nextIndex,
        current_question_deadline: nextDeadline,
        ...(typeof tab_switch_count === 'number'
          ? { tab_switch_count: Math.max(Number(participant.tab_switch_count || 0), tab_switch_count) }
          : {}),
      })

      res.json({
        success: true,
        data: {
          done: isDone,
          total_questions: questionOrder.length,
          current_question_index: nextIndex,
          question: nextQuestion ? sanitizeQuestionForClient(nextQuestion) : null,
          question_deadline: nextDeadline,
          server_now: new Date(nowMs).toISOString(),
        },
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to save answer' })
    }
  })

  app.post('/api/public/assessments/:slug/submit', async (req, res) => {
    try {
      const { session_token, tab_switch_count } = req.body
      const assessment = await loadAssessmentBySlug(req.params.slug)
      if (!assessment) {
        return res.status(404).json({ success: false, error: 'Assessment not found' })
      }

      const allParticipants = await dbGetAll('assessment_participants')
      const participant = allParticipants.find(
        (p: any) =>
          String(p.assessment_id) === assessment.id && p.session_token === session_token
      )
      if (!participant) {
        return res.status(401).json({ success: false, error: 'Invalid session' })
      }

      const participantId = safeId(participant)

      // Unique (assessment_id, participant_id) guard against double submit
      const existingSubs = await dbGetAll('assessment_submissions')
      const alreadySubmitted = existingSubs.find(
        (s: any) =>
          String(s.assessment_id) === assessment.id &&
          String(s.participant_id) === participantId
      )

      if (alreadySubmitted || participant.status === 'completed') {
        return res.json({
          success: true,
          message:
            'Thank you for completing the assessment! Our team will review the responses and contact the winners.',
        })
      }

      const questions = await loadQuestionsForAssessment(assessment.id)
      const rawAnswers: RawAnswerEntry[] = Array.isArray(participant.raw_answers)
        ? participant.raw_answers
        : []

      const {
        gradedAnswers,
        autoScore,
        maxScore,
        percentage,
        hasTextQuestions,
        totalTimeSeconds,
      } = gradeAssessmentInline(questions, rawAnswers)

      const nowIso = new Date().toISOString()

      const finalTabSwitches = Math.max(
        Number(participant.tab_switch_count || 0),
        Number(tab_switch_count || 0)
      )

      const subDoc: Omit<AssessmentSubmissionRecord, 'id'> = {
        assessment_id: assessment.id,
        department_id: assessment.department_id,
        participant_id: participantId,
        participant: {
          name: participant.name,
          phone: participant.phone,
          email: participant.email,
        },
        raw_answers: gradedAnswers,
        auto_score: autoScore,
        max_score: maxScore,
        percentage,
        has_text_questions: hasTextQuestions,
        status: hasTextQuestions ? 'needs_sheet_review' : 'graded',
        total_time_seconds: totalTimeSeconds,
        tab_switch_count: finalTabSwitches,
        submitted_at: nowIso,
      }

      const insertedSub = await dbInsert('assessment_submissions', subDoc)
      await dbPatch('assessment_participants', participantId, {
        status: 'completed',
        completed_at: nowIso,
        current_question_deadline: null,
      })

      await dbPatch('assessments', assessment.id, {
        total_submissions: Number(assessment.total_submissions || 0) + 1,
        updated_at: nowIso,
      })
      await invalidateAssessmentCache(assessment.id, assessment.slug)

      if (
        hasTextQuestions &&
        assessment.settings?.ai_grading?.enabled !== false &&
        hasOpenAiKey()
      ) {
        aiGradingQueue.enqueueSubmission({
          assessment,
          questions,
          submissionId: safeId(insertedSub),
        })
      }

      res.json({
        success: true,
        message:
          'Thank you for completing the assessment! Our team will review the responses and contact the winners.',
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Submission failed' })
    }
  })
}
