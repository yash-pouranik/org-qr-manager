import { createFileRoute } from '@tanstack/react-router'
import { CreateAssessmentPage } from '@/features/assessments/create'

export const Route = createFileRoute('/_authenticated/assessments/create')({
  component: CreateAssessmentPage,
})
