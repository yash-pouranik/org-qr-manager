import { createFileRoute } from '@tanstack/react-router'
import { FormsDirectoryPage } from '@/features/forms'

export const Route = createFileRoute('/_authenticated/forms/')({
  component: FormsDirectoryPage,
})
