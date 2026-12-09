import { apiFetch, apiUrl } from '@/lib/api-client'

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

export interface FormFieldItem {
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

export interface FormItem {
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
  fields: FormFieldItem[]
  settings: FormSettings
  total_submissions: number
  created_at: string
  updated_at: string
}

export interface FormSubmissionItem {
  id: string
  form_id: string
  form_slug: string
  respondent_label: string
  language: 'en' | 'hi'
  total_score?: number
  max_score?: number
  answers: Array<{
    field_id: string
    label: string
    type: FormFieldType
    value: string | string[]
    values?: string[]
    points_earned?: number
  }>
  submitted_at: string
}

export interface PublicFormPayload {
  id: string
  title: string
  title_hi?: string
  description: string
  description_hi?: string
  slug: string
  window_status: 'draft' | 'upcoming' | 'live' | 'paused' | 'closed'
  start_at?: string
  end_at?: string
  thank_you_message: string
  thank_you_message_hi: string
  is_quiz?: boolean
  show_score_to_respondent?: boolean
  fields: FormFieldItem[]
}

export const formService = {
  async getAll(params?: { departmentId?: string; status?: string }): Promise<FormItem[]> {
    const q = new URLSearchParams()
    if (params?.departmentId && params.departmentId !== 'all') {
      q.set('departmentId', params.departmentId)
    }
    if (params?.status && params.status !== 'all') {
      q.set('status', params.status)
    }
    const res = await apiFetch(`/api/admin/forms${q.toString() ? `?${q.toString()}` : ''}`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load forms')
    return json.data || []
  },

  async checkSlug(
    slug: string,
    excludeId?: string
  ): Promise<{ available: boolean; normalizedSlug: string; reason?: string }> {
    const q = new URLSearchParams({ slug })
    if (excludeId) q.set('excludeId', excludeId)
    const res = await apiFetch(`/api/admin/forms/check-slug?${q.toString()}`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Slug check failed')
    return json.data
  },

  async getById(id: string): Promise<FormItem> {
    const res = await apiFetch(`/api/admin/forms/${id}`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Form not found')
    return json.data
  },

  async create(payload: {
    title: string
    description: string
    slug?: string
    departmentId: string
    departmentName: string
    fields?: FormFieldItem[]
    settings?: Partial<FormSettings>
  }): Promise<FormItem> {
    const res = await apiFetch('/api/admin/forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to create form')
    return json.data
  },

  async update(id: string, patch: Partial<FormItem>): Promise<FormItem> {
    const res = await apiFetch(`/api/admin/forms/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to update form')
    return json.data
  },

  async remove(id: string): Promise<void> {
    const res = await apiFetch(`/api/admin/forms/${id}`, { method: 'DELETE' })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to delete form')
  },

  async getSubmissions(id: string): Promise<FormSubmissionItem[]> {
    const res = await apiFetch(`/api/admin/forms/${id}/submissions`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load responses')
    return json.data || []
  },

  async downloadExportCsv(id: string, slug: string): Promise<void> {
    const res = await apiFetch(`/api/admin/forms/${id}/export`)
    if (!res.ok) throw new Error('Failed to export CSV')
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `form-${slug}-responses.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  },

  async generateFieldsWithAI(
    id: string,
    payload: { prompt: string; fieldCount?: number; isQuiz?: boolean }
  ): Promise<
    Array<{
      type: FormFieldType
      label: string
      label_hi: string
      placeholder: string
      placeholder_hi: string
      helper_text: string
      required: boolean
      options: Array<{ text: string; text_hi: string; points?: number }>
    }>
  > {
    const res = await apiFetch(`/api/admin/forms/${id}/ai/generate-fields`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'AI generation failed')
    return json.data || []
  },

  async translateToHindiWithAI(
    id: string,
    fields: FormFieldItem[],
    extra?: { title_hi?: string; description_hi?: string }
  ): Promise<{
    title: string
    title_hi: string
    description: string
    description_hi: string
    thank_you_message: string
    thank_you_message_hi: string
    fields: Array<{
      id: string
      label: string
      label_hi: string
      placeholder: string
      placeholder_hi: string
      helper_text: string
      helper_text_hi: string
      options: Array<{ id: string; text: string; text_hi: string }>
    }>
  }> {
    const res = await apiFetch(`/api/admin/forms/${id}/ai/translate-hindi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields, ...extra }),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Bilingual translation failed')
    return json.data
  },

  // Public Runner APIs
  async getPublicForm(slug: string): Promise<PublicFormPayload> {
    const res = await fetch(apiUrl(`/api/public/forms/${slug}`))
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Form not found')
    return json.data
  },

  async submitPublicForm(
    slug: string,
    payload: { answers: Record<string, string | string[]>; language: 'en' | 'hi' }
  ): Promise<{
    message: string
    is_quiz?: boolean
    total_score?: number
    max_score?: number
  }> {
    const res = await fetch(apiUrl(`/api/public/forms/${slug}/submit`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Submission failed')
    return json
  },
}
