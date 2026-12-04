import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { QrStyleOptions } from '../types'
import { cn } from '@/lib/utils'

interface QrLogoFramePanelProps {
  options: QrStyleOptions
  onChange: (options: QrStyleOptions) => void
}

const FRAME_PRESETS = [
  { id: 'none', label: 'No Frame', desc: 'Raw minimalist QR' },
  { id: 'bottom-banner', label: 'Bottom Banner', desc: 'Standard CTA ribbon below QR' },
  { id: 'top-banner', label: 'Top Banner', desc: 'Heading ribbon above QR' },
  { id: 'card', label: 'Enclosed Card', desc: 'Card border with headline' },
] as const

const QUICK_FRAME_TEXTS = [
  'SCAN TO PAY / SEVA',
  'SCAN FOR PRASADAM',
  'SCAN FOR DARSHAN',
  'SCAN TO CONNECT',
  'SCAN TO VISIT',
]

export function QrLogoFramePanel({ options, onChange }: QrLogoFramePanelProps) {
  return (
    <div className='space-y-6'>
      {/* Branded CTA Frame */}
      <div className='space-y-3'>
        <Label className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>
          Call-to-Action (CTA) Frame
        </Label>

        {/* Frame Style Picker */}
        <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
          {FRAME_PRESETS.map((frame) => (
            <button
              key={frame.id}
              type='button'
              onClick={() => onChange({ ...options, frameStyle: frame.id })}
              className={cn(
                'flex flex-col items-start rounded-lg border p-2.5 text-start transition-all cursor-pointer',
                options.frameStyle === frame.id
                  ? 'border-primary bg-primary/5 ring-1 ring-primary/40'
                  : 'border-border/70 hover:border-primary/40 hover:bg-muted/30'
              )}
            >
              <span className='text-xs font-medium text-foreground'>{frame.label}</span>
              <span className='text-[10px] text-muted-foreground'>{frame.desc}</span>
            </button>
          ))}
        </div>

        {/* Frame Text and Customizer if frame is enabled */}
        {options.frameStyle !== 'none' && (
          <div className='space-y-3 rounded-xl border border-border/70 bg-card p-4'>
            <div className='space-y-1.5'>
              <Label className='text-xs font-medium'>Banner Headline Text</Label>
              <Input
                placeholder='e.g. SCAN TO PAY / SEVA'
                value={options.frameText}
                onChange={(e) => onChange({ ...options, frameText: e.target.value })}
                className='text-xs font-bold tracking-wider'
              />
              <div className='flex flex-wrap items-center gap-1 pt-1'>
                <span className='text-[10px] text-muted-foreground'>Quick text:</span>
                {QUICK_FRAME_TEXTS.map((t) => (
                  <Badge
                    key={t}
                    variant='outline'
                    onClick={() => onChange({ ...options, frameText: t })}
                    className='cursor-pointer text-[10px] hover:bg-muted'
                  >
                    {t}
                  </Badge>
                ))}
              </div>
            </div>

            <div className='grid grid-cols-2 gap-4 pt-1'>
              <div className='space-y-1.5'>
                <Label className='text-xs'>Frame Ribbon Color</Label>
                <div className='flex items-center gap-2'>
                  <input
                    type='color'
                    value={options.frameColor}
                    onChange={(e) => onChange({ ...options, frameColor: e.target.value })}
                    className='size-7 cursor-pointer rounded border border-border'
                  />
                  <span className='font-mono text-xs'>{options.frameColor}</span>
                </div>
              </div>

              <div className='space-y-1.5'>
                <Label className='text-xs'>Banner Text Color</Label>
                <div className='flex items-center gap-2'>
                  <input
                    type='color'
                    value={options.frameTextColor}
                    onChange={(e) => onChange({ ...options, frameTextColor: e.target.value })}
                    className='size-7 cursor-pointer rounded border border-border'
                  />
                  <span className='font-mono text-xs'>{options.frameTextColor}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
