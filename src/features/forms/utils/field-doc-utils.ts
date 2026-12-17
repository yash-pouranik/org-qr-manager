export interface ParsedFieldHelper {
  text: string
  docLabel: string
  docUrl: string
}

const DOC_MARKER_RE = /\[\[doc:([^|\]]*)\|([^\]]*)\]\]/i

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function parseFieldHelper(raw?: string): ParsedFieldHelper {
  const str = String(raw || '')
  const match = str.match(DOC_MARKER_RE)
  if (!match) {
    return { text: str.trim(), docLabel: '', docUrl: '' }
  }
  const text = str.replace(DOC_MARKER_RE, '').trim()
  const docLabel = (match[1] || '').trim()
  const candidateUrl = (match[2] || '').trim()
  return {
    text,
    docLabel,
    docUrl: isSafeHttpUrl(candidateUrl) ? candidateUrl : '',
  }
}

export function serializeFieldHelper(input: ParsedFieldHelper): string {
  const cleanText = String(input.text || '').trim()
  const cleanUrl = String(input.docUrl || '').trim()
  const cleanLabel = String(input.docLabel || '')
    .replace(/[|\]]/g, '')
    .trim()

  if (!cleanUrl) return cleanText
  const marker = `[[doc:${cleanLabel}|${cleanUrl}]]`
  return cleanText ? `${cleanText}\n${marker}` : marker
}
