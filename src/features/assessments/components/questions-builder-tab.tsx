import { useState, useEffect } from 'react'
import { Plus, Trash2, Lock, Save, Clock, CheckSquare, CircleDot, AlignLeft, Sparkles, Loader2, Languages } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AssessmentItem,
  AssessmentQuestionItem,
  QuestionType,
  assessmentService,
} from '@/services/assessment-service'

interface QuestionsBuilderTabProps {
  assessment: AssessmentItem
  initialQuestions: AssessmentQuestionItem[]
  onSaved: () => void
}

export function QuestionsBuilderTab({
  assessment,
  initialQuestions,
  onSaved,
}: QuestionsBuilderTabProps) {
  const [questions, setQuestions] = useState<AssessmentQuestionItem[]>(initialQuestions)
  const [isSaving, setIsSaving] = useState(false)
  const [showHindi, setShowHindi] = useState(() =>
    initialQuestions.some((q) => Boolean(q.question_text_hi?.trim()))
  )
  const [isTranslating, setIsTranslating] = useState(false)

  // Paste Hindi Questions -> Bilingual (EN + HI) modal state
  const [hindiImportOpen, setHindiImportOpen] = useState(false)
  const [rawHindiText, setRawHindiText] = useState('')
  const [hindiReplace, setHindiReplace] = useState(false)
  const [isImportingHindi, setIsImportingHindi] = useState(false)

  // AI Test Generator modal state
  const [aiOpen, setAiOpen] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [aiTopic, setAiTopic] = useState(assessment.title || '')
  const [aiContext, setAiContext] = useState('')
  const [aiDifficulty, setAiDifficulty] = useState<'easy' | 'medium' | 'hard' | 'mixed'>('mixed')
  const [aiLanguage, setAiLanguage] = useState('English')
  const [aiReplace, setAiReplace] = useState(false)
  const [aiCounts, setAiCounts] = useState({
    mcq_single: 4,
    mcq_multiple: 1,
    short_text: 2,
    long_text: 1,
  })

  useEffect(() => {
    setQuestions(initialQuestions)
  }, [initialQuestions])

  const isLocked =
    assessment.status === 'published' ||
    assessment.status === 'paused' ||
    assessment.status === 'closed'

  const handleAddQuestion = () => {
    const idx = questions.length
    setQuestions([
      ...questions,
      {
        id: `q_new_${Date.now()}_${idx}`,
        order_index: idx,
        question_type: 'mcq_single',
        question_text: '',
        time_limit_seconds: 45,
        points: 1,
        options: [
          { id: `opt_${Date.now()}_1`, text: '', is_correct: true },
          { id: `opt_${Date.now()}_2`, text: '', is_correct: false },
        ],
      },
    ])
  }

  const updateQuestion = (index: number, patch: Partial<AssessmentQuestionItem>) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, ...patch } : q))
    )
  }

  const removeQuestion = (index: number) => {
    setQuestions((prev) => prev.filter((_, i) => i !== index))
  }

  const addOption = (qIndex: number) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIndex
          ? {
              ...q,
              options: [
                ...q.options,
                { id: `opt_${Date.now()}_${q.options.length}`, text: '', is_correct: false },
              ],
            }
          : q
      )
    )
  }

  const updateOption = (
    qIndex: number,
    optIndex: number,
    patch: { text?: string; text_hi?: string; is_correct?: boolean }
  ) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q
        const isSingle = q.question_type === 'mcq_single'
        return {
          ...q,
          options: q.options.map((opt, oi) => {
            if (oi === optIndex) return { ...opt, ...patch }
            if (isSingle && patch.is_correct) return { ...opt, is_correct: false }
            return opt
          }),
        }
      })
    )
  }

  const removeOption = (qIndex: number, optIndex: number) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIndex
          ? { ...q, options: q.options.filter((_, oi) => oi !== optIndex) }
          : q
      )
    )
  }

  const handleSave = async () => {
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i]
      if (!q.question_text.trim()) {
        toast.error(`Question ${i + 1} text cannot be empty.`)
        return
      }
      if (q.question_type === 'mcq_single' || q.question_type === 'mcq_multiple') {
        if (q.options.length < 2) {
          toast.error(`Question ${i + 1} needs at least 2 options.`)
          return
        }
        if (q.options.some((o) => !o.text.trim())) {
          toast.error(`All options in Question ${i + 1} must have text.`)
          return
        }
        if (!q.options.some((o) => o.is_correct)) {
          toast.error(`Please mark at least one correct option in Question ${i + 1}.`)
          return
        }
      }
    }

    try {
      setIsSaving(true)
      const cleanedQuestions = questions.map((q, idx) => ({
        ...q,
        order_index: idx,
        options:
          q.question_type === 'short_text' || q.question_type === 'long_text'
            ? []
            : q.options,
      }))
      await assessmentService.saveQuestions(assessment.id, cleanedQuestions)
      toast.success('Questions saved successfully!')
      onSaved()
    } catch (err: any) {
      toast.error(err.message || 'Failed to save questions')
    } finally {
      setIsSaving(false)
    }
  }

  const handleGenerateAiQuestions = async () => {
    if (!aiTopic.trim()) {
      toast.error('Please enter a topic for AI question generation.')
      return
    }
    const totalCount =
      aiCounts.mcq_single + aiCounts.mcq_multiple + aiCounts.short_text + aiCounts.long_text
    if (totalCount <= 0 || totalCount > 30) {
      toast.error('Total requested questions must be between 1 and 30.')
      return
    }

    try {
      setIsGenerating(true)
      const generated = await assessmentService.generateQuestionsWithAI(assessment.id, {
        topic: aiTopic.trim(),
        contextNotes: aiContext.trim(),
        difficulty: aiDifficulty,
        language: aiLanguage,
        counts: aiCounts,
      })

      const now = Date.now()
      const baseIndex = aiReplace ? 0 : questions.length
      const mapped: AssessmentQuestionItem[] = generated.map((g, idx) => ({
        id: `q_ai_${now}_${idx}`,
        order_index: baseIndex + idx,
        question_type: g.question_type,
        question_text: g.question_text,
        time_limit_seconds: Math.max(0, Number(g.time_limit_seconds || 45)),
        points: Math.max(1, Number(g.points || 1)),
        rubric: g.rubric || '',
        options: (g.options || []).map((o, oIdx) => ({
          id: `opt_ai_${now}_${idx}_${oIdx}`,
          text: o.text,
          is_correct: Boolean(o.is_correct),
        })),
      }))

      setQuestions((prev) => (aiReplace ? mapped : [...prev, ...mapped]))
      toast.success(`Generated ${mapped.length} questions! Review and click "Save Questions" to persist.`)
      setAiOpen(false)
    } catch (err: any) {
      toast.error(err.message || 'AI question generation failed')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleTranslateHindi = async () => {
    if (questions.length === 0) {
      toast.error('Add questions before translating.')
      return
    }
    try {
      setIsTranslating(true)
      const res = await assessmentService.translateQuestionsToHindi(assessment.id, questions)
      const qMap = new Map(res.questions.map((q) => [q.id, q]))
      setQuestions((prev) =>
        prev.map((q) => {
          const translatedQ = qMap.get(q.id)
          if (!translatedQ) return q
          const optMap = new Map((translatedQ.options || []).map((o) => [o.id, o.text_hi]))
          return {
            ...q,
            question_text_hi: translatedQ.question_text_hi || q.question_text_hi || '',
            options: q.options.map((o) => ({
              ...o,
              text_hi: optMap.get(o.id) || o.text_hi || '',
            })),
          }
        })
      )
      setShowHindi(true)
      toast.success('Hindi translations generated! Review them and click "Save Questions".')
    } catch (err: any) {
      toast.error(err.message || 'Hindi translation failed')
    } finally {
      setIsTranslating(false)
    }
  }

  const handleImportHindiQuestions = async () => {
    if (rawHindiText.trim().length < 5) {
      toast.error('Please paste your Hindi questions list.')
      return
    }
    try {
      setIsImportingHindi(true)
      const parsed = await assessmentService.importHindiQuestionsWithAI(assessment.id, {
        rawText: rawHindiText.trim(),
      })
      const now = Date.now()
      const baseIndex = hindiReplace ? 0 : questions.length
      const mapped: AssessmentQuestionItem[] = parsed.map((g, idx) => ({
        id: `q_hi_${now}_${idx}`,
        order_index: baseIndex + idx,
        question_type: g.question_type,
        question_text: g.question_text,
        question_text_hi: g.question_text_hi || '',
        time_limit_seconds: Math.max(0, Number(g.time_limit_seconds || 45)),
        points: Math.max(1, Number(g.points || 1)),
        rubric: g.rubric || '',
        options: (g.options || []).map((o, oIdx) => ({
          id: `opt_hi_${now}_${idx}_${oIdx}`,
          text: o.text,
          text_hi: o.text_hi || '',
          is_correct: Boolean(o.is_correct),
        })),
      }))

      setQuestions((prev) => (hindiReplace ? mapped : [...prev, ...mapped]))
      setShowHindi(true)
      setRawHindiText('')
      setHindiImportOpen(false)
      toast.success(
        `Converted ${mapped.length} Hindi questions into English + हिंदी! Review and click "Save Questions".`
      )
    } catch (err: any) {
      toast.error(err.message || 'Failed to parse Hindi questions')
    } finally {
      setIsImportingHindi(false)
    }
  }

  return (
    <div className='space-y-4'>
      {isLocked && (
        <div className='flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300'>
          <Lock className='size-4 shrink-0' />
          <span>
            <strong>Questions Locked:</strong> This assessment is currently <strong>{assessment.status}</strong>. Questions and answer keys are locked to protect live scoring consistency.
          </span>
        </div>
      )}

      <div className='flex items-center justify-between'>
        <div className='text-xs text-muted-foreground'>
          Total: <strong>{questions.length}</strong> Questions •{' '}
          <strong>{questions.reduce((s, q) => s + Number(q.points || 0), 0)}</strong> Points
          (MCQ Multiple uses all-or-nothing scoring; no negative marking)
        </div>
        {!isLocked && (
          <div className='flex flex-wrap gap-2'>
            <Button
              type='button'
              variant='secondary'
              size='sm'
              onClick={() => setAiOpen(true)}
              className='gap-1.5 text-xs'
            >
              <Sparkles className='size-3.5 text-amber-600' /> AI Test Generator
            </Button>
            <Button
              type='button'
              variant='secondary'
              size='sm'
              onClick={() => setHindiImportOpen(true)}
              className='gap-1.5 text-xs'
            >
              <Languages className='size-3.5 text-emerald-700' /> Paste Hindi Qns (AI)
            </Button>
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={handleTranslateHindi}
              disabled={isTranslating || questions.length === 0}
              className='gap-1.5 text-xs'
            >
              {isTranslating ? (
                <Loader2 className='size-3.5 animate-spin' />
              ) : (
                <Languages className='size-3.5 text-primary' />
              )}
              {isTranslating ? 'Translating...' : 'Translate to Hindi (AI)'}
            </Button>
            <Button
              type='button'
              variant={showHindi ? 'secondary' : 'ghost'}
              size='sm'
              onClick={() => setShowHindi((v) => !v)}
              className='gap-1 text-xs'
            >
              {showHindi ? 'Hide हिंदी' : 'Show हिंदी'}
            </Button>
            <Button type='button' variant='outline' size='sm' onClick={handleAddQuestion} className='gap-1.5 text-xs'>
              <Plus className='size-3.5' /> Add Question
            </Button>
            <Button type='button' size='sm' onClick={handleSave} disabled={isSaving} className='gap-1.5 text-xs'>
              <Save className='size-3.5' /> {isSaving ? 'Saving...' : 'Save Questions'}
            </Button>
          </div>
        )}
      </div>

      {questions.length === 0 ? (
        <Card className='border-dashed py-10 text-center'>
          <CardContent className='space-y-3'>
            <p className='text-sm text-muted-foreground'>No questions added yet.</p>
            {!isLocked && (
              <div className='flex flex-wrap justify-center gap-2'>
                <Button size='sm' variant='secondary' onClick={() => setAiOpen(true)} className='gap-1.5'>
                  <Sparkles className='size-4 text-amber-600' /> Generate with AI
                </Button>
                <Button size='sm' variant='secondary' onClick={() => setHindiImportOpen(true)} className='gap-1.5'>
                  <Languages className='size-4 text-emerald-700' /> Paste Hindi Qns (AI)
                </Button>
                <Button size='sm' onClick={handleAddQuestion} className='gap-1.5'>
                  <Plus className='size-4' /> Add First Question
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className='space-y-4'>
          {questions.map((q, qIdx) => {
            const isMcq = q.question_type === 'mcq_single' || q.question_type === 'mcq_multiple'
            return (
              <Card key={q.id} className='border-border/60'>
                <CardHeader className='pb-3'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <CardTitle className='text-sm font-semibold flex items-center gap-2'>
                      <Badge variant='outline'>Q{qIdx + 1}</Badge>
                      {q.question_type === 'mcq_single' && <CircleDot className='size-3.5 text-primary' />}
                      {q.question_type === 'mcq_multiple' && <CheckSquare className='size-3.5 text-primary' />}
                      {(q.question_type === 'short_text' || q.question_type === 'long_text') && (
                        <AlignLeft className='size-3.5 text-amber-500' />
                      )}
                    </CardTitle>

                    <div className='flex flex-wrap items-center gap-2'>
                      <Select
                        value={q.question_type}
                        onValueChange={(val: QuestionType) => {
                          const isText = val === 'short_text' || val === 'long_text'
                          updateQuestion(qIdx, {
                            question_type: val,
                            options: isText
                              ? []
                              : q.options.length >= 2
                                ? q.options
                                : [
                                    { id: `opt_${Date.now()}_1`, text: '', is_correct: true },
                                    { id: `opt_${Date.now()}_2`, text: '', is_correct: false },
                                  ],
                          })
                        }}
                        disabled={isLocked}
                      >
                        <SelectTrigger className='h-8 w-[150px] text-xs'>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value='mcq_single'>MCQ (Single)</SelectItem>
                          <SelectItem value='mcq_multiple'>MCQ (Multiple)</SelectItem>
                          <SelectItem value='short_text'>Short Text</SelectItem>
                          <SelectItem value='long_text'>Long Text</SelectItem>
                        </SelectContent>
                      </Select>

                      <div className='flex items-center gap-1 rounded-md border px-2 h-8 text-xs'>
                        <Clock className='size-3 text-muted-foreground' />
                        <input
                          type='number'
                          min={0}
                          value={q.time_limit_seconds}
                          onChange={(e) =>
                            updateQuestion(qIdx, { time_limit_seconds: Number(e.target.value) })
                          }
                          disabled={isLocked}
                          className='w-12 bg-transparent outline-none text-xs'
                          title='Time limit in seconds (0 = untimed)'
                        />
                        <span className='text-[10px] text-muted-foreground'>sec</span>
                      </div>

                      <div className='flex items-center gap-1 rounded-md border px-2 h-8 text-xs'>
                        <input
                          type='number'
                          min={1}
                          value={q.points}
                          onChange={(e) =>
                            updateQuestion(qIdx, { points: Math.max(1, Number(e.target.value)) })
                          }
                          disabled={isLocked}
                          className='w-10 bg-transparent outline-none text-xs'
                        />
                        <span className='text-[10px] text-muted-foreground'>pts</span>
                      </div>

                      {!isLocked && (
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon'
                          onClick={() => removeQuestion(qIdx)}
                          className='size-8 text-destructive hover:text-destructive'
                        >
                          <Trash2 className='size-4' />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className='space-y-3'>
                  <Textarea
                    value={q.question_text}
                    onChange={(e) => updateQuestion(qIdx, { question_text: e.target.value })}
                    placeholder='Enter question prompt...'
                    disabled={isLocked}
                    rows={2}
                    className='text-sm'
                  />

                  {(showHindi || Boolean(q.question_text_hi?.trim())) && (
                    <div className='space-y-1'>
                      <Label className='text-[11px] text-muted-foreground'>
                        Question (हिंदी / Hindi)
                      </Label>
                      <Textarea
                        value={q.question_text_hi || ''}
                        onChange={(e) => updateQuestion(qIdx, { question_text_hi: e.target.value })}
                        placeholder='हिंदी अनुवाद यहाँ लिखें या AI से Translate करें...'
                        disabled={isLocked}
                        rows={2}
                        className='text-sm bg-muted/20'
                      />
                    </div>
                  )}

                  {!isMcq && (
                    <div className='space-y-1.5 pt-1'>
                      <Label className='text-xs text-muted-foreground flex items-center gap-1.5'>
                        <Sparkles className='size-3 text-amber-600' />
                        AI Evaluation Rubric / Expected Key Points (Optional)
                      </Label>
                      <Textarea
                        value={q.rubric || ''}
                        onChange={(e) => updateQuestion(qIdx, { rubric: e.target.value })}
                        placeholder='Describe key concepts, expected depth, or specific criteria the AI evaluator should look for...'
                        disabled={isLocked}
                        rows={2}
                        className='text-xs bg-muted/20'
                      />
                    </div>
                  )}

                  {isMcq && (
                    <div className='space-y-2 pt-1'>
                      <Label className='text-xs text-muted-foreground'>
                        Options (Check the correct answer{q.question_type === 'mcq_multiple' ? 's' : ''})
                      </Label>
                      {q.options.map((opt, optIdx) => (
                        <div key={opt.id} className='space-y-1'>
                          <div className='flex items-center gap-2'>
                            <input
                              type={q.question_type === 'mcq_single' ? 'radio' : 'checkbox'}
                              name={`correct_${q.id}`}
                              checked={Boolean(opt.is_correct)}
                              onChange={(e) =>
                                updateOption(qIdx, optIdx, { is_correct: e.target.checked })
                              }
                              disabled={isLocked}
                              className='size-4 accent-primary cursor-pointer'
                            />
                            <Input
                              value={opt.text}
                              onChange={(e) => updateOption(qIdx, optIdx, { text: e.target.value })}
                              placeholder={`Option ${optIdx + 1}`}
                              disabled={isLocked}
                              className='h-8 text-xs'
                            />
                            {!isLocked && q.options.length > 2 && (
                              <Button
                                type='button'
                                variant='ghost'
                                size='icon'
                                onClick={() => removeOption(qIdx, optIdx)}
                                className='size-8 text-muted-foreground hover:text-destructive'
                              >
                                <Trash2 className='size-3.5' />
                              </Button>
                            )}
                          </div>
                          {(showHindi || Boolean(opt.text_hi?.trim())) && (
                            <div className='pl-6'>
                              <Input
                                value={opt.text_hi || ''}
                                onChange={(e) => updateOption(qIdx, optIdx, { text_hi: e.target.value })}
                                placeholder={`Option ${optIdx + 1} (हिंदी)`}
                                disabled={isLocked}
                                className='h-7 text-xs bg-muted/20'
                              />
                            </div>
                          )}
                        </div>
                      ))}
                      {!isLocked && (
                        <Button
                          type='button'
                          variant='ghost'
                          size='sm'
                          onClick={() => addOption(qIdx)}
                          className='h-7 text-xs gap-1'
                        >
                          <Plus className='size-3' /> Add Option
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* AI Test Generator Modal */}
      <Dialog open={aiOpen} onOpenChange={setAiOpen}>
        <DialogContent className='max-w-lg max-h-[85vh] overflow-y-auto'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2'>
              <Sparkles className='size-4 text-amber-600' />
              AI Test Generator
            </DialogTitle>
            <DialogDescription className='text-xs'>
              Generate structured MCQs and open-ended questions (with AI grading rubrics) using OpenAI.
            </DialogDescription>
          </DialogHeader>

          <div className='space-y-4 py-2 text-xs'>
            <div className='space-y-1.5'>
              <Label className='text-xs'>Topic / Subject *</Label>
              <Input
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder='e.g. Bhagavad Gita Chapter 2, Leadership & Nishkama Karma'
                className='text-xs'
              />
            </div>

            <div className='space-y-1.5'>
              <Label className='text-xs'>Reference Notes / Specific Focus (Optional)</Label>
              <Textarea
                value={aiContext}
                onChange={(e) => setAiContext(e.target.value)}
                placeholder='Paste syllabus points, key themes, or instructions for question style...'
                rows={3}
                className='text-xs'
              />
            </div>

            <div className='grid grid-cols-2 gap-3'>
              <div className='space-y-1.5'>
                <Label className='text-xs'>Difficulty</Label>
                <Select
                  value={aiDifficulty}
                  onValueChange={(v: any) => setAiDifficulty(v)}
                >
                  <SelectTrigger className='h-8 text-xs'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='mixed'>Mixed</SelectItem>
                    <SelectItem value='easy'>Easy</SelectItem>
                    <SelectItem value='medium'>Medium</SelectItem>
                    <SelectItem value='hard'>Hard</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className='space-y-1.5'>
                <Label className='text-xs'>Language</Label>
                <Select value={aiLanguage} onValueChange={setAiLanguage}>
                  <SelectTrigger className='h-8 text-xs'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='English'>English</SelectItem>
                    <SelectItem value='Hindi'>Hindi</SelectItem>
                    <SelectItem value='Hinglish'>Hinglish</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className='space-y-1.5'>
              <Label className='text-xs'>Question Mix (Max 30 total)</Label>
              <div className='grid grid-cols-2 sm:grid-cols-4 gap-2'>
                <div className='space-y-1'>
                  <span className='text-[11px] text-muted-foreground'>MCQ Single</span>
                  <Input
                    type='number'
                    min={0}
                    max={20}
                    value={aiCounts.mcq_single}
                    onChange={(e) =>
                      setAiCounts((c) => ({ ...c, mcq_single: Math.max(0, Number(e.target.value)) }))
                    }
                    className='h-8 text-xs'
                  />
                </div>
                <div className='space-y-1'>
                  <span className='text-[11px] text-muted-foreground'>MCQ Multi</span>
                  <Input
                    type='number'
                    min={0}
                    max={20}
                    value={aiCounts.mcq_multiple}
                    onChange={(e) =>
                      setAiCounts((c) => ({ ...c, mcq_multiple: Math.max(0, Number(e.target.value)) }))
                    }
                    className='h-8 text-xs'
                  />
                </div>
                <div className='space-y-1'>
                  <span className='text-[11px] text-muted-foreground'>Short Text</span>
                  <Input
                    type='number'
                    min={0}
                    max={20}
                    value={aiCounts.short_text}
                    onChange={(e) =>
                      setAiCounts((c) => ({ ...c, short_text: Math.max(0, Number(e.target.value)) }))
                    }
                    className='h-8 text-xs'
                  />
                </div>
                <div className='space-y-1'>
                  <span className='text-[11px] text-muted-foreground'>Long Text</span>
                  <Input
                    type='number'
                    min={0}
                    max={20}
                    value={aiCounts.long_text}
                    onChange={(e) =>
                      setAiCounts((c) => ({ ...c, long_text: Math.max(0, Number(e.target.value)) }))
                    }
                    className='h-8 text-xs'
                  />
                </div>
              </div>
            </div>

            <label className='flex items-center gap-2 cursor-pointer pt-1'>
              <input
                type='checkbox'
                checked={aiReplace}
                onChange={(e) => setAiReplace(e.target.checked)}
                className='size-3.5 accent-primary'
              />
              <span className='text-xs text-muted-foreground'>
                Replace existing questions instead of appending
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
              onClick={handleGenerateAiQuestions}
              disabled={isGenerating}
              className='gap-1.5'
            >
              {isGenerating ? (
                <>
                  <Loader2 className='size-3.5 animate-spin' /> Generating...
                </>
              ) : (
                <>
                  <Sparkles className='size-3.5' /> Generate Questions
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Paste Hindi Questions -> Bilingual (EN + HI) Modal */}
      <Dialog open={hindiImportOpen} onOpenChange={setHindiImportOpen}>
        <DialogContent className='max-w-xl max-h-[85vh] overflow-y-auto'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2'>
              <Languages className='size-4 text-emerald-700' />
              Paste Hindi Questions → Bilingual (EN + हिंदी)
            </DialogTitle>
            <DialogDescription className='text-xs'>
              Paste your existing Hindi questions list (MCQs with options, short answers, or long questions). AI will structure them and generate English + हिंदी versions for every question and option.
            </DialogDescription>
          </DialogHeader>

          <div className='space-y-3 py-2 text-xs'>
            <Textarea
              value={rawHindiText}
              onChange={(e) => setRawHindiText(e.target.value)}
              placeholder={
                '1. गीता के किस अध्याय में कर्मयोग का वर्णन है?\n(a) अध्याय 2  (b) अध्याय 3*  (c) अध्याय 5  (d) अध्याय 18\n\n2. आप इस शिविर से क्या सीखना चाहते हैं? (संक्षिप्त उत्तर)'
              }
              rows={10}
              className='text-xs max-h-64 overflow-y-auto resize-y'
            />

            <label className='flex items-center gap-2 cursor-pointer pt-1'>
              <input
                type='checkbox'
                checked={hindiReplace}
                onChange={(e) => setHindiReplace(e.target.checked)}
                className='size-3.5 accent-primary'
              />
              <span className='text-xs text-muted-foreground'>
                Replace existing questions instead of appending
              </span>
            </label>
          </div>

          <DialogFooter>
            <Button type='button' variant='outline' size='sm' onClick={() => setHindiImportOpen(false)}>
              Cancel
            </Button>
            <Button
              type='button'
              size='sm'
              onClick={handleImportHindiQuestions}
              disabled={isImportingHindi || rawHindiText.trim().length < 5}
              className='gap-1.5'
            >
              {isImportingHindi ? (
                <>
                  <Loader2 className='size-3.5 animate-spin' /> Converting to EN + हिंदी...
                </>
              ) : (
                <>
                  <Languages className='size-3.5' /> Convert to Bilingual Questions
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
