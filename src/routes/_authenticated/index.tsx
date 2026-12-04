import { createFileRoute } from '@tanstack/react-router'
import { ToolsHubPage } from '@/features/hub'

export const Route = createFileRoute('/_authenticated/')({
  component: ToolsHubPage,
})
