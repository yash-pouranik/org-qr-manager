import { useState, useEffect } from 'react'
import {
  Type,
  AlignLeft,
  Hash,
  Phone,
  Mail,
  Calendar,
  ChevronDownSquare,
  CircleDot,
  CheckSquare,
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  Plus,
  Save,
  Sparkles,
  Languages,
  Loader2,
  FileText,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  FormFieldItem,
  FormFieldType,
  FormItem,
  formService,
} from '@/services/form-service'
import { parseFieldHelper, serializeFieldHelper } from '../utils/field-doc-utils'

interface FormBuilderTabProps {
  form: FormItem
  onUpdated: () => void
}

const FIELD_PALETTE: Array<{
  type: FormFieldType
  label: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { type: 'short_text', label: 'Short Text', icon: Type },
  { type: 'long_text', label: 'Long Text', icon: AlignLeft },
  { type: 'number', label: 'Number', icon: Hash },
  { type: 'phone', label: 'Phone', icon: Phone },
  { type: 'email', label: 'Email', icon: Mail },
  { type: 'date', label: 'Date', icon: Calendar },
  { type: 'dropdown', label: 'Dropdown', icon: ChevronDownSquare },
  { type: 'radio', label: 'Single Choice', icon: CircleDot },
  { type: 'checkbox', label: 'Multi Choice', icon: CheckSquare },
]

export function FormBuilderTab({ form, onUpdated }: FormBuilderTabProps) {
  const [fields, setFields] = useState<FormFieldItem[]>(form.fields || [])
  const [isQuiz, setIsQuiz] = useState(Boolean(form.settings?.is_quiz))
  const [title, setTitle] = useState(form.title || '')
  const [desc, setDesc] = useState((form.description || '').trim())
  const [titleHi, setTitleHi] = useState(form.title_hi || '')
  const [descHi, setDescHi] = useState((form.description_hi || '').trim())
  const [showHindi, setShowHindi] = useState(() =>
    Boolean(form.title_hi || (form.fields || []).some((f) => f.label_hi))
  )
  const [isSaving, setIsSaving] = useState(false)
  const [isTranslating, setIsTranslating] = useState(false)

  // AI Form Generator modal
  const [aiOpen, setAiOpen] = useState(false)
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiCount, setAiCount] = useState(7)
  const [aiReplace, setAiReplace] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)

  useEffect(() => {
    setFields(form.fields || [])
    setIsQuiz(Boolean(form.settings?.is_quiz))
    setTitle(form.title || '')
    setDesc((form.description || '').trim())
    setTitleHi(form.title_hi || '')
    setDescHi((form.description_hi || '').trim())
  }, [form])

  const addField = (type: FormFieldType) => {
    const needsOpts = type === 'dropdown' || type === 'radio' || type === 'checkbox'
    const now = Date.now()
    const defaultLabel = FIELD_PALETTE.find((p) => p.type === type)?.label || 'Field'
    setFields((prev) => [
      ...prev,
      {
        id: `fld_${now}_${prev.length}`,
        order_index: prev.length,
        type,
        label: defaultLabel,
        label_hi: '',
        placeholder: '',
        placeholder_hi: '',
        helper_text: '',
        helper_text_hi: '',
        required: type === 'short_text' || type === 'phone' || type === 'email',
        options: needsOpts
          ? [
              { id: `fopt_${now}_1`, text: 'Option 1', text_hi: '', points: 0 },
              { id: `fopt_${now}_2`, text: 'Option 2', text_hi: '', points: 0 },
            ]
          : [],
      },
    ])
  }

  const updateField = (idx: number, patch: Partial<FormFieldItem>) => {
    setFields((prev) => prev.map((f, i) => (i === idx ? { ...f, ...patch } : f)))
  }

  const moveField = (idx: number, dir: -1 | 1) => {
    const target = idx + dir
    if (target < 0 || target >= fields.length) return
    setFields((prev) => {
      const next = [...prev]
      ;[next[idx], next[target]] = [next[target], next[idx]]
      return next
    })
  }

  const duplicateField = (idx: number) => {
    const src = fields[idx]
    const now = Date.now()
    const copy: FormFieldItem = {
      ...src,
      id: `fld_${now}_dup`,
      label: `${src.label} (Copy)`,
      options: (src.options || []).map((o, oIdx) => ({
        ...o,
        id: `fopt_${now}_${oIdx}`,
      })),
    }
    setFields((prev) => {
      const next = [...prev]
      next.splice(idx + 1, 0, copy)
      return next
    })
  }

  const removeField = (idx: number) => {
    setFields((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleSave = async () => {
    for (let i = 0; i < fields.length; i++) {
      if (!fields[i].label.trim()) {
        toast.error(`Field #${i + 1} must have a label.`)
        return
      }
      if (
        (fields[i].type === 'dropdown' ||
          fields[i].type === 'radio' ||
          fields[i].type === 'checkbox') &&
        fields[i].options.filter((o) => o.text.trim()).length === 0
      ) {
        toast.error(`Field "${fields[i].label}" needs at least 1 option.`)
        return
      }
    }

    if (!title.trim()) {
      toast.error('Form title (English) is required.')
      return
    }

    try {
      setIsSaving(true)
      await formService.update(form.id, {
        title: title.trim(),
        title_hi: titleHi.trim(),
        description: desc.trim() || ' ',
        description_hi: descHi.trim(),
        fields: fields.map((f, idx) => ({ ...f, order_index: idx })),
        settings: {
          ...form.settings,
          is_quiz: isQuiz,
        },
      })
      toast.success('Form fields saved!')
      onUpdated()
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save form')
    } finally {
      setIsSaving(false)
    }
  }

  const handleGenerateAI = async () => {
    if (!aiPrompt.trim()) {
      toast.error('Please describe what this form is for.')
      return
    }
    try {
      setIsGenerating(true)
      const generated = await formService.generateFieldsWithAI(form.id, {
        prompt: aiPrompt.trim(),
        fieldCount: aiCount,
        isQuiz,
      })
      const now = Date.now()
      let hasGeneratedPoints = false
      const mapped: FormFieldItem[] = generated.map((g, idx) => ({
        id: `fld_ai_${now}_${idx}`,
        order_index: idx,
        type: g.type,
        label: g.label,
        label_hi: g.label_hi || '',
        placeholder: g.placeholder || '',
        placeholder_hi: g.placeholder_hi || '',
        helper_text: g.helper_text || '',
        helper_text_hi: '',
        required: Boolean(g.required),
        options: (g.options || []).map((o, oIdx) => {
          const pts = Number.isFinite(Number(o.points)) ? Number(o.points) : 0
          if (pts !== 0) hasGeneratedPoints = true
          return {
            id: `fopt_ai_${now}_${idx}_${oIdx}`,
            text: o.text,
            text_hi: o.text_hi || '',
            points: pts,
          }
        }),
      }))
      const nextFields = (aiReplace ? mapped : [...fields, ...mapped]).map((f, idx) => ({
        ...f,
        order_index: idx,
      }))
      const nextIsQuiz = isQuiz || hasGeneratedPoints
      setFields(nextFields)
      if (nextIsQuiz && !isQuiz) setIsQuiz(true)
      setShowHindi(true)
      setAiOpen(false)
      await formService.update(form.id, {
        fields: nextFields,
        ...(nextIsQuiz
          ? { settings: { ...form.settings, is_quiz: true } }
          : {}),
      })
      onUpdated()
      toast.success(`Generated & saved ${mapped.length} bilingual fields!`)
    } catch (err: any) {
      toast.error(err?.message || 'AI form generation failed')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleTranslateHindi = async () => {
    if (fields.length === 0) {
      toast.error('Add fields before translating.')
      return
    }
    try {
      setIsTranslating(true)
      const res = await formService.translateToHindiWithAI(form.id, fields, {
        title_hi: titleHi,
        description_hi: descHi,
      })
      const nextTitle = res.title || form.title
      const nextDesc = res.description || form.description
      const nextTitleHi = res.title_hi || titleHi
      const nextDescHi = res.description_hi || descHi
      const fMap = new Map(res.fields.map((f) => [f.id, f]))
      const nextFields = fields.map((f, idx) => {
        const tf = fMap.get(f.id)
        if (!tf) return { ...f, order_index: idx }
        const optMap = new Map((tf.options || []).map((o) => [o.id, o]))
        return {
          ...f,
          order_index: idx,
          label: tf.label || f.label,
          label_hi: tf.label_hi || f.label_hi || '',
          placeholder: tf.placeholder || f.placeholder || '',
          placeholder_hi: tf.placeholder_hi || f.placeholder_hi || '',
          helper_text: tf.helper_text || f.helper_text || '',
          helper_text_hi: tf.helper_text_hi || f.helper_text_hi || '',
          options: f.options.map((o) => {
            const to = optMap.get(o.id)
            return {
              ...o,
              text: to?.text || o.text,
              text_hi: to?.text_hi || o.text_hi || '',
            }
          }),
        }
      })
      setTitleHi(nextTitleHi)
      setDescHi(nextDescHi)
      setFields(nextFields)
      setShowHindi(true)
      await formService.update(form.id, {
        title: nextTitle.trim(),
        title_hi: nextTitleHi.trim(),
        description: nextDesc.trim() || ' ',
        description_hi: nextDescHi.trim(),
        fields: nextFields,
        settings: {
          ...form.settings,
          thank_you_message:
            res.thank_you_message || form.settings?.thank_you_message || '',
          thank_you_message_hi:
            res.thank_you_message_hi || form.settings?.thank_you_message_hi || '',
        },
      })
      onUpdated()
      toast.success('Bilingual EN ↔ हिंदी translation generated & saved!')
    } catch (err: any) {
      toast.error(err?.message || 'Hindi translation failed')
    } finally {
      setIsTranslating(false)
    }
  }

  return (
    <div className='space-y-4'>
      {/* Top Toolbar */}
      <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3'>
        <div className='flex flex-wrap items-center gap-3 text-xs text-muted-foreground'>
          <span>
            <strong>{fields.length}</strong> fields configured
          </span>
          <label className='flex items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-1 cursor-pointer'>
            <Switch checked={isQuiz} onCheckedChange={setIsQuiz} />
            <span className='font-medium text-foreground'>Quiz Points</span>
          </label>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Button
            type='button'
            size='sm'
            variant='secondary'
            onClick={() => setAiOpen(true)}
            className='gap-1.5 text-xs'
          >
            <Sparkles className='size-3.5 text-amber-600' /> AI Form Generator
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            onClick={handleTranslateHindi}
            disabled={isTranslating || fields.length === 0}
            className='gap-1.5 text-xs'
          >
            {isTranslating ? (
              <Loader2 className='size-3.5 animate-spin' />
            ) : (
              <Languages className='size-3.5 text-primary' />
            )}
            Auto-Translate EN ↔ हिंदी (AI)
          </Button>
          <Button
            type='button'
            size='sm'
            variant={showHindi ? 'secondary' : 'ghost'}
            onClick={() => setShowHindi((v) => !v)}
            className='text-xs'
          >
            {showHindi ? 'Hide हिंदी' : 'Show हिंदी'}
          </Button>
          <Button
            type='button'
            size='sm'
            onClick={handleSave}
            disabled={isSaving}
            className='gap-1.5 text-xs'
          >
            <Save className='size-3.5' /> {isSaving ? 'Saving...' : 'Save Form'}
          </Button>
        </div>
      </div>

      {/* Split Panel: Left Field Palette + Center Canvas */}
      <div className='grid gap-6 lg:grid-cols-[240px_1fr]'>
        {/* Left Palette */}
        <Card className='h-fit border-border/60 lg:sticky lg:top-20'>
          <CardHeader className='pb-3'>
            <CardTitle className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
              Add Field
            </CardTitle>
          </CardHeader>
          <CardContent className='grid grid-cols-2 lg:grid-cols-1 gap-1.5'>
            {FIELD_PALETTE.map((item) => {
              const Icon = item.icon
              return (
                <Button
                  key={item.type}
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => addField(item.type)}
                  className='justify-start gap-2 h-8 text-xs font-normal'
                >
                  <Icon className='size-3.5 text-primary shrink-0' />
                  <span className='truncate'>{item.label}</span>
                </Button>
              )
            })}
          </CardContent>
        </Card>

        {/* Center Canvas */}
        <div className='space-y-4'>
          <Card className='border-primary/25 bg-card'>
            <CardHeader className='pb-3'>
              <CardTitle className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
                Form Title &amp; Description (EN &amp; हिंदी)
              </CardTitle>
            </CardHeader>
            <CardContent className='space-y-3 text-xs'>
              <div className='grid gap-3 sm:grid-cols-2'>
                <div className='space-y-1'>
                  <Label className='text-[11px] text-muted-foreground'>Title (English) *</Label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder='Form title in English...'
                    className='h-8 text-xs'
                  />
                </div>
                <div className='space-y-1'>
                  <Label className='text-[11px] text-muted-foreground'>शीर्षक (हिंदी)</Label>
                  <Input
                    value={titleHi}
                    onChange={(e) => setTitleHi(e.target.value)}
                    placeholder='फॉर्म का हिंदी शीर्षक...'
                    className='h-8 text-xs bg-muted/20'
                  />
                </div>
              </div>
              <div className='grid gap-3 sm:grid-cols-2'>
                <div className='space-y-1'>
                  <Label className='text-[11px] text-muted-foreground'>Description (English)</Label>
                  <Textarea
                    value={desc}
                    onChange={(e) => setDesc(e.target.value)}
                    placeholder='Welcome note / instructions shown before starting the form...'
                    rows={3}
                    className='text-xs'
                  />
                </div>
                <div className='space-y-1'>
                  <Label className='text-[11px] text-muted-foreground'>विवरण (हिंदी)</Label>
                  <Textarea
                    value={descHi}
                    onChange={(e) => setDescHi(e.target.value)}
                    placeholder='फॉर्म शुरू करने से पहले दिखने वाला हिंदी विवरण...'
                    rows={3}
                    className='text-xs bg-muted/20'
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {fields.length === 0 ? (
            <Card className='border-dashed py-12 text-center'>
              <CardContent className='space-y-3'>
                <p className='text-sm text-muted-foreground'>
                  Your form has no fields yet. Click a field type on the left or use AI Form Generator.
                </p>
                <Button size='sm' variant='secondary' onClick={() => setAiOpen(true)} className='gap-1.5'>
                  <Sparkles className='size-4 text-amber-600' /> Generate Fields with AI
                </Button>
              </CardContent>
            </Card>
          ) : (
            fields.map((field, idx) => {
              const hasOpts =
                field.type === 'dropdown' ||
                field.type === 'radio' ||
                field.type === 'checkbox'
              return (
                <Card key={field.id} className='border-border/60'>
                  <CardHeader className='pb-2'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <div className='flex items-center gap-2'>
                        <Badge variant='outline' className='text-[10px]'>
                          #{idx + 1}
                        </Badge>
                        <Badge variant='secondary' className='text-[10px] uppercase'>
                          {field.type.replace('_', ' ')}
                        </Badge>
                      </div>

                      <div className='flex items-center gap-2'>
                        <div className='flex items-center gap-1.5 pr-2'>
                          <Switch
                            id={`req_${field.id}`}
                            checked={field.required}
                            onCheckedChange={(v) => updateField(idx, { required: v })}
                          />
                          <Label htmlFor={`req_${field.id}`} className='text-[11px] cursor-pointer'>
                            Required
                          </Label>
                        </div>

                        <Button
                          type='button'
                          variant='ghost'
                          size='icon'
                          onClick={() => moveField(idx, -1)}
                          disabled={idx === 0}
                          className='size-7'
                        >
                          <ArrowUp className='size-3.5' />
                        </Button>
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon'
                          onClick={() => moveField(idx, 1)}
                          disabled={idx === fields.length - 1}
                          className='size-7'
                        >
                          <ArrowDown className='size-3.5' />
                        </Button>
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon'
                          onClick={() => duplicateField(idx)}
                          className='size-7'
                        >
                          <Copy className='size-3.5' />
                        </Button>
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon'
                          onClick={() => removeField(idx)}
                          className='size-7 text-destructive hover:text-destructive'
                        >
                          <Trash2 className='size-3.5' />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className='space-y-3 text-xs'>
                    <div className='grid gap-2 sm:grid-cols-2'>
                      <div className='space-y-1'>
                        <Label className='text-[11px] text-muted-foreground'>Field Label (EN) *</Label>
                        <Input
                          value={field.label}
                          onChange={(e) => updateField(idx, { label: e.target.value })}
                          placeholder='e.g. Full Name'
                          className='h-8 text-xs'
                        />
                      </div>
                      <div className='space-y-1'>
                        <Label className='text-[11px] text-muted-foreground'>Placeholder (EN)</Label>
                        <Input
                          value={field.placeholder || ''}
                          onChange={(e) => updateField(idx, { placeholder: e.target.value })}
                          placeholder='Optional hint text...'
                          className='h-8 text-xs'
                        />
                      </div>
                    </div>

                    {(showHindi || Boolean(field.label_hi?.trim())) && (
                      <div className='grid gap-2 sm:grid-cols-2'>
                        <div className='space-y-1'>
                          <Label className='text-[11px] text-muted-foreground'>Label (हिंदी)</Label>
                          <Input
                            value={field.label_hi || ''}
                            onChange={(e) => updateField(idx, { label_hi: e.target.value })}
                            placeholder='हिंदी लेबल...'
                            className='h-8 text-xs bg-muted/20'
                          />
                        </div>
                        <div className='space-y-1'>
                          <Label className='text-[11px] text-muted-foreground'>
                            Placeholder (हिंदी)
                          </Label>
                          <Input
                            value={field.placeholder_hi || ''}
                            onChange={(e) => updateField(idx, { placeholder_hi: e.target.value })}
                            placeholder='हिंदी संकेत...'
                            className='h-8 text-xs bg-muted/20'
                          />
                        </div>
                      </div>
                    )}

                    {(() => {
                      const helperEn = parseFieldHelper(field.helper_text)
                      const helperHi = parseFieldHelper(field.helper_text_hi)
                      const hasAttachment = Boolean(
                        helperEn.text || helperEn.docUrl || helperHi.text || helperHi.docLabel
                      )
                      return (
                        <details
                          open={hasAttachment}
                          className='rounded-lg border border-dashed bg-muted/15 px-3 py-2'
                        >
                          <summary className='flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground cursor-pointer select-none'>
                            <FileText className='size-3.5 text-primary' />
                            <span>
                              Instructions &amp; Document / PDF Link (Optional)
                              {helperEn.docUrl ? ' — Attached' : ''}
                            </span>
                          </summary>
                          <div className='mt-2.5 space-y-2.5'>
                            <div className='grid gap-2 sm:grid-cols-2'>
                              <div className='space-y-1'>
                                <Label className='text-[11px] text-muted-foreground'>
                                  Document / PDF URL
                                </Label>
                                <Input
                                  value={helperEn.docUrl}
                                  onChange={(e) => {
                                    const nextUrl = e.target.value
                                    updateField(idx, {
                                      helper_text: serializeFieldHelper({
                                        ...helperEn,
                                        docUrl: nextUrl,
                                      }),
                                      ...(helperHi.text || helperHi.docLabel
                                        ? {
                                            helper_text_hi: serializeFieldHelper({
                                              ...helperHi,
                                              docUrl: nextUrl,
                                            }),
                                          }
                                        : {}),
                                    })
                                  }}
                                  placeholder='https://example.com/policy.pdf'
                                  className='h-7 text-xs bg-background'
                                />
                              </div>
                              <div className='space-y-1'>
                                <Label className='text-[11px] text-muted-foreground'>
                                  Document Button Label (EN)
                                </Label>
                                <Input
                                  value={helperEn.docLabel}
                                  onChange={(e) =>
                                    updateField(idx, {
                                      helper_text: serializeFieldHelper({
                                        ...helperEn,
                                        docLabel: e.target.value,
                                      }),
                                    })
                                  }
                                  placeholder='e.g. Download Policy PDF'
                                  className='h-7 text-xs bg-background'
                                />
                              </div>
                            </div>

                            {(showHindi || Boolean(helperHi.docLabel)) && (
                              <div className='space-y-1'>
                                <Label className='text-[11px] text-muted-foreground'>
                                  Document Button Label (हिंदी)
                                </Label>
                                <Input
                                  value={helperHi.docLabel}
                                  onChange={(e) =>
                                    updateField(idx, {
                                      helper_text_hi: serializeFieldHelper({
                                        ...helperHi,
                                        docUrl: helperEn.docUrl || helperHi.docUrl,
                                        docLabel: e.target.value,
                                      }),
                                    })
                                  }
                                  placeholder='e.g. नीति दस्तावेज़ डाउनलोड करें'
                                  className='h-7 text-xs bg-muted/20'
                                />
                              </div>
                            )}

                            <div className='grid gap-2 sm:grid-cols-2'>
                              <div className='space-y-1'>
                                <Label className='text-[11px] text-muted-foreground'>
                                  Helper Text / Note (EN)
                                </Label>
                                <Input
                                  value={helperEn.text}
                                  onChange={(e) =>
                                    updateField(idx, {
                                      helper_text: serializeFieldHelper({
                                        ...helperEn,
                                        text: e.target.value,
                                      }),
                                    })
                                  }
                                  placeholder='Optional instructions shown below question...'
                                  className='h-7 text-xs bg-background'
                                />
                              </div>
                              {(showHindi || Boolean(helperHi.text)) && (
                                <div className='space-y-1'>
                                  <Label className='text-[11px] text-muted-foreground'>
                                    Helper Text / Note (हिंदी)
                                  </Label>
                                  <Input
                                    value={helperHi.text}
                                    onChange={(e) =>
                                      updateField(idx, {
                                        helper_text_hi: serializeFieldHelper({
                                          ...helperHi,
                                          docUrl: helperEn.docUrl || helperHi.docUrl,
                                          text: e.target.value,
                                        }),
                                      })
                                    }
                                    placeholder='वैकल्पिक निर्देश...'
                                    className='h-7 text-xs bg-muted/20'
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        </details>
                      )
                    })()}

                    {hasOpts && (
                      <div className='space-y-2 pt-1 border-t'>
                        <div className='flex items-center justify-between'>
                          <Label className='text-[11px] text-muted-foreground'>
                            Options {isQuiz ? '& Points' : ''}
                          </Label>
                          {isQuiz && (
                            <Badge variant='secondary' className='text-[10px]'>
                              Max:{' '}
                              {field.type === 'checkbox'
                                ? field.options.reduce(
                                    (sum, o) => sum + Math.max(0, Number(o.points || 0)),
                                    0
                                  )
                                : field.options.reduce(
                                    (max, o) => Math.max(max, Number(o.points || 0)),
                                    0
                                  )}{' '}
                              pts
                            </Badge>
                          )}
                        </div>
                        {field.options.map((opt, oIdx) => (
                          <div key={opt.id} className='flex flex-wrap items-center gap-2'>
                            <Input
                              value={opt.text}
                              onChange={(e) => {
                                const nextOpts = field.options.map((o, i) =>
                                  i === oIdx ? { ...o, text: e.target.value } : o
                                )
                                updateField(idx, { options: nextOpts })
                              }}
                              placeholder={`Option ${oIdx + 1} (EN)`}
                              className='h-7 text-xs flex-1 min-w-[140px]'
                            />
                            {(showHindi || Boolean(opt.text_hi?.trim())) && (
                              <Input
                                value={opt.text_hi || ''}
                                onChange={(e) => {
                                  const nextOpts = field.options.map((o, i) =>
                                    i === oIdx ? { ...o, text_hi: e.target.value } : o
                                  )
                                  updateField(idx, { options: nextOpts })
                                }}
                                placeholder={`विकल्प ${oIdx + 1} (हिंदी)`}
                                className='h-7 text-xs flex-1 min-w-[140px] bg-muted/20'
                              />
                            )}
                            {isQuiz && (
                              <div className='flex items-center gap-1'>
                                <Input
                                  type='number'
                                  step='any'
                                  value={opt.points ?? 0}
                                  onChange={(e) => {
                                    const val = e.target.value === '' ? 0 : Number(e.target.value)
                                    const nextOpts = field.options.map((o, i) =>
                                      i === oIdx
                                        ? { ...o, points: Number.isFinite(val) ? val : 0 }
                                        : o
                                    )
                                    updateField(idx, { options: nextOpts })
                                  }}
                                  className='h-7 w-20 text-xs text-right font-mono'
                                  title='Points for this option'
                                />
                                <span className='text-[10px] text-muted-foreground'>pts</span>
                              </div>
                            )}
                            {field.options.length > 1 && (
                              <Button
                                type='button'
                                variant='ghost'
                                size='icon'
                                onClick={() =>
                                  updateField(idx, {
                                    options: field.options.filter((_, i) => i !== oIdx),
                                  })
                                }
                                className='size-7 text-destructive'
                              >
                                <Trash2 className='size-3' />
                              </Button>
                            )}
                          </div>
                        ))}
                        <div className='flex flex-wrap items-center gap-2'>
                          <Button
                            type='button'
                            variant='ghost'
                            size='sm'
                            onClick={() =>
                              updateField(idx, {
                                options: [
                                  ...field.options,
                                  {
                                    id: `fopt_${Date.now()}_${field.options.length}`,
                                    text: `Option ${field.options.length + 1}`,
                                    text_hi: '',
                                    points: 0,
                                  },
                                ],
                              })
                            }
                            className='h-7 gap-1 text-[11px]'
                          >
                            <Plus className='size-3' /> Add Option
                          </Button>
                          {!field.options.some(
                            (o) =>
                              ['other', 'others'].includes(o.text.trim().toLowerCase()) ||
                              o.text.trim().toLowerCase().startsWith('other (') ||
                              (o.text_hi || '').trim() === 'अन्य'
                          ) && (
                            <Button
                              type='button'
                              variant='ghost'
                              size='sm'
                              onClick={() =>
                                updateField(idx, {
                                  options: [
                                    ...field.options,
                                    {
                                      id: `fopt_other_${Date.now()}_${field.options.length}`,
                                      text: 'Other',
                                      text_hi: 'अन्य',
                                      points: 0,
                                    },
                                  ],
                                })
                              }
                              className='h-7 gap-1 text-[11px] text-muted-foreground hover:text-foreground'
                            >
                              <Plus className='size-3' /> Add &ldquo;Other&rdquo;
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )
            })
          )}
        </div>
      </div>

      {/* AI Form Generator Modal */}
      <Dialog open={aiOpen} onOpenChange={setAiOpen}>
        <DialogContent className='max-w-lg max-h-[85vh] overflow-y-auto'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2'>
              <Sparkles className='size-4 text-amber-600' /> AI Form Generator
            </DialogTitle>
            <DialogDescription className='text-xs'>
              Describe the form you need and AI will generate bilingual (English + हिंदी) fields automatically.
            </DialogDescription>
          </DialogHeader>

          <div className='space-y-3 py-2 text-xs'>
            <div className='space-y-1.5'>
              <Label>What should this form collect? *</Label>
              <Textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder='e.g. Youth Camp Registration with Full Name, Mobile Number, Email, Age, City, T-Shirt Size, Seva Interest (multi-select), and Dietary/Medical notes.'
                rows={4}
                className='max-h-56 overflow-y-auto resize-y'
              />
            </div>

            <div className='space-y-1.5'>
              <Label>Approximate Number of Fields</Label>
              <Input
                type='number'
                min={2}
                max={25}
                value={aiCount}
                onChange={(e) => setAiCount(Math.max(2, Number(e.target.value)))}
                className='h-8 w-28'
              />
            </div>

            <label className='flex items-center gap-2 cursor-pointer pt-1'>
              <input
                type='checkbox'
                checked={aiReplace}
                onChange={(e) => setAiReplace(e.target.checked)}
                className='size-3.5 accent-primary'
              />
              <span className='text-muted-foreground'>
                Replace existing fields instead of appending
              </span>
            </label>
          </div>

          <DialogFooter>
            <Button type='button' variant='outline' size='sm' onClick={() => setAiOpen(false)}>
              Cancel
            </Button>
            <Button
              type='button'
              size='sm'
              onClick={handleGenerateAI}
              disabled={isGenerating}
              className='gap-1.5'
            >
              {isGenerating ? (
                <>
                  <Loader2 className='size-3.5 animate-spin' /> Generating...
                </>
              ) : (
                <>
                  <Sparkles className='size-3.5' /> Generate Fields
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
