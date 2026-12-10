import * as XLSX from 'xlsx'
import { FormFieldItem, FormItem, FormSubmissionItem } from '@/services/form-service'

export type FormAnswerItem = FormSubmissionItem['answers'][number]

export function getAnswerValues(ans?: FormAnswerItem): string[] {
  if (!ans) return []
  if (Array.isArray(ans.values) && ans.values.length > 0) {
    return ans.values.map((v) => String(v).trim()).filter(Boolean)
  }
  if (Array.isArray(ans.value)) {
    return ans.value.map((v) => String(v).trim()).filter(Boolean)
  }
  const raw = String(ans.value ?? '').trim()
  return raw ? [raw] : []
}

export function getAnswerText(ans?: FormAnswerItem): string {
  return getAnswerValues(ans).join(', ')
}

export function getAnswerPoints(
  form: FormItem,
  ans?: FormAnswerItem
): number | undefined {
  if (!ans) return undefined
  if (typeof ans.points_earned === 'number') return ans.points_earned
  if (!form.settings?.is_quiz) return undefined

  const field = (form.fields || []).find((f) => f.id === ans.field_id)
  if (
    !field ||
    (field.type !== 'radio' && field.type !== 'dropdown' && field.type !== 'checkbox')
  ) {
    return undefined
  }

  const selectedVals = getAnswerValues(ans)
  const opts = field.options || []
  const pts = selectedVals.reduce((sum, sel) => {
    const norm = sel.trim().toLowerCase()
    const matched = opts.find((o) => {
      const en = o.text.trim().toLowerCase()
      const hi = (o.text_hi || '').trim().toLowerCase()
      return (
        en === norm ||
        (hi && hi === norm) ||
        norm.startsWith(`${en}:`) ||
        (hi && norm.startsWith(`${hi}:`)) ||
        o.id === sel
      )
    })
    return sum + (matched ? Number(matched.points || 0) : 0)
  }, 0)

  return Math.round(pts * 100) / 100
}

export interface OptionStat {
  label: string
  count: number
  percentage: number
  points?: number
}

export interface QuestionSummary {
  field: FormFieldItem
  totalAnswered: number
  optionStats: OptionStat[]
  recentTexts: string[]
}

export function buildQuestionSummaries(
  form: FormItem,
  submissions: FormSubmissionItem[]
): QuestionSummary[] {
  const isQuiz = Boolean(form.settings?.is_quiz)
  return (form.fields || []).map((field) => {
    const isChoice =
      field.type === 'radio' || field.type === 'dropdown' || field.type === 'checkbox'
    let totalAnswered = 0
    const counts = new Map<string, number>()
    const recentTexts: string[] = []

    for (const sub of submissions) {
      const ans = (sub.answers || []).find((a) => a.field_id === field.id)
      const vals = getAnswerValues(ans)
      if (vals.length === 0) continue
      totalAnswered += 1

      if (isChoice) {
        for (const v of vals) {
          const norm = v.trim().toLowerCase()
          const matchedOpt = (field.options || []).find((o) => {
            const en = o.text.trim().toLowerCase()
            const hi = (o.text_hi || '').trim().toLowerCase()
            return (
              en === norm ||
              (hi && hi === norm) ||
              norm.startsWith(`${en}:`) ||
              (hi && norm.startsWith(`${hi}:`))
            )
          })
          const key = matchedOpt ? matchedOpt.text : v
          counts.set(key, (counts.get(key) || 0) + 1)
          if (norm.includes(':') && recentTexts.length < 8) {
            recentTexts.push(v)
          }
        }
      } else if (recentTexts.length < 10) {
        recentTexts.push(vals.join(', '))
      }
    }

    const optionStats: OptionStat[] = isChoice
      ? (field.options || []).map((opt) => {
          const count = counts.get(opt.text) || 0
          return {
            label: opt.text,
            count,
            percentage: totalAnswered > 0 ? Math.round((count / totalAnswered) * 100) : 0,
            ...(isQuiz ? { points: Number(opt.points || 0) } : {}),
          }
        })
      : []

    return { field, totalAnswered, optionStats, recentTexts }
  })
}

/**
 * Multi-sheet Excel (.xlsx) export with full Unicode (English + Hindi) support.
 */
export function exportResponsesExcel(
  form: FormItem,
  submissions: FormSubmissionItem[]
): void {
  const isQuiz = Boolean(form.settings?.is_quiz)
  const fields = form.fields || []

  const responseRows = submissions.map((sub, idx) => {
    const row: Record<string, string | number> = {
      '#': idx + 1,
      Respondent: sub.respondent_label || 'Anonymous',
      Language: sub.language === 'hi' ? 'हिंदी' : 'English',
      'Submitted At': sub.submitted_at
        ? new Date(sub.submitted_at).toLocaleString()
        : '',
    }

    if (isQuiz) {
      const total = Number(sub.total_score ?? 0)
      const max = Number(sub.max_score ?? 0)
      row['Total Score'] = total
      row['Max Score'] = max
      row['Percentage (%)'] = max > 0 ? Math.round((total / max) * 1000) / 10 : 0
    }

    const ansMap = new Map((sub.answers || []).map((a) => [a.field_id, a]))
    for (const f of fields) {
      const ans = ansMap.get(f.id)
      row[f.label] = getAnswerText(ans)
      if (
        isQuiz &&
        (f.type === 'radio' || f.type === 'dropdown' || f.type === 'checkbox')
      ) {
        row[`${f.label} (pts)`] = getAnswerPoints(form, ans) ?? 0
      }
    }
    return row
  })

  const summaries = buildQuestionSummaries(form, submissions)
  const summaryRows: Array<Record<string, string | number>> = []
  for (const s of summaries) {
    if (s.optionStats.length > 0) {
      for (const opt of s.optionStats) {
        summaryRows.push({
          Question: s.field.label,
          Type: s.field.type,
          'Total Responses': s.totalAnswered,
          Option: opt.label,
          Count: opt.count,
          'Percentage (%)': opt.percentage,
          ...(isQuiz ? { Points: opt.points ?? 0 } : {}),
        })
      }
    } else {
      summaryRows.push({
        Question: s.field.label,
        Type: s.field.type,
        'Total Responses': s.totalAnswered,
        Option: '— (Text / Input)',
        Count: s.totalAnswered,
        'Percentage (%)': submissions.length > 0 ? Math.round((s.totalAnswered / submissions.length) * 100) : 0,
        ...(isQuiz ? { Points: '—' } : {}),
      })
    }
  }

  const wb = XLSX.utils.book_new()
  const wsResponses = XLSX.utils.json_to_sheet(
    responseRows.length > 0 ? responseRows : [{ Info: 'No responses to export' }]
  )
  const wsSummary = XLSX.utils.json_to_sheet(
    summaryRows.length > 0 ? summaryRows : [{ Info: 'No fields configured' }]
  )
  XLSX.utils.book_append_sheet(wb, wsResponses, 'Responses')
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary')
  XLSX.writeFile(wb, `form-${form.slug}-responses.xlsx`)
}

/**
 * Smart CSV export of the currently filtered/sorted submissions (UTF-8 BOM).
 */
export function exportResponsesCsv(
  form: FormItem,
  submissions: FormSubmissionItem[]
): void {
  const isQuiz = Boolean(form.settings?.is_quiz)
  const fields = form.fields || []
  const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`

  const headers = [
    '#',
    'Respondent',
    'Submitted At',
    'Language',
    ...(isQuiz ? ['Total Score', 'Max Score'] : []),
    ...fields.flatMap((f) =>
      isQuiz && (f.type === 'radio' || f.type === 'dropdown' || f.type === 'checkbox')
        ? [f.label, `${f.label} (pts)`]
        : [f.label]
    ),
  ]

  const rows = submissions.map((sub, idx) => {
    const ansMap = new Map((sub.answers || []).map((a) => [a.field_id, a]))
    return [
      idx + 1,
      sub.respondent_label || 'Anonymous',
      sub.submitted_at || '',
      sub.language || 'en',
      ...(isQuiz ? [sub.total_score ?? 0, sub.max_score ?? 0] : []),
      ...fields.flatMap((f) => {
        const ans = ansMap.get(f.id)
        const val = getAnswerText(ans)
        if (
          isQuiz &&
          (f.type === 'radio' || f.type === 'dropdown' || f.type === 'checkbox')
        ) {
          return [val, getAnswerPoints(form, ans) ?? 0]
        }
        return [val]
      }),
    ]
      .map(escapeCsv)
      .join(',')
  })

  const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `form-${form.slug}-responses.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Opens a clean A4-formatted printable report (Save as PDF via browser print).
 * Supports English + Hindi Devanagari natively.
 */
export function printResponsesReport(
  form: FormItem,
  submissions: FormSubmissionItem[]
): void {
  const isQuiz = Boolean(form.settings?.is_quiz)
  const isSingle = submissions.length === 1
  const summaries = isSingle ? [] : buildQuestionSummaries(form, submissions)
  const scoredSubs = submissions.filter((s) => typeof s.total_score === 'number')
  const avgScore =
    scoredSubs.length > 0
      ? Math.round(
          (scoredSubs.reduce((sum, s) => sum + Number(s.total_score || 0), 0) /
            scoredSubs.length) *
            100
        ) / 100
      : 0

  const summaryHtml = summaries
    .map((s, i) => {
      if (s.optionStats.length > 0) {
        const bars = s.optionStats
          .map(
            (o) => `
            <div style="margin:4px 0;">
              <div style="display:flex;justify-content:space-between;font-size:10.5px;margin-bottom:2px;gap:6px;">
                <span style="word-break:break-word;">${escapeHtml(o.label)}${isQuiz ? ` <em style="color:#64748b;">(${o.points ?? 0} pts)</em>` : ''}</span>
                <strong style="white-space:nowrap;">${o.count} (${o.percentage}%)</strong>
              </div>
              <div style="height:5px;background:#e2e8f0;border-radius:3px;overflow:hidden;">
                <div style="height:100%;width:${o.percentage}%;background:#166534;"></div>
              </div>
            </div>`
          )
          .join('')
        return `<div class="summary-card">
          <div style="font-weight:600;font-size:11.5px;margin-bottom:5px;">${i + 1}. ${escapeHtml(s.field.label)} <span style="color:#64748b;font-weight:400;font-size:10px;">(${s.totalAnswered})</span></div>
          ${bars}
        </div>`
      }
      return `<div class="summary-card">
        <div style="font-weight:600;font-size:11.5px;">${i + 1}. ${escapeHtml(s.field.label)} <span style="color:#64748b;font-weight:400;font-size:10px;">(${s.totalAnswered} responses)</span></div>
      </div>`
    })
    .join('')

  const respondentCardsHtml = submissions
    .map((sub, idx) => {
      const ansMap = new Map((sub.answers || []).map((a) => [a.field_id, a]))
      const qaItems = (form.fields || [])
        .map((f, fIdx) => {
          const ans = ansMap.get(f.id)
          const val = getAnswerText(ans)
          const pts = getAnswerPoints(form, ans)
          return `<div class="qa-item">
            <div class="qa-q">${fIdx + 1}. ${escapeHtml(f.label)}${
              isQuiz && pts !== undefined
                ? ` <span class="pts-pill">${pts > 0 ? `+${pts}` : pts} pts</span>`
                : ''
            }</div>
            <div class="qa-a">${escapeHtml(val || '—')}</div>
          </div>`
        })
        .join('')

      return `<div class="resp-card">
        <div class="resp-header">
          <div>
            <strong>#${idx + 1} &bull; ${escapeHtml(sub.respondent_label || 'Anonymous')}</strong>
            <span class="meta">${sub.language === 'hi' ? 'हिंदी' : 'EN'} &bull; ${escapeHtml(new Date(sub.submitted_at).toLocaleString())}</span>
          </div>
          ${
            isQuiz && sub.total_score !== undefined
              ? `<div class="score-pill">${sub.total_score}${sub.max_score ? ` / ${sub.max_score}` : ''} pts</div>`
              : ''
          }
        </div>
        <div class="qa-grid">${qaItems}</div>
      </div>`
    })
    .join('')

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(form.title)} - Responses Report</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; padding: 16px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    h1 { margin: 0 0 4px; font-size: 18px; color: #166534; }
    .subtitle { margin: 0 0 14px; font-size: 11px; color: #64748b; }
    h2 { font-size: 13px; margin: 16px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #cbd5e1; color: #0f172a; }
    .summary-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .summary-card { border: 1px solid #e2e8f0; border-radius: 6px; padding: 9px; break-inside: avoid; page-break-inside: avoid; }
    .resp-card { border: 1px solid #cbd5e1; border-radius: 8px; margin-bottom: 14px; overflow: hidden; break-inside: avoid-page; }
    .resp-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; padding: 8px 12px; font-size: 12px; }
    .resp-header .meta { display: block; font-size: 10px; color: #64748b; margin-top: 2px; }
    .score-pill { background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; border-radius: 999px; padding: 2px 8px; font-size: 11px; font-weight: 700; white-space: nowrap; }
    .qa-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; padding: 10px; }
    .qa-item { border: 1px solid #f1f5f9; background: #fcfcfd; border-radius: 5px; padding: 6px 8px; break-inside: avoid; page-break-inside: avoid; }
    .qa-q { font-size: 10px; font-weight: 600; color: #475569; margin-bottom: 2px; }
    .qa-a { font-size: 11px; color: #0f172a; word-break: break-word; white-space: pre-wrap; }
    .pts-pill { background: #f1f5f9; color: #334155; border-radius: 4px; padding: 0 4px; font-size: 9.5px; font-family: monospace; margin-left: 4px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(form.title)}</h1>
  <p class="subtitle">
    Generated ${escapeHtml(new Date().toLocaleString())} &bull; Responses: <strong>${submissions.length}</strong> &bull; Questions: <strong>${(form.fields || []).length}</strong>${isQuiz ? ` &bull; Avg Score: <strong>${avgScore} pts</strong>` : ''}
  </p>
  ${!isSingle ? `<h2>Question Summary (${summaries.length})</h2><div class="summary-grid">${summaryHtml}</div>` : ''}
  <h2>${isSingle ? 'Response Details' : `Individual Responses (${submissions.length})`}</h2>
  ${respondentCardsHtml}
  <script>window.onload = () => { window.print(); }</script>
</body>
</html>`

  const win = window.open('', '_blank')
  if (win) {
    win.document.open()
    win.document.write(html)
    win.document.close()
  }
}
