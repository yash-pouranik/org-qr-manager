import { createFileRoute } from '@tanstack/react-router'
import { HelpSupportPage } from '@/features/help'

export const Route = createFileRoute('/_authenticated/help-center/')({
  component: HelpSupportPage,
})
