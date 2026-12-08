import { useNavigate, useParams } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink, Copy, Layers, Share2, BarChart3 } from 'lucide-react'
import { toast } from 'sonner'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { ThemeSwitch } from '@/components/theme-switch'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formService } from '@/services/form-service'
import { FormBuilderTab } from './components/form-builder-tab'
import { FormShareTab } from './components/form-share-tab'
import { FormResponsesTab } from './components/form-responses-tab'

export function ManageFormPage() {
  const { id } = useParams({ strict: false }) as { id: string }
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const { data: form, isLoading } = useQuery({
    queryKey: ['form', id],
    queryFn: () => formService.getById(id),
  })

  const { data: submissions = [] } = useQuery({
    queryKey: ['form-submissions', id],
    queryFn: () => formService.getSubmissions(id),
  })

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['form', id] })
    queryClient.invalidateQueries({ queryKey: ['form-submissions', id] })
    queryClient.invalidateQueries({ queryKey: ['forms'] })
  }

  if (isLoading || !form) {
    return (
      <Main className='py-12 text-center text-sm text-muted-foreground'>
        Loading form workspace...
      </Main>
    )
  }

  const publicUrl = `${window.location.origin}/f/${form.slug}`

  return (
    <>
      <Header fixed>
        <div className='flex items-center gap-2 px-2 text-sm font-medium text-muted-foreground'>
          <span>Form Builder</span>
          <span>/</span>
          <span className='font-semibold text-foreground truncate max-w-[220px]'>{form.title}</span>
        </div>
        <div className='ms-auto flex items-center space-x-2'>
          <ThemeSwitch />
          <ProfileDropdown />
        </div>
      </Header>

      <Main className='space-y-6'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div className='flex items-center gap-3'>
            <Button
              variant='ghost'
              size='sm'
              onClick={() => navigate({ to: '/forms' })}
              className='gap-1.5 text-xs'
            >
              <ArrowLeft className='size-3.5' /> All Forms
            </Button>
            <div>
              <div className='flex items-center gap-2'>
                <h1 className='text-xl font-bold tracking-tight'>{form.title}</h1>
                <Badge
                  variant={form.status === 'published' ? 'default' : 'secondary'}
                  className='text-[10px] uppercase'
                >
                  {form.status}
                </Badge>
              </div>
              <p className='text-xs text-muted-foreground font-mono'>/f/{form.slug}</p>
            </div>
          </div>

          <div className='flex items-center gap-2'>
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={() => {
                navigator.clipboard.writeText(publicUrl)
                toast.success('Public form link copied!')
              }}
              className='gap-1.5 text-xs'
            >
              <Copy className='size-3.5' /> Copy Link
            </Button>
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={() => window.open(publicUrl, '_blank')}
              className='gap-1.5 text-xs'
            >
              <ExternalLink className='size-3.5' /> Preview
            </Button>
          </div>
        </div>

        <Tabs defaultValue='builder'>
          <TabsList>
            <TabsTrigger value='builder' className='gap-1.5 text-xs'>
              <Layers className='size-3.5' /> Builder ({form.fields?.length || 0})
            </TabsTrigger>
            <TabsTrigger value='share' className='gap-1.5 text-xs'>
              <Share2 className='size-3.5' /> Share &amp; QR
            </TabsTrigger>
            <TabsTrigger value='responses' className='gap-1.5 text-xs'>
              <BarChart3 className='size-3.5' /> Responses ({submissions.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value='builder' className='pt-4'>
            <FormBuilderTab form={form} onUpdated={refreshAll} />
          </TabsContent>

          <TabsContent value='share' className='pt-4'>
            <FormShareTab form={form} onUpdated={refreshAll} />
          </TabsContent>

          <TabsContent value='responses' className='pt-4'>
            <FormResponsesTab form={form} submissions={submissions} />
          </TabsContent>
        </Tabs>
      </Main>
    </>
  )
}
