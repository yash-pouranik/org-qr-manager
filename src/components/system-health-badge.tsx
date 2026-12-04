import { useQuery } from '@tanstack/react-query'
import { apiUrl } from '@/lib/api-client'
import { Badge } from '@/components/ui/badge'

interface HealthResponse {
  status: string
  timestamp?: string
  environment?: string
}

export function SystemHealthBadge() {
  const { data, isError, isLoading } = useQuery<HealthResponse>({
    queryKey: ['system-health'],
    queryFn: async () => {
      const res = await fetch(apiUrl('/api/health'))
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.json()
    },
    refetchInterval: 60_000,
    retry: 1,
  })

  if (isLoading) {
    return (
      <Badge variant='outline' className='gap-1.5 text-[11px] font-normal text-muted-foreground'>
        <span className='size-2 rounded-full bg-amber-400 animate-pulse' />
        <span>Checking Engine...</span>
      </Badge>
    )
  }

  const isHealthy =
    !isError && (data?.status === 'ok' || data?.status === 'healthy')

  return (
    <Badge
      variant='outline'
      className={
        isHealthy
          ? 'gap-1.5 text-[11px] font-medium border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
          : 'gap-1.5 text-[11px] font-medium border-destructive/30 bg-destructive/10 text-destructive'
      }
      title={
        isHealthy && data?.timestamp
          ? `Backend & Redirect Engine online (${new Date(data.timestamp).toLocaleTimeString()})`
          : 'Backend health check unreachable'
      }
    >
      <span
        className={`size-2 rounded-full ${isHealthy ? 'bg-emerald-500' : 'bg-destructive'}`}
      />
      <span>{isHealthy ? 'Engine Online' : 'Engine Offline'}</span>
    </Badge>
  )
}
