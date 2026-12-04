import { createFileRoute } from '@tanstack/react-router'
import { AssessmentsPage } from '@/features/assessments'

export const Route = createFileRoute('/_authenticated/assessments/')({
  component: AssessmentsPage,
})
