import express from 'express'
import crypto from 'node:crypto'
import type { UrBackendClient } from '@urbackend/sdk'
import { assessmentCache, normalizeEmail, normalizePhone } from './assessment-engine'
import { requireRole } from './auth-middleware'
import {
  generateFormFieldsWithAI,
  hasOpenAiKey,
  translateFormToHindiWithAI,
} from './ai-service'

export type FormFieldType =
  | 'short_text'
  | 'long_text'
  | 'number'
  | 'phone'
  | 'email'
  | 'date'
  | 'dropdown'
  | 'radio'
  | 'checkbox'

export interface FormFieldOption {
  id: string
  text: string
  text_hi?: string
  points?: number
}

export interface FormField {
  id: string
  order_index: number
  type: FormFieldType
  label: string
  label_hi?: string
  placeholder?: string
  placeholder_hi?: string
  helper_text?: string
  helper_text_hi?: string
  required: boolean
  options: FormFieldOption[]
}

export interface FormSettings {
  start_at?: string
  end_at?: string
  one_response_per_contact: boolean
  thank_you_message?: string
  thank_you_message_hi?: string
  is_quiz?: boolean
  show_score_to_respondent?: boolean
}

export interface FormRecord {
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
  fields: FormField[]
  settings: FormSettings
  total_submissions: number
  isDeleted: boolean
  created_at: string
  updated_at: string
}

interface RegisterFormDeps {
  app: express.Express
  serverUrClient: UrBackendClient
  hasSecretKey: () => boolean
}

const RESERVED_SLUGS = new Set([
  'create',
  'new',
  'edit',
  'manage',
  'api',
  'admin',
  'forms',
  'responses',
  'public',
])

function safeId(doc: any): string {
  return String(doc?._id || doc?.id || '')
}

function normalizeFormSettings(raw: any): FormSettings {
  return {
    start_at: raw?.settings?.start_at || raw?.start_at || '',
    end_at: raw?.settings?.end_at || raw?.end_at || '',
    one_response_per_contact: Boolean(
      raw?.settings?.one_response_per_contact ?? raw?.one_response_per_contact
    ),
    thank_you_message: raw?.settings?.thank_you_message || raw?.thank_you_message || '',
    thank_you_message_hi:
      raw?.settings?.thank_you_message_hi || raw?.thank_you_message_hi || '',
    is_quiz: Boolean(raw?.settings?.is_quiz ?? raw?.is_quiz),
    show_score_to_respondent: Boolean(
      raw?.settings?.show_score_to_respondent ?? raw?.show_score_to_respondent
    ),
  }
}

function isObjectId(val: string): boolean {
  return /^[0-9a-fA-F]{24}$/.test(String(val || '').trim())
}

export function normalizeFormSlug(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64)
}

function validateSlugFormat(slug: string): string | null {
  if (!slug || slug.length < 3) return 'Slug must be at least 3 characters long.'
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return 'Slug can only contain lowercase letters, numbers, and hyphens.'
  }
  if (RESERVED_SLUGS.has(slug)) {
    return `"${slug}" is a reserved word and cannot be used as a form slug.`
  }
  return null
}

function computeFormWindowStatus(
  form: Pick<FormRecord, 'status' | 'settings'>,
  nowMs = Date.now()
): 'draft' | 'upcoming' | 'live' | 'paused' | 'closed' {
  if (form.status === 'draft') return 'draft'
  if (form.status === 'paused') return 'paused'
  if (form.status === 'closed' || form.status === 'archived') return 'closed'

  const startMs = form.settings?.start_at ? Date.parse(form.settings.start_at) : 0
  const endMs = form.settings?.end_at ? Date.parse(form.settings.end_at) : Number.MAX_SAFE_INTEGER

  if (startMs && !Number.isNaN(startMs) && nowMs < startMs) return 'upcoming'
  if (endMs && !Number.isNaN(endMs) && nowMs > endMs) return 'closed'
  return 'live'
}

export function registerFormRoutes({
  app,
  serverUrClient,
  hasSecretKey,
}: RegisterFormDeps) {
  const memForms: FormRecord[] = []
  const memSubmissions: any[] = []

  async function dbGetAll(collection: string): Promise<any[]> {
    if (hasSecretKey()) {
      const pageSize = 200
      const allRows: any[] = []
      for (let page = 1; page <= 50; page++) {
        const rows = await serverUrClient.db.getAll(collection, {
          limit: pageSize,
          page,
        } as any)
        if (!Array.isArray(rows) || rows.length === 0) break
        allRows.push(...rows)
        if (rows.length < pageSize) break
      }
      return allRows
    }
    if (collection === 'forms') return memForms
    if (collection === 'form_submissions') return memSubmissions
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
    const created = {
      ...payload,
      id: payload.id || `${collection}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    }
    if (collection === 'forms') memForms.push(created)
    if (collection === 'form_submissions') memSubmissions.push(created)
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

  async function invalidateFormCache(slug?: string) {
    if (slug) await assessmentCache.del(`form:meta:${slug}`)
  }

  async function ensureUniqueSlug(
    candidateSlug: string,
    autoSuffixOnCollision: boolean,
    excludeId?: string
  ): Promise<{ slug: string; conflict: boolean }> {
    const all = await dbGetAll('forms')
    const taken = new Set(
      all
        .filter((f: any) => !f.isDeleted && (!excludeId || safeId(f) !== String(excludeId)))
        .map((f: any) => String(f.slug || '').toLowerCase())
    )

    if (!taken.has(candidateSlug)) {
      return { slug: candidateSlug, conflict: false }
    }

    if (!autoSuffixOnCollision) {
      return { slug: candidateSlug, conflict: true }
    }

    for (let attempt = 0; attempt < 6; attempt++) {
      const suffix = crypto.randomBytes(2).toString('hex')
      const next = `${candidateSlug.slice(0, 58)}-${suffix}`
      if (!taken.has(next)) {
        return { slug: next, conflict: false }
      }
    }
    return { slug: `${candidateSlug.slice(0, 50)}-${Date.now().toString(36)}`, conflict: false }
  }

  function sanitizeHelperDoc(raw: unknown): string {
    const str = String(raw || '').trim()
    if (!str) return ''
    return str.replace(/\[\[doc:([^|\]]*)\|([^\]]*)\]\]/gi, (_full, lbl, rawUrl) => {
      const url = String(rawUrl || '').trim()
      try {
        const parsed = new URL(url)
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          const cleanLbl = String(lbl || '').replace(/[|\]]/g, '').trim()
          return `[[doc:${cleanLbl}|${url}]]`
        }
      } catch {
        // Invalid URL stripped
      }
      return ''
    }).trim()
  }

  function sanitizeFields(rawFields: any[]): FormField[] {
    if (!Array.isArray(rawFields)) return []
    const allowedTypes = new Set<FormFieldType>([
      'short_text',
      'long_text',
      'number',
      'phone',
      'email',
      'date',
      'dropdown',
      'radio',
      'checkbox',
    ])

    return rawFields.map((f: any, idx: number) => {
      const fType: FormFieldType = allowedTypes.has(f?.type) ? f.type : 'short_text'
      const needsOptions = fType === 'dropdown' || fType === 'radio' || fType === 'checkbox'
      const options: FormFieldOption[] =
        needsOptions && Array.isArray(f?.options)
          ? f.options
              .filter((o: any) => String(o?.text || '').trim().length > 0)
              .map((o: any, oIdx: number) => {
                const rawPts = Number(o?.points)
                const points = Number.isFinite(rawPts) ? Math.round(rawPts * 100) / 100 : 0
                return {
                  id: String(o.id || `fopt_${idx}_${oIdx}_${Date.now()}`),
                  text: String(o.text || '').trim(),
                  text_hi: String(o.text_hi || '').trim(),
                  points,
                }
              })
          : []

      return {
        id: String(f?.id || `fld_${Date.now()}_${idx}_${crypto.randomBytes(2).toString('hex')}`),
        order_index: idx,
        type: fType,
        label: String(f?.label || `Field ${idx + 1}`).trim(),
        label_hi: String(f?.label_hi || '').trim(),
        placeholder: String(f?.placeholder || '').trim(),
        placeholder_hi: String(f?.placeholder_hi || '').trim(),
        helper_text: sanitizeHelperDoc(f?.helper_text),
        helper_text_hi: sanitizeHelperDoc(f?.helper_text_hi),
        required: Boolean(f?.required),
        options,
      }
    })
  }

  /* ========================================================================
     ADMIN FORM APIS (/api/admin/forms*)
     ======================================================================== */

  app.get('/api/admin/forms', async (req, res) => {
    try {
      const { departmentId, status } = req.query
      const all = await dbGetAll('forms')
      let list = all
        .filter((f: any) => !f.isDeleted)
        .map((f: any) => ({ ...f, id: safeId(f), settings: normalizeFormSettings(f) }))

      if (departmentId && departmentId !== 'all') {
        list = list.filter((f) => f.department_id === departmentId)
      }
      if (status && status !== 'all') {
        list = list.filter((f) => f.status === status)
      }

      list.sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      )

      res.json({ success: true, data: list })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load forms' })
    }
  })

  app.get('/api/admin/forms/check-slug', async (req, res) => {
    try {
      const rawSlug = String(req.query.slug || '')
      const excludeId = req.query.excludeId ? String(req.query.excludeId) : undefined
      const normalized = normalizeFormSlug(rawSlug)
      const formatError = validateSlugFormat(normalized)
      if (formatError) {
        return res.json({
          success: true,
          data: { available: false, normalizedSlug: normalized, reason: formatError },
        })
      }

      const { conflict } = await ensureUniqueSlug(normalized, false, excludeId)
      res.json({
        success: true,
        data: {
          available: !conflict,
          normalizedSlug: normalized,
          reason: conflict ? 'This slug is already in use by another form.' : undefined,
        },
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Slug check failed' })
    }
  })

  app.get('/api/admin/forms/:id', async (req, res) => {
    try {
      const form = await dbGetOne('forms', String(req.params.id))
      if (!form || form.isDeleted) {
        return res.status(404).json({ success: false, error: 'Form not found' })
      }
      res.json({
        success: true,
        data: { ...form, id: safeId(form), settings: normalizeFormSettings(form) },
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load form' })
    }
  })

  app.post(
    '/api/admin/forms',
    requireRole(['super_admin', 'admin', 'manager']),
    async (req, res) => {
      try {
        const {
          title,
          title_hi = '',
          description = '',
          description_hi = '',
          slug: customSlug,
          departmentId = 'general',
          departmentName = 'General',
          fields = [],
          settings,
        } = req.body || {}

        if (!title || !String(title).trim()) {
          return res.status(400).json({ success: false, error: 'Form title is required' })
        }

        const userProvidedSlug = Boolean(customSlug && String(customSlug).trim())
        const baseSlug = normalizeFormSlug(userProvidedSlug ? String(customSlug) : String(title))
        const formatError = validateSlugFormat(baseSlug)
        if (formatError) {
          return res.status(400).json({ success: false, error: formatError })
        }

        const { slug: finalSlug, conflict } = await ensureUniqueSlug(baseSlug, !userProvidedSlug)
        if (conflict) {
          return res.status(409).json({
            success: false,
            error: `Slug "${finalSlug}" is already taken. Please choose a unique slug.`,
          })
        }

        // Resolve valid ObjectIds for department_id & created_by if urBackend is live
        let resolvedDeptId = String(departmentId)
        let resolvedDeptName = String(departmentName)
        if (hasSecretKey()) {
          try {
            const liveDepts = await serverUrClient.db.getAll('departments')
            if (Array.isArray(liveDepts)) {
              const matched = liveDepts.find(
                (d: any) =>
                  safeId(d) === resolvedDeptId ||
                  d.slug === resolvedDeptId ||
                  d.name === resolvedDeptId
              )
              if (matched && isObjectId(safeId(matched))) {
                resolvedDeptId = safeId(matched)
                resolvedDeptName = String(matched.name || resolvedDeptName)
              } else if (liveDepts.length > 0 && isObjectId(safeId(liveDepts[0]))) {
                resolvedDeptId = safeId(liveDepts[0])
                resolvedDeptName = String(liveDepts[0].name || resolvedDeptName)
              }
            }
          } catch {
            // Keep provided values if department lookup fails
          }
        }

        const rawCreatorId = String(req.authUser?.id || '')
        const creatorId = isObjectId(rawCreatorId)
          ? rawCreatorId
          : isObjectId(resolvedDeptId)
            ? resolvedDeptId
            : '000000000000000000000001'
        const nowIso = new Date().toISOString()

        const onePerContact = Boolean(settings?.one_response_per_contact)
        const thankYouEn =
          String(settings?.thank_you_message || '').trim() ||
          'Thank you! Your response has been recorded.'
        const thankYouHi =
          String(settings?.thank_you_message_hi || '').trim() ||
          'धन्यवाद! आपका उत्तर सफलतापूर्वक दर्ज कर लिया गया है।'

        const doc: any = {
          title: String(title).trim(),
          title_hi: String(title_hi || '').trim(),
          description: String(description || '').trim() || ' ',
          description_hi: String(description_hi || '').trim(),
          slug: finalSlug,
          department_id: resolvedDeptId,
          department_name: resolvedDeptName,
          created_by: creatorId,
          status: 'draft',
          fields: sanitizeFields(fields),
          one_response_per_contact: onePerContact,
          is_quiz: Boolean(settings?.is_quiz),
          show_score_to_respondent: Boolean(settings?.show_score_to_respondent),
          thank_you_message: thankYouEn,
          thank_you_message_hi: thankYouHi,
          ...(settings?.start_at ? { start_at: settings.start_at } : {}),
          ...(settings?.end_at ? { end_at: settings.end_at } : {}),
          settings: {
            start_at: settings?.start_at || '',
            end_at: settings?.end_at || '',
            one_response_per_contact: onePerContact,
            thank_you_message: thankYouEn,
            thank_you_message_hi: thankYouHi,
            is_quiz: Boolean(settings?.is_quiz),
            show_score_to_respondent: Boolean(settings?.show_score_to_respondent),
          },
          total_submissions: 0,
          isDeleted: false,
          created_at: nowIso,
          updated_at: nowIso,
        }

        const created = await dbInsert('forms', doc)
        res.status(201).json({ success: true, data: { ...doc, id: safeId(created) } })
      } catch (err: any) {
        res.status(500).json({ success: false, error: err?.message || 'Failed to create form' })
      }
    }
  )

  app.put(
    '/api/admin/forms/:id',
    requireRole(['super_admin', 'admin', 'manager']),
    async (req, res) => {
      try {
        const id = String(req.params.id)
        const existing = await dbGetOne('forms', id)
        if (!existing || existing.isDeleted) {
          return res.status(404).json({ success: false, error: 'Form not found' })
        }

        const patch: any = { updated_at: new Date().toISOString() }
        if (req.body.title !== undefined) patch.title = String(req.body.title).trim()
        if (req.body.title_hi !== undefined) patch.title_hi = String(req.body.title_hi).trim()
        if (req.body.description !== undefined) patch.description = String(req.body.description).trim()
        if (req.body.description_hi !== undefined) {
          patch.description_hi = String(req.body.description_hi).trim()
        }
        if (req.body.status !== undefined) patch.status = req.body.status
        if (req.body.fields !== undefined) patch.fields = sanitizeFields(req.body.fields)
        if (req.body.settings !== undefined) {
          const mergedSettings = {
            ...normalizeFormSettings(existing),
            ...req.body.settings,
          }
          patch.settings = mergedSettings
          if (mergedSettings.one_response_per_contact !== undefined) {
            patch.one_response_per_contact = Boolean(mergedSettings.one_response_per_contact)
          }
          if (mergedSettings.is_quiz !== undefined) {
            patch.is_quiz = Boolean(mergedSettings.is_quiz)
          }
          if (mergedSettings.show_score_to_respondent !== undefined) {
            patch.show_score_to_respondent = Boolean(mergedSettings.show_score_to_respondent)
          }
          if (mergedSettings.thank_you_message !== undefined) {
            patch.thank_you_message = String(mergedSettings.thank_you_message || '').trim()
          }
          if (mergedSettings.thank_you_message_hi !== undefined) {
            patch.thank_you_message_hi = String(mergedSettings.thank_you_message_hi || '').trim()
          }
          if (mergedSettings.start_at) patch.start_at = mergedSettings.start_at
          if (mergedSettings.end_at) patch.end_at = mergedSettings.end_at
        }

        if (req.body.slug !== undefined && String(req.body.slug).trim() !== existing.slug) {
          const nextSlug = normalizeFormSlug(String(req.body.slug))
          const formatError = validateSlugFormat(nextSlug)
          if (formatError) {
            return res.status(400).json({ success: false, error: formatError })
          }
          const { conflict } = await ensureUniqueSlug(nextSlug, false, id)
          if (conflict) {
            return res.status(409).json({
              success: false,
              error: `Slug "${nextSlug}" is already taken by another form.`,
            })
          }
          patch.slug = nextSlug
        }

        await dbPatch('forms', id, patch)
        await invalidateFormCache(existing.slug)
        if (patch.slug) await invalidateFormCache(patch.slug)

        const updated = await dbGetOne('forms', id)
        res.json({
          success: true,
          data: updated
            ? { ...updated, id: safeId(updated), settings: normalizeFormSettings(updated) }
            : null,
        })
      } catch (err: any) {
        res.status(500).json({ success: false, error: err?.message || 'Failed to update form' })
      }
    }
  )

  app.delete(
    '/api/admin/forms/:id',
    requireRole(['super_admin', 'admin', 'manager']),
    async (req, res) => {
      try {
        const id = String(req.params.id)
        const existing = await dbGetOne('forms', id)
        if (!existing) {
          return res.status(404).json({ success: false, error: 'Form not found' })
        }
        await dbPatch('forms', id, { isDeleted: true, status: 'archived' })
        await invalidateFormCache(existing.slug)
        res.json({ success: true, message: 'Form deleted.' })
      } catch (err: any) {
        res.status(500).json({ success: false, error: err?.message || 'Failed to delete form' })
      }
    }
  )

  app.get('/api/admin/forms/:id/submissions', async (req, res) => {
    try {
      const id = String(req.params.id)
      const all = await dbGetAll('form_submissions')
      const list = all
        .filter((s: any) => String(s.form_id) === id)
        .map((s: any) => ({ ...s, id: safeId(s) }))
        .sort(
          (a, b) =>
            new Date(b.submitted_at || 0).getTime() - new Date(a.submitted_at || 0).getTime()
        )
      res.json({ success: true, data: list })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load submissions' })
    }
  })

  app.get('/api/admin/forms/:id/export', async (req, res) => {
    try {
      const id = String(req.params.id)
      const form = await dbGetOne('forms', id)
      if (!form) {
        return res.status(404).json({ success: false, error: 'Form not found' })
      }
      const allSubs = await dbGetAll('form_submissions')
      const subs = allSubs
        .filter((s: any) => String(s.form_id) === id)
        .sort(
          (a: any, b: any) =>
            new Date(b.submitted_at || 0).getTime() - new Date(a.submitted_at || 0).getTime()
        )

      const fields: FormField[] = Array.isArray(form.fields) ? form.fields : []
      const isQuiz = Boolean(form.settings?.is_quiz ?? form.is_quiz)
      const escapeCsv = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`

      const headers = [
        '#',
        'Submitted At',
        'Language',
        ...(isQuiz ? ['Total Score', 'Max Score'] : []),
        ...fields.map((f) => f.label),
      ]

      const rows = subs.map((s: any, idx: number) => {
        const ansMap = new Map<string, any>(
          (s.answers || []).map((a: any) => [String(a.field_id), a])
        )
        return [
          idx + 1,
          s.submitted_at || '',
          s.language || 'en',
          ...(isQuiz ? [s.total_score ?? 0, s.max_score ?? 0] : []),
          ...fields.map((f) => {
            const ans = ansMap.get(f.id)
            if (Array.isArray(ans?.values) && ans.values.length > 0) {
              return ans.values.join('; ')
            }
            return Array.isArray(ans?.value) ? ans.value.join('; ') : (ans?.value ?? '')
          }),
        ]
          .map(escapeCsv)
          .join(',')
      })

      const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n')
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="form-${form.slug}-responses.csv"`)
      res.send(csvContent)
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Export failed' })
    }
  })

  app.post(
    '/api/admin/forms/:id/ai/generate-fields',
    requireRole(['super_admin', 'admin', 'manager']),
    async (req, res) => {
      try {
        if (!hasOpenAiKey()) {
          return res.status(400).json({
            success: false,
            error: 'OPENAI_API_KEY is not configured on the backend server.',
          })
        }
        const id = String(req.params.id)
        const form = await dbGetOne('forms', id)
        if (!form) {
          return res.status(404).json({ success: false, error: 'Form not found' })
        }
        const { prompt, fieldCount, isQuiz } = req.body || {}
        if (!prompt || !String(prompt).trim()) {
          return res.status(400).json({ success: false, error: 'Prompt is required.' })
        }

        const generated = await generateFormFieldsWithAI({
          formTitle: String(form.title || 'Form'),
          prompt: String(prompt).trim(),
          fieldCount,
          isQuiz: Boolean(isQuiz ?? form.settings?.is_quiz ?? form.is_quiz),
        })

        res.json({ success: true, data: generated })
      } catch (err: any) {
        res.status(500).json({ success: false, error: err?.message || 'AI form generation failed' })
      }
    }
  )

  app.post(
    '/api/admin/forms/:id/ai/translate-hindi',
    requireRole(['super_admin', 'admin', 'manager']),
    async (req, res) => {
      try {
        if (!hasOpenAiKey()) {
          return res.status(400).json({
            success: false,
            error: 'OPENAI_API_KEY is not configured on the backend server.',
          })
        }
        const id = String(req.params.id)
        const form = await dbGetOne('forms', id)
        if (!form) {
          return res.status(404).json({ success: false, error: 'Form not found' })
        }

        const fields = Array.isArray(req.body?.fields) ? req.body.fields : form.fields || []
        const translated = await translateFormToHindiWithAI({
          title: String(form.title || ''),
          title_hi: String(req.body?.title_hi ?? form.title_hi ?? ''),
          description: String(form.description || ''),
          description_hi: String(req.body?.description_hi ?? form.description_hi ?? ''),
          thank_you_message: String(form.settings?.thank_you_message || form.thank_you_message || ''),
          thank_you_message_hi: String(
            form.settings?.thank_you_message_hi || form.thank_you_message_hi || ''
          ),
          fields: fields.map((f: any) => ({
            id: String(f.id),
            label: String(f.label || ''),
            label_hi: String(f.label_hi || ''),
            placeholder: String(f.placeholder || ''),
            placeholder_hi: String(f.placeholder_hi || ''),
            helper_text: String(f.helper_text || ''),
            helper_text_hi: String(f.helper_text_hi || ''),
            options: Array.isArray(f.options)
              ? f.options.map((o: any) => ({
                  id: String(o.id),
                  text: String(o.text || ''),
                  text_hi: String(o.text_hi || ''),
                }))
              : [],
          })),
        })

        res.json({ success: true, data: translated })
      } catch (err: any) {
        res.status(500).json({ success: false, error: err?.message || 'Hindi translation failed' })
      }
    }
  )

  /* ========================================================================
     PUBLIC FORM RUNNER APIS (/api/public/forms/:slug*)
     ======================================================================== */

  async function loadFormBySlug(slug: string): Promise<FormRecord | null> {
    const clean = normalizeFormSlug(slug)
    const cacheKey = `form:meta:${clean}`
    const cached = await assessmentCache.get<FormRecord>(cacheKey)
    if (cached) return cached

    const all = await dbGetAll('forms')
    const found = all.find((f: any) => f.slug === clean && !f.isDeleted)
    if (!found) return null

    const normalized: FormRecord = {
      ...found,
      id: safeId(found),
      description: String(found.description || '').trim(),
      fields: Array.isArray(found.fields) ? found.fields : [],
      settings: normalizeFormSettings(found),
    }
    await assessmentCache.set(cacheKey, normalized, 300)
    return normalized
  }

  app.get('/api/public/forms/:slug', async (req, res) => {
    try {
      const form = await loadFormBySlug(req.params.slug)
      if (!form) {
        return res.status(404).json({ success: false, error: 'Form not found' })
      }

      const windowStatus = computeFormWindowStatus(form)
      res.setHeader('Cache-Control', 'no-store')
      res.json({
        success: true,
        data: {
          id: form.id,
          title: form.title,
          title_hi: form.title_hi || '',
          description: form.description,
          description_hi: form.description_hi || '',
          slug: form.slug,
          window_status: windowStatus,
          start_at: form.settings?.start_at || '',
          end_at: form.settings?.end_at || '',
          thank_you_message:
            form.settings?.thank_you_message || 'Thank you! Your response has been recorded.',
          thank_you_message_hi:
            form.settings?.thank_you_message_hi ||
            'धन्यवाद! आपका उत्तर सफलतापूर्वक दर्ज कर लिया गया है।',
          is_quiz: Boolean(form.settings?.is_quiz),
          show_score_to_respondent: Boolean(form.settings?.show_score_to_respondent),
          fields:
            windowStatus === 'live'
              ? (form.fields || []).map((f) => ({
                  ...f,
                  options: (f.options || []).map(({ points: _points, ...opt }) => opt),
                }))
              : [],
        },
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load form' })
    }
  })

  app.post('/api/public/forms/:slug/submit', async (req, res) => {
    try {
      const form = await loadFormBySlug(req.params.slug)
      if (!form) {
        return res.status(404).json({ success: false, error: 'Form not found' })
      }

      const windowStatus = computeFormWindowStatus(form)
      if (windowStatus !== 'live') {
        return res.status(403).json({
          success: false,
          error: `This form is currently ${windowStatus} and not accepting submissions.`,
        })
      }

      const { answers: rawAnswers = {}, language = 'en' } = req.body || {}
      const isQuiz = Boolean(form.settings?.is_quiz)
      const structuredAnswers: Array<{
        field_id: string
        label: string
        type: FormFieldType
        value: string[]
        points_earned?: number
      }> = []

      let respondentLabel = 'Anonymous'
      let contactNormalized = ''
      let totalScore = 0
      let maxScore = 0

      for (const field of form.fields || []) {
        const val = rawAnswers[field.id]
        const isEmpty =
          val === undefined ||
          val === null ||
          (Array.isArray(val) ? val.length === 0 : String(val).trim() === '')

        if (field.required && isEmpty) {
          return res.status(400).json({
            success: false,
            error: `Please fill in required field: ${field.label}`,
          })
        }

        if (!isEmpty) {
          if (field.type === 'email') {
            const emailStr = String(val).trim()
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr)) {
              return res.status(400).json({
                success: false,
                error: `Invalid email address in "${field.label}"`,
              })
            }
            if (!contactNormalized) contactNormalized = normalizeEmail(emailStr)
          }

          if (field.type === 'phone') {
            const phoneNorm = normalizePhone(String(val))
            if (phoneNorm.length < 10) {
              return res.status(400).json({
                success: false,
                error: `Please enter a valid 10-digit phone number in "${field.label}"`,
              })
            }
            if (!contactNormalized) contactNormalized = phoneNorm
          }

          if (field.type === 'number' && Number.isNaN(Number(val))) {
            return res.status(400).json({
              success: false,
              error: `Please enter a valid number in "${field.label}"`,
            })
          }

          if (
            respondentLabel === 'Anonymous' &&
            (field.label.toLowerCase().includes('name') ||
              field.type === 'email' ||
              field.type === 'phone')
          ) {
            respondentLabel = Array.isArray(val) ? val.join(', ') : String(val).trim()
          }
        }

        const arrayValues = Array.isArray(val)
          ? val.map((v) => String(v).trim()).filter(Boolean)
          : undefined
        const stringValue = arrayValues ? arrayValues.join(', ') : String(val ?? '').trim()

        let pointsEarned: number | undefined
        if (
          isQuiz &&
          (field.type === 'radio' || field.type === 'dropdown' || field.type === 'checkbox')
        ) {
          const opts = Array.isArray(field.options) ? field.options : []
          const fieldMax =
            field.type === 'checkbox'
              ? opts.reduce((sum, o) => sum + Math.max(0, Number(o.points || 0)), 0)
              : opts.reduce((max, o) => Math.max(max, Number(o.points || 0)), 0)
          maxScore += fieldMax

          const selectedTexts = arrayValues
            ? arrayValues
            : stringValue
              ? [stringValue]
              : []
          const fieldPts = selectedTexts.reduce((sum, sel) => {
            const normSel = sel.trim().toLowerCase()
            const matched = opts.find((o) => {
              const en = o.text.trim().toLowerCase()
              const hi = (o.text_hi || '').trim().toLowerCase()
              return (
                en === normSel ||
                (hi && hi === normSel) ||
                normSel.startsWith(`${en}:`) ||
                (hi && normSel.startsWith(`${hi}:`)) ||
                o.id === sel
              )
            })
            return sum + (matched ? Number(matched.points || 0) : 0)
          }, 0)

          pointsEarned = Math.round(fieldPts * 100) / 100
          totalScore += pointsEarned
        }

        if (stringValue.length > 0) {
          structuredAnswers.push({
            field_id: field.id,
            label: field.label,
            type: field.type,
            value: arrayValues && arrayValues.length > 0 ? arrayValues : [stringValue],
            ...(pointsEarned !== undefined ? { points_earned: pointsEarned } : {}),
          })
        }
      }

      if (form.settings?.one_response_per_contact && contactNormalized) {
        const existingSubs = await dbGetAll('form_submissions')
        const duplicate = existingSubs.find(
          (s: any) =>
            String(s.form_id) === form.id &&
            String(s.contact_normalized || '') === contactNormalized
        )
        if (duplicate) {
          return res.status(409).json({
            success: false,
            error: 'A response with this phone/email has already been submitted.',
          })
        }
      }

      const nowIso = new Date().toISOString()
      const roundedTotal = Math.round(totalScore * 100) / 100
      const roundedMax = Math.round(maxScore * 100) / 100

      await dbInsert('form_submissions', {
        form_id: form.id,
        form_slug: form.slug,
        department_id: form.department_id,
        respondent_label: respondentLabel,
        contact_normalized: contactNormalized,
        language: language === 'hi' ? 'hi' : 'en',
        answers: structuredAnswers,
        ...(isQuiz ? { total_score: roundedTotal, max_score: roundedMax } : {}),
        submitted_at: nowIso,
      })

      await dbPatch('forms', form.id, {
        total_submissions: Number(form.total_submissions || 0) + 1,
        updated_at: nowIso,
      })

      res.status(201).json({
        success: true,
        message:
          language === 'hi'
            ? form.settings?.thank_you_message_hi ||
              'धन्यवाद! आपका उत्तर सफलतापूर्वक दर्ज कर लिया गया है।'
            : form.settings?.thank_you_message ||
              'Thank you! Your response has been recorded.',
        ...(isQuiz
          ? {
              is_quiz: true,
              ...(form.settings?.show_score_to_respondent
                ? { total_score: roundedTotal, max_score: roundedMax }
                : {}),
            }
          : {}),
      })
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Submission failed' })
    }
  })
}
